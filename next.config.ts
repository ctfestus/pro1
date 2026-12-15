import type {NextConfig} from 'next';
import { withSentryConfig } from '@sentry/nextjs';

// CSP is set per-request in middleware.ts using a cryptographic nonce.
// Only non-CSP security headers are defined here.

const commonHeaders = [
  { key: 'X-Content-Type-Options',  value: 'nosniff' },
  { key: 'Referrer-Policy',         value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy',      value: 'camera=(), microphone=(), geolocation=()' },
  ...(process.env.NODE_ENV === 'production'
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

// Public pages -- embeddable
const publicHeaders = [
  ...commonHeaders,
];

const skipBuildValidationOnVercel = process.env.VERCEL === '1';

// App/auth routes -- never embeddable
const appHeaders = [
  ...commonHeaders,
  { key: 'X-Frame-Options', value: 'DENY' },
];

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['@duckdb/duckdb-wasm'],
  // lib/sql-sandbox loads DuckDB inside a worker started from a string, which file tracing cannot
  // see. Without this these routes deploy without the engine.
  outputFileTracingIncludes: Object.fromEntries(['/api/course', '/api/forms', '/api/answer-check'].map(route => [route, [
    './node_modules/@duckdb/duckdb-wasm/package.json',
    './node_modules/@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs',
    './node_modules/@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm',
    './node_modules/@duckdb/duckdb-wasm/dist/duckdb-eh.wasm',
    './node_modules/apache-arrow/**/*.js',
    './node_modules/apache-arrow/package.json',
    './node_modules/flatbuffers/**/*.js',
    './node_modules/flatbuffers/package.json',
    './node_modules/tslib/**/*',
  ]])),
  // Expose the (non-secret) Cloudinary cloud name to the browser bundle under its own name, so
  // covers stored as bare public_ids resolve client-side using the SAME CLOUDINARY_CLOUD_NAME the
  // server uses -- no separate NEXT_PUBLIC_ variable to set or keep in sync.
  env: {
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    // The deploy environment Sentry labels events with. VERCEL_ENV is server-only, so
    // without inlining it the browser SDK reads undefined and falls through to NODE_ENV:
    // a preview deploy would file its BROWSER errors under production while its server
    // errors correctly said preview, putting one deploy in two places and leaking preview
    // noise into the production feed. Inlined rather than copied into a NEXT_PUBLIC_
    // variable because Vercel already sets VERCEL_ENV per deployment -- nothing to
    // remember, nothing to keep in sync.
    //
    // Deliberately a SEPARATE key rather than inlining VERCEL_ENV itself. This block
    // substitutes at build time in server code too, and process.env.VERCEL_ENV gates the
    // cron auth fallback in lib/qstash.ts and app/api/email/route.ts -- those must keep
    // reading it at runtime, not have a security decision frozen into the bundle so an
    // error label could be prettier.
    SENTRY_DEPLOY_ENV: process.env.VERCEL_ENV ?? '',
  },
  async redirects() {
    return [
      // The old domain, once connected to this project instead of Vercel's domain redirect, lands
      // on the same path here flagged for the welcome card (components/OldSiteNotice.tsx).
      // Temporary, so browsers do not cache it and the flag can be dropped later.
      {
        source: '/:path*',
        has: [{ type: 'host', value: '(www\\.)?festman\\.io' }],
        destination: 'https://www.festman.app/:path*?from=old-site',
        permanent: false,
      },
      { source: '/favicon.ico', destination: 'https://jbdfdxqvdaztmlzaxxtk.supabase.co/storage/v1/object/public/Assets/brand_assets/powered%20by%20FestMan%20(1).png', permanent: false },
    ];
  },
  async headers() {
    return [
      // Public routes -- embeddable, no frame-ancestors restriction
      { source: '/(.*)', headers: publicHeaders },
      // App routes override with stricter CSP + clickjack protection
      { source: '/dashboard/:path*', headers: appHeaders },
      { source: '/settings/:path*',  headers: appHeaders },
      { source: '/create/:path*',    headers: appHeaders },
      { source: '/admin/:path*',     headers: appHeaders },
      { source: '/auth/:path*',       headers: appHeaders },
      { source: '/onboarding/:path*', headers: appHeaders },
      { source: '/onboarding',        headers: appHeaders },
    ];
  },
  reactStrictMode: true,
  eslint: {
    // Vercel already compiled successfully before running Next's lint/type validation worker, but
    // that duplicate validation can exceed the build container memory on this app. Keep local builds
    // strict, and run lint/type checks separately before merging.
    ignoreDuringBuilds: skipBuildValidationOnVercel,
  },
  typescript: {
    ignoreBuildErrors: skipBuildValidationOnVercel,
  },
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },
  transpilePackages: ['motion'],
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

// Sentry wraps the build to upload source maps, so a minified production stack trace
// resolves back to real files and line numbers. org and project come from the
// environment rather than being hardcoded, because this codebase is deployed per
// tenant and each tenant reports to its own Sentry project.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,

  // Source map upload needs a write token that only CI and the deploy environment
  // hold. Disabling it locally keeps 'npm run build' quiet on a dev machine instead
  // of warning about a missing credential on every run.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },

  // Left at the SDK default. This flag does NOT control whether our own stack
  // traces are readable -- our maps upload either way. What it adds is Next.js
  // internals and dependency code, which is most of the app's bytes, and mapping
  // those turned each deploy into a multi-minute upload for frames nobody reads.
  widenClientFileUpload: false,

  // Tree-shakes the SDK's own debug logging out of the client bundle. Safe here
  // because that logging only prints when debug mode is on, which it never is in
  // a deploy. excludeTracing is deliberately NOT set: tracing is off by default
  // but NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE can turn it on, and shaking the code
  // out would make that variable silently do nothing.
  bundleSizeOptimizations: { excludeDebugStatements: true },

  silent: !process.env.CI,
  telemetry: false,
});
