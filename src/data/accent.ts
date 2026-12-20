// Marks the last words of a title as the hero's accent phrase (see PageHero).
export const accentTail = (title: string, words = 2) => {
  const parts = title.replace(/\*/g, "").trim().split(/\s+/);
  if (parts.length <= words + 1) return parts.join(" ");
  return `${parts.slice(0, -words).join(" ")} *${parts.slice(-words).join(" ")}*`;
};
