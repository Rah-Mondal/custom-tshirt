/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The Docker image sets NEXT_OUTPUT=standalone for a small production bundle.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
