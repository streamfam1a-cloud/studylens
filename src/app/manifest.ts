import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "StudyLens — Camera Study Support",
    short_name: "StudyLens",
    description:
      "Rear-camera practice question scanner with OCR, AI study explanations, worked steps, multiple-choice help, and coordinate previews.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui", "browser"],
    background_color: "#f4f7fb",
    theme_color: "#0891b2",
    orientation: "portrait-primary",
    lang: "en",
    dir: "ltr",
    categories: ["education", "productivity", "utilities"],
    icons: [
      {
        src: "/favicon-32.png",
        sizes: "32x32",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Scan a question",
        short_name: "Scan",
        description: "Open the camera study scanner",
        url: "/?tab=scan&source=shortcut",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Study history",
        short_name: "Library",
        description: "Open saved study sets",
        url: "/?tab=library&source=shortcut",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
