"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import PopupScheda from "./PopupEvento";
import SelettoreNumero from "./SelettoreNumero";

// Autunno e inverno: dal 23 settembre al 20 marzo
export function eAutunnoInverno(dataStr) {
  const [, m, d] = String(dataStr).slice(0, 10).split("-").map(Number);
  if (!m) return false;
  return m >= 10 || m <= 2 || (m === 9 && d >= 23) || (m === 3 && d <= 20);
}

function sottraiGiorni(dataStr, giorni) {
  const [y, m, d] = dataStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - giorni));
  return dt.toISOString().slice(0, 10);
}

// Pop-up: vuoi un promemoria per accendere il riscaldamento prima dell'arrivo?
// Crea una richiesta generica con scadenza (giorno) e ora di avviso.
export default function PromemoriaRiscaldamento({ dataArrivo, famigliaId, nomeFamiglia, onFine }) {
  const [giorni, setGiorni] = useState("2");
  const [ora, setOra] = useState("10:00");
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState(null);

  const quando = sottraiGiorni(dataArrivo, Number(giorni));
  const passato = quando < new Date().toISOString().slice(0, 10);

  async function imposta() {
    setAttesa(true);
    setErrore(null);
    const { error } = await supabase.from("richieste_generiche").insert({
      testo: "Accendere il riscaldamento" + (nomeFamiglia ? " — arrivo " + nomeFamiglia : ""),
      famiglia_id: famigliaId || null,
      scadenza: quando,
      ora_avviso: ora || null,
    });
    setAttesa(false);
    if (error) return setErrore("Errore: " + error.message);
    window.dispatchEvent(new Event("vd-salvato"));
    onFine();
  }

  return (
    <PopupScheda titolo="Riscaldamento" sottotitolo={"Arrivo del " + dataArrivo.split("-").reverse().join("/")} onChiudi={onFine}>
      <p style={{ marginTop: 0 }}>L&apos;arrivo è in autunno/inverno. Vuoi un promemoria per accendere il riscaldamento?</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
        <label>
          Quanti giorni prima
          <SelettoreNumero required value={giorni} onChange={(e) => setGiorni(e.target.value)} min={0} max={14} />
        </label>
        <label>
          A che ora
          <input type="time" value={ora} onChange={(e) => setOra(e.target.value)} />
        </label>
      </div>
      <p className="muted" style={{ fontSize: "0.9em" }}>
        {giorni === "0" ? "Il giorno stesso dell'arrivo" : giorni === "1" ? "Il giorno prima" : giorni + " giorni prima"} — {quando.split("-").reverse().join("/")}
        {ora ? " alle " + ora : ""}
      </p>
      {passato && <p style={{ color: "#a32d2d" }}>Questa data è già passata: scegli meno giorni.</p>}
      {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <button type="button" className="btn" disabled={attesa || passato} onClick={imposta}>
          Sì, imposta il promemoria
        </button>
        <button type="button" className="btn btn-light" onClick={onFine}>
          No, grazie
        </button>
      </div>
    </PopupScheda>
  );
}
