import type { MetadataRoute } from "next";

// The colors are those of the Dark theme. The page changes the color of the
// status bar when it opens (see dashboard.tsx).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Game Night Atlas",
    short_name: "Atlas",
    description: "Explore your tabletop play history privately.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0c101c",
    theme_color: "#0c101c",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
