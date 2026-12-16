"use client";

import { useAutoAggiorna } from "../../lib/aggiorna";
import { eAperta, etichettaTipoPulizia } from "../../lib/pulizie";
import ListaSfumata from "../components/ListaSfumata";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "../components/AppProvider";
import { fmtData, fmtCreata } from "../../lib/i18n";
import CalendarioVista from "../components/CalendarioVista";
import AvvisiBox from "../components/AvvisiBox";
import { espandiEventi, coloreEvento } from "../../lib/eventi";
import AppartamentiBox from "../components/AppartamentiBox";
import PopupScheda, { RichiestaDettaglio } from "../components/PopupEvento";
import { ListaTodo } from "../components/TodoAlloggio";

const COLORI = ["#2f4739", "#2b6a9e", "#a2562c", "#7a4b94"];
const iso = (d) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

// Blocco con titolo e numero, usato in "Da tenere d'occhio" (fuori dal componente per non perdere lo stato delle liste)
function Sezione({ titolo, n, primo = false, children }) {
  return (
  <div style={{ borderTop: primo ? "none" : "1px solid rgba(0,0,0,0.12)", marginTop: primo ? "0.3rem" : "1rem", paddingTop: primo ? 0 : "0.7rem" }}>
    <h3 style={{ margin: "0 0 0.4rem", fontSize: "1.05em" }}>
      {titolo} <span className="badge badge-nuova">{n}</span>
    </h3>
    {children}
  </div>
);
}

