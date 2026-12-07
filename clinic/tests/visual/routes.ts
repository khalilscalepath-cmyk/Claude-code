/**
 * Every page the visual pass screenshots and checks. Add each new screen here in the
 * same change that adds the screen (the verify-flow skill says so).
 */
export const ROUTES = [
  { name: "home", path: "/" },
  { name: "kit", path: "/kit" },
  { name: "outbox", path: "/dev/outbox" },
  { name: "not-found", path: "/this-link-does-not-exist", status: 404 },
] as const;

export const VIEWPORTS = [
  { name: "360", width: 360, height: 780, mobile: true },
  { name: "390", width: 390, height: 844, mobile: true },
  { name: "768", width: 768, height: 1024, mobile: true },
  { name: "1280", width: 1280, height: 800, mobile: false },
] as const;

/** Smallest tap target (CSS px) for anything a finger is expected to hit. */
export const MIN_TARGET = 44;
