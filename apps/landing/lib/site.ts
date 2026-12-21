/**
 * Public URLs. Nothing here hardcodes a domain. Use these from server components only.
 *
 * Set NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_APP_URL / NEXT_PUBLIC_API_URL to override. Without them:
 *   on Vercel: the project's production domain, then app.<domain> and api.<domain>
 *   locally:   http://localhost:3002, :3000 and :3001
 */
const clean = (url: string) => url.trim().replace(/\/+$/, '');
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);

const deployed = Boolean(process.env.VERCEL_ENV);

/** A configured URL, unless it's a localhost one that slipped into a deployed build. */
function configured(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  const url = clean(value);
  return deployed && isLocal(url) ? null : url;
}

function siteUrl(): string {
  const set = configured(process.env.NEXT_PUBLIC_SITE_URL);
  if (set) return set;
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (domain) return `https://${clean(domain)}`;
  if (deployed) throw new Error('Set NEXT_PUBLIC_SITE_URL in the landing project on Vercel.');
  return 'http://localhost:3002';
}

export const SITE_URL = siteUrl();

function siblingUrl(name: 'app' | 'api', value: string | undefined, localPort: number): string {
  const set = configured(value);
  if (set) return set;
  if (isLocal(SITE_URL)) return `http://localhost:${localPort}`;
  const host = new URL(SITE_URL).hostname.replace(/^www\./, '');
  // app.<project>.vercel.app doesn't exist: fail the build instead of shipping a dead sign-in link.
  if (host.endsWith('.vercel.app')) throw new Error(`Set NEXT_PUBLIC_${name.toUpperCase()}_URL in the landing project on Vercel.`);
  return `https://${name}.${host}`;
}

export const APP_URL = siblingUrl('app', process.env.NEXT_PUBLIC_APP_URL, 3000);
export const API_URL = siblingUrl('api', process.env.NEXT_PUBLIC_API_URL, 3001);

/** Absolute link into the dashboard app, e.g. appHref('/signin'). */
export const appHref = (path: string) => `${APP_URL}${path}`;

export const SUPPORT_EMAIL = 'support@pampr.io';
/**
 * Who runs Pampr, in the footer and on the legal and contact pages. Change it to 'Pampr LLC' once that company is registered,
 * together with the address, and not before: buyers and the payment partner rely on it.
 */
export const BUSINESS_NAME = 'Pampr';
/** Placeholder until the registered address is known. */
export const BUSINESS_ADDRESS = 'Bangalore Urban, Karnataka, India';
