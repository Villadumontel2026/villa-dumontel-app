"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { saldiGasolio } from "../../lib/contiGasolio";
import { calcolaCaldaia } from "../../lib/caldaia";
import { dmy } from "../../lib/i18n";

const fmt = (n) => Number(n).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ANNO = new Date().getFullYear();
const annoSpesa = (s) => s.anno_riferimento || parseInt(String(s.data || "").slice(0, 4), 10) || null;
const annoDi = (d) => parseInt(String(d || "").slice(0, 4), 10);
const somma = (a) => a.reduce((t, r) => t + (Number(r.importo) || 0), 0);
const giornoDopo = (s) => new Date(new Date(s + "T00:00:00Z").getTime() + 86400000).toISOString().slice(0, 10);

// Riga con importo: rosso = da incassare, verde = credito / in pari
function Riga({ nome, saldo, nota }) {
  const da = saldo > 0.004;
  const cr = saldo < -0.004;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.6rem", padding: "0.45rem 0", borderTop: "1px solid #eee9db" }}>
      <span>
        {nome}
        {nota && <span className="muted" style={{ fontSize: "0.85em" }}> · {nota}</span>}
      </span>
      <strong style={{ color: da ? "#b3261e" : "#2e7d32", whiteSpace: "nowrap" }}>
        {saldo === null ? "—" : da ? `Da incassare ${fmt(saldo)} €` : cr ? `Credito ${fmt(-saldo)} €` : "In pari"}
      </strong>
    </div>
  );
}

