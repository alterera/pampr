import { NextResponse, type NextRequest } from 'next/server';

/**
 * Domain split (one Next.js app, two hostnames):
 *   SITE  givoraworld.com      → landing page + legal pages only
 *   APP   app.givoraworld.com  → the dashboard; "/" is Discover
 *
 * Driven by NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_APP_URL. If APP_URL is not set, or the
 * request comes from any other host (Vercel preview URL, LAN IP), nothing is split
 * and every page is served as-is.
 */

/** Pages the landing domain serves itself; everything else belongs to the dashboard. */
const SITE_PATHS = new Set(['/', '/about', '/terms', '/privacy', '/contact']);

function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

const APP_URL = process.env.NEXT_PUBLIC_APP_URL;
const APP_HOST = hostOf(APP_URL);
const SITE_HOST = hostOf(process.env.NEXT_PUBLIC_SITE_URL);

export function proxy(request: NextRequest) {
  if (!APP_HOST) return NextResponse.next();

  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? '').toLowerCase();
  const { pathname, search } = request.nextUrl;

  // ---- Dashboard domain ----
  if (host === APP_HOST) {
    if (pathname === '/') {
      const url = request.nextUrl.clone();
      url.pathname = '/discover';
      return NextResponse.rewrite(url); // address bar stays "/"
    }
    if (pathname === '/discover') {
      // Build from APP_URL: behind proxies request.nextUrl may carry the internal host.
      const target = new URL(APP_URL!);
      target.pathname = '/';
      target.search = search;
      return NextResponse.redirect(target); // one canonical address for Discover
    }
    return NextResponse.next();
  }

  // ---- Landing domain: send dashboard pages to the app domain ----
  if (host === SITE_HOST && !SITE_PATHS.has(pathname)) {
    const target = new URL(APP_URL!);
    target.pathname = pathname === '/discover' ? '/' : pathname;
    target.search = search;
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  // Skip Next internals and static files (anything with a file extension).
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
