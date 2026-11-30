"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";
import { traduciVoci } from "../../lib/i18n";
import { GENERALI, taskDaFare } from "../../lib/pulizie";

// Elenco dei task di una pulizia con spunte. modifica=false: sola lettura (ospite).
// Con "Pulizie generali" l'elenco diventa quello di tutte le task: si depennano man mano.
export function avanzamento(r, tutte = []) {
  const t = taskDaFare(r.descrizione, tutte);
  const f = (r.task_fatti || []).filter((x) => t.includes(x)).length;
  return { fatti: f, totali: t.length };
}

export default function ChecklistPulizie({ r, modifica = false, onCambio, evidenziaNonFatte = false }) {
  const { lang } = useApp();
  const [fatti, setFatti] = useState(r.task_fatti || []);
  const [occupato, setOccupato] = useState(false);
  const [tutte, setTutte] = useState([]);
  const generali = String(r.descrizione || "").split(", ").includes(GENERALI);

  useEffect(() => {
    if (!generali) return;
    supabase
      .from("task_pulizie")
      .select("nome_it, ordine")
      .order("ordine")
      .then(({ data }) => setTutte(data || []));
  }, [generali]);

  useEffect(() => {
    setFatti(r.task_fatti || []);
  }, [r.task_fatti && r.task_fatti.join("|")]);

  const task = taskDaFare(r.descrizione, tutte);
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

  async function tutteLe(v) {
    if (occupato) return;
    for (const t of task) {
      if (fatti.includes(t) === v) continue;
      // eslint-disable-next-line no-await-in-loop
      await spunta(t, v);
    }
  }

  const n = task.filter((t) => fatti.includes(t)).length;
  const mancanti = task.filter((t) => !fatti.includes(t));
  return (
    <div style={{ margin: "0.6rem 0" }}>
      <p style={{ margin: "0 0 0.3rem", fontWeight: 600 }}>
        {generali ? (lang === "en" ? "General cleaning" : "Pulizie generali") : lang === "en" ? "Tasks" : "Cosa fare"} · {n}/{task.length}
      </p>
      <div style={{ height: 6, background: "#e8e4d8", borderRadius: 3, marginBottom: "0.4rem" }}>
        <div style={{ height: 6, width: (100 * n) / task.length + "%", background: "#2f4739", borderRadius: 3 }} />
      </div>
      {evidenziaNonFatte && mancanti.length > 0 && (
        <p style={{ background: "#fde2e2", color: "#8a1f1f", padding: "0.5rem 0.7rem", borderRadius: 8, margin: "0.4rem 0" }}>
          <strong>{lang === "en" ? "Tasks NOT done: " : "Task NON fatte: "}</strong>
          {mancanti.map((t) => traduciVoci(lang, t)).join(", ")}
        </p>
      )}
      <div style={{ columnCount: task.length > 4 ? 2 : 1, columnGap: "1rem" }}>
        {task.map((t) => {
          const fatto = fatti.includes(t);
          const rosso = evidenziaNonFatte && !fatto;
          return (
            <label
              key={t}
              style={{
                display: "flex",
                gap: "0.5rem",
                alignItems: "flex-start",
                fontWeight: rosso ? 600 : 400,
                margin: "0.25rem 0",
                breakInside: "avoid",
                color: rosso ? "#8a1f1f" : "inherit",
              }}
            >
              <input type="checkbox" checked={fatto} disabled={!modifica || occupato} onChange={(e) => spunta(t, e.target.checked)} />
              <span style={{ textDecoration: fatto ? "line-through" : "none", opacity: fatto ? 0.6 : 1 }}>{traduciVoci(lang, t)}</span>
            </label>
          );
        })}
      </div>
      {modifica && task.length > 1 && (
        <p style={{ margin: "0.4rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-light" style={{ padding: "0.25rem 0.8rem" }} disabled={occupato || n === task.length} onClick={() => tutteLe(true)}>
            {lang === "en" ? "Tick all" : "Spunta tutte"}
          </button>
        </p>
      )}
    </div>
  );
}
