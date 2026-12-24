import { join } from "node:path";
import type { NextConfig } from "next";

// The site is plain files, so any web host can serve it. GitHub Pages puts it in a folder, which NEXT_PUBLIC_BASE_PATH names.
const config: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  trailingSlash: true,
  reactStrictMode: true,
  turbopack: { root: join(import.meta.dirname, "../..") },
};

export default config;
