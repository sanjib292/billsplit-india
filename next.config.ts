import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is static. On Amplify Gen 3 the server adapter answers client side page moves with
  // full HTML, which turns each one into a reload. A static export ships the page data as files.
  output: "export",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
