import type { MetadataRoute } from "next";

/** Installable PWA (R10). Icons still to be drawn from the design system's stamp motif. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Leave",
    short_name: "Leave",
    description: "The three best date windows per trip, by fare, leave and season.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f1ec",
    theme_color: "#f2f1ec",
    icons: [],
  };
}
