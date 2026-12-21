// Copies fonts, HTMX and the icons the templates use out of node_modules,
// so the built app serves everything itself and works on a campus network
// with no outside CDN.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";

const nm = "node_modules";
const fonts = {
  "@fontsource-variable/source-serif-4/files": [
    "source-serif-4-latin-wght-normal.woff2",
    "source-serif-4-latin-wght-italic.woff2",
  ],
  "@fontsource/ibm-plex-sans/files": [
    "ibm-plex-sans-latin-400-normal.woff2",
    "ibm-plex-sans-latin-400-italic.woff2",
    "ibm-plex-sans-latin-500-normal.woff2",
    "ibm-plex-sans-latin-600-normal.woff2",
  ],
  "@fontsource/ibm-plex-mono/files": [
    "ibm-plex-mono-latin-400-normal.woff2",
    "ibm-plex-mono-latin-500-normal.woff2",
  ],
};

mkdirSync("static/fonts", { recursive: true });
for (const [dir, files] of Object.entries(fonts)) {
  for (const f of files) copyFileSync(`${nm}/${dir}/${f}`, `static/fonts/${f}`);
}

mkdirSync("static/js", { recursive: true });
copyFileSync(`${nm}/htmx.org/dist/htmx.min.js`, "static/js/htmx.min.js");

export const ICONS = [
  "layout-dashboard", "megaphone", "calendar-days", "messages-square", "clock-3",
  "clipboard-check", "scan-qr-code", "library-big", "book-open-text", "wallet",
  "inbox", "users", "triangle-alert", "log-out", "menu", "x", "search", "bell",
  "chevron-right", "arrow-right", "arrow-up-right", "check", "circle-alert",
  "file-text", "video", "user-round", "settings-2", "phone", "map-pin",
  "building-2", "graduation-cap", "message-circle-question", "send", "plus",
  "paperclip", "download", "funnel", "circle-check", "circle-dot", "monitor",
  "school", "flag", "list-checks", "monitor-play", "briefcase", "bell-ring", "user-cog", "mic", "upload", "eye", "lock",
  "user-plus", "file-check", "file-up", "calendar-check", "copy", "share-2", "id-card", "ticket",
];
mkdirSync("core/icons", { recursive: true });
for (const name of ICONS) {
  const src = `${nm}/lucide-static/icons/${name}.svg`;
  if (!existsSync(src)) { console.warn(`missing icon: ${name}`); continue; }
  copyFileSync(src, `core/icons/${name}.svg`);
}
console.log("vendored fonts, htmx and", ICONS.length, "icons");
