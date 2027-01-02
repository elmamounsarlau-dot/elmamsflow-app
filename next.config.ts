import type { NextConfig } from 'next';

const security = [
  // Never shown inside another site's frame (stops click-jacking on forms and buttons).
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com; object-src 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Links to other sites (17TRACK, Shopify…) never receive our page addresses.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Local test builds (pointed at the local stack) go to their own folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Shipping labels (photo or PDF) are uploaded through a server action.
  experimental: { serverActions: { bodySizeLimit: '9mb' } },
  // The Brand Roadmap routes read the PDF templates and fonts from disk.
  outputFileTracingIncludes: {
    '/api/roadmap': ['./src/lib/roadmap/assets/**'],
    '/api/roadmap/next': ['./src/lib/roadmap/assets/**'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: security },
      // Logo, stage previews and fonts used by the roadmap page on elmamsflow.com (fonts need this to load there).
      { source: '/roadmap/:file*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cache-Control', value: 'public, max-age=86400' }] },
    ];
  },
};

export default nextConfig;
