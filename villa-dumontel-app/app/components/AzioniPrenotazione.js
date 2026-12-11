"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

const APERTE = ["nuova", "in gestione"];

// Numero in formato internazionale per wa.me / tel (default Italia)
function cifre(tel) {
  let d = String(tel || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d.slice(1).replace(/\D/g, "");
  d = d.replace(/\D/g, "");
  if (d.startsWith("00")) return d.slice(2);
  return d.length <= 11 ? "39" + d : d;
}

// Contatta il locale: WhatsApp con messaggio gia' scritto, chiamata e sito
function ContattaLocale({ r }) {
  const [posto, setPosto] = useState(null);
  useEffect(() => {
    if (!r.posto_id) return;
    supabase
      .from("posti")
      .select("nome, telefono, whatsapp, sito_web, referente")
      .eq("id", r.posto_id)
      .maybeSingle()
      .then(({ data }) => setPosto(data || null));
  }, [r.posto_id]);
  if (!posto || (!posto.telefono && !posto.sito_web)) return null;
  const dmy = r.data ? String(r.data).split("-").reverse().join("/") : "";
  const ora = r.ora ? String(r.ora).slice(0, 5) : "";
  const chi = r.nome_prenotazione || r.famiglie?.nome || "";
  const dettagli = `${dmy}${ora ? " alle " + ora : ""}${r.pax ? ", " + r.pax + " persone" : ""}`;
  const testo = posto.referente
    ? `Ciao ${posto.referente}! Tutto bene? Prenotazione per ${chi}:\n${dettagli}`
    : `Buongiorno, vorrei prenotare ${r.tipo === "ristorante" ? "un tavolo" : ""} per ${r.pax || ""} persone il ${dmy}${ora ? " alle " + ora : ""}${chi ? ", a nome " + chi : ""}. Grazie!`;
  const n = posto.telefono ? cifre(posto.telefono) : null;
  return (
    <>
      {n && posto.whatsapp && (
        <a className="btn btn-light" target="_blank" rel="noreferrer" href={"https://wa.me/" + n + "?text=" + encodeURIComponent(testo)}>
          WhatsApp
        </a>
      )}
      {n && (
        <a className="btn btn-light" href={"tel:+" + n}>
          Chiama
        </a>
      )}
      {posto.sito_web && (
        <a className="btn btn-light" target="_blank" rel="noreferrer" href={/^https?:/.test(posto.sito_web) ? posto.sito_web : "https://" + posto.sito_web}>
          Sito
        </a>
      )}
    </>
  );
}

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
        {(r.tipo === "ristorante" || r.tipo === "attivita") && <ContattaLocale r={r} />}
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
