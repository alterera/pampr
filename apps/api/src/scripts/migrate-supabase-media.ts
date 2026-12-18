/**
 * One-off: copies every media file the database refers to from Supabase Storage to R2,
 * then points the saved public URLs at R2. Safe to run again: finished files are skipped.
 *
 *   docker compose run --rm api node dist/scripts/migrate-supabase-media.js
 *
 * Needs SUPABASE_URL and SUPABASE_SECRET_KEY (nothing else uses them any more) next to the R2_* values.
 */
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config as loadEnv } from 'dotenv';
import pg from 'pg';

loadEnv({ path: ['.env.local', '.env'], quiet: true });

const need = (name: string) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v.replace(/\/+$/, '');
};
const supabaseUrl = need('SUPABASE_URL');
const supabaseKey = need('SUPABASE_SECRET_KEY');
const publicUrl = need('R2_PUBLIC_URL');
const publicBucket = process.env.STORAGE_PUBLIC_BUCKET || 'media-public';
const privateBucket = process.env.STORAGE_PRIVATE_BUCKET || 'media-private';
const oldPublicPrefix = `${supabaseUrl}/storage/v1/object/public/${publicBucket}/`;

const r2 = new S3Client({
  region: 'auto',
  endpoint: need('R2_ENDPOINT'),
  forcePathStyle: true,
  credentials: { accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY') },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

/** Key as it appears in a URL. */
const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

async function copy(bucket: string, key: string) {
  const done = await r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key })).then(
    () => true,
    (e: { $metadata?: { httpStatusCode?: number } }) => {
      if (e.$metadata?.httpStatusCode === 404) return false;
      throw e;
    },
  );
  if (done) return;
  const res = await fetch(`${supabaseUrl}/storage/v1/object/authenticated/${bucket}/${encodeKey(key)}`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
  });
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  await r2.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: Buffer.from(await res.arrayBuffer()),
      ContentType: res.headers.get('content-type') ?? 'application/octet-stream',
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
}

const PUBLIC_COLUMNS = [
  ['companions', 'profilePhotoUrl'],
  ['companions', 'coverPhotoUrl'],
  ['companions', 'referenceSheetUrl'],
  ['posts', 'publicMediaUrl'],
  ['companion_media', 'previewUrl'],
] as const;
const PRIVATE_COLUMNS = [
  ['posts', 'privateMediaPath'],
  ['companion_media', 'privatePath'],
] as const;

const db = new pg.Client({ connectionString: need('DATABASE_URL') });
await db.connect();
let copied = 0;
let failed = 0;

async function each(label: string, fn: () => Promise<void>) {
  try {
    await fn();
    copied++;
  } catch (e) {
    failed++;
    console.error(`FAILED ${label}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

for (const [table, column] of PRIVATE_COLUMNS) {
  const { rows } = await db.query<{ v: string }>(`SELECT DISTINCT "${column}" AS v FROM "${table}" WHERE "${column}" <> ''`);
  for (const { v } of rows) await each(`${privateBucket}/${v}`, () => copy(privateBucket, v));
}
for (const [table, column] of PUBLIC_COLUMNS) {
  const { rows } = await db.query<{ v: string }>(`SELECT DISTINCT "${column}" AS v FROM "${table}" WHERE starts_with("${column}", $1)`, [oldPublicPrefix]);
  for (const { v } of rows) {
    const key = decodeURIComponent(v.slice(oldPublicPrefix.length));
    await each(`${publicBucket}/${key}`, async () => {
      await copy(publicBucket, key);
      await db.query(`UPDATE "${table}" SET "${column}" = $1 WHERE "${column}" = $2`, [`${publicUrl}/${encodeKey(key)}`, v]);
    });
  }
}
await db.end();
console.log(`${copied} files on R2, ${failed} failed.`);
if (failed) process.exitCode = 1;
