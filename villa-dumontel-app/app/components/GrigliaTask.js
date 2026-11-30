"use client";

import { useState } from "react";
import { campo } from "../../lib/lingua";
import { GENERALI, nomeGenerali } from "../../lib/pulizie";

// Griglia delle task di pulizia con il pulsante "Pulizie generali" in cima: se scelto, blocca tutte le altre task.
// I campi hanno name="voci" (come prima), quindi i form che leggono input[name="voci"]:checked continuano a funzionare.
export default function GrigliaTask({ task, iniziali = [], lang = "it", children }) {
  const [sel, setSel] = useState(Array.isArray(iniziali) ? iniziali : []);
  const generali = sel.includes(GENERALI);

  function cambia(v, on) {
    if (v === GENERALI) setSel(on ? [GENERALI] : []);
    else setSel(on ? [...sel.filter((x) => x !== GENERALI), v] : sel.filter((x) => x !== v));
  }

  return (
    <div className="vd-voci">
      <label className="vd-voce" style={{ gridColumn: "1 / -1", fontWeight: 600, background: generali ? "#e3ebe0" : "transparent", borderRadius: 8, padding: "0.35rem 0.5rem" }}>
        <input type="checkbox" name="voci" value={GENERALI} checked={generali} onChange={(e) => cambia(GENERALI, e.target.checked)} />
        {nomeGenerali(lang)}
      </label>
      {task.map((tk) => (
        <label key={tk.id || tk.nome_it} className="vd-voce" style={{ opacity: generali ? 0.45 : 1 }}>
          <input
            type="checkbox"
            name="voci"
            value={tk.nome_it}
            checked={sel.includes(tk.nome_it)}
            disabled={generali}
            onChange={(e) => cambia(tk.nome_it, e.target.checked)}
          />
          {campo(tk, "nome", lang) || tk.nome_it}
        </label>
      ))}
      {children}
    </div>
  );
}
