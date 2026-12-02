import { useRef } from "react";

import { steadyLink } from "@/lib/app-file-link";

/**
 * The file link to draw with, kept steady while it's the same file. Each time a production is
 * fetched again (after any change on it), its files come back with freshly signed links; drawing
 * from a new link would throw away the vision's drawn pages and every image and fetch them all
 * again, which leaves the page blank and jumping while they come back.
 */
export function useSteadyLink(href: string | null) {
  const kept = useRef<{ href: string | null; at: number }>({ href, at: Date.now() });
  kept.current = steadyLink(kept.current, href);
  return kept.current.href;
}
