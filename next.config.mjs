/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.MAILCAST_NEXT_OUTPUT === "standard"
    ? {}
    : { output: "standalone" }),
  // Keep database drivers external so production server resolves their Node APIs.
  serverExternalPackages: ["@libsql/client", "pg", "bcryptjs"],
  allowedDevOrigins: ["*.run.app"],
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    useTypeScriptCli: false,
  },
  reactStrictMode: false,
};

export default nextConfig;
