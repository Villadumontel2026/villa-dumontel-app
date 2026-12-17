"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";
import { salvaAllegati, urlAllegato, eliminaAllegato } from "../../lib/allegati";

// Biglietti, QR code e altri file di una prenotazione.
// L'admin li carica e sceglie se l'ospite li vede; l'ospite li apre dal telefono.
export default function AllegatiPrenotazione({ r, admin = false }) {
  const { lang } = useApp();
  const en = lang === "en";
  const [lista, setLista] = useState([]);
  const [errore, setErrore] = useState(null);
  const [occupato, setOccupato] = useState(false);
  const [visibile, setVisibile] = useState(true);
  const input = useRef(null);

  async function carica() {
    const { data } = await supabase
      .from("richieste_allegati")
      .select("id, nome, percorso, mime, visibile_ospite")
      .eq("richiesta_id", r.id)
      .order("creato_il", { ascending: true });
    const out = [];
    for (const a of data || []) out.push({ ...a, url: await urlAllegato(a.percorso) });
    setLista(out);
  }

  useEffect(() => {
    carica();
  }, [r.id]);

  async function aggiungi(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setOccupato(true);
    setErrore(null);
    const err = await salvaAllegati(files, { richiesta_id: r.id, famiglia_id: r.famiglia_id, visibile_ospite: visibile });
    setOccupato(false);
    if (err) setErrore(err);
    await carica();
  }

  async function togli(a) {
    if (!window.confirm(en ? "Remove this file?" : "Eliminare questo file?")) return;
    const err = await eliminaAllegato(a);
    if (err) setErrore(err);
    await carica();
  }

  async function cambiaVisibilita(a) {
    const { error } = await supabase.from("richieste_allegati").update({ visibile_ospite: !a.visibile_ospite }).eq("id", a.id);
    if (error) setErrore(error.message);
    await carica();
  }

  if (!admin && lista.length === 0) return null;
  const immagine = (a) => (a.mime || "").startsWith("image/");
  return (
    <div style={{ margin: "0.8rem 0", background: "#faf7ef", borderRadius: 8, padding: "0.6rem 0.8rem" }}>
      <strong style={{ fontSize: "0.88em" }}>{en ? "Tickets and files" : "Biglietti e file"}</strong>
      {lista.map((a) => (
        <div key={a.id} style={{ display: "flex", gap: "0.6rem", alignItems: "center", margin: "0.4rem 0", flexWrap: "wrap" }}>
          {immagine(a) && a.url && (
            <a href={a.url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6, display: "block" }} />
            </a>
          )}
          <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer">
                {a.nome}
              </a>
            ) : (
              a.nome
            )}
            {admin && !a.visibile_ospite && <span className="muted"> ({en ? "hidden from guest" : "nascosto all'ospite"})</span>}
          </span>
          {admin && (
            <span style={{ display: "flex", gap: "0.4rem" }}>
              <button type="button" className="btn btn-light" style={{ padding: "0.15rem 0.6rem" }} onClick={() => cambiaVisibilita(a)}>
                {a.visibile_ospite ? "Nascondi" : "Mostra"}
              </button>
              <button type="button" className="btn btn-light" style={{ padding: "0.15rem 0.6rem" }} onClick={() => togli(a)}>
                Elimina
              </button>
            </span>
          )}
        </div>
      ))}
      {admin && (
        <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-light" disabled={occupato} onClick={() => input.current && input.current.click()}>
            Allega file
          </button>
          <label style={{ display: "flex", gap: "0.4rem", alignItems: "center", margin: 0, fontWeight: "normal" }}>
            <input type="checkbox" checked={visibile} onChange={(e) => setVisibile(e.target.checked)} style={{ width: "auto", margin: 0 }} />
            Visibile all&apos;ospite
          </label>
          {occupato && <span className="muted">Caricamento…</span>}
          <input ref={input} type="file" accept="image/*,application/pdf" multiple onChange={aggiungi} style={{ display: "none" }} />
        </div>
      )}
      {errore && <p style={{ color: "#a32d2d", margin: "0.4rem 0 0" }}>{errore}</p>}
    </div>
  );
}
