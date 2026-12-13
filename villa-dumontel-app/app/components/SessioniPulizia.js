"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { dmy } from "../../lib/i18n";
import { useAutoAggiorna } from "../../lib/aggiorna";
import { taskDaFare } from "../../lib/pulizie";

const MSG = {
  dati_mancanti: "Indica data e ore.",
  collaboratrice_mancante: "Assegna prima una collaboratrice a questa pulizia.",
  non_trovata: "Pulizia non trovata o già conclusa.",
  non_autorizzata: "Non autorizzato.",
  non_fine_soggiorno: "Funzione riservata alle pulizie di fine soggiorno.",
  non_trovato: "Giornata non trovata.",
};

// "Sotto-conto" di una pulizia di fine soggiorno: giornate di lavoro (ore) aggiunte man mano, pulizia aperta finché non si conclude.
export default function SessioniPulizia({ r, ruolo = "admin", onCambio }) {
  const [turni, setTurni] = useState([]);
  const [msg, setMsg] = useState(null);
  const [occupato, setOccupato] = useState(false);
  const [apri, setApri] = useState(false);
  const [modId, setModId] = useState(null);
  const chiusa = r.stato === "completata";
  const admin = ruolo === "admin";

  async function carica() {
    const { data } = await supabase
      .from("turni_pulizia")
      .select("*")
      .eq("richiesta_id", r.id)
      .neq("stato", "rifiutato")
      .order("data", { ascending: true });
    setTurni(data || []);
  }
  useEffect(() => {
    carica();
  }, [r.id]);
  useAutoAggiorna(carica);

  async function rpc(nome, args) {
    setOccupato(true);
    setMsg(null);
    const { data, error } = await supabase.rpc(nome, args);
    setOccupato(false);
    if (error || (data && data !== "ok")) {
      setMsg(error ? "Errore: " + error.message : MSG[data] || "Errore: " + data);
      return false;
    }
    await carica();
    if (onCambio) await onCambio();
    return true;
  }

  async function aggiungi(e) {
    e.preventDefault();
    const f = e.target;
    const ok = await rpc("pulizia_sessione_aggiungi", {
      p_richiesta: r.id,
      p_data: f.data.value,
      p_ore: parseFloat(String(f.ore.value).replace(",", ".")),
      p_note: f.note.value || null,
    });
    if (ok) {
      f.reset();
      setApri(false);
    }
  }

  async function salvaModifica(e, t) {
    e.preventDefault();
    const f = e.target;
    const ok = await rpc("pulizia_sessione_modifica", {
      p_turno: t.id,
      p_data: f.data.value,
      p_ore: parseFloat(String(f.ore.value).replace(",", ".")),
      p_note: f.note.value || null,
    });
    if (ok) setModId(null);
  }

  async function riapri() {
    if (!window.confirm("Riaprire questa pulizia? Torna tra quelle da seguire e potrai di nuovo modificarla.")) return;
    await rpc("pulizia_riapri", { p_richiesta: r.id });
  }

  async function concludi() {
    const fatti = r.task_fatti || [];
    const manc = taskDaFare(r.descrizione, []).filter((x) => x !== "Pulizie generali" && !fatti.includes(x));
    const avviso = manc.length
      ? "Ci sono ancora task non spuntate (" + manc.join(", ") + ").\nConcludere comunque le pulizie?"
      : "Concludere le pulizie? L'alloggio passerà in \"pulito\".";
    if (!window.confirm(avviso)) return;
    await rpc("pulizia_concludi", { p_richiesta: r.id });
  }

  const totale = turni.reduce((t, x) => t + (Number(x.ore) || 0), 0);
  return (
    <div style={{ margin: "0.6rem 0", padding: "0.7rem", background: "#f4f1e8", borderRadius: 10 }}>
      <p style={{ margin: "0 0 0.4rem", fontWeight: 600 }}>
        Giornate di lavoro · {totale} h{" "}
        <span className={"badge " + (chiusa ? "badge-confermata" : "badge-nuova")}>{chiusa ? "pulizie concluse" : "pulizie aperte"}</span>
      </p>
      {turni.length === 0 && <p className="muted" style={{ margin: "0 0 0.4rem" }}>Nessuna giornata registrata.</p>}
      {turni.map((t) => modId === t.id ? (
        <form key={t.id} onSubmit={(e) => salvaModifica(e, t)} style={{ margin: "0.4rem 0", padding: "0.5rem", background: "#fff", borderRadius: 8 }}>
          <label>
            Data
            <input type="date" name="data" required defaultValue={String(t.data).slice(0, 10)} />
          </label>
          <label>
            Ore lavorate
            <input type="number" name="ore" step="0.5" min="0.5" required defaultValue={t.ore} />
          </label>
          <label>
            Note (facoltative)
            <input type="text" name="note" defaultValue={t.note || ""} />
          </label>
          <button type="submit" className="btn" disabled={occupato}>Salva</button>{" "}
          <button type="button" className="btn btn-light" onClick={() => setModId(null)}>Annulla</button>
        </form>
      ) : (
        <p key={t.id} style={{ margin: "0.2rem 0", display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <span>
            {dmy(t.data)} — {t.ore} h{t.note ? " — " + t.note : ""}
          </span>
          {t.stato === "da approvare" && <span className="badge badge-nuova">da validare</span>}
          {admin && t.stato === "da approvare" && (
            <>
              <button type="button" className="btn" style={{ padding: "0.15rem 0.7rem" }} disabled={occupato} onClick={() => rpc("pulizia_sessione_valida", { p_turno: t.id, p_ok: true })}>
                Valida
              </button>
              <button type="button" className="btn btn-light" style={{ padding: "0.15rem 0.7rem" }} disabled={occupato} onClick={() => rpc("pulizia_sessione_valida", { p_turno: t.id, p_ok: false })}>
                Rifiuta
              </button>
            </>
          )}
          {admin && (
            <button type="button" className="btn btn-light" style={{ padding: "0.15rem 0.7rem" }} disabled={occupato} onClick={() => setModId(t.id)}>
              Modifica
            </button>
          )}
          {((!chiusa && (admin || t.stato === "da approvare")) || (chiusa && admin)) && (
            <button
              type="button"
              className="btn btn-light"
              style={{ padding: "0.15rem 0.7rem" }}
              disabled={occupato}
              onClick={() => window.confirm("Eliminare questa giornata?") && rpc("pulizia_sessione_elimina", { p_turno: t.id })}
            >
              Elimina
            </button>
          )}
        </p>
      ))}
      {msg && <p style={{ background: "#fde2e2", padding: "0.4rem 0.6rem", borderRadius: 8 }}>{msg}</p>}
      {chiusa && admin && !apri && (
        <p style={{ margin: "0.5rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-light" onClick={() => setApri(true)}>
            + Aggiungi giornata
          </button>
          <button type="button" className="btn btn-light" disabled={occupato} onClick={riapri}>
            Riapri la pulizia
          </button>
        </p>
      )}
      {chiusa && admin && apri && (
        <form onSubmit={aggiungi} style={{ marginTop: "0.5rem" }}>
          <label>
            Data
            <input type="date" name="data" required defaultValue={new Date().toISOString().slice(0, 10)} />
          </label>
          <label>
            Ore lavorate
            <input type="number" name="ore" step="0.5" min="0.5" required />
          </label>
          <label>
            Note (facoltative)
            <input type="text" name="note" />
          </label>
          <button type="submit" className="btn" disabled={occupato}>Aggiungi giornata</button>{" "}
          <button type="button" className="btn btn-light" onClick={() => setApri(false)}>Annulla</button>
        </form>
      )}
      {!chiusa && (
        <>
          {apri ? (
            <form onSubmit={aggiungi} style={{ marginTop: "0.5rem" }}>
              <label>
                Data
                <input type="date" name="data" required defaultValue={new Date().toISOString().slice(0, 10)} />
              </label>
              <label>
                Ore lavorate
                <input type="number" name="ore" step="0.5" min="0.5" required />
              </label>
              <label>
                Note (facoltative)
                <input type="text" name="note" />
              </label>
              <button type="submit" className="btn" disabled={occupato}>
                Aggiungi giornata
              </button>{" "}
              <button type="button" className="btn btn-light" onClick={() => setApri(false)}>
                Annulla
              </button>
            </form>
          ) : (
            <p style={{ margin: "0.5rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button type="button" className="btn" onClick={() => setApri(true)}>
                + Aggiungi giornata
              </button>
              <button type="button" className="btn btn-light" disabled={occupato} onClick={concludi}>
                Pulizie concluse
              </button>
            </p>
          )}
          <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: "0.85em" }}>
            Le pulizie restano aperte finché non spunti tutte le task o premi "Pulizie concluse".
          </p>
        </>
      )}
    </div>
  );
}
