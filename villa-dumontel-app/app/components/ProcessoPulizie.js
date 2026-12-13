"use client";

import { useAutoAggiorna } from "../../lib/aggiorna";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { dmy } from "../../lib/i18n";
import PopupScheda from "./PopupEvento";
import ChecklistPulizie from "./ChecklistPulizie";
import SessioniPulizia from "./SessioniPulizia";
import { eAperta, etichettaTipoPulizia } from "../../lib/pulizie";

// Fase di una pulizia: da_confermare -> confermata -> (da_validare) -> eseguita
function fase(r, t) {
  if (r.stato === "completata") return "eseguita";
  if (!eAperta(r.sotto_tipo)) {
    if (t && t.stato === "approvato") return "eseguita";
    if (t && t.stato === "da approvare") return "da_validare";
  }
  if (r.accettata_il || r.stato === "confermata") return "confermata";
  return "da_confermare";
}

const PASSI = [
  ["confermata", "Confermata"],
  ["eseguita", "Eseguita"],
];
const ORDINE = { da_confermare: 0, confermata: 1, da_validare: 1.5, eseguita: 2 };

function Passi({ f }) {
  const livello = f === "da_validare" ? 1 : ORDINE[f];
  return (
    <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", margin: "0.3rem 0" }}>
      {PASSI.map(([k, et], i) => {
        const on = livello >= i + 1;
        return (
          <span
            key={k}
            style={{
              padding: "0.15rem 0.7rem",
              borderRadius: 999,
              fontSize: "0.82em",
              background: on ? "#2f4739" : "#eee",
              color: on ? "#fff" : "#888",
            }}
          >
            {on ? "✓ " : ""}
            {et}
          </span>
        );
      })}
      {f === "da_validare" && <span className="badge badge-nuova">ore da validare</span>}
      {f === "da_confermare" && <span className="badge badge-nuova">da confermare</span>}
    </div>
  );
}

