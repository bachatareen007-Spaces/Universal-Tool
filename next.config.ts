import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["msedge-tts", "@remotion/renderer", "@remotion/bundler", "esbuild"],
  devIndicators: false,
};

export default nextConfig;
