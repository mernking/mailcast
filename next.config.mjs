/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.MAILCAST_NEXT_OUTPUT === "standard"
    ? {}
    : { output: "standalone" }),
  // Keep Prisma external so `next start` resolves the generated client from
  // node_modules. Turbopack's hashed externals break after npm pack.
  serverExternalPackages: ["@prisma/client", "prisma", "bcryptjs", "@mailcast/sqlite-client"],
  allowedDevOrigins: ["*.run.app"],
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;