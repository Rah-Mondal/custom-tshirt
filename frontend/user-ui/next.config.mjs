/** @type {import('next').NextConfig} */
const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const { hostname, protocol, port } = new URL(apiUrl);

const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  images: {
    // Product shots, design artwork and canvas previews are served by the API.
    remotePatterns: [
      {
        protocol: protocol.replace(':', ''),
        hostname,
        port: port || '',
        pathname: '/uploads/**',
      },
    ],
  },
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
