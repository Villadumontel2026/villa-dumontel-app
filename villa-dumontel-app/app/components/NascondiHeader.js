"use client";

import { useEffect } from "react";

// Nasconde la barra in alto scorrendo verso il basso, la mostra appena si scorre verso l'alto
export default function NascondiHeader() {
  useEffect(() => {
    let ultimo = window.scrollY;
    let fermo = false;
    function onScroll() {
      if (fermo) return;
      fermo = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const h = document.querySelector(".site-header");
        if (h) {
          if (y < 80 || y < ultimo - 6) h.classList.remove("vd-nascosta");
          else if (y > ultimo + 6) {
            // non nascondere se un menu e' aperto
            if (!h.querySelector(".aperto")) h.classList.add("vd-nascosta");
          }
        }
        ultimo = y;
        fermo = false;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return null;
}
