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
  const [concordata, setConcordata] = useState(false);
  const puoConcordare = r.tipo !== "pulizie";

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
    const { error } = await supabase.rpc("proponi_modifica", {
      p_id: r.id,
      p_data: bozza.data,
      p_ora: bozza.ora || null,
      p_pax: bozza.pax ? parseInt(bozza.pax, 10) : null,
      p_note: bozza.note || null,
      p_concordata: puoConcordare && concordata,
    });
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
          {puoConcordare && (
            <div style={{ display: "grid", gap: "0.35rem", margin: "0 0 0.7rem" }}>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", margin: 0, fontWeight: "normal" }}>
                <input type="radio" name="modo" checked={concordata} onChange={() => setConcordata(true)} style={{ width: "auto", marginTop: "0.25rem" }} />
                <span>
                  <strong>Già concordata con il locale</strong>
                  <br />
                  <span className="muted" style={{ fontSize: "0.88em" }}>La prenotazione si aggiorna subito. All&apos;ospite chiedo solo se va bene.</span>
                </span>
              </label>
              <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", margin: 0, fontWeight: "normal" }}>
                <input type="radio" name="modo" checked={!concordata} onChange={() => setConcordata(false)} style={{ width: "auto", marginTop: "0.25rem" }} />
                <span>
                  <strong>Da concordare</strong>
                  <br />
                  <span className="muted" style={{ fontSize: "0.88em" }}>Resta tutto com&apos;è finché l&apos;ospite non risponde.</span>
                </span>
              </label>
            </div>
          )}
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
        <PopupScheda titolo={puoConcordare && concordata ? "Confermi la modifica già concordata?" : "Vuoi proporre questa modifica?"} onChiudi={() => setBozza(null)}>
          <RiepilogoProposta righe={righeProposta(r, { data: bozza.data, ora: bozza.ora, pax: bozza.pax })} />
          {puoConcordare && concordata && (
            <p className="muted" style={{ margin: "0.4rem 0" }}>
              La prenotazione viene aggiornata subito. L&apos;ospite riceve un unico messaggio: la modifica è già concordata, gli chiedo se va bene.
            </p>
          )}
          {bozza.note && (
            <p className="muted" style={{ margin: "0.4rem 0" }}>
              Messaggio: {bozza.note}
            </p>
          )}
          {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}
          <p style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.8rem 0 0" }}>
            <button type="button" className="btn" disabled={attesa} onClick={invia}>
              {puoConcordare && concordata ? "Sì, aggiorna e avvisa l'ospite" : "Sì, invia la proposta"}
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
