import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sanitize-html"],
  images: { remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }] },
};

export default nextConfig;
