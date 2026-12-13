"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import PopupScheda from "./PopupEvento";
import SelettoreNumero from "./SelettoreNumero";
import RiepilogoProposta, { righeProposta } from "./RiepilogoProposta";

// Admin: propone all'ospite una modifica della prenotazione.
// I campi partono dai valori attuali: se ne puo' cambiare anche uno solo, gli altri restano invariati.
export default function PropostaModifica({ r, onFatto, aperto: apertoIniz = false }) {
  const [aperto, setAperto] = useState(apertoIniz);
  const [bozza, setBozza] = useState(null); // { data, ora, pax, note }
  const [errore, setErrore] = useState(null);
  const [attesa, setAttesa] = useState(false);

  const attuale = {
    data: r.data ? String(r.data).slice(0, 10) : "",
    ora: r.ora ? String(r.ora).slice(0, 5) : "",
    pax: r.pax ? String(r.pax) : "",
  };

  function verifica(e) {
    e.preventDefault();
    setErrore(null);
    const f = e.target;
    const p = { data: f.data.value, ora: f.ora.value, pax: f.pax ? f.pax.value : "", note: f.note.value.trim() };
    if (!p.data) return setErrore("Scegli la data.");
    const cambia = p.data !== attuale.data || (p.ora || "") !== attuale.ora || (f.pax && p.pax && p.pax !== attuale.pax);
    if (!cambia) return setErrore("Non hai cambiato niente: modifica almeno la data, l'ora o le persone.");
    setBozza(p);
  }

  async function invia() {
    setAttesa(true);
    setErrore(null);
    const { error } = await supabase
      .from("richieste")
      .update({
        proposta_data: bozza.data,
        proposta_ora: bozza.ora || null,
        proposta_pax: bozza.pax && bozza.pax !== attuale.pax ? parseInt(bozza.pax, 10) : null,
        proposta_note: bozza.note || null,
        proposta_il: new Date().toISOString(),
        proposta_esito: null,
        proposta_risposta_note: null,
        stato: "in gestione",
        cancellazione_richiesta: false,
      })
      .eq("id", r.id);
    setAttesa(false);
    if (error) return setErrore("Errore: " + error.message);
    setBozza(null);
    setAperto(false);
    onFatto && (await onFatto());
  }

  return (
    <>
      <button type="button" className="btn btn-light" onClick={() => setAperto((v) => !v)}>
        Proponi modifica
      </button>
      {aperto && (
        <form onSubmit={verifica} style={{ flexBasis: "100%", background: "#faf7ef", borderRadius: 8, padding: "0.7rem" }}>
          <p className="muted" style={{ margin: "0 0 0.5rem", fontSize: "0.9em" }}>
            I campi partono dai valori attuali: cambia solo quello che serve.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
            <label>
              Data
              <input type="date" name="data" defaultValue={attuale.data} required />
            </label>
            <label>
              Ora
              <input type="time" name="ora" defaultValue={attuale.ora} />
            </label>
          </div>
          {r.pax ? (
            <label>
              Persone
              <SelettoreNumero name="pax" min={1} max={20} required defaultValue={attuale.pax} />
            </label>
          ) : null}
          <label>
            Messaggio per l&apos;ospite (facoltativo)
            <input type="text" name="note" />
          </label>
          <button type="submit" className="btn">
            Avanti
          </button>
          {errore && !bozza && <p style={{ color: "#a32d2d", margin: "0.5rem 0 0" }}>{errore}</p>}
        </form>
      )}
      {bozza && (
        <PopupScheda titolo="Vuoi proporre questa modifica?" onChiudi={() => setBozza(null)}>
          <RiepilogoProposta righe={righeProposta(r, { data: bozza.data, ora: bozza.ora, pax: bozza.pax })} />
          {bozza.note && (
            <p className="muted" style={{ margin: "0.4rem 0" }}>
              Messaggio: {bozza.note}
            </p>
          )}
          {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}
          <p style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.8rem 0 0" }}>
            <button type="button" className="btn" disabled={attesa} onClick={invia}>
              Sì, invia la proposta
            </button>
            <button type="button" className="btn btn-light" onClick={() => setBozza(null)}>
              Torna indietro
            </button>
          </p>
        </PopupScheda>
      )}
    </>
  );
}
