// Projects ("Selected work"). Each project is one JSON file in
// src/content/work/, edited from the admin panel at /admin.
// The file name is the URL: knowledge-assistant.json -> /work/knowledge-assistant/
// The home page X-rays, the Work page and every case study page read from here.

export interface CaseStep {
  title: string;
  text: string;
  node: string; // n8n node / tool used in this step
  short?: string; // one plain sentence for the homepage; falls back to text
  icon?: string; // a key of ICONS in workArt.ts
}

// Sample cards for the homepage X-ray. In every field *stars* mark the words the
// workflow reads, and [[double brackets]] mark a personal detail hidden from the AI.
export interface CaseExample {
  input?: { label?: string; text?: string; note?: string };
  output?: {
    label?: string;
    intro?: string;
    title?: string;
    text?: string;
    details?: string;
    picture?: string; // "cover" (above the title) or "post" (below the text)
    note?: string;
    noteType?: string; // "done" (teal) or "review" (amber: waiting for a person)
  };
}

export interface CaseStudy {
  slug: string;
  order: number;
  title: string;
  seoTitle?: string; // browser tab and Google title; falls back to title
  seoDescription?: string; // Google description; falls back to lead
  clinic: string;
  tab?: string; // short name on the homepage; falls back to title
  image: string;
  imageAlt: string;
  film?: string; // small dark crop for the homepage; falls back to image
  challenge: string;
  solution: string;
  // Case study page
  lead: string;
  channels: string;
  tools: string[];
  problem: string[];
  painPoints: string[];
  steps: CaseStep[];
  before: string[];
  after: string[];
  safeguards: string[];
  example?: CaseExample; // homepage; falls back to challenge and solution
}

type CaseFile = Omit<CaseStudy, "slug">;

const files = import.meta.glob<CaseFile>("../content/work/*.json", { eager: true, import: "default" });

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim() !== "") : []);

export const caseStudies: CaseStudy[] = Object.entries(files)
  .map(([path, data]) => ({
    slug: path.split("/").pop()!.replace(/\.json$/, ""),
    order: 999,
    title: "",
    clinic: "",
    image: "",
    imageAlt: "",
    challenge: "",
    solution: "",
    lead: "",
    channels: "",
    ...data,
    // lists may be missing or contain empty rows when edited in the admin
    tools: list(data.tools),
    problem: list(data.problem),
    painPoints: list(data.painPoints),
    steps: Array.isArray(data.steps) ? data.steps.filter((s) => s && s.title) : [],
    before: list(data.before),
    after: list(data.after),
    safeguards: list(data.safeguards),
  }))
  .filter((c) => c.title)
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
