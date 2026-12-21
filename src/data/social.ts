// Names and line icons (24x24, stroked) for the profiles in BUSINESS.sameAs.
// Used by the Contact page and the footer.

export const NETWORKS: Record<string, { name: string; icon: string }> = {
  linkedin: { name: "LinkedIn", icon: "M6.5 9.5v8M6.5 6.5v.01M10.5 17.5v-4.5a2.5 2.5 0 0 1 5 0v4.5M10.5 9.5v8" },
  instagram: { name: "Instagram", icon: "M7 3.5h10a3.5 3.5 0 0 1 3.5 3.5v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5ZM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17 7v.01" },
  youtube: { name: "YouTube", icon: "M3.5 8.5a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-7ZM10.5 9.5l4 2.5-4 2.5v-5Z" },
  dribbble: { name: "Dribbble", icon: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM8.2 4.4c3.4 4.3 5.9 9.6 7.2 15.3M3.6 10.6c4.4.4 9.2-.6 13.3-3.6M6 18.2c3.2-3.9 8.3-5.3 14.4-4.2" },
};

const FALLBACK_ICON = "M5 12h14M12 5l7 7-7 7";

// "https://www.linkedin.com/in/x/" -> { name: "LinkedIn", icon }
export const net = (u: string) => {
  const host = new URL(u).hostname.replace(/^www\./, "").split(".")[0];
  return NETWORKS[host] ?? { name: host.charAt(0).toUpperCase() + host.slice(1), icon: FALLBACK_ICON };
};

// "https://www.youtube.com/@Name" -> "@Name"
export const handle = (u: string) => {
  const path = new URL(u).pathname.replace(/\/$/, "").split("/").pop() ?? "";
  return path.startsWith("@") ? path : "@" + path;
};
