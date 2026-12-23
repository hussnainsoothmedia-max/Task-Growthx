import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const empty = (v: unknown) => (v === "" || v === null ? undefined : v);

// Blog posts: one Markdown file per post in src/content/blog/ (also editable at /admin).
// The file name becomes the URL: my-post.md -> /blog/my-post/
const blog = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
  // Empty optional fields from the admin panel ("" or null) count as "not set"
  schema: z.object({
    title: z.string(),
    // Browser tab and Google title; falls back to title
    seoTitle: z.preprocess(empty, z.string().optional()),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.preprocess(empty, z.coerce.date().optional()),
    image: z.preprocess(empty, z.string().optional()),
    imageAlt: z.preprocess(empty, z.string().default("")),
    tags: z.preprocess(empty, z.array(z.string()).default([])),
    draft: z.preprocess(empty, z.boolean().default(false)),
  }),
});

export const collections = { blog };
