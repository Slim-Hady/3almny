import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pdfjs-dist", "msedge-tts", "ws", "playwright-core"],
};

export default nextConfig;
