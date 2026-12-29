import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.camara.leg.br',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.senado.leg.br',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'legis.senado.leg.br',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'divulgacandcontas.tse.jus.br',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  outputFileTracingIncludes: {
    '/*': ['./public/data/parliamentarians-snapshot.json'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/data/parliamentarians-snapshot.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, no-cache',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
