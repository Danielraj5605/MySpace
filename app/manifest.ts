import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MySpace · Personal planner",
    short_name: "MySpace",
    description: "Plan your day and keep track of your spending.",
    start_url: "/today",
    display: "standalone",
    background_color: "#0b201f",
    theme_color: "#0b201f",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