export default function AdminHome() {
  const { t, lang } = useApp();
  const [caricamento, setCaricamento] = useState(true);
  const [erroreAccesso, setErroreAccesso] = useState(null);
  const [famiglie, setFamiglie] = useState([]);
  const [richieste, setRichieste] = useState([]);
  const [generiche, setGeneriche] = useState([]);
  const [filtro, setFiltro] = useState("tutte");
  const [eventiCal, setEventiCal] = useState([]);
  const [pop, setPop] = useState(null);
  const [accessiInAttesa, setAccessiInAttesa] = useState(0);
  const [calAperto, setCalAperto] = useState(false);
  const [todo, setTodo] = useState([]);
  const [alloggiTutti, setAlloggiTutti] = useState([]);
  const [collabTutti, setCollabTutti] = useState([]);

  async function caricaTodo() {
    const { data } = await supabase.from("todo_alloggio").select("*, todo_voci(*)").order("scadenza", { ascending: true, nullsFirst: false });
    setTodo(data || []);
  }

  // Schermi larghi (PC, tablet in orizzontale): pagina piu' ampia, calendario a fianco e aperto
  useEffect(() => {
    document.body.classList.add("vd-largo");
    if (window.matchMedia && window.matchMedia("(min-width: 1000px) and (orientation: landscape)").matches) {
      setCalAperto(true);
    }
    return () => document.body.classList.remove("vd-largo");
  }, []);

  async function ricarica() {
    const { data: ric } = await supabase
      .from("richieste")
      .select("*, alloggi(nome), famiglie(nome)")
      .neq("stato", "annullata")
      .order("data", { ascending: true });
    setRichieste(ric || []);
    const { data: evs } = await supabase.from("eventi").select("*").order("data_inizio", { ascending: true }).limit(1000);
    setEventiCal(evs || []);
  }

  useAutoAggiorna(() => { ricarica(); caricaTodo(); });

  useEffect(() => {
    async function carica() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setErroreAccesso("login");
        setCaricamento(false);
        return;
      }
      const { data: profilo } = await supabase
        .from("profili")
        .select("*")
        .eq("id", session.user.id)
        .single();
      if (!profilo || profilo.ruolo !== "admin") {
        setErroreAccesso("admin");
        setCaricamento(false);
        return;
      }
      const { data: fam } = await supabase.from("famiglie").select("id, nome, test").order("id");
      setFamiglie(fam || []);
      const { data: ric } = await supabase
        .from("richieste")
        .select("*, alloggi(nome), famiglie(nome)")
        .neq("stato", "annullata")
        .order("data", { ascending: true });
      setRichieste(ric || []);
      const { data: evs } = await supabase.from("eventi").select("*").order("data_inizio", { ascending: true }).limit(1000);
      setEventiCal(evs || []);
      const { data: gen } = await supabase
        .from("richieste_generiche")
        .select("*, famiglie(nome)")
        .eq("stato", "da fare")
        .order("scadenza", { ascending: true, nullsFirst: false });
      setGeneriche(gen || []);
      const { count } = await supabase.from("richieste_accesso").select("id", { count: "exact", head: true }).eq("stato", "in attesa");
      const { count: cp } = await supabase.from("richieste_password").select("id", { count: "exact", head: true }).eq("stato", "in attesa");
      setAccessiInAttesa((count || 0) + (cp || 0));
      await caricaTodo();
      const { data: al } = await supabase.from("alloggi").select("*");
      setAlloggiTutti(al || []);
      const { data: co } = await supabase.from("collaboratori").select("*");
      setCollabTutti(co || []);
      setCaricamento(false);
    }
    carica();
  }, []);

  const colore = (famigliaId) => {
    const i = famiglie.findIndex((f) => f.id === famigliaId);
    return COLORI[(i < 0 ? 0 : i) % COLORI.length];
  };

  const visibili = richieste.filter(
    (r) => r.data && (filtro === "tutte" || String(r.famiglia_id) === filtro)
  );

  const oggi = iso(new Date());
  const prossimi = visibili
    .filter((r) => r.data >= oggi && r.stato === "confermata")
    .sort(
      (a, b) =>
        String(a.data).localeCompare(String(b.data)) ||
        String(a.ora || "").localeCompare(String(b.ora || ""))
    )
    ;
  const arrivi = eventiCal
    .filter(
      (e) =>
        (e.tipo_evento === "arrivo" || e.tipo_evento === "partenza") &&
        e.data_inizio >= oggi &&
        (filtro === "tutte" || String(e.per_famiglia_id) === filtro)
    )
    .map((e) => ({ _arrivo: true, id: "arr" + e.id, partenza: e.tipo_evento === "partenza", data: e.data_inizio, ora: e.ora_inizio, ev: e }));
  const prossimiTutti = [...prossimi, ...arrivi]
    .sort(
      (a, b) =>
        String(a.data).localeCompare(String(b.data)) ||
        String(a.ora || "").localeCompare(String(b.ora || ""))
    )
    .slice(0, 40);

  if (caricamento) {
    return (
      <main>
        <p>{t("c.caricamento")}</p>
      </main>
    );
  }

  if (erroreAccesso) {
    return (
      <main>
        <div className="card">
          <p>
            {erroreAccesso === "login"
              ? t("c.loginRichiesto")
              : "Questa pagina e' riservata all'amministratore."}
          </p>
          <p>
            <a href="/login" className="btn">
              {t("c.vaiLogin")}
            </a>
          </p>
        </div>
      </main>
    );
  }

  const nuove = richieste.filter((r) => r.stato === "nuova");
  const pulizieDaAssegnare = richieste.filter(
    (r) => r.tipo === "pulizie" && !r.collaboratore_id && ["nuova", "in gestione", "confermata"].includes(r.stato)
  );
  const proposte = richieste.filter((r) => r.proposta_data);
  const nuoveAltre = nuove.filter((r) => r.tipo !== "pulizie");
  const pulizieAperte = Array.from(
    new Map([...nuove.filter((r) => r.tipo === "pulizie"), ...pulizieDaAssegnare].map((r) => [r.id, r])).values()
  ).sort((a, b) => String(a.data || "9999").localeCompare(String(b.data || "9999")));
  const inAttesa = (r) => r.stato === "nuova" || r.stato === "in gestione";

  const dettaglio = (r) =>
    r._arrivo ? (
      <div key={r.id} className="richiesta-item">
        <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 999, background: colore(r.ev.per_famiglia_id), marginRight: 6 }} />
        <strong>
          {fmtData(lang, r.data, false)} {r.ora ? String(r.ora).slice(0, 5) : ""}
        </strong>{" "}
        &mdash; {r.partenza ? "Fine soggiorno" : "Arrivo"}
        <p className="descrizione" style={{ margin: "0.15rem 0 0" }}>
          {r.ev.titolo || (r.partenza ? "Fine soggiorno" : "Arrivo")}
          {r.ev.note ? ` — ${r.ev.note}` : ""}
        </p>
      </div>
    ) : (
    <div key={r.id} className="richiesta-item">
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: 999,
          background: colore(r.famiglia_id),
          marginRight: 6,
        }}
      />
      <strong>
        {r.data ? fmtData(lang, r.data, false) : "Data da definire"} {r.ora ? String(r.ora).slice(0, 5) : ""}
      </strong>{" "}
      &mdash; {t("tipo." + r.tipo)}{r.tipo === "pulizie" && eAperta(r.sotto_tipo) ? " · " + etichettaTipoPulizia(r.sotto_tipo) : ""}
      <p className="descrizione" style={{ margin: "0.15rem 0 0" }}>
        {r.famiglie?.nome} · {r.alloggi?.nome}
        {r.descrizione ? ` — ${r.descrizione}` : ""}
        {r.tipo === "pulizie" && !r.collaboratore_id ? " (senza collaboratrice)" : ""}
        {inAttesa(r) ? " (da confermare)" : ""}
        {r.proposta_data ? " (modifica proposta)" : ""}
      </p>
      <p style={{ margin: "0.35rem 0 0", display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-light" style={{ padding: "0.25rem 0.8rem" }} onClick={() => setPop(r)}>
          Apri
        </button>
        {r.tipo === "pulizie" && !r.collaboratore_id && (
          <a className="btn btn-light" style={{ padding: "0.25rem 0.8rem" }} href={"/richieste?id=" + r.id}>
            Assegna
          </a>
        )}
        {r.creato_il && <span className="creata">{fmtCreata("it", r.creato_il)}</span>}
      </p>
    </div>
    );

  const nulla = nuove.length === 0 && pulizieDaAssegnare.length === 0 && proposte.length === 0 && generiche.length === 0 && accessiInAttesa === 0;

  return (
    <main>
      <h1>Home</h1>

      <AvvisiBox tipo="admin" />

      {pop && (
        <PopupScheda
          titolo={t("tipo." + pop.tipo)}
          sottotitolo={(pop.data ? fmtData(lang, pop.data) : "Data da definire") + (pop.ora ? " · " + String(pop.ora).slice(0, 5) : "")}
          onChiudi={() => setPop(null)}
          azioneModifica={{ href: "/richieste?id=" + pop.id }}
        >
          <RichiestaDettaglio r={pop} admin />
        </PopupScheda>
      )}

      <div className="vd-due-col">
      <div className="vd-col-sx">
      {/* Da tenere d'occhio */}
      <div className="card" style={{ marginBottom: "1rem", background: nulla ? "#eef7ef" : "#fff6e0" }}>
        <h2 style={{ marginTop: 0 }}>Da tenere d'occhio</h2>
        {nulla && <p className="muted" style={{ margin: 0 }}>Tutto a posto: nessuna richiesta in sospeso.</p>}

        {nuoveAltre.length > 0 && (
          <Sezione titolo="Richieste da confermare" n={nuoveAltre.length} primo>
            {["ristorante", "attivita", "trasporto"]
              .concat(Array.from(new Set(nuoveAltre.map((r) => r.tipo))).filter((x) => !["ristorante", "attivita", "trasporto"].includes(x)))
              .map((tp) => {
                const lista = nuoveAltre.filter((r) => r.tipo === tp);
                if (!lista.length) return null;
                return (
                  <div key={tp} style={{ margin: "0.6rem 0" }}>
                    <p style={{ margin: "0 0 0.2rem", fontWeight: 600 }}>
                      {t("tipo." + tp)} <span className="badge badge-nuova">{lista.length}</span>
                    </p>
                    <ListaSfumata elementi={lista} render={dettaglio} quanti={3} />
                  </div>
                );
              })}
          </Sezione>
        )}

        {pulizieAperte.length > 0 && (
          <Sezione titolo="Pulizie" n={pulizieAperte.length} primo={nuoveAltre.length === 0}>
            <ListaSfumata elementi={pulizieAperte} render={dettaglio} quanti={3} />
          </Sezione>
        )}

        {(accessiInAttesa > 0 || proposte.length > 0) && (
          <Sezione titolo="Altro da gestire" n={accessiInAttesa + proposte.length}>
            {accessiInAttesa > 0 && (
              <p style={{ margin: "0.3rem 0" }}>
                <strong>{accessiInAttesa}</strong> {accessiInAttesa === 1 ? "richiesta di accesso o password" : "richieste di accesso o password"}{" "}
                <a href="/admin/accessi" className="btn btn-light" style={{ padding: "0.2rem 0.8rem" }}>Apri</a>
              </p>
            )}
            {proposte.length > 0 && (
              <p style={{ margin: "0.3rem 0" }}>
                <strong>{proposte.length}</strong> proposte di modifica in attesa di risposta
              </p>
            )}
          </Sezione>
        )}

        {generiche.length > 0 && (
          <Sezione titolo="Promemoria" n={generiche.length}>
            {generiche.slice(0, 5).map((g) => {
              const giorni = g.scadenza ? Math.round((new Date(g.scadenza) - new Date(oggi)) / 86400000) : null;
              return (
                <div
                  key={g.id}
                  style={{
                    background: giorni !== null && giorni < 0 ? "#fde2e2" : giorni !== null && giorni <= 14 ? "#ffffff" : "transparent",
                    borderRadius: 8,
                    padding: "0.3rem 0.5rem",
                  }}
                >
                  <strong>{g.testo}</strong>
                  <span className="muted" style={{ fontSize: "0.85em" }}>
                    {" · "}
                    {g.famiglie?.nome || "Generale"}
                    {g.scadenza ? ` — entro il ${fmtData(lang, g.scadenza, false)}` : ""}
                  </span>
                </div>
              );
            })}
          </Sezione>
        )}

        <p style={{ margin: "0.7rem 0 0", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <a href="/richieste" className="btn">
            Apri le richieste
          </a>
        </p>
      </div>

      {todo.some((x) => !(x.todo_voci || []).length || (x.todo_voci || []).some((p) => !p.fatto)) && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginTop: 0 }}>To Do degli appartamenti</h2>
          <ListaTodo
            todo={todo.filter((x) => !(x.todo_voci || []).length || (x.todo_voci || []).some((p) => !p.fatto))}
            alloggi={alloggiTutti}
            collaboratori={collabTutti}
            onCambiato={caricaTodo}
          />
          <p style={{ margin: "0.7rem 0 0" }}>
            <a href="/richieste" className="btn btn-light">
              Tutti i To Do
            </a>
          </p>
        </div>
      )}

      <AppartamentiBox famiglie={famiglie.filter((x) => !x.test)} eventi={eventiCal} />

      {/* Prossimi appuntamenti */}
      <h2>Prossimi appuntamenti</h2>
      <div className="card" style={{ marginBottom: "1rem" }}>
        {prossimiTutti.length === 0 && <p className="muted">Nessun appuntamento in programma.</p>}
        <ListaSfumata elementi={prossimiTutti} render={dettaglio} quanti={3} />
      </div>

      </div>
      <div className="vd-col-dx">
      {/* Calendario completo (chiuso su telefono e tablet in verticale, aperto a fianco su schermi larghi) */}
      <details className="card" style={{ marginBottom: "2rem" }} open={calAperto} onToggle={(e) => setCalAperto(e.currentTarget.open)}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Calendario completo</summary>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.8rem 0" }}>
          <button
            type="button"
            className={filtro === "tutte" ? "btn" : "btn btn-light"}
            onClick={() => setFiltro("tutte")}
            style={{ padding: "0.4rem 0.9rem" }}
          >
            Tutte
          </button>
          {famiglie.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(String(f.id))}
              style={{
                padding: "0.4rem 0.9rem",
                borderRadius: 8,
                cursor: "pointer",
                border: "1px solid " + colore(f.id),
                background: filtro === String(f.id) ? colore(f.id) : "transparent",
                color: filtro === String(f.id) ? "white" : colore(f.id),
                fontSize: "0.9rem",
              }}
            >
              {f.nome}
            </button>
          ))}
          <a
            href="/calendario/evento"
            title="Aggiungi un evento"
            aria-label="Aggiungi un evento"
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              background: "#2f4739",
              color: "white",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
              marginLeft: "auto",
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </a>
        </div>
        <CalendarioVista
          eventi={[
            ...visibili,
            ...espandiEventi(
              eventiCal.filter(
                (e) => filtro === "tutte" || e.per_tipo === "villa" || String(e.per_famiglia_id) === filtro
              ),
              lang
            ),
          ]}
          colore={(r) => (r.tipo === "evento" ? coloreEvento(r) : colore(r.famiglia_id))}
          amministratore
          onCambiato={ricarica}
        />
      </details>
      </div>
      </div>
    </main>
  );
}
