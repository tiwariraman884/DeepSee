import type { Metadata } from "next";

const SITE = "https://deepsea-guardian.example.org";

export function routeMetadata({
  title,
  description,
  path = "",
}: {
  title: string;
  description: string;
  path?: string;
}): Metadata {
  const url = ***REMOVED***${SITE}${path}***REMOVED***;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: ***REMOVED***${title} · DeepSea Guardian***REMOVED***,
      description,
      url,
      siteName: "DeepSea Guardian",
      type: "website",
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "DeepSea Guardian" }],
    },
    twitter: {
      card: "summary_large_image",
      title: ***REMOVED***${title} · DeepSea Guardian***REMOVED***,
      description,
      images: ["/opengraph-image"],
    },
  };
}
