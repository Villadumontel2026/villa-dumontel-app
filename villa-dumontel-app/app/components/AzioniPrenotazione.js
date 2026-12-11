"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";

const APERTE = ["nuova", "in gestione"];

// Promemoria rapido (con nota) per un singolo evento o prenotazione: crea una richiesta generica
export function PromemoriaRapido({ etichetta, data, famigliaId }) {
  const [aperto, setAperto] = useState(false);
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState(null);
  const [fatto, setFatto] = useState(false);

  async function salva(e) {
    e.preventDefault();
    const f = e.target;
    setAttesa(true);
    setErrore(null);
    const nota = f.nota.value.trim();
    const { error } = await supabase.from("richieste_generiche").insert({
      testo: etichetta + (nota ? " — " + nota : ""),
      famiglia_id: famigliaId || null,
      scadenza: f.data.value || null,
      ora_avviso: f.ora.value || null,
    });
    setAttesa(false);
    if (error) return setErrore("Errore: " + error.message);
    setAperto(false);
    setFatto(true);
    window.dispatchEvent(new Event("vd-salvato"));
  }

  return (
    <>
      <button type="button" className="btn btn-light" onClick={() => setAperto((v) => !v)}>
        Promemoria
      </button>
      {fatto && <span className="muted" style={{ fontSize: "0.9em" }}>Promemoria creato</span>}
      {aperto && (
        <form onSubmit={salva} style={{ flexBasis: "100%", background: "#faf7ef", borderRadius: 8, padding: "0.7rem" }}>
          <label>
            Nota
            <textarea name="nota" rows={2} placeholder="es. Chiamare per confermare il tavolo" required></textarea>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
            <label>
              Giorno
              <input type="date" name="data" defaultValue={data ? String(data).slice(0, 10) : ""} required />
            </label>
            <label>
              Ora
              <input type="time" name="ora" defaultValue="09:00" />
            </label>
          </div>
          <button type="submit" className="btn" disabled={attesa}>
            Crea promemoria
          </button>
          {errore && <p style={{ color: "#a32d2d", margin: "0.4rem 0 0" }}>{errore}</p>}
        </form>
      )}
    </>
  );
}

// Azioni rapide admin dentro il pop-up di una prenotazione/richiesta:
// "In gestione" e "Approvata" (come le due tappe della richiesta) + "Promemoria".
export default function AzioniPrenotazione({ r, stato, onStato }) {
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState(null);

  const aeroporto = r.tipo === "trasporto" && r.tipologia_trasporto === "aeroporto";
  const puoGestire = stato === "nuova";
  const puoApprovare = APERTE.includes(stato) && !aeroporto;

  async function imposta(nuovo) {
    setAttesa(true);
    setErrore(null);
    if (r.tipo === "pulizie" && nuovo === "confermata") {
      const { data, error } = await supabase.rpc("admin_pulizia_conferma", { p_richiesta: r.id, p_collab: null, p_ore: null });
      if (error || (data && data !== "ok")) {
        setAttesa(false);
        return setErrore("Errore: " + (error ? error.message : data));
      }
    } else {
      const { error } = await supabase.from("richieste").update({ stato: nuovo }).eq("id", r.id);
      if (error) {
        setAttesa(false);
        return setErrore("Errore: " + error.message);
      }
    }
    setAttesa(false);
    onStato && onStato(nuovo);
    window.dispatchEvent(new Event("vd-salvato"));
  }

  const etichetta = [
    { ristorante: "Ristorante", attivita: "Attività", trasporto: "Trasporto", pulizie: "Pulizie" }[r.tipo] || r.tipo,
    r.nome_prenotazione || r.famiglie?.nome || null,
    r.data ? String(r.data).split("-").reverse().join("/") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div style={{ marginTop: "0.9rem" }}>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
        {puoGestire && (
          <button type="button" className="btn btn-light" disabled={attesa} onClick={() => imposta("in gestione")}>
            In gestione
          </button>
        )}
        {puoApprovare && (
          <button type="button" className="btn" disabled={attesa} onClick={() => imposta("confermata")}>
            Approvata
          </button>
        )}
        <PromemoriaRapido etichetta={etichetta} data={r.data} famigliaId={r.famiglia_id} />
      </div>
      {APERTE.includes(stato) && aeroporto && (
        <p className="muted" style={{ fontSize: "0.85em", margin: "0.4rem 0 0" }}>
          Trasporto da aeroporto: per confermare servono gli orari della navetta (matita in alto).
        </p>
      )}
      {errore && <p style={{ color: "#a32d2d", margin: "0.4rem 0 0" }}>{errore}</p>}
    </div>
  );
}
