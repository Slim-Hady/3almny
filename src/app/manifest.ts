import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "3almny — Tactile Study Studio",
    short_name: "3almny",
    description:
      "Turn dense university lecture slides into animated step-by-step visual lessons, Excalidraw active recall, and simple-English cheat sheets.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF6EE",
    theme_color: "#F4D37B",
    icons: [
      {
        src: "/images/3almny-oauth-logo-120x120.png",
        sizes: "120x120",
        type: "image/png",
      },
      {
        src: "/images/3almny-icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
