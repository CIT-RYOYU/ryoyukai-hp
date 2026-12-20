import { defineConfig } from "astro/config";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { typography } from "./scripts/typography.mjs";
const site = parse(await fs.readFile("data/site.yaml", "utf8"));
const siteUrl = /^https?:\/\//.test(site.site_url) ? site.site_url : undefined;
export default defineConfig({
  output: "static",
  trailingSlash: "always",
  site: siteUrl,
  devToolbar: { enabled: false },
  integrations: [
    {
      name: "static-quality",
      hooks: {
        "astro:build:done": async ({ dir, pages }) => {
          await typography(fileURLToPath(dir));
          const urls = pages
            .filter(
              (page) =>
                !/^\/?admin(?:\/|$)/.test(page.pathname) &&
                !page.pathname.includes("404"),
            )
            .map(
              (page) =>
                new URL(page.pathname, siteUrl || "https://preview.invalid/")
                  .href,
            );
          const escape = (value) =>
            value
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll('"', "&quot;");
          if (siteUrl)
            await fs.writeFile(
              new URL("sitemap.xml", dir),
              `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<url><loc>${escape(url)}</loc></url>`).join("")}</urlset>`,
            );
          await fs.writeFile(
            new URL("robots.txt", dir),
            `User-agent: *\nAllow: /\nDisallow: /admin/\n${siteUrl ? `Sitemap: ${new URL("/sitemap.xml", siteUrl).href}\n` : ""}`,
          );
        },
      },
    },
  ],
});
