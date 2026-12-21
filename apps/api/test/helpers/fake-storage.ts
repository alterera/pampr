/** In-memory stand-in for StorageService so e2e tests never touch R2. */
export class FakeStorage {
  readonly publicBucket = 'media-public';
  readonly privateBucket = 'media-private';
  readonly signedUrlTtl = 60;
  readonly objects = new Map<string, { bucket: string; size: number; body: Buffer; contentType: string }>();
  failSigning = false;

  async onModuleInit() {}

  async uploadPublic(path: string, body: Buffer, contentType: string) {
    this.objects.set(`public/${path}`, { bucket: 'public', size: body.length, body, contentType });
    return `https://fake.storage/${path}`;
  }

  async uploadPrivate(path: string, body: Buffer, contentType: string) {
    this.objects.set(`private/${path}`, { bucket: 'private', size: body.length, body, contentType });
    return path;
  }

  async uploadUrl(path: string, contentType: string, size: number) {
    this.objects.set(`private/${path}`, { bucket: 'private', size, body: Buffer.alloc(0), contentType }); // as if the browser had sent it
    return { path, url: `https://fake.storage/put/${path}` };
  }

  async size(path: string) {
    return this.objects.get(`private/${path}`)?.size ?? null;
  }

  async links(paths: string[]) {
    return this.signedUrls(paths, 10_800);
  }

  async signedUrl(path: string, ttl = this.signedUrlTtl) {
    if (this.failSigning) throw new Error('storage down');
    return `https://fake.storage/signed/${path}?token=t&expires=${ttl}`;
  }

  async signedUrls(paths: string[], ttl = this.signedUrlTtl) {
    const m = new Map<string, string>();
    for (const p of paths) m.set(p, await this.signedUrl(p, ttl));
    return m;
  }

  async read(from: { privatePath: string } | { publicUrl: string }) {
    const key = 'privatePath' in from ? `private/${from.privatePath}` : `public/${from.publicUrl.slice('https://fake.storage/'.length)}`;
    const o = this.objects.get(key);
    if (!o) throw new Error(`not stored: ${key}`);
    return { buffer: o.body, contentType: o.contentType };
  }

  async remove(opts: { privatePaths?: string[]; publicUrls?: string[] }) {
    for (const p of opts.privatePaths ?? []) this.objects.delete(`private/${p}`);
    for (const u of opts.publicUrls ?? []) this.objects.delete(`public/${u.slice('https://fake.storage/'.length)}`);
  }
}
