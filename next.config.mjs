import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  typedRoutes: true,
  outputFileTracingRoot: __dirname,
  experimental: {
    // Tree-shake icon libraries so only used icons ship to the client
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
