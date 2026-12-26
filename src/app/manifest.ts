import type { MetadataRoute } from "next";

/** Installable PWA (R10). The icons are drawn by scripts/icons.mjs. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Leave",
    short_name: "Leave",
    description: "The three best sets of dates per trip, by fare, leave and season.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f1ec",
    theme_color: "#f2f1ec",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
