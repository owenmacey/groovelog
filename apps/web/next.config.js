/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["bcryptjs", "ioredis", "bullmq", "postgres", "@resvg/resvg-js"],
    // The share card reads its fonts and logo from disk; make sure Vercel ships them with the route.
    outputFileTracingIncludes: {
      "/api/card/[entryId]": ["./assets/fonts/**", "./public/logo.png"],
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "i.scdn.co",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mosaic.scdn.co",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.spotifycdn.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "coverartarchive.org",
        pathname: "/**",
      },
    ],
  },
  transpilePackages: ["@groovelog/api", "@groovelog/db", "@groovelog/validators"],
};

module.exports = nextConfig;
