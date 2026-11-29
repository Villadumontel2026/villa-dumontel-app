"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { dmy } from "../../lib/i18n";
import PopupScheda from "./PopupEvento";

const euro = (n) => (n || n === 0 ? Number(n).toFixed(2) + " €" : "");

// Fase di una pulizia: da_confermare -> confermata -> da_validare -> eseguita -> pagata
function fase(r, t) {
  if (t && t.pagato_il) return "pagata";
  if (t && t.stato === "approvato") return "eseguita";
  if (t && t.stato === "da approvare") return "da_validare";
  if (r.accettata_il || r.stato === "confermata") return "confermata";
  return "da_confermare";
}

const PASSI = [
  ["confermata", "Confermata"],
  ["eseguita", "Eseguita"],
  ["pagata", "Pagata"],
];
const ORDINE = { da_confermare: 0, confermata: 1, da_validare: 1.5, eseguita: 2, pagata: 3 };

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

  async function carica() {
    const { data: r } = await supabase
      .from("richieste")
      .select("*, alloggi(nome), collaboratori(nome)")
      .eq("tipo", "pulizie")
      .not("stato", "in", "(annullata,rifiutata)")
      .order("data", { ascending: false })
      .limit(300);
    setRighe(r || []);
    const { data: t } = await supabase.from("turni_pulizia").select("*").not("richiesta_id", "is", null).neq("stato", "rifiutato");
    setTurni(t || []);
  }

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
  const pagata = (t, v) => esegui(supabase.rpc("admin_turno_pagato", { p_turno: t.id, p_pagato: v }));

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
    .filter((r) => !(r.stato === "completata" && !tDi(r))) // vecchie pulizie senza turno
    .map((r) => ({ r, t: tDi(r), f: fase(r, tDi(r)) }));
  const aperte = elenco
    .filter((x) => x.f !== "pagata")
    .sort((a, b) => String(a.r.data || "9999").localeCompare(String(b.r.data || "9999")));
  const pagate = elenco.filter((x) => x.f === "pagata");

  const riga = ({ r, t, f }) => (
    <div key={r.id} className="richiesta-item">
      <strong>
        {r.data ? dmy(r.data) : "Data da definire"}
        {r.ora ? " · " + String(r.ora).slice(0, 5) : ""}
      </strong>{" "}
      &mdash; {r.alloggi?.nome}
      <span className="muted">
        {" "}
        · {r.sotto_tipo === "fine_soggiorno" ? "fine soggiorno" : r.sotto_tipo === "periodica" ? "periodica" : "tipo da indicare"}
        {r.collaboratori?.nome ? " · " + r.collaboratori.nome : ""}
        {t ? " · " + t.ore + " h · " + euro(t.importo_dovuto) : r.durata_ore ? " · " + r.durata_ore + " h previste" : ""}
      </span>
      <Passi f={f} />
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
        {f === "da_confermare" && (
          <>
            {!r.collaboratore_id && (
              <select
                id={"col" + r.id}
                defaultValue=""
                style={{ width: "auto", marginBottom: 0 }}
                aria-label="Collaboratrice"
              >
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
        {f === "confermata" && (
          <button type="button" className="btn" disabled={occupato || !r.collaboratore_id} onClick={() => segnaEseguita(r, t)}>
            Segna eseguita
          </button>
        )}
        {f === "confermata" && !r.collaboratore_id && <span className="muted">assegna una collaboratrice dalla richiesta</span>}
        {f === "da_validare" && (
          <button type="button" className="btn" disabled={occupato} onClick={() => eseguita(r, t.ore)}>
            Valida ore ({t.ore} h)
          </button>
        )}
        {f === "eseguita" && (
          <button type="button" className="btn" disabled={occupato} onClick={() => pagata(t, true)}>
            Segna pagata ({euro(t.importo_dovuto)})
          </button>
        )}
        {f === "pagata" && (
          <button type="button" className="btn btn-light" disabled={occupato} onClick={() => window.confirm("Annullare il pagamento di questa pulizia?") && pagata(t, false)}>
            Annulla pagamento
          </button>
        )}
      </div>
    </div>
  );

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

      {pagate.length > 0 && (
        <details className="card" style={{ marginBottom: "1.5rem" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Pulizie pagate <span className="muted" style={{ fontWeight: 400 }}>({pagate.length})</span>
          </summary>
          <div style={{ marginTop: "0.6rem" }}>{pagate.slice(0, 40).map(riga)}</div>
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
                  p_pagata: f.pagata.checked,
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
              </select>
            </label>
            <label>
              Note
              <textarea name="note" />
            </label>
            <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontWeight: 400 }}>
              <input type="checkbox" name="pagata" style={{ width: "auto", marginBottom: 0 }} />
              Già pagata alla collaboratrice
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
