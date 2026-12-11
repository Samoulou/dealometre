import type { MetadataRoute } from "next";

// Garde-fou 6 : tout le site reste fermé aux moteurs de recherche jusqu'à l'accord de Sam.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
