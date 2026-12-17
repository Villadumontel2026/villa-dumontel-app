"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";
import RiepilogoProposta, { righeProposta } from "./RiepilogoProposta";

// Ospite: risponde alla proposta di modifica (Va bene / No) con una nota facoltativa.
export default function RispostaProposta({ r, onFatto }) {
  const { lang } = useApp();
  const en = lang === "en";
  const [nota, setNota] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [esito, setEsito] = useState(null);
  const [errore, setErrore] = useState(null);

  const conc = !!r.proposta_concordata;
  const base = conc ? { ...r, data: r.prec_data, ora: r.prec_ora, pax: r.prec_pax } : r;

  async function rispondi(accetta) {
    setAttesa(true);
    setErrore(null);
    const { error } = await supabase.rpc("rispondi_proposta", { p_id: r.id, p_accetta: accetta, p_nota: nota.trim() || null });
    setAttesa(false);
    if (error) return setErrore((en ? "Error: " : "Errore: ") + error.message);
    setEsito(accetta ? "ok" : "no");
    window.dispatchEvent(new Event("vd-avvisi"));
    onFatto && (await onFatto());
  }

  if (esito) {
    return (
      <p style={{ background: "#eef7ef", borderRadius: 8, padding: "0.6rem 0.8rem", margin: "0.8rem 0" }}>
        {r.proposta_concordata
          ? esito === "ok"
            ? en ? "Thank you: all set." : "Grazie: è tutto a posto."
            : en ? "Thank you: we will look into it and get back to you." : "Grazie: ci pensiamo noi e ti ricontattiamo."
          : esito === "ok"
          ? en ? "Thank you: the booking has been updated." : "Grazie: la prenotazione è stata aggiornata."
          : en ? "Thank you: the booking stays as it was." : "Grazie: la prenotazione resta com'era."}
      </p>
    );
  }

  return (
    <div style={{ background: "#fff6e0", padding: "0.8rem 0.9rem", borderRadius: 10, margin: "0.8rem 0" }}>
      <strong>{conc ? (en ? "Change already arranged with the venue" : "Modifica già concordata con il locale") : en ? "Proposed change" : "Proposta di modifica"}</strong>
      {conc && (
        <p style={{ margin: "0.3rem 0" }}>
          {en ? "We have already booked with this change. Is that OK for you?" : "Abbiamo già prenotato con questa modifica. Va bene per voi?"}
        </p>
      )}
      <RiepilogoProposta
        lang={lang}
        righe={righeProposta(base, { data: r.proposta_data, ora: r.proposta_ora, pax: r.proposta_pax || (conc ? r.pax : null) }, lang)}
      />
      {r.proposta_note && <p style={{ margin: "0.3rem 0" }}>{r.proposta_note}</p>}
      <label>
        {en ? "Note (optional)" : "Nota (facoltativa)"}
        <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)}></textarea>
      </label>
      {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}
      <p style={{ margin: "0.3rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <button type="button" className="btn" disabled={attesa} onClick={() => rispondi(true)}>
          {en ? (conc ? "Yes, that's fine" : "Yes, that's fine") : "Va bene"}
        </button>
        <button type="button" className="btn btn-light" disabled={attesa} onClick={() => rispondi(false)}>
          {en ? (conc ? "Not OK" : "No") : conc ? "Non va bene" : "No"}
        </button>
      </p>
    </div>
  );
}
