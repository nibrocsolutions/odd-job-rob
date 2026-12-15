/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: {
    "*": ["./migrations/**/*.sql"],
  },
};

export default nextConfig;
