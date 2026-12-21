// Accent colours and Home Screen icons. The CSS for each accent is at the
// end of index.css; the icon files are in public/icons/.

export const ACCENTS = [
  { id: "green", name: "Green", hex: "#4A915C" },
  { id: "blue", name: "Blue", hex: "#3B6FB6" },
  { id: "violet", name: "Violet", hex: "#7357B5" },
  { id: "rose", name: "Rose", hex: "#C2416B" },
  { id: "orange", name: "Orange", hex: "#C9652A" },
  { id: "teal", name: "Teal", hex: "#2B8C8C" },
  { id: "slate", name: "Slate", hex: "#4B5866" },
] as const;

export const APP_ICONS = [
  ...ACCENTS.map((a) => ({ id: a.id, name: a.name, bg: a.hex, fg: "#fff" })),
  { id: "dark", name: "Dark", bg: "#111418", fg: "#fff" },
  { id: "light", name: "Light", bg: "#F6F7F4", fg: "#4A915C" },
];

export const accentHex = (id?: string | null) => ACCENTS.find((a) => a.id === id)?.hex ?? ACCENTS[0].hex;

export function applyAccent(id?: string | null) {
  const root = document.documentElement;
  if (!id || id === "green") root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", id);
  localStorage.setItem("inhabituate-accent", id ?? "");
}

/**
 * Point the page at the chosen icon. iPhone reads it when you "Add to Home Screen",
 * so a change shows after removing the app icon and adding it again.
 */
export function applyAppIcon(id?: string | null) {
  const icon = id && id !== "green" && APP_ICONS.some((i) => i.id === id) ? id : null;
  const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (touch) touch.href = icon ? `icons/${icon}-180.png` : "apple-touch-icon.png";
  if (manifest) manifest.href = icon ? `icons/${icon}.webmanifest` : "manifest.webmanifest";
  localStorage.setItem("inhabituate-icon", icon ?? "");
}
