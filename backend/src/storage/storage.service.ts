import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../config/env.js';

const BUCKET_FILE_LIMIT = '50MB';
const BUCKET_FILE_LIMIT_BYTES = 50 * 1024 * 1024;

/**
 * Two buckets:
 *  - public:  free media, blurred previews, profile/cover photos (permanent public URLs)
 *  - private: original media of locked posts — only reachable through short-lived signed URLs
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: SupabaseClient;
  readonly publicBucket: string;
  readonly privateBucket: string;
  readonly signedUrlTtl: number;

  constructor(config: ConfigService<Env, true>) {
    this.client = createClient(config.get('SUPABASE_URL', { infer: true }), config.get('SUPABASE_SECRET_KEY', { infer: true }), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.publicBucket = config.get('STORAGE_PUBLIC_BUCKET', { infer: true });
    this.privateBucket = config.get('STORAGE_PRIVATE_BUCKET', { infer: true });
    this.signedUrlTtl = config.get('SIGNED_URL_TTL_SECONDS', { infer: true });
  }

  async onModuleInit() {
    await this.ensureBuckets().catch((e: unknown) => this.logger.error(`Bucket setup failed: ${String(e)}`));
  }

  /** Idempotent: creates the buckets if missing, and makes sure the private one is NOT public. */
  async ensureBuckets() {
    const { data, error } = await this.client.storage.listBuckets();
    if (error) throw error;
    const existing = new Map(data.map((b) => [b.name, b]));
    for (const [name, isPublic] of [
      [this.publicBucket, true],
      [this.privateBucket, false],
    ] as const) {
      const b = existing.get(name);
      if (!b) {
        const { error: e } = await this.client.storage.createBucket(name, { public: isPublic, fileSizeLimit: BUCKET_FILE_LIMIT });
        if (e) throw e;
        this.logger.log(`Created ${isPublic ? 'public' : 'private'} bucket "${name}"`);
      } else if (b.public !== isPublic || b.file_size_limit !== BUCKET_FILE_LIMIT_BYTES) {
        // Visibility must be right; the size limit was raised from 20 MB for chat videos.
        const { error: e } = await this.client.storage.updateBucket(name, { public: isPublic, fileSizeLimit: BUCKET_FILE_LIMIT });
        if (e) throw e;
        if (b.public !== isPublic) this.logger.warn(`Bucket "${name}" visibility corrected to ${isPublic ? 'public' : 'private'}`);
      }
    }
  }

  async uploadPublic(path: string, body: Buffer, contentType: string): Promise<string> {
    await this.upload(this.publicBucket, path, body, contentType);
    return this.client.storage.from(this.publicBucket).getPublicUrl(path).data.publicUrl;
  }

  async uploadPrivate(path: string, body: Buffer, contentType: string): Promise<string> {
    await this.upload(this.privateBucket, path, body, contentType);
    return path;
  }

  /** ttl defaults to SIGNED_URL_TTL_SECONDS; videos pass a longer one so playback doesn't break mid-stream. */
  async signedUrl(path: string, ttl = this.signedUrlTtl): Promise<string> {
    const { data, error } = await this.client.storage.from(this.privateBucket).createSignedUrl(path, ttl);
    if (error) throw error;
    return data.signedUrl;
  }

  /** Batch version for feeds; returns a map path → signed URL. */
  async signedUrls(paths: string[], ttl = this.signedUrlTtl): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (paths.length === 0) return out;
    const { data, error } = await this.client.storage.from(this.privateBucket).createSignedUrls(paths, ttl);
    if (error) throw error;
    for (const item of data) if (item.path && item.signedUrl) out.set(item.path, item.signedUrl);
    return out;
  }

  /** Removes objects; publicUrls are converted back to bucket paths. Best-effort. */
  async remove(opts: { privatePaths?: string[]; publicUrls?: string[] }) {
    const priv = (opts.privatePaths ?? []).filter(Boolean);
    const pub = (opts.publicUrls ?? []).map((u) => this.publicPathFromUrl(u)).filter((p): p is string => !!p);
    if (priv.length) await this.client.storage.from(this.privateBucket).remove(priv);
    if (pub.length) await this.client.storage.from(this.publicBucket).remove(pub);
  }

  private publicPathFromUrl(url: string): string | null {
    const marker = `/storage/v1/object/public/${this.publicBucket}/`;
    const i = url.indexOf(marker);
    return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
  }

  private async upload(bucket: string, path: string, body: Buffer, contentType: string) {
    const { error } = await this.client.storage.from(bucket).upload(path, body, { contentType, upsert: false, cacheControl: '31536000' });
    if (error) throw error;
  }
}