function Scheda({ titolo, href, vai, children }) {
  return (
    <div className="card" style={{ marginBottom: "1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", marginBottom: "0.3rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{titolo}</h2>
        <a href={href} className="btn btn-light" style={{ padding: "0.3rem 0.9rem" }}>{vai || "Apri"}</a>
      </div>
      {children}
    </div>
  );
}

export default function CostiPage() {
  const [stato, setStato] = useState("carico");
  const [dati, setDati] = useState(null);

  useEffect(() => {
    async function avvia() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return setStato("login");
      const { data: p } = await supabase.from("profili").select("ruolo").eq("id", session.user.id).single();
      if (!p || p.ruolo !== "admin") return setStato("vietato");

      const t = (nome, col, asc = true) => supabase.from(nome).select("*").order(col, { ascending: asc });
      const [fam, spese, vers, un, con, let_, tar, acq, ant, cd, imp, bol, quo, chi, aff] = await Promise.all([
        supabase.from("famiglie").select("id, nome, test").order("id"),
        supabase.from("spese_famiglia").select("*"),
        supabase.from("pagamenti_famiglie").select("*"),
        t("unita_consumo", "ordine"),
        t("contatori", "ordine"),
        supabase.from("letture").select("*").order("data", { ascending: true }).limit(5000),
        t("tariffe_gasolio", "valida_dal", false),
        t("acquisti_gasolio", "data", false),
        t("anticipi_gasolio", "data", false),
        supabase.from("consumi_gasolio").select("*"),
        supabase.from("impostazioni_gasolio").select("*"),
        t("bollette_caldaia", "dal"),
        t("quote_caldaia", "ordine"),
        t("chiusure_caldaia", "al", false),
        supabase.from("affitti").select("*"),
      ]);
      const famiglie = (fam.data || []).filter((f) => !f.test);
      const impo = Object.fromEntries((imp.data || []).map((x) => [x.chiave, x.valore]));

      // Spese: stesso conto del Riepilogo (riporto + spese dell'anno - versamenti)
      const spVers = famiglie.map((f) => {
        const sp = (spese.data || []).filter((x) => x.famiglia_id === f.id);
        const inc = (vers.data || []).filter((x) => x.famiglia_id === f.id);
        const riporto = somma(sp.filter((x) => annoSpesa(x) < ANNO)) - somma(inc.filter((x) => annoDi(x.data) < ANNO));
        const saldo = riporto + somma(sp.filter((x) => annoSpesa(x) === ANNO)) - somma(inc.filter((x) => annoDi(x.data) === ANNO));
        return { f, saldo, anno: somma(sp.filter((x) => annoSpesa(x) === ANNO)) };
      });

      // Gasolio
      const g = saldiGasolio({
        unita: un.data || [],
        contatori: con.data || [],
        letture: let_.data || [],
        tariffe: tar.data || [],
        acquisti: acq.data || [],
        anticipi: ant.data || [],
        consumiDef: cd.data || [],
        contiDal: impo.conti_dal || "",
        ponderazioneDal: impo.ponderazione_dal || "",
        offsetLitri: parseFloat(impo.offset_litri) || 0,
        famiglie,
      });
      // il saldo del gasolio e' negativo se la famiglia deve versare: sulla dashboard "da incassare" e' positivo
      const gas = famiglie.map((f) => ({ f, saldo: g.perFamiglia[f.id] === null ? null : -g.perFamiglia[f.id] }));
      const leFour = g.leFour === null ? null : -g.leFour;

      // Corrente caldaia: bollette dopo l'ultima chiusura
      const ultima = (chi.data || [])[0];
      const da = ultima ? giornoDopo(String(ultima.al).slice(0, 10)) : "";
      const nuove = (bol.data || []).filter((b) => String(b.dal).slice(0, 10) >= da);
      let cald = { ultima, nuove: nuove.length, totale: 0, quote: [] };
      if (nuove.length) {
        const al = String(nuove[nuove.length - 1].al).slice(0, 10);
        const r = calcolaCaldaia({
          bollette: bol.data || [],
          quote: quo.data || [],
          affitti: aff.data || [],
          dal: da,
          al,
          anno: impo.caldaia_riferimento || "2024",
          pompaAnno: impo.caldaia_pompa_anno || 200,
          ricarica: { modo: "presenze" },
        });
        cald = { ultima, nuove: nuove.length, dal: da, al, totale: r.totale, quote: r.quote };
      }
      setDati({ spVers, gas, leFour, cald });
      setStato("ok");
    }
    avvia();
  }, []);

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

  const { spVers, gas, leFour, cald } = dati;
  const totDaIncassare = (arr) => arr.filter((x) => x.saldo > 0.004).reduce((t, x) => t + x.saldo, 0);
  return (
    <main>
      <h1>Costi</h1>
      <p className="muted" style={{ marginTop: 0 }}>Situazione generale. Tocca "Apri" per entrare nel dettaglio.</p>

      <Scheda titolo={`Spese ${ANNO}`} href="/spese/admin" vai="Spese">
        {spVers.map((x) => (
          <Riga key={x.f.id} nome={x.f.nome} saldo={x.saldo} nota={`spese ${fmt(x.anno)} €`} />
        ))}
        <p className="muted" style={{ margin: "0.5rem 0 0", fontSize: "0.88em" }}>
          Da incassare in totale: {fmt(totDaIncassare(spVers))} € (con riporto e versamenti).
        </p>
        <p style={{ margin: "0.6rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <a href="/spese/admin/nuova" className="btn">Aggiungi una spesa</a>
          <a href="/spese/admin/versamento" className="btn btn-light">Registra un versamento</a>
        </p>
      </Scheda>

      <Scheda titolo="Gasolio" href="/gasolio" vai="Gasolio">
        {gas.map((x) => (
          <Riga key={x.f.id} nome={x.f.nome} saldo={x.saldo} />
        ))}
        {leFour !== null && <Riga nome="Le Four" saldo={leFour} />}
      </Scheda>

      <Scheda titolo="Corrente locale caldaia" href="/corrente-caldaia" vai="Conteggio">
        <p className="muted" style={{ margin: "0 0 0.4rem", fontSize: "0.9em" }}>
          Ultima chiusura: {cald.ultima ? dmy(cald.ultima.al) : "nessuna"}.
        </p>
        {cald.nuove === 0 ? (
          <p style={{ margin: 0 }}>Nessuna bolletta da addebitare.</p>
        ) : (
          <>
            <p style={{ margin: "0 0 0.3rem" }}>
              {cald.nuove} {cald.nuove === 1 ? "bolletta" : "bollette"} da addebitare ({dmy(cald.dal)} - {dmy(cald.al)}): <strong>{fmt(cald.totale)} €</strong>
            </p>
            {cald.quote.map((o) => (
              <div key={o.q.id} style={{ display: "flex", justifyContent: "space-between", padding: "0.3rem 0", borderTop: "1px solid #eee9db" }}>
                <span>{o.q.nome}</span>
                <strong>{fmt(o.totale)} €</strong>
              </div>
            ))}
            <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: "0.85em" }}>
              Stima con la ricarica divisa per notti di presenza: nel conteggio la scegli tu.
            </p>
          </>
        )}
      </Scheda>

      <Scheda titolo="Documenti" href="/documenti" vai="Documenti">
        <p className="muted" style={{ margin: 0 }}>Bollette, fatture e ricevute.</p>
      </Scheda>
    </main>
  );
}
