"use client";

import { useEffect, useRef } from "react";

// Aggiornamento automatico dei dati di una pagina, senza ricaricarla e senza chiudere i pop-up:
// richiama `fn` (che deve solo rileggere i dati) ogni `ms` millisecondi e quando si torna sull'app.
// Non parte se la scheda e' in background o se si sta scrivendo in un campo.
export function useAutoAggiorna(fn, ms = 45000) {
  const rif = useRef(fn);
  rif.current = fn;
  useEffect(() => {
    let ultimo = Date.now();
    function prova(forza) {
      if (typeof document === "undefined" || document.visibilityState !== "visible") return;
      const a = document.activeElement;
      if (a && ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName) && !["checkbox", "radio", "button", "submit"].includes(a.type)) return;
      if (!forza && Date.now() - ultimo < ms - 1000) return;
      ultimo = Date.now();
      try {
        const r = rif.current && rif.current();
        if (r && r.catch) r.catch(() => {});
      } catch (e) {}
    }
    const id = setInterval(() => prova(false), ms);
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimo > 10000) prova(true);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [ms]);
}

// Per le pagine che caricano tutto dentro un useEffect: restituisce un contatore da mettere nelle dipendenze
import { useState } from "react";
export function useTickAggiorna(ms = 45000) {
  const [tick, setTick] = useState(0);
  useAutoAggiorna(() => setTick((x) => x + 1), ms);
  return tick;
}
