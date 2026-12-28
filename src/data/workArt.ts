// Drawings for the homepage "Selected work" X-ray (components/WorkXray.astro).

// Teeth, crown at the top, in a 120 x 262 box: outline and root canals
export const TEETH = {
  front: {
    body: "M16 50C14 30 26 12 44 12C52 12 54 17 62 17C72 17 78 14 86 16C102 20 106 36 104 52C102 70 92 84 89 100C87 140 80 206 66 240C62 248 56 248 53 240C40 206 34 140 31 100C28 84 18 70 16 50Z",
    canals: "M60 90V218",
  },
  premolar: {
    body: "M8 52C4 30 13 14 30 13C42 12 48 20 60 20C72 20 78 12 90 13C107 14 116 30 112 52C109 70 100 84 97 100C96 140 94 200 82 236C78 248 70 246 68 232C66 200 68 160 60 142C52 160 54 200 52 232C50 246 42 248 38 236C26 200 24 140 23 100C20 84 11 70 8 52Z",
    canals: "M42 94C37 130 41 180 44 218M78 94C83 130 79 180 76 218",
  },
  molar: {
    body: "M8 50C5 28 18 12 34 14C44 15 50 21 60 21C72 21 76 14 88 13C104 12 116 30 112 52C109 70 100 86 97 102C98 140 104 186 96 224C93 236 84 236 81 224C76 198 72 160 61 146C52 162 48 196 38 226C34 239 26 236 24 224C18 186 22 140 23 102C20 86 10 70 8 50Z",
    canals: "M41 94C35 130 32 176 32 208M79 94C86 130 88 176 88 208",
  },
};
export type ToothShape = keyof typeof TEETH;

// The first and last steps are front teeth, the ones between alternate
export const toothFor = (i: number, count: number): ToothShape =>
  i === 0 || i === count - 1 ? "front" : i % 2 ? "premolar" : "molar";

// Gum line (or bone, on the film) behind a whole row: it rises between the teeth and
// runs half a tooth past each end
export function ridge(count: number, high: number, low: number): string {
  const x = (i: number) => i * 120;
  let d = `M-60 262V${low}C-40 ${low} -14 ${high} 0 ${high}`;
  for (let i = 0; i < count; i++)
    d += `C${x(i) + 14} ${high} ${x(i) + 22} ${low} ${x(i) + 60} ${low}S${x(i) + 106} ${high} ${x(i + 1)} ${high}`;
  return d + `C${x(count) + 14} ${high} ${x(count) + 40} ${low} ${x(count) + 60} ${low}V262Z`;
}

// Step icons in a 24 x 24 box. The names are the options of "Icon" in public/admin/config.yml.
export const ICONS: Record<string, string> = {
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3",
  book: "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Zm0 0V19",
  chat: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4.5 4.5",
  reply: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3.5 6 2.5 2.5L16 8",
  inbox: "M3 13h5l1.5 3h5L16 13h5M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5l2.5-8Z",
  shield: "M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Zm-3 9 2 2 4-4",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
  branch: "M4 12h5l5-6h6M9 12l5 6h6M17 3l3 3-3 3M17 15l3 3-3 3",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  pen: "M4 20l1-4L16 5l3 3L8 19l-4 1Zm9.5-12.5 3 3",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9h.01",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 5h4",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9c0-4 3.5-6 8-6s8 2 8 6",
  braces: "M9 4C6 4 7 11 4 12c3 1 2 8 5 8M15 4c3 0 2 7 5 8-3 1-2 8-5 8",
  rss: "M5 19h.01M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14",
  send: "M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z",
  check: "M5 12.5 10 17.5 20 6.5",
  calc: "M5 3h14v18H5zM9 7h6M9 12h.01M15 12h.01M9 16.5h.01M15 16.5h.01",
  gear: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2",
};
