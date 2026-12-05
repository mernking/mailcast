/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.MAILCAST_NEXT_OUTPUT === "standard"
    ? {}
    : { output: "standalone" }),
  allowedDevOrigins: ["*.run.app"],
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
