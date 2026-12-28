"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";

// Ospite: Villa Dumontel propone di annullare la prenotazione. Il cliente risponde (con nota facoltativa).
export default function RispostaAnnullo({ r, onFatto }) {
  const { lang } = useApp();
  const en = lang === "en";
  const [nota, setNota] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [esito, setEsito] = useState(null);
  const [errore, setErrore] = useState(null);

  async function rispondi(accetta) {
    setAttesa(true);
    setErrore(null);
    const { data, error } = await supabase.rpc("rispondi_annullo", { p_id: r.id, p_accetta: accetta, p_nota: nota.trim() || null });
    setAttesa(false);
    if (error || data !== "ok") return setErrore((en ? "Error: " : "Errore: ") + (error ? error.message : data));
    setEsito(accetta ? "ok" : "no");
    window.dispatchEvent(new Event("vd-avvisi"));
    onFatto && (await onFatto());
  }

  if (esito) {
    return (
      <p style={{ background: "#eef7ef", borderRadius: 8, padding: "0.6rem 0.8rem", margin: "0.8rem 0" }}>
        {esito === "ok"
          ? en ? "Thank you: the booking has been cancelled." : "Grazie: la prenotazione è stata annullata."
          : en ? "Thank you: the booking stays valid." : "Grazie: la prenotazione resta valida."}
      </p>
    );
  }

  return (
    <div style={{ background: "#fde9d8", padding: "0.8rem 0.9rem", borderRadius: 10, margin: "0.8rem 0" }}>
      <strong>{en ? "We suggest cancelling this booking" : "Ti proponiamo di annullare questa prenotazione"}</strong>
      {r.annullo_nota && <p style={{ margin: "0.3rem 0", whiteSpace: "pre-line" }}>{r.annullo_nota}</p>}
      <label>
        {en ? "Note (optional)" : "Nota (facoltativa)"}
        <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)}></textarea>
      </label>
      {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}
      <p style={{ margin: "0.3rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        <button type="button" className="btn" disabled={attesa} onClick={() => rispondi(true)}>
          {en ? "Yes, cancel it" : "Sì, annulla"}
        </button>
        <button type="button" className="btn btn-light" disabled={attesa} onClick={() => rispondi(false)}>
          {en ? "No, keep it" : "No, mantieni"}
        </button>
      </p>
    </div>
  );
}
