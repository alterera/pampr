import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

/**
 * Cloudflare R2 (S3 API), two buckets:
 *  - public:  free media, blurred previews, profile/cover photos (permanent URLs under R2_PUBLIC_URL)
 *  - private: original media of locked posts — only reachable through short-lived signed URLs.
 *             Never turn on public access for it in the Cloudflare dashboard.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly publicUrl: string;
  readonly publicBucket: string;
  readonly privateBucket: string;
  readonly signedUrlTtl: number;

  constructor(config: ConfigService<Env, true>) {
    this.client = new S3Client({
      region: 'auto',
      endpoint: config.get('R2_ENDPOINT', { infer: true }),
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.get('R2_ACCESS_KEY_ID', { infer: true }),
        secretAccessKey: config.get('R2_SECRET_ACCESS_KEY', { infer: true }),
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    this.publicUrl = config.get('R2_PUBLIC_URL', { infer: true }).replace(/\/+$/, '');
    this.publicBucket = config.get('STORAGE_PUBLIC_BUCKET', { infer: true });
    this.privateBucket = config.get('STORAGE_PRIVATE_BUCKET', { infer: true });
    this.signedUrlTtl = config.get('SIGNED_URL_TTL_SECONDS', { infer: true });
  }

  /** Only reports a bad key or missing bucket in the logs; the rest of the API still works without storage. */
  async onModuleInit() {
    for (const Bucket of [this.publicBucket, this.privateBucket]) {
      await this.client
        .send(new ListObjectsV2Command({ Bucket, MaxKeys: 1 }))
        .catch((e: unknown) => this.logger.error(`R2 bucket "${Bucket}" is not reachable: ${String(e)}`));
    }
  }

  async uploadPublic(path: string, body: Buffer, contentType: string): Promise<string> {
    await this.upload(this.publicBucket, path, body, contentType);
    return `${this.publicUrl}/${path}`;
  }

  async uploadPrivate(path: string, body: Buffer, contentType: string): Promise<string> {
    await this.upload(this.privateBucket, path, body, contentType);
    return path;
  }

  /** ttl defaults to SIGNED_URL_TTL_SECONDS; videos pass a longer one so playback doesn't break mid-stream. */
  async signedUrl(path: string, ttl = this.signedUrlTtl): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.privateBucket, Key: path }), { expiresIn: ttl });
  }

  /** Batch version for feeds; returns a map path → signed URL. Signing is local, no request per file. */
  async signedUrls(paths: string[], ttl = this.signedUrlTtl): Promise<Map<string, string>> {
    return new Map(await Promise.all(paths.map(async (p) => [p, await this.signedUrl(p, ttl)] as const)));
  }

  /** Reads a stored file back, e.g. to post something from the private library. */
  async read(from: { privatePath: string } | { publicUrl: string }): Promise<{ buffer: Buffer; contentType: string }> {
    const [Bucket, Key] =
      'privatePath' in from ? [this.privateBucket, from.privatePath] : [this.publicBucket, decodeURIComponent(from.publicUrl.slice(this.publicUrl.length + 1))];
    const res = await this.client.send(new GetObjectCommand({ Bucket, Key }));
    return { buffer: Buffer.from(await res.Body!.transformToByteArray()), contentType: res.ContentType ?? 'application/octet-stream' };
  }

  /** Removes objects; publicUrls are converted back to bucket paths. Best-effort. */
  async remove(opts: { privatePaths?: string[]; publicUrls?: string[] }) {
    const priv = (opts.privatePaths ?? []).filter(Boolean).map((Key) => ({ Bucket: this.privateBucket, Key }));
    const pub = (opts.publicUrls ?? [])
      .filter((u) => u?.startsWith(`${this.publicUrl}/`))
      .map((u) => ({ Bucket: this.publicBucket, Key: decodeURIComponent(u.slice(this.publicUrl.length + 1)) }));
    await Promise.all([...priv, ...pub].map((o) => this.client.send(new DeleteObjectCommand(o))));
  }

  private async upload(Bucket: string, Key: string, Body: Buffer, ContentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType, CacheControl: 'public, max-age=31536000, immutable' }));
  }
}
