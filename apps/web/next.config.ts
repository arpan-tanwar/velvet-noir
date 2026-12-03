import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const appDir = path.dirname(fileURLToPath(import.meta.url));

/** Same default as `SERVER_URL` in src/network/socketClient.ts. */
const DEFAULT_SERVER_URL = 'http://localhost:4000';

/**
 * Origins the browser may connect to: the configured API / Socket.io server, in both its
 * http(s) and ws(s) form (Socket.io upgrades to a WebSocket on the same host).
 */
export function connectOrigins(serverUrl: string | undefined): string[] {
  const out = new Set<string>();
  for (const raw of (serverUrl || DEFAULT_SERVER_URL).split(',')) {
    const value = raw.trim();
    if (!value) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      continue;
    }
    const secure = url.protocol === 'https:' || url.protocol === 'wss:';
    const host = url.host;
    out.add(`${secure ? 'https' : 'http'}://${host}`);
    out.add(`${secure ? 'wss' : 'ws'}://${host}`);
  }
  return [...out];
}

/**
 * Content-Security-Policy. Production drops 'unsafe-eval' (the production bundle, three.js
 * and the uncompressed glTF assets never evaluate strings; only the dev server's React
 * Refresh needs it). Inline scripts stay allowed because Next.js injects its bootstrap
 * inline without nonces. `connect-src` is limited to this origin and the configured API /
 * socket server; `blob:` covers GLTFLoader's embedded-texture fetches.
 */
export function buildContentSecurityPolicy(opts: { production: boolean; serverUrl: string | undefined }): string {
  const scriptSrc = ["'self'", "'unsafe-inline'", ...(opts.production ? [] : ["'unsafe-eval'"])];
  const connectSrc = ["'self'", 'blob:', ...connectOrigins(opts.serverUrl)];
  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

const nextConfig: NextConfig = {
  // Lets a verification build run beside a live server without touching its output.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  outputFileTracingRoot: path.join(appDir, '../..'),
  transpilePackages: [
    '@velvet-noir/shared-events',
    '@velvet-noir/game-engines',
    '@velvet-noir/shared-protocol',
  ],
  async headers() {
    const production = process.env.NODE_ENV === 'production';
    const baseHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'same-origin' },
      {
        key: 'Content-Security-Policy',
        value: buildContentSecurityPolicy({ production, serverUrl: process.env.NEXT_PUBLIC_SERVER_URL }),
      },
    ];
    if (production) {
      baseHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    }
    return [
      {
        source: '/:path*',
        headers: baseHeaders,
      },
    ];
  },
};

export default nextConfig;
