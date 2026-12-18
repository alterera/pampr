/** In-memory stand-in for StorageService so e2e tests never touch Supabase Storage. */
export class FakeStorage {
  readonly publicBucket = 'media-public';
  readonly privateBucket = 'media-private';
  readonly signedUrlTtl = 60;
  readonly objects = new Map<string, { bucket: string; size: number; contentType: string }>();
  failSigning = false;

  async ensureBuckets() {}
  async onModuleInit() {}

  async uploadPublic(path: string, body: Buffer, contentType: string) {
    this.objects.set(`public/${path}`, { bucket: 'public', size: body.length, contentType });
    return `https://fake.storage/storage/v1/object/public/${this.publicBucket}/${path}`;
  }

  async uploadPrivate(path: string, body: Buffer, contentType: string) {
    this.objects.set(`private/${path}`, { bucket: 'private', size: body.length, contentType });
    return path;
  }

  async signedUrl(path: string, ttl = this.signedUrlTtl) {
    if (this.failSigning) throw new Error('storage down');
    return `https://fake.storage/signed/${path}?token=t&expires=${ttl}`;
  }

  async signedUrls(paths: string[]) {
    const m = new Map<string, string>();
    for (const p of paths) m.set(p, await this.signedUrl(p));
    return m;
  }

  async remove() {}
}
