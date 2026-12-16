// Website projects (design and development work), shown on /work/ under the
// dental case studies. One JSON file per site in src/content/websites/,
// editable from the admin panel at /admin ("Website projects").

export interface WebsiteProject {
  slug: string;
  order: number;
  name: string;
  url: string;
  industry: string;
  summary: string;
  role: string;
  stack: string[];
  image: string;
  imageAlt: string;
}

type WebsiteFile = Omit<WebsiteProject, "slug">;

const files = import.meta.glob<WebsiteFile>("../content/websites/*.json", { eager: true, import: "default" });

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim() !== "") : []);

export const websites: WebsiteProject[] = Object.entries(files)
  .map(([path, data]) => ({
    slug: path.split("/").pop()!.replace(/\.json$/, ""),
    order: 999,
    name: "",
    url: "",
    industry: "",
    summary: "",
    role: "",
    image: "",
    imageAlt: "",
    ...data,
    stack: list(data.stack),
  }))
  .filter((w) => w.name && w.url)
  .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

// "https://www.example.com/" -> "example.com"
export const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
