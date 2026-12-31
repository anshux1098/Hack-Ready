import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hack-Ready — Hackathon Field Manual",
    short_name: "Hack-Ready",
    description:
      "Local-first command board to track registered hackathons, deadlines, tracks, and mission briefs.",
    start_url: "/",
    display: "standalone",
    background_color: "#F4EFE6",
    theme_color: "#E03E2D",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
