"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { calcolaCaldaia, giorni, arr } from "../../lib/caldaia";
import { dmy } from "../../lib/i18n";
import { Matita, Cestino } from "../components/IconeAzione";
import GraficoConsumi from "./GraficoConsumi";

const fmt = (n, d = 2) =>
  n === null || n === undefined || Number.isNaN(n)
    ? "—"
    : Number(n).toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d });
const giornoDopo = (s) => new Date(new Date(s + "T00:00:00Z").getTime() + 86400000).toISOString().slice(0, 10);
const mmYY = (s) => `${s.slice(5, 7)}/${s.slice(2, 4)}`;
const SCHEDE = [
  ["calcolo", "Conteggio"],
  ["grafico", "Grafico"],
  ["bollette", "Bollette"],
  ["impostazioni", "Impostazioni"],
];

export default function CorrenteCaldaiaPage() {
  const [stato, setStato] = useState("carico");
  const [scheda, setScheda] = useState("calcolo");
  const [msg, setMsg] = useState(null);
  const [bollette, setBollette] = useState([]);
  const [quote, setQuote] = useState([]);
  const [chiusure, setChiusure] = useState([]);
  const [affitti, setAffitti] = useState([]);
  const [pompaAnno, setPompaAnno] = useState("200");
  const [anno, setAnno] = useState("2024");
  const [dal, setDal] = useState("");
  const [al, setAl] = useState("");
  const [modo, setModo] = useState("quota");
  const [quotaId, setQuotaId] = useState("");
  const [mod, setMod] = useState(null); // bolletta in modifica (o {} nuova)
  const [occupato, setOccupato] = useState(false);

  async function carica(inizio = false) {
    const [b, q, c, a, imp] = await Promise.all([
      supabase.from("bollette_caldaia").select("*").order("dal", { ascending: true }),
      supabase.from("quote_caldaia").select("*").order("ordine", { ascending: true }),
      supabase.from("chiusure_caldaia").select("*").order("al", { ascending: false }),
      supabase.from("affitti").select("*"),
      supabase.from("impostazioni_gasolio").select("*"),
    ]);
    setBollette(b.data || []);
    setQuote(q.data || []);
    setChiusure(c.data || []);
    setAffitti(a.data || []);
    const impo = Object.fromEntries((imp.data || []).map((x) => [x.chiave, x.valore]));
    if (impo.caldaia_pompa_anno) setPompaAnno(impo.caldaia_pompa_anno);
    if (impo.caldaia_riferimento) setAnno(impo.caldaia_riferimento);
    if (inizio) {
      const ultima = (c.data || [])[0];
      const da = ultima ? giornoDopo(String(ultima.al).slice(0, 10)) : "";
      setDal(da);
      const dopo = (b.data || []).filter((x) => String(x.dal).slice(0, 10) >= da);
      setAl(dopo.length ? String(dopo[dopo.length - 1].al).slice(0, 10) : "");
      const kj = (q.data || []).find((x) => x.nome === "K&J");
      if (kj) setQuotaId(String(kj.id));
    }
  }

  useEffect(() => {
    async function avvia() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return setStato("login");
      const { data: p } = await supabase.from("profili").select("ruolo").eq("id", session.user.id).single();
      if (!p || p.ruolo !== "admin") return setStato("vietato");
      await carica(true);
      setStato("ok");
    }
    avvia();
  }, []);

  const risultato = useMemo(() => {
    if (!dal || !al || dal > al || !quote.length) return null;
    return calcolaCaldaia({
      bollette,
      quote,
      affitti,
      dal,
      al,
      anno,
      pompaAnno,
      ricarica: modo === "quota" ? { modo: "quota", quotaId: Number(quotaId) } : { modo: "presenze" },
    });
  }, [bollette, quote, affitti, dal, al, anno, pompaAnno, modo, quotaId]);

  async function salvaBolletta(e) {
    e.preventDefault();
    const f = e.target;
    const riga = {
      dal: f.dal.value,
      al: f.al.value,
      importo: parseFloat(f.importo.value),
      kwh: f.kwh.value ? parseFloat(f.kwh.value) : null,
      note: f.note.value || null,
    };
    const { error } = mod && mod.id ? await supabase.from("bollette_caldaia").update(riga).eq("id", mod.id) : await supabase.from("bollette_caldaia").insert(riga);
    if (error) return setMsg("Errore: " + error.message);
    setMod(null);
    setMsg(null);
    await carica();
  }

  async function eliminaBolletta(b) {
    if (!window.confirm("Eliminare la bolletta " + dmy(b.dal) + " - " + dmy(b.al) + "?")) return;
    const { error } = await supabase.from("bollette_caldaia").delete().eq("id", b.id);
    if (error) return setMsg("Errore: " + error.message);
    await carica();
  }

  async function salvaImpostazioni(e) {
    e.preventDefault();
    const f = e.target;
    const righe = [
      { chiave: "caldaia_pompa_anno", valore: f.pompa.value },
      { chiave: "caldaia_riferimento", valore: f.anno.value },
    ];
    const { error } = await supabase.from("impostazioni_gasolio").upsert(righe, { onConflict: "chiave" });
    if (error) return setMsg("Errore: " + error.message);
    setMsg("Impostazioni salvate.");
    await carica();
  }

  async function registra() {
    if (!risultato) return;
    const conFamiglia = risultato.quote.filter((o) => o.q.famiglia_id);
    const testo = conFamiglia.map((o) => `${o.q.nome}: ${fmt(o.totale)} €`).join("\n");
    if (!window.confirm("Registrare sulle spese?\n\n" + testo + "\n\nLe quote senza famiglia (Le Four, Casa Désayeux) restano solo nel conteggio.")) return;
    setOccupato(true);
    const oggetto = `Boiler room electricity (${mmYY(dal)} - ${mmYY(al)})`;
    const oggi = new Date().toISOString().slice(0, 10);
    const note = `Bollette ${dmy(dal)} - ${dmy(al)}: totale ${fmt(risultato.totale)} €; base per quota ${fmt(risultato.quote[0].base)} €`;
    for (const o of conFamiglia) {
      const { error } = await supabase.from("spese_famiglia").insert({
        famiglia_id: o.q.famiglia_id,
        oggetto,
        data: oggi,
        importo: o.totale,
        note: note + (o.ricarica ? `; ricarica auto ${fmt(o.ricarica)} €` : ""),
        anno_riferimento: parseInt(al.slice(0, 4), 10),
        voce: "caldaia",
        periodo: `${mmYY(dal)} - ${mmYY(al)}`,
      });
      if (error) {
        setOccupato(false);
        return setMsg("Errore sulla spesa di " + o.q.nome + ": " + error.message);
      }
    }
    const { error: e2 } = await supabase.from("chiusure_caldaia").insert({
      dal,
      al,
      registrato_il: new Date().toISOString(),
      note: oggetto,
      dettaglio: { totale: risultato.totale, pompa: risultato.pompa, sovra: risultato.sovra, quote: risultato.quote.map((o) => ({ nome: o.q.nome, totale: o.totale })) },
    });
    setOccupato(false);
    if (e2) return setMsg("Spese registrate, ma la chiusura no: " + e2.message);
    setMsg("Spese registrate. Il periodo è chiuso.");
    await carica(true);
  }

  async function riapri(c) {
    if (!window.confirm("Togliere questa chiusura dall'elenco? Le spese già registrate vanno eliminate da Spese.")) return;
    const { error } = await supabase.from("chiusure_caldaia").delete().eq("id", c.id);
    if (error) return setMsg("Errore: " + error.message);
    await carica(true);
  }

  if (stato === "carico") return <main><p>Caricamento...</p></main>;
  if (stato !== "ok")
    return (
      <main>
        <div className="card">
          <p>{stato === "login" ? "Devi accedere." : "Pagina riservata all'amministratore."}</p>
          <p><a href="/login" className="btn">Vai al login</a></p>
        </div>
      </main>
    );

  const giaChiuso = chiusure.some((c) => String(c.dal).slice(0, 10) <= al && String(c.al).slice(0, 10) >= dal && c.dettaglio);

  return (
    <main>
      <p style={{ margin: "0 0 0.6rem" }}>
        <a href="/costi" className="btn btn-light">&larr; Costi</a>
      </p>
      <h1>Corrente locale caldaia</h1>
      <p style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
        {SCHEDE.map(([k, n]) => (
          <button key={k} type="button" className={scheda === k ? "btn" : "btn btn-light"} onClick={() => setScheda(k)}>
            {n}
          </button>
        ))}
      </p>
      {msg && <p style={{ background: "#fff6e0", padding: "0.5rem 0.8rem", borderRadius: 8 }}>{msg}</p>}

      {scheda === "calcolo" && (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>
            Ultima chiusura: {chiusure[0] ? dmy(chiusure[0].al) : "nessuna"}. Il confronto è con le bollette del {anno}: la differenza è il sovraccosto della ricarica.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
            <label>
              Dal
              <input type="date" value={dal} onChange={(e) => setDal(e.target.value)} />
            </label>
            <label>
              Al
              <input type="date" value={al} onChange={(e) => setAl(e.target.value)} />
            </label>
          </div>
          <label>
            Ricarica auto
            <select value={modo === "quota" ? "q" + quotaId : "presenze"} onChange={(e) => {
              if (e.target.value === "presenze") setModo("presenze");
              else {
                setModo("quota");
                setQuotaId(e.target.value.slice(1));
              }
            }}>
              <option value="presenze">Divisa in base alle notti di presenza</option>
              {quote.map((q) => (
                <option key={q.id} value={"q" + q.id}>Tutta a {q.nome}</option>
              ))}
            </select>
          </label>

          {!risultato || risultato.righe.length === 0 ? (
            <p>Nessuna bolletta nel periodo scelto.</p>
          ) : (
            <>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92em" }}>
                  <thead>
                    <tr style={{ textAlign: "left" }}>
                      <th>Periodo</th><th style={{ textAlign: "right" }}>Bolletta</th><th style={{ textAlign: "right" }}>{anno}</th><th style={{ textAlign: "right" }}>Ricarica</th><th style={{ textAlign: "right" }}>kWh</th><th style={{ textAlign: "right" }}>kWh {anno}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {risultato.righe.map((r) => (
                      <tr key={r.b.id} style={{ borderTop: "1px solid #e6e1d4" }}>
                        <td>{dmy(r.b.dal)} - {dmy(r.b.al)}</td>
                        <td style={{ textAlign: "right" }}>{fmt(r.importo)}</td>
                        <td style={{ textAlign: "right" }}>{fmt(r.rifEuro)}</td>
                        <td style={{ textAlign: "right" }}><strong>{fmt(r.extraEuro)}</strong></td>
                        <td style={{ textAlign: "right" }}>{fmt(r.kwh, 0)}</td>
                        <td style={{ textAlign: "right" }}>{fmt(r.rifKwh, 0)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "2px solid #c9c2ad", fontWeight: 600 }}>
                      <td>Totale ({risultato.gg} giorni)</td>
                      <td style={{ textAlign: "right" }}>{fmt(risultato.totale)}</td>
                      <td></td>
                      <td style={{ textAlign: "right" }}>{fmt(risultato.sovra)}</td>
                      <td></td><td></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <h2 style={{ fontSize: "1.1rem", marginTop: "1.2rem" }}>Ripartizione</h2>
              <p className="muted" style={{ margin: "0 0 0.5rem" }}>
                Totale {fmt(risultato.totale)} − ricarica {fmt(risultato.sovra - risultato.nonAssegnata)} − pompa di calore {fmt(risultato.pompa)} = {fmt(risultato.base)} da dividere per {quote.length}.
                {risultato.nonAssegnata > 0 && ` Ricarica senza ospiti presenti (${fmt(risultato.nonAssegnata)}) divisa tra tutti.`}
              </p>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ textAlign: "left" }}>
                      <th>Quota</th><th style={{ textAlign: "right" }}>Base</th><th style={{ textAlign: "right" }}>Pompa</th><th style={{ textAlign: "right" }}>Ricarica</th><th style={{ textAlign: "right" }}>Totale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {risultato.quote.map((o) => (
                      <tr key={o.q.id} style={{ borderTop: "1px solid #e6e1d4" }}>
                        <td>{o.q.nome}{!o.q.famiglia_id && <span className="muted"> (non in Spese)</span>}</td>
                        <td style={{ textAlign: "right" }}>{fmt(o.base)}</td>
                        <td style={{ textAlign: "right" }}>{o.pompa ? fmt(o.pompa) : "—"}</td>
                        <td style={{ textAlign: "right" }}>{o.ricarica ? fmt(o.ricarica) : "—"}</td>
                        <td style={{ textAlign: "right" }}><strong>{fmt(o.totale)}</strong></td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "2px solid #c9c2ad", fontWeight: 600 }}>
                      <td>Totale</td><td></td><td></td><td></td>
                      <td style={{ textAlign: "right" }}>{fmt(arr(risultato.quote.reduce((s, o) => s + o.totale, 0)))}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p style={{ marginTop: "1rem" }}>
                <button type="button" className="btn" disabled={occupato || giaChiuso} onClick={registra}>
                  Registra sulle spese
                </button>
                {giaChiuso && <span className="muted"> Periodo già registrato.</span>}
              </p>
            </>
          )}

          {chiusure.length > 0 && (
            <>
              <h2 style={{ fontSize: "1.1rem", marginTop: "1.2rem" }}>Periodi chiusi</h2>
              {chiusure.map((c) => (
                <p key={c.id} className="descrizione" style={{ margin: "0.2rem 0" }}>
                  {dmy(c.dal)} - {dmy(c.al)}{c.note ? " · " + c.note : ""}{" "}
                  <button type="button" className="btn btn-light" style={{ padding: "0.1rem 0.5rem" }} onClick={() => riapri(c)}>Togli</button>
                </p>
              ))}
            </>
          )}
        </div>
      )}

      {scheda === "grafico" && <GraficoConsumi bollette={bollette} riferimento={anno} />}

      {scheda === "bollette" && (
        <div className="card">
          <p style={{ marginTop: 0 }}>
            <button type="button" className="btn" onClick={() => setMod({})}>Aggiungi bolletta</button>{" "}
            <span className="muted">I PDF si caricano in Documenti (cartella Spese comuni).</span>
          </p>
          {mod && (
            <form key={mod.id || "nuova"} onSubmit={salvaBolletta} style={{ background: "#faf7ef", borderRadius: 8, padding: "0.7rem", marginBottom: "0.8rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                <label>Dal<input type="date" name="dal" defaultValue={mod.dal ? String(mod.dal).slice(0, 10) : ""} required /></label>
                <label>Al<input type="date" name="al" defaultValue={mod.al ? String(mod.al).slice(0, 10) : ""} required /></label>
                <label>Importo (€)<input type="number" step="0.01" name="importo" defaultValue={mod.importo ?? ""} required /></label>
                <label>kWh fatturati<input type="number" step="1" name="kwh" defaultValue={mod.kwh ?? ""} /></label>
              </div>
              <label>Note<input type="text" name="note" defaultValue={mod.note || ""} /></label>
              <button type="submit" className="btn">Salva</button>{" "}
              <button type="button" className="btn btn-light" onClick={() => setMod(null)}>Annulla</button>
            </form>
          )}
          {[...bollette].reverse().map((b) => (
            <p key={b.id} className="descrizione" style={{ margin: "0.3rem 0", display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: 1, minWidth: "12rem" }}>
                {dmy(b.dal)} - {dmy(b.al)} · <strong>{fmt(b.importo)} €</strong>
                {b.kwh != null && ` · ${fmt(b.kwh, 0)} kWh`}
                {b.note ? ` · ${b.note}` : ""}
              </span>
              <Matita onClick={() => setMod(b)} titolo="Modifica" />
              <Cestino onClick={() => eliminaBolletta(b)} titolo="Elimina" />
            </p>
          ))}
        </div>
      )}

      {scheda === "impostazioni" && (
        <div className="card">
          <form onSubmit={salvaImpostazioni}>
            <label>
              Anno di riferimento (senza ricarica)
              <input type="number" name="anno" defaultValue={anno} min="2023" max="2100" required />
            </label>
            <label>
              Quota pompa di calore (€ all&apos;anno, a Casa Désayeux)
              <input type="number" step="1" name="pompa" defaultValue={pompaAnno} required />
            </label>
            <button type="submit" className="btn">Salva</button>
          </form>
          <h2 style={{ fontSize: "1.1rem", marginTop: "1.2rem" }}>Quote</h2>
          {quote.map((q) => (
            <p key={q.id} className="descrizione" style={{ margin: "0.2rem 0" }}>
              {q.nome}{q.pompa ? " · paga anche la pompa di calore" : ""}{q.famiglia_id ? "" : " · non ha una famiglia in Spese"}
            </p>
          ))}
        </div>
      )}
    </main>
  );
}
