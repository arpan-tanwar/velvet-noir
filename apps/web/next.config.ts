import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Lets a verification build run beside a live server without touching its output.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  outputFileTracingRoot: path.join(appDir, '../..'),
  transpilePackages: [
    '@velvet-noir/shared-events',
    '@velvet-noir/game-engines',
    '@velvet-noir/shared-protocol',
  ],
};

export default nextConfig;
