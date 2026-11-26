"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";
import { traduciVoci } from "../../lib/i18n";

// Elenco dei task di una pulizia con spunte. modifica=false: sola lettura (ospite).
export function taskDi(r) {
  return String(r.descrizione || "").split(", ").map((x) => x.trim()).filter(Boolean);
}

export function avanzamento(r) {
  const t = taskDi(r);
  const f = (r.task_fatti || []).filter((x) => t.includes(x)).length;
  return { fatti: f, totali: t.length };
}

export default function ChecklistPulizie({ r, modifica = false, onCambio }) {
  const { lang } = useApp();
  const [fatti, setFatti] = useState(r.task_fatti || []);
  const [occupato, setOccupato] = useState(false);
  const task = taskDi(r);
  if (!task.length) return null;

  async function spunta(t, v) {
    if (occupato) return;
    const prima = fatti;
    setFatti(v ? [...fatti, t] : fatti.filter((x) => x !== t));
    setOccupato(true);
    const { data, error } = await supabase.rpc("pulizia_task_segna", { p_richiesta: r.id, p_task: t, p_fatto: v });
    setOccupato(false);
    if (error || data !== "ok") {
      setFatti(prima);
      window.alert("Errore: " + (error ? error.message : data));
      return;
    }
    if (onCambio) onCambio();
  }

  const n = task.filter((t) => fatti.includes(t)).length;
  return (
    <div style={{ margin: "0.6rem 0" }}>
      <p style={{ margin: "0 0 0.3rem", fontWeight: 600 }}>
        {lang === "en" ? "Tasks" : "Cosa fare"} · {n}/{task.length}
      </p>
      <div style={{ height: 6, background: "#e8e4d8", borderRadius: 3, marginBottom: "0.4rem" }}>
        <div style={{ height: 6, width: (100 * n) / task.length + "%", background: "#2f4739", borderRadius: 3 }} />
      </div>
      <div style={{ columnCount: task.length > 4 ? 2 : 1, columnGap: "1rem" }}>
        {task.map((t) => (
          <label key={t} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", fontWeight: 400, margin: "0.25rem 0", breakInside: "avoid" }}>
            <input
              type="checkbox"
              checked={fatti.includes(t)}
              disabled={!modifica || occupato}
              onChange={(e) => spunta(t, e.target.checked)}
              style={{ width: "auto", marginTop: "0.25rem", marginBottom: 0 }}
            />
            <span style={{ textDecoration: fatti.includes(t) ? "line-through" : "none", opacity: fatti.includes(t) ? 0.6 : 1 }}>
              {traduciVoci(lang, t)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
