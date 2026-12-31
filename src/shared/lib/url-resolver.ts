/**
 * Resolves the base URL for authentication redirects across environments.
 *
 * In the browser, prefer the active window.location.origin when deployed
 * (any non-localhost origin) so email verification links always point back
 * to the exact URL the user signed up from instead of an unreachable domain.
 */
export const getURL = (path: string = ''): string => {
  const envSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
      : null) ||
    (process.env.NEXT_PUBLIC_VERCEL_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_URL}`
      : null);

  let siteUrl: string | null = envSiteUrl || null;

  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    const isLocalhost = origin.includes('localhost') || origin.includes('127.0.0.1');

    if (!isLocalhost) {
      siteUrl = origin;
    } else if (!siteUrl) {
      siteUrl = origin;
    }
  }

  if (!siteUrl) {
    siteUrl = 'http://localhost:3000';
  }

  if (!siteUrl.startsWith('http://') && !siteUrl.startsWith('https://')) {
    siteUrl = `https://${siteUrl}`;
  }

  siteUrl = siteUrl.replace(/\/+$/, '');

  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  return `${siteUrl}${cleanPath}`;
};