export default function ProcessoPulizie() {
  const [righe, setRighe] = useState([]);
  const [turni, setTurni] = useState([]);
  const [alloggi, setAlloggi] = useState([]);
  const [collab, setCollab] = useState([]);
  const [popup, setPopup] = useState(false);
  const [msg, setMsg] = useState(null);
  const [occupato, setOccupato] = useState(false);
  const [modPer, setModPer] = useState(null);

  async function carica() {
    const { data: r } = await supabase
      .from("richieste")
      .select("*, alloggi(nome), collaboratori(nome), famiglie(nome)")
      .eq("tipo", "pulizie")
      .not("stato", "in", "(annullata,rifiutata)")
      .order("data", { ascending: false })
      .limit(300);
    setRighe(r || []);
    const { data: t } = await supabase.from("turni_pulizia").select("*").not("richiesta_id", "is", null).neq("stato", "rifiutato");
    setTurni(t || []);
  }

  useAutoAggiorna(carica);

  useEffect(() => {
    carica();
    supabase.from("alloggi").select("id, nome, famiglie(nome)").order("id").then(({ data }) => setAlloggi(data || []));
    supabase.from("collaboratori").select("id, nome, test").order("id").then(({ data }) => setCollab(data || []));
  }, []);

  async function esegui(promessa) {
    setOccupato(true);
    setMsg(null);
    const { data, error } = await promessa;
    setOccupato(false);
    if (error || (data && data !== "ok")) {
      const m = {
        collaboratrice_mancante: "Assegna prima una collaboratrice a questa pulizia.",
        ore_mancanti: "Indica le ore.",
        non_trovata: "Pulizia non trovata.",
        non_trovato: "Turno non trovato.",
        non_autorizzata: "Non autorizzato.",
        dati_mancanti: "Compila alloggio, collaboratrice, data e ore.",
      }[data];
      setMsg(error ? "Errore: " + error.message : m || "Errore: " + data);
      return false;
    }
    await carica();
    return true;
  }

  const conferma = (r, idCollab) => esegui(supabase.rpc("admin_pulizia_conferma", { p_richiesta: r.id, p_collab: idCollab || null, p_ore: null }));
  const eseguita = (r, ore) => esegui(supabase.rpc("admin_pulizia_eseguita", { p_richiesta: r.id, p_ore: ore }));

  function segnaEseguita(r, t) {
    const proposta = (t && t.ore) || r.durata_ore || "";
    const x = window.prompt("Ore effettive di pulizia?", proposta);
    if (x === null) return;
    const ore = parseFloat(String(x).replace(",", "."));
    if (!ore || ore <= 0) {
      setMsg("Indica le ore.");
      return;
    }
    eseguita(r, ore);
  }

  const tDi = (r) => turni.find((t) => t.richiesta_id === r.id);
  const elenco = righe
    .filter((r) => !(r.stato === "completata" && !tDi(r) && !eAperta(r.sotto_tipo))) // vecchie pulizie senza turno
    .map((r) => ({ r, t: tDi(r), f: fase(r, tDi(r)) }));
  const aperte = elenco
    .filter((x) => x.f !== "eseguita")
    .sort((a, b) => String(a.r.data || "9999").localeCompare(String(b.r.data || "9999")));
  const fatte = elenco.filter((x) => x.f === "eseguita");

  const riga = ({ r, t, f }) => {
    const fine = eAperta(r.sotto_tipo);
    return (
      <div key={r.id} className="richiesta-item">
        <strong>
          {r.data ? dmy(r.data) : "Data da definire"}
          {r.ora ? " · " + String(r.ora).slice(0, 5) : ""}
        </strong>{" "}
        &mdash; {r.alloggi?.nome}
        <span className="muted">
          {" "}
          · {etichettaTipoPulizia(r.sotto_tipo)}
          {r.collaboratori?.nome ? " · " + r.collaboratori.nome : ""}
          {t && !fine ? " · " + t.ore + " h" : r.durata_ore ? " · " + r.durata_ore + " h" : ""}
        </span>
        <Passi f={f} />
        {fine && f !== "eseguita" && !r.descrizione && (
          <p style={{ background: "#fff6e0", padding: "0.5rem 0.7rem", borderRadius: 8, margin: "0.3rem 0" }}>
            {r.sotto_tipo === "preparazione" ? "Preparazione dell'alloggio" : "Fine soggiorno"}: vuoi indicare le pulizie da effettuare?{" "}
            <a className="btn" style={{ padding: "0.2rem 0.8rem" }} href={"/richieste?id=" + r.id}>
              Indica task e zone
            </a>
          </p>
        )}
        {r.descrizione && <ChecklistPulizie r={r} modifica={true} evidenziaNonFatte={f === "da_validare" || f === "eseguita"} />}
        {fine && f !== "da_confermare" && <SessioniPulizia r={r} ruolo="admin" onCambio={carica} />}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          {f === "da_confermare" && (
            <>
              {!r.collaboratore_id && (
                <select id={"col" + r.id} defaultValue="" style={{ width: "auto", marginBottom: 0 }} aria-label="Collaboratrice">
                  <option value="">Collaboratrice…</option>
                  {collab.filter((c) => !c.test).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn"
                disabled={occupato}
                onClick={() => {
                  const el = document.getElementById("col" + r.id);
                  conferma(r, el && el.value ? parseInt(el.value, 10) : null);
                }}
              >
                Conferma
              </button>
            </>
          )}
          {f === "confermata" && !fine && (
            <button type="button" className="btn" disabled={occupato || !r.collaboratore_id} onClick={() => segnaEseguita(r, t)}>
              Segna eseguita
            </button>
          )}
          {f === "confermata" && !r.collaboratore_id && <span className="muted">assegna una collaboratrice dalla richiesta</span>}
          {f === "eseguita" && !fine && (
            <button type="button" className="btn btn-light" disabled={occupato} onClick={() => setModPer(modPer === r.id ? null : r.id)}>
              Modifica data e ore
            </button>
          )}
          {f === "da_validare" && (
            <button type="button" className="btn" disabled={occupato} onClick={() => eseguita(r, t.ore)}>
              Valida ore ({t.ore} h)
            </button>
          )}
        </div>
        {modPer === r.id && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fm = e.target;
              const ok = await esegui(
                supabase.rpc("admin_pulizia_modifica", {
                  p_richiesta: r.id,
                  p_data: fm.data.value,
                  p_ore: parseFloat(String(fm.ore.value).replace(",", ".")),
                })
              );
              if (ok) setModPer(null);
            }}
            style={{ marginTop: "0.5rem", padding: "0.6rem", background: "#f4f1e8", borderRadius: 8 }}
          >
            <label>
              Data
              <input type="date" name="data" required defaultValue={r.data ? String(r.data).slice(0, 10) : ""} />
            </label>
            <label>
              Ore
              <input type="number" name="ore" step="0.5" min="0.5" required defaultValue={(t && t.ore) || r.durata_ore || ""} />
            </label>
            <button type="submit" className="btn" disabled={occupato}>Salva</button>{" "}
            <button type="button" className="btn btn-light" onClick={() => setModPer(null)}>Annulla</button>
          </form>
        )}
      </div>
    );
  };

  return (
    <>
      <p style={{ margin: "0 0 1.5rem", display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={() => setPopup(true)}>
          + Registra pulizia svolta
        </button>
      </p>

      {msg && <p style={{ background: "#fde2e2", padding: "0.5rem 0.8rem", borderRadius: 8 }}>{msg}</p>}

      <h2>
        Pulizie da seguire <span className="muted" style={{ fontWeight: 400 }}>({aperte.length})</span>
      </h2>
      <div className="card" style={{ marginBottom: "1.5rem" }}>
        {aperte.length === 0 && <p className="muted">Nessuna pulizia in corso.</p>}
        {aperte.map(riga)}
      </div>

      {fatte.length > 0 && (
        <details className="card" style={{ marginBottom: "1.5rem" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Pulizie eseguite <span className="muted" style={{ fontWeight: 400 }}>({fatte.length})</span>
          </summary>
          <div style={{ marginTop: "0.6rem" }}>{fatte.slice(0, 40).map(riga)}</div>
        </details>
      )}

      {popup && (
        <PopupScheda titolo="Registra pulizia svolta" sottotitolo="Pulizia già fatta: nasce come eseguita" onChiudi={() => setPopup(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.target;
              const ok = await esegui(
                supabase.rpc("admin_registra_pulizia", {
                  p_alloggio: parseInt(f.alloggio.value, 10),
                  p_collab: parseInt(f.collab.value, 10),
                  p_data: f.data.value,
                  p_ore: parseFloat(String(f.ore.value).replace(",", ".")),
                  p_tipo: f.tipo.value,
                  p_note: f.note.value || null,
                  p_pagata: false,
                })
              );
              if (ok) setPopup(false);
            }}
          >
            <label>
              Alloggio
              <select name="alloggio" required defaultValue="">
                <option value="" disabled>Scegli…</option>
                {alloggi.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                    {a.famiglie?.nome ? " — " + a.famiglie.nome : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Collaboratrice
              <select name="collab" required defaultValue="">
                <option value="" disabled>Scegli…</option>
                {collab.filter((c) => !c.test).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Data
              <input type="date" name="data" required defaultValue={new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              Ore
              <input type="number" name="ore" step="0.5" min="0.5" required />
            </label>
            <label>
              Tipo
              <select name="tipo" defaultValue="periodica">
                <option value="periodica">Pulizia periodica</option>
                <option value="fine_soggiorno">Pulizia di fine soggiorno</option>
                <option value="preparazione">Preparazione dell'alloggio</option>
              </select>
            </label>
            <label>
              Note
              <textarea name="note" />
            </label>
            <button type="submit" className="btn" disabled={occupato}>
              Registra
            </button>
          </form>
        </PopupScheda>
      )}
    </>
  );
}
