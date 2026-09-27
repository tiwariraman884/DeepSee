import type { MetadataRoute } from "next";
import { pollution } from "@/data/pollution.json";
import { species } from "@/data/species.json";
import { drones } from "@/data/drones.json";

const BASE_URL = "https://deepsea-guardian.example.org";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = [
    "",
    "/login",
    "/signup",
    "/dashboard",
    "/map",
    "/pollution",
    "/species",
    "/risk",
    "/drones",
    "/reports",
    "/assistant",
    "/alerts",
    "/innovation",
    "/about",
  ];

  const dynamicRoutes = [
    ...pollution.map((p) => ***REMOVED***/pollution/${p.id}***REMOVED***),
    ...species.map((s) => ***REMOVED***/species/${s.id}***REMOVED***),
    ...drones.map((d) => ***REMOVED***/drones/${d.id}***REMOVED***),
  ];

  const now = new Date();

  return [
    ...staticRoutes.map((route) => ({
      url: ***REMOVED***${BASE_URL}${route}***REMOVED***,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: route === "" ? 1 : 0.8,
    })),
    ...dynamicRoutes.map((route) => ({
      url: ***REMOVED***${BASE_URL}${route}***REMOVED***,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
