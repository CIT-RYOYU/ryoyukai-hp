import { defineCollection } from "astro:content";
import { glob, file } from "astro/loaders";
import { parse } from "yaml";
import { schemas } from "../scripts/schemas.mjs";
export const collections = {
  site: defineCollection({
    loader: file("data/site.yaml", {
      parser: (t) => [{ id: "site", ...parse(t) }],
    }),
    schema: schemas.site,
  }),
  about: defineCollection({
    loader: glob({ pattern: "about.md", base: "./content" }),
    schema: schemas.about,
  }),
  events: defineCollection({
    loader: glob({ pattern: "events.md", base: "./content" }),
    schema: schemas.events,
  }),
  faq: defineCollection({
    loader: glob({ pattern: "*.md", base: "./content/faq" }),
    schema: schemas.faq,
  }),
  news: defineCollection({
    loader: glob({ pattern: "[!_]*.md", base: "./content/news" }),
    schema: schemas.news,
  }),
};
