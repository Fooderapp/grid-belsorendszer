import type { MetadataRoute } from "next";

/** Telepíthető webapp (PWA) – telefonon "Hozzáadás a kezdőképernyőhöz". */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Grid Project",
    short_name: "Grid",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#6815EC",
    icons: [{ src: "/grid-icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
