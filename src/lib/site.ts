import { optionalEnv } from './env';

/**
 * Resolve the site's public origin.
 *
 * Behind a TLS-terminating proxy (Cloudflare Tunnel, nginx, Caddy) the
 * request arrives as `http://<internal>` — `url.origin` would yield
 * `http://localhost`, which breaks every absolute URL (RSS links, GUIDs,
 * canonical tags). Resolution order:
 *   1. PUBLIC_ORIGIN env (explicit, e.g. https://dialog.example.com)
 *   2. X-Forwarded-Proto + X-Forwarded-Host (sent by Cloudflare/proxies)
 *   3. Host header + forwarded proto
 *   4. the request URL origin (plain local dev)
 */
export function publicOrigin(request: Request, url: URL): string {
  const configured = optionalEnv('PUBLIC_ORIGIN');
  if (configured) return configured.replace(/\/+$/, '');

  const forwardedProto = request.headers.get('x-forwarded-proto');
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost ?? request.headers.get('host') ?? url.host;

  const proto =
    forwardedProto?.split(',')[0]!.trim() ?? url.protocol.replace(':', '');

  return `${proto}://${host}`;
}
