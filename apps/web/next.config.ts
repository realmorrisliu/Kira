import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // 🔑 关键配置：告诉 Next.js 不要打包这些服务端依赖
  // 解决 Turbopack 打包 pino/thread-stream 的问题
  serverExternalPackages: [
    "pino",
    "pino-pretty",
    "thread-stream",
    "real-require",
    "sonic-boom",
    "atomic-sleep",
    "@copilotkit/runtime",
  ],

  // Clerk 图片域名
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.clerk.com',
      },
    ],
  },
};

export default nextConfig;
