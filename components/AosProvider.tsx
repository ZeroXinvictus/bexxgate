"use client";

import { useEffect } from "react";

let initialized = false;

export function AosProvider() {
  useEffect(() => {
    if (initialized) return;
    initialized = true;
    let cancelled = false;
    import("aos").then((mod) => {
      if (cancelled) return;
      const AOS = mod.default;
      AOS.init({
        duration: 420,
        easing: "ease-out-cubic",
        once: true,
        offset: 40,
        disable: () =>
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
