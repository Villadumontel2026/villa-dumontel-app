"use client";

import GrigliaTask from "../components/GrigliaTask";
import ZoneSelettore from "../components/ZoneSelettore";
import { useAutoAggiorna } from "../../lib/aggiorna";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import FormRichiesta from "../components/FormRichiesta";
import AllegatiPrenotazione from "../components/AllegatiPrenotazione";
import PropostaModifica from "../components/PropostaModifica";
import RiepilogoProposta, { righeProposta } from "../components/RiepilogoProposta";
import { salvaFoto } from "../../lib/foto";
import SelettoreNumero from "../components/SelettoreNumero";
import CalendarButton from "../components/CalendarButton";
import { useApp } from "../components/AppProvider";
import { dmy, fmtCreata } from "../../lib/i18n";
import PopupScheda, { RichiestaDettaglio } from "../components/PopupEvento";
import CancellaRichiesta from "../components/CancellaRichiesta";
import { FormTodo, ListaTodo } from "../components/TodoAlloggio";

// "annullata" non e' piu' tra i pulsanti: si cancella con il cestino (nota e avvisi)
const STATI = ["nuova", "in gestione", "confermata", "completata"];

// Prenotazione confermata con una modifica proposta all'ospite: badge "congelato" (solo contorno verde)
const inProposta = (r) => !!r.proposta_data && !r.proposta_concordata && r.stato === "confermata";

function classeBadge(stato) {
  return "badge badge-" + String(stato).replace(" ", "-");
}

export default function RichiestePage() {
  const { task } = useApp();
  const [caricamento, setCaricamento] = useState(true);
  const [erroreAccesso, setErroreAccesso] = useState(null);
  const [richieste, setRichieste] = useState([]);
  const [alloggi, setAlloggi] = useState([]);
  const [posti, setPosti] = useState([]);
  const [collaboratori, setCollaboratori] = useState([]);
  const [errore, setErrore] = useState(null);
  const [generiche, setGeneriche] = useState([]);
  const [editGen, setEditGen] = useState(null);
  const [famiglie, setFamiglie] = useState([]);
  const [popId, setPopId] = useState(null);
  const [schedaAperta, setSchedaAperta] = useState(false);
  const [todo, setTodo] = useState([]);
  const [nuovoAperto, setNuovoAperto] = useState(false);
  const [nuovoTipo, setNuovoTipo] = useState(null); // null = scelta | "richiesta" | "generica" | "todo"
  const [manutAperte, setManutAperte] = useState(0);

  async function caricaTodo() {
    const { data } = await supabase.from("todo_alloggio").select("*, todo_voci(*)").order("scadenza", { ascending: true, nullsFirst: false });
    setTodo(data || []);
  }

  async function caricaRichieste() {
    const { data } = await supabase
      .from("richieste")
      .select("*, alloggi(nome), famiglie(nome)")
      .order("data", { ascending: true });
    setRichieste(data || []);
  }

  async function caricaGeneriche() {
    const { data } = await supabase
      .from("richieste_generiche")
      .select("*, famiglie(nome)")
      .order("scadenza", { ascending: true, nullsFirst: false });
    setGeneriche(data || []);
  }

  useAutoAggiorna(() => { caricaRichieste(); caricaGeneriche(); caricaTodo(); });

  async function aggiungiGenerica(e) {
    e.preventDefault();
    setErrore(null);
    const f = e.target;
    const { error } = await supabase.from("richieste_generiche").insert({
      testo: f.testo.value,
      famiglia_id: f.famiglia_id.value || null,
      scadenza: f.scadenza.value || null,
    });
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    f.reset();
    await caricaGeneriche();
    return true;
  }

  async function segnaGenerica(id, fatta) {
    const { error } = await supabase
      .from("richieste_generiche")
      .update({ stato: fatta ? "fatta" : "da fare", completata_il: fatta ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaGeneriche();
  }

  async function salvaGenerica(e) {
    e.preventDefault();
    const f = e.target;
    const { error } = await supabase
      .from("richieste_generiche")
      .update({ testo: f.testo.value, famiglia_id: f.famiglia_id.value || null, scadenza: f.scadenza.value || null })
      .eq("id", editGen.id);
    if (error) {
      window.alert("Errore: " + error.message);
      return;
    }
    setEditGen(null);
    await caricaGeneriche();
  }

  async function prolungaGenerica(g, giorni) {
    const base = g.scadenza && g.scadenza > new Date().toISOString().slice(0, 10) ? new Date(g.scadenza) : new Date();
    base.setDate(base.getDate() + giorni);
    const nuova = base.getFullYear() + "-" + String(base.getMonth() + 1).padStart(2, "0") + "-" + String(base.getDate()).padStart(2, "0");
    const { error } = await supabase.from("richieste_generiche").update({ scadenza: nuova }).eq("id", g.id);
    if (error) {
      window.alert("Errore: " + error.message);
      return;
    }
    await caricaGeneriche();
  }

  async function eliminaGenerica(id) {
    if (!window.confirm("Eliminare questa richiesta generica?")) return;
    const { error } = await supabase.from("richieste_generiche").delete().eq("id", id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaGeneriche();
  }

  useEffect(() => {
    async function carica() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setErroreAccesso("Devi accedere per vedere questa pagina.");
        setCaricamento(false);
        return;
      }

      const { data: profilo } = await supabase
        .from("profili")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (!profilo || profilo.ruolo !== "admin") {
        setErroreAccesso("Questa pagina e' riservata all'amministratore.");
        setCaricamento(false);
        return;
      }

      const { data: alloggiData } = await supabase.from("alloggi").select("*");
      setAlloggi(alloggiData || []);
      const { data: postiData } = await supabase
        .from("posti")
        .select("id, nome, categoria, sotto_categoria, varianti")
        .in("categoria", ["ristorante", "attivita"])
        .order("id", { ascending: true });
      setPosti(postiData || []);

      const { data: collData } = await supabase.from("collaboratori").select("*");
      setCollaboratori(collData || []);
      await caricaRichieste();
      const { data: famData } = await supabase.from("famiglie").select("id, nome").order("id");
      setFamiglie(famData || []);
      await caricaGeneriche();
      await caricaTodo();
      const { count: cm } = await supabase
        .from("manutenzioni")
        .select("id", { count: "exact", head: true })
        .in("stato", ["segnalata", "in_valutazione", "info_richieste", "preventivo", "approvata", "in_corso"]);
      setManutAperte(cm || 0);
      try {
        const q = new URLSearchParams(window.location.search).get("id");
        if (q) {
          setPopId(q);
          setSchedaAperta(true);
        }
      } catch (e) {}
      setCaricamento(false);
    }

    carica();
  }, []);

  async function cambiaStato(id, stato) {
    const rr = richieste.find((x) => x.id === id);
    // pulizie: l'admin conferma come farebbe la collaboratrice (la pulizia compare nelle sue pulizie in programma)
    if (rr && rr.tipo === "pulizie" && stato === "confermata") {
      const { data, error } = await supabase.rpc("admin_pulizia_conferma", { p_richiesta: id, p_collab: null, p_ore: null });
      if (error || (data && data !== "ok")) {
        setErrore("Errore: " + (error ? error.message : data));
        return;
      }
      await caricaRichieste();
      return;
    }
    const { error } = await supabase.from("richieste").update({ stato }).eq("id", id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function confermaConNavetta(e, r) {
    e.preventDefault();
    const f = e.target;
    const v = (n) => (f[n].value ? f[n].value : null);
    const { error } = await supabase
      .from("richieste")
      .update({ navetta_partenza: v("navetta_partenza"), navetta_arrivo: v("navetta_arrivo"), stato: "confermata" })
      .eq("id", r.id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function assegnaCollaboratrice(id, collaboratore_id) {
    const { error } = await supabase
      .from("richieste")
      .update({ collaboratore_id: collaboratore_id || null, convalidata_il: null })
      .eq("id", id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function cambiaDurata(id, durata) {
    const { error } = await supabase
      .from("richieste")
      .update({ durata_ore: durata ? parseFloat(durata) : null })
      .eq("id", id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function salvaModifica(e, r) {
    e.preventDefault();
    setErrore(null);
    const f = e.target;
    const v = (n) => (f[n] && f[n].value !== "" ? f[n].value : null);
    let descrizione = v("descrizione");
    if (r.tipo === "pulizie") {
      const voci = Array.from(f.querySelectorAll('input[name="voci"]:checked')).map((c) => c.value);
      const altro = v("altro_task");
      descrizione = [...voci, ...(altro ? [altro] : [])].join(", ") || null;
    }
    const zoneNuove = r.tipo === "pulizie" && f.zone ? f.zone.value || null : undefined;
    const { error } = await supabase
      .from("richieste")
      .update({
        data: v("data"),
        ora: v("ora"),
        navetta_partenza: f.navetta_partenza ? v("navetta_partenza") : r.navetta_partenza,
        navetta_arrivo: f.navetta_arrivo ? v("navetta_arrivo") : r.navetta_arrivo,
        ...(r.tipo === "trasporto"
          ? { prezzo: v("prezzo") ? parseFloat(v("prezzo")) : null, costo_stato: v("prezzo") ? v("costo_stato") || "da_sostenere" : null }
          : {}),
        durata_ore: v("durata_ore") ? parseFloat(v("durata_ore")) : null,
        pax: v("pax") ? parseInt(v("pax"), 10) : null,
        sotto_tipo: v("sotto_tipo"),
        descrizione,
        ...(zoneNuove !== undefined ? { zone: zoneNuove } : {}),
        note: v("note"),
      })
      .eq("id", r.id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function inviaProposta(e, r) {
    e.preventDefault();
    setErrore(null);
    const f = e.target;
    if (!f.proposta_data.value) return;
    const { error } = await supabase
      .from("richieste")
      .update({
        proposta_data: f.proposta_data.value,
        proposta_ora: f.proposta_ora.value || null,
        proposta_note: f.proposta_note.value || null,
        proposta_il: new Date().toISOString(),
        proposta_esito: null,
        stato: "in gestione",
        cancellazione_richiesta: false,
      })
      .eq("id", r.id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function ritiraProposta(r) {
    const { error } = await supabase
      .from("richieste")
      .update({ proposta_data: null, proposta_ora: null, proposta_pax: null, proposta_note: null, proposta_il: null })
      .eq("id", r.id);
    if (error) {
      setErrore("Errore: " + error.message);
      return;
    }
    await caricaRichieste();
  }

  async function creaRichiesta(valori, foto = []) {
    setErrore(null);
    const alloggio = alloggi.find((a) => String(a.id) === String(valori.alloggio_id));
    const { data: nuova, error } = await supabase
      .from("richieste")
      .insert({
        ...valori,
        famiglia_id: alloggio?.famiglia_id || null,
        stato: valori.tipo === "trasporto" ? "confermata" : "nuova",
      })
      .select("id")
      .single();
    if (error) return "Errore: " + error.message;
    if (foto.length) {
      const e2 = await salvaFoto(foto, { famiglia_id: alloggio?.famiglia_id || null, richiesta_id: nuova.id });
      if (e2) return "Richiesta creata, ma una foto non è stata caricata: " + e2;
    }
    await caricaRichieste();
    return null;
  }

  if (caricamento) {
    return (
      <main>
        <p>Caricamento...</p>
      </main>
    );
  }

  if (erroreAccesso) {
    return (
      <main>
        <div className="card">
          <p>{erroreAccesso}</p>
          <p>
            <a href="/login" className="btn">Vai al login</a>
          </p>
        </div>
      </main>
    );
  }

  const CATEGORIE = [
    { tipo: "trasporto", titolo: "Trasporti" },
    { tipo: "ristorante", titolo: "Ristoranti" },
    { tipo: "attivita", titolo: "Attività" },
    { tipo: "pulizie", titolo: "Pulizie" },
  ];
  const ORDINE_STATO = { nuova: 0, "in gestione": 1, confermata: 2 };
  const CHIUSE = ["completata", "annullata"];
  const t_tipo = { trasporto: "Trasporto", ristorante: "Ristorante", attivita: "Attività", pulizie: "Pulizie" };
  const cancellate = richieste
    .filter((r) => r.stato === "annullata")
    .sort((x, y) => String(y.cancellazione_il || y.creato_il || "").localeCompare(String(x.cancellazione_il || x.creato_il || "")));
  const perData = (x, y) => String(y.creato_il || "").localeCompare(String(x.creato_il || "")); // piu' recenti prima

  const categorie = CATEGORIE.map((c) => {
    const tutte = richieste.filter((r) => r.tipo === c.tipo);
    const aperte = tutte
      .filter((r) => !CHIUSE.includes(r.stato))
      .sort(perData);
    const chiuse = tutte.filter((r) => r.stato === "completata").sort(perData);
    const nuove = tutte.filter((r) => r.stato === "nuova").length;
    return { ...c, aperte, chiuse, nuove };
  });

  function schedaCompleta(r) {
    return (
      <div key={r.id} className="richiesta-item" style={{ borderBottom: "none" }}>
        <span className={inProposta(r) ? "badge badge-confermata-attesa" : classeBadge(r.stato)} title={inProposta(r) ? "Modifica proposta: attendo la risposta dell'ospite" : undefined}>{r.stato}</span>{" "}
        <strong>{r.alloggi?.nome}</strong> &mdash; {r.famiglie?.nome}
        <p className="descrizione">
          {r.data ? dmy(r.data) : "data da definire"} {r.ora ? String(r.ora).slice(0, 5) : ""} &mdash;{" "}
          {r.sotto_tipo ? `${r.sotto_tipo} — ` : ""}
          {r.descrizione}
          {r.pax ? ` (${r.pax} pers.)` : ""}
          {r.nome_prenotazione ? ` — a nome di ${r.nome_prenotazione}` : ""}
          {r.tipo === "trasporto" && r.orario_tipo ? ` — ${r.orario_tipo === "arrivo" ? "arrivo" : "partenza"}` : ""}
          {r.tipo === "trasporto" && r.prezzo ? ` — ${r.prezzo} € (${r.costo_stato === "sostenuto" ? "sostenuto" + (r.spesa_id ? ", in spese" : "") : "da sostenere"})` : ""}
          {r.tipo === "pulizie" && !r.sotto_tipo ? " — tipo da indicare" : ""}
          {r.note ? ` (${r.note})` : ""}
        </p>
        {r.creato_il && <span className="creata">{fmtCreata("it", r.creato_il)}</span>}
        {r.tipo === "trasporto" && r.tipologia_trasporto === "aeroporto" && (
          <p className="descrizione" style={{ margin: "0.3rem 0" }}>
            {r.orario_tipo === "arrivo" ? "Arrivo del volo" : "Partenza del volo"}: <strong>{r.ora ? String(r.ora).slice(0, 5) : "non indicata"}</strong>
            {r.navetta_partenza ? ` — navetta: partenza ${String(r.navetta_partenza).slice(0, 5)}` : ""}
            {r.navetta_arrivo ? `, arrivo ${String(r.navetta_arrivo).slice(0, 5)}` : ""}
          </p>
        )}
        {r.tipo === "trasporto" && r.tipologia_trasporto === "aeroporto" && !CHIUSE.includes(r.stato) && r.stato !== "confermata" && (
          <form
            onSubmit={(e) => confermaConNavetta(e, r)}
            style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", margin: "0.4rem 0", background: "#eef7ef", padding: "0.5rem 0.7rem", borderRadius: 8 }}
          >
            <label style={{ margin: 0, fontWeight: 400 }}>
              Navetta: partenza{" "}
              <input type="time" name="navetta_partenza" required style={{ width: "auto", marginBottom: 0 }} />
            </label>
            <label style={{ margin: 0, fontWeight: 400 }}>
              arrivo{" "}
              <input type="time" name="navetta_arrivo" style={{ width: "auto", marginBottom: 0 }} />
            </label>
            <button type="submit" className="btn">
              Conferma con questi orari
            </button>
          </form>
        )}
        {r.tipo === "pulizie" && (
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "center", margin: "0.5rem 0" }}>
            <label style={{ margin: 0, fontWeight: 400 }}>
              Collaboratrice{" "}
              <select
                value={r.collaboratore_id || ""}
                onChange={(e) => assegnaCollaboratrice(r.id, e.target.value)}
                style={{ width: "auto", marginBottom: 0 }}
              >
                <option value="">— da assegnare —</option>
                {collaboratori.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ margin: 0, fontWeight: 400 }}>
              Durata (ore){" "}
              <input
                type="number"
                min="0.5"
                max="12"
                step="0.5"
                defaultValue={r.durata_ore || ""}
                onBlur={(e) => {
                  if (String(e.target.value) !== String(r.durata_ore || "")) cambiaDurata(r.id, e.target.value);
                }}
                style={{ width: "5rem", marginBottom: 0 }}
              />
            </label>
            {r.convalidata_il && (
              <strong>
                Fatta in {r.durata_ore} ore
                {r.durata_prevista_ore && Number(r.durata_prevista_ore) !== Number(r.durata_ore)
                  ? ` (previste ${r.durata_prevista_ore})`
                  : ""}
                {r.stato !== "completata" && (
                  <>
                    {" "}
                    &mdash; <a href="/pulizie/admin">vai a validare</a>
                  </>
                )}
              </strong>
            )}
            <span
              className={
                "badge " + (r.accettata_il ? "badge-confermata" : "badge-nuova")
              }
            >
              {!r.collaboratore_id
                ? "da assegnare"
                : r.stato === "completata"
                ? "pulizia conclusa"
                : r.convalidata_il
                ? "pulizia fatta: da validare"
                : r.accettata_il
                ? "accettata dalla collaboratrice"
                : "in attesa di accettazione"}
            </span>
          </div>
        )}
        {r.tipo !== "pulizie" && <AllegatiPrenotazione r={r} admin />}
        {r.annullo_proposto && (
          <div style={{ background: "#fde9d8", padding: "0.4rem 0.6rem", borderRadius: 8, margin: "0.4rem 0", borderLeft: "4px solid #d9863f" }}>
            <strong>Richiesta di annullamento inviata, attendo la risposta dell&apos;ospite</strong>
            {r.annullo_nota && <p className="descrizione" style={{ margin: "0.2rem 0" }}>{r.annullo_nota}</p>}
          </div>
        )}
        {r.proposta_data && (
          <div style={{ background: "#fff6e0", padding: "0.4rem 0.6rem", borderRadius: 8, margin: "0.4rem 0", borderLeft: "4px solid #e0b24a" }}>
            <strong>{r.proposta_concordata ? "Modifica già concordata, attendo il ok dell'ospite" : "Proposta di modifica in attesa di risposta"}</strong>
            <RiepilogoProposta
              righe={righeProposta(
                r.proposta_concordata ? { ...r, data: r.prec_data, ora: r.prec_ora, pax: r.prec_pax } : r,
                { data: r.proposta_data, ora: r.proposta_ora, pax: r.proposta_pax || (r.proposta_concordata ? r.pax : null) }
              )}
            />
            {r.proposta_note && <p className="descrizione" style={{ margin: "0.2rem 0" }}>{r.proposta_note}</p>}
            {!r.proposta_concordata && (
              <button type="button" onClick={() => ritiraProposta(r)}>
                Ritira
              </button>
            )}
          </div>
        )}
        {!r.proposta_data && r.proposta_esito && (
          <p
            className="descrizione"
            style={{
              margin: "0.4rem 0",
              padding: "0.4rem 0.6rem",
              borderRadius: 8,
              borderLeft: "4px solid " + (r.proposta_esito === "accettata" ? "#5b9a64" : "#b07070"),
              background: r.proposta_esito === "accettata" ? "#eef7ef" : "#f4ecec",
            }}
          >
            Proposta di modifica <strong>{r.proposta_esito}</strong> dall&apos;ospite
            {r.proposta_risposta_note ? <> &mdash; &laquo;{r.proposta_risposta_note}&raquo;</> : null}
          </p>
        )}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.5rem 0" }}>
          <PropostaModifica r={r} onFatto={caricaRichieste} />
        </div>
        <details style={{ margin: "0.5rem 0" }}>
          <summary style={{ cursor: "pointer" }}>Modifica</summary>
          <form onSubmit={(e) => salvaModifica(e, r)} style={{ marginTop: "0.5rem" }}>
            <label>
              Data
              <input type="date" name="data" defaultValue={r.data || ""} />
            </label>
            <label>
              Ora
              <input type="time" name="ora" defaultValue={r.ora ? String(r.ora).slice(0, 5) : ""} />
            </label>
            {r.tipo === "trasporto" && (
              <>
                <label>
                  Navetta: ora di partenza
                  <input type="time" name="navetta_partenza" defaultValue={r.navetta_partenza ? String(r.navetta_partenza).slice(0, 5) : ""} />
                </label>
                <label>
                  Navetta: ora di arrivo
                  <input type="time" name="navetta_arrivo" defaultValue={r.navetta_arrivo ? String(r.navetta_arrivo).slice(0, 5) : ""} />
                </label>
                <label>
                  Prezzo (euro)
                  <input type="number" name="prezzo" min="0" step="0.01" inputMode="decimal" defaultValue={r.prezzo || ""} />
                </label>
                <label>
                  Costo
                  <select name="costo_stato" defaultValue={r.costo_stato || "da_sostenere"}>
                    <option value="da_sostenere">Da sostenere</option>
                    <option value="sostenuto">Sostenuto da me (va nelle spese a prenotazione confermata)</option>
                  </select>
                </label>
              </>
            )}
            {r.tipo === "pulizie" && (
              <label>
                Durata (ore)
                <SelettoreNumero name="durata_ore" min={0.5} max={12} passo={0.5} defaultValue={r.durata_ore || ""} suffisso=" h" />
              </label>
            )}
            <label>
              Persone
              <SelettoreNumero name="pax" min={1} max={20} defaultValue={r.pax || ""} />
            </label>
            <label>
              Dettaglio (tipo)
              <input type="text" name="sotto_tipo" defaultValue={r.sotto_tipo || ""} />
            </label>
            {r.tipo === "pulizie" ? (
              <>
                <ZoneSelettore famigliaId={r.famiglia_id} iniziale={r.zone} />
                <label>Cosa fare</label>
                <GrigliaTask task={task} iniziali={String(r.descrizione || "").split(", ")} />
                <label>
                  Altre cose da fare (testo libero)
                  <input
                    type="text"
                    name="altro_task"
                    defaultValue={String(r.descrizione || "")
                      .split(", ")
                      .filter((x) => x && !task.some((tk) => tk.nome_it === x))
                      .join(", ")}
                  />
                </label>
              </>
            ) : (
              <label>
                Posto / dettagli
                <input type="text" name="descrizione" defaultValue={r.descrizione || ""} />
              </label>
            )}
            <label>
              Note
              <textarea name="note" defaultValue={r.note || ""}></textarea>
            </label>
            <button type="submit" className="btn">
              Salva modifiche
            </button>
          </form>
        </details>
        <div className="stato-actions">
          {(r.stato === "confermata" || (r.tipo === "pulizie" && !CHIUSE.includes(r.stato))) && (
            <CalendarButton richiesta={r} />
          )}{" "}
          {STATI.filter((s) => s !== r.stato).map((s) => (
            <button key={s} onClick={() => cambiaStato(r.id, s)}>
              {"→ " + s}
            </button>
          ))}{" "}
          <CancellaRichiesta r={r} ruolo="admin" onFatto={caricaRichieste} />
        </div>
      </div>
    );
  }

  function riga(r) {
    return (
      <div key={r.id} className="richiesta-item">
        <span className={inProposta(r) ? "badge badge-confermata-attesa" : classeBadge(r.stato)} title={inProposta(r) ? "Modifica proposta: attendo la risposta dell'ospite" : undefined}>{r.stato}</span> <strong>{r.alloggi?.nome}</strong> &mdash; {r.famiglie?.nome}
        <p className="descrizione" style={{ margin: "0.15rem 0" }}>
          {r.data ? dmy(r.data) : "data da definire"} {r.ora ? String(r.ora).slice(0, 5) : ""} &mdash; {r.sotto_tipo ? `${r.sotto_tipo} — ` : ""}
          {r.descrizione}
          {r.pax ? ` (${r.pax} pers.)` : ""}
          {r.tipo === "pulizie" && !r.collaboratore_id ? " — da assegnare" : ""}
        </p>
        {r.note && (
          <p className="descrizione muted" style={{ margin: "0.1rem 0", whiteSpace: "pre-line" }}>
            Note: {r.note}
          </p>
        )}
        <button
          type="button"
          className="btn btn-light"
          style={{ padding: "0.25rem 0.8rem", marginTop: "0.25rem" }}
          onClick={() => {
            setPopId(r.id);
            setSchedaAperta(false);
          }}
        >
          Apri
        </button>
      </div>
    );
  }

  return (
    <main>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Prenotazioni</h1>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setNuovoTipo(null);
            setNuovoAperto(true);
          }}
        >
          + Nuova prenotazione
        </button>
      </div>

      {nuovoAperto && (
        <PopupScheda
          titolo="Nuova prenotazione"
          sottotitolo={
            nuovoTipo === "richiesta" ? "Richiesta" : nuovoTipo === "generica" ? "Richiesta generica" : nuovoTipo === "todo" ? "To Do" : "Cosa vuoi aggiungere?"
          }
          onChiudi={() => setNuovoAperto(false)}
          larga
        >
          {nuovoTipo === null && (
            <div style={{ display: "grid", gap: "0.7rem" }}>
              {[
                ["richiesta", "Richiesta", "Trasporto, ristorante, attività, pulizie o manutenzione per un cliente"],
                ["generica", "Richiesta generica", "Un promemoria per te, con scadenza e famiglia facoltative"],
                ["todo", "To Do", "Cose da controllare o fare in un appartamento, con scadenza; visibile solo a te (e alla collaboratrice, se la scegli)"],
              ].map(([k, titolo, desc]) => (
                <button key={k} type="button" className="card" style={{ textAlign: "left", cursor: "pointer", font: "inherit" }} onClick={() => setNuovoTipo(k)}>
                  <strong>{titolo}</strong>
                  <br />
                  <span className="muted">{desc}</span>
                </button>
              ))}
            </div>
          )}
          {nuovoTipo === "richiesta" && (
            <FormRichiesta
              alloggi={alloggi}
              posti={posti}
              collaboratori={collaboratori}
              tipoIniziale="trasporto"
              onSubmit={async (valori, foto) => {
                const err = await creaRichiesta(valori, foto);
                if (!err) setNuovoAperto(false);
                return err;
              }}
              etichettaBottone="Aggiungi richiesta"
            />
          )}
          {nuovoTipo === "generica" && (
            <form
              onSubmit={async (e) => {
                const ok = await aggiungiGenerica(e);
                if (ok) setNuovoAperto(false);
              }}
            >
              <label>
                Cosa devo ricordare
                <input type="text" name="testo" placeholder="es. Aggiungere un freezer" required />
              </label>
              <label>
                Famiglia (facoltativa)
                <select name="famiglia_id" defaultValue="">
                  <option value="">— generale —</option>
                  {famiglie.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Entro il (facoltativo)
                <input type="date" name="scadenza" />
              </label>
              <button type="submit" className="btn">
                Aggiungi richiesta generica
              </button>
            </form>
          )}
          {nuovoTipo === "todo" && (
            <FormTodo
              alloggi={alloggi}
              collaboratori={collaboratori}
              onFatto={async () => {
                await caricaTodo();
                setNuovoAperto(false);
              }}
            />
          )}
          {nuovoTipo !== null && (
            <p style={{ marginTop: "1rem" }}>
              <button type="button" className="btn btn-light" onClick={() => setNuovoTipo(null)}>
                &larr; Cambia tipo
              </button>
            </p>
          )}
        </PopupScheda>
      )}

      {errore && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <p style={{ color: "#a32d2d" }}>{errore}</p>
        </div>
      )}

      {(() => {
        const oggiStr = new Date().toISOString().slice(0, 10);
        const aperte = generiche.filter((g) => g.stato !== "fatta");
        const fatte = generiche.filter((g) => g.stato === "fatta");
        const colore = (g) => {
          if (!g.scadenza) return "transparent";
          const giorni = Math.round((new Date(g.scadenza) - new Date(oggiStr)) / 86400000);
          if (giorni < 0) return "#fde2e2";
          if (giorni <= 14) return "#fff6e0";
          return "transparent";
        };
        const rigaG = (g) => (
          <div key={g.id} className="richiesta-item" style={{ background: g.stato === "fatta" ? "transparent" : colore(g), borderRadius: 8, padding: "0.5rem" }}>
            <strong>{g.testo}</strong>
            <p className="descrizione" style={{ margin: "0.15rem 0" }}>
              {g.famiglie?.nome ? g.famiglie.nome : "Generale"}
              {g.scadenza ? ` — entro il ${g.scadenza}` : ""}{g.scadenza && g.ora_avviso ? ` alle ${String(g.ora_avviso).slice(0, 5)}` : ""}
            </p>
            <div className="stato-actions">
              {g.stato === "fatta" ? (
                <button type="button" onClick={() => segnaGenerica(g.id, false)}>
                  Riapri
                </button>
              ) : (
                <button type="button" onClick={() => segnaGenerica(g.id, true)}>
                  Fatta
                </button>
              )}{" "}
              <button type="button" onClick={() => setEditGen(g)}>
                Modifica
              </button>{" "}
              {g.stato !== "fatta" && (
                <>
                  <button type="button" onClick={() => prolungaGenerica(g, 7)}>
                    +7 giorni
                  </button>{" "}
                  <button type="button" onClick={() => prolungaGenerica(g, 30)}>
                    +1 mese
                  </button>{" "}
                </>
              )}
              <button type="button" onClick={() => eliminaGenerica(g.id)}>
                Elimina
              </button>
            </div>
          </div>
        );
        return (
          <details open={aperte.length > 0} className="card" style={{ marginBottom: "1rem" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1em" }}>
              Richieste generiche{" "}
              <span className="muted" style={{ fontWeight: 400 }}>
                ({aperte.length} da fare)
              </span>
            </summary>
            <div style={{ marginTop: "0.75rem" }}>
              {aperte.length === 0 && <p className="muted">Nessuna richiesta generica aperta.</p>}
              {aperte.map(rigaG)}
              {fatte.length > 0 && (
                <details style={{ marginTop: "1rem" }}>
                  <summary className="muted" style={{ cursor: "pointer" }}>
                    Fatte ({fatte.length})
                  </summary>
                  <div style={{ marginTop: "0.5rem" }}>{fatte.map(rigaG)}</div>
                </details>
              )}
            </div>
          </details>
        );
      })()}

      {categorie.map((c) => (
        <details
          key={c.tipo}
          open={c.aperte.length > 0}
          className="card"
          style={{ marginBottom: "1rem" }}
        >
          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1em" }}>
            {c.titolo}{" "}
            <span className="muted" style={{ fontWeight: 400 }}>
              ({c.aperte.length} aperte
              {c.nuove > 0 ? `, ${c.nuove} nuove` : ""})
            </span>
          </summary>

          <div style={{ marginTop: "0.75rem" }}>
            {c.aperte.length === 0 && <p className="muted">Nessuna richiesta aperta.</p>}
            {c.aperte.map(riga)}

            {c.chiuse.length > 0 && (
              <details style={{ marginTop: "1rem" }}>
                <summary className="muted" style={{ cursor: "pointer" }}>
                  Completate ({c.chiuse.length})
                </summary>
                <div style={{ marginTop: "0.5rem" }}>{c.chiuse.map(riga)}</div>
              </details>
            )}
          </div>
        </details>
      ))}
      <details className="card" style={{ marginBottom: "1rem" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1em" }}>
          Manutenzioni{" "}
          <span className="muted" style={{ fontWeight: 400 }}>
            ({manutAperte} aperte)
          </span>
        </summary>
        <p style={{ marginTop: "0.75rem" }}>
          <a href="/manutenzioni" className="btn btn-light">
            Apri le manutenzioni
          </a>
        </p>
      </details>

      <details open={todo.some((x) => !(x.todo_voci || []).every((p) => p.fatto) || !(x.todo_voci || []).length)} className="card" style={{ marginBottom: "1rem" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1em" }}>
          To Do degli appartamenti{" "}
          <span className="muted" style={{ fontWeight: 400 }}>
            ({todo.filter((x) => !(x.todo_voci || []).length || (x.todo_voci || []).some((p) => !p.fatto)).length} da completare)
          </span>
        </summary>
        <div style={{ marginTop: "0.75rem" }}>
          <ListaTodo todo={todo} alloggi={alloggi} collaboratori={collaboratori} onCambiato={caricaTodo} />
        </div>
      </details>

      {cancellate.length > 0 && (
        <details className="card" style={{ marginBottom: "2rem" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "1.1em" }}>
            Cancellate{" "}
            <span className="muted" style={{ fontWeight: 400 }}>
              ({cancellate.length})
            </span>
          </summary>
          <div style={{ marginTop: "0.75rem" }}>
            {cancellate.map((r) => (
              <div key={r.id} className="richiesta-item" style={{ opacity: 0.8 }}>
                <strong>{t_tipo[r.tipo] || r.tipo}</strong> &mdash; {r.alloggi?.nome} &middot; {r.famiglie?.nome}
                <p className="descrizione" style={{ margin: "0.15rem 0" }}>
                  {r.data ? dmy(r.data) : "data da definire"} {r.ora ? String(r.ora).slice(0, 5) : ""}
                  {r.cancellazione_da
                    ? ` — cancellata da ${{ admin: "te", ospite: "il cliente", collaboratore: "la collaboratrice" }[r.cancellazione_da]}`
                    : " — cancellata"}
                  {r.cancellazione_il ? ` il ${dmy(String(r.cancellazione_il).slice(0, 10))}` : ""}
                  {r.cancellazione_nota ? ` — ${r.cancellazione_nota}` : ""}
                </p>
                <button
                  type="button"
                  className="btn btn-light"
                  style={{ padding: "0.2rem 0.8rem" }}
                  onClick={() => {
                    setPopId(r.id);
                    setSchedaAperta(false);
                  }}
                >
                  Apri
                </button>
              </div>
            ))}
          </div>
        </details>
      )}

      {popId && (() => {
        const r = richieste.find((x) => String(x.id) === String(popId));
        if (!r) return null;
        return (
          <PopupScheda
            titolo={r.tipo === "pulizie" ? "Pulizie" : r.tipo === "trasporto" ? "Trasporto" : r.tipo === "ristorante" ? "Ristorante" : "Attività"}
            sottotitolo={`${r.data ? dmy(r.data) : "data da definire"}${r.ora ? " · " + String(r.ora).slice(0, 5) : ""}`}
            onChiudi={() => setPopId(null)}
            azioneModifica={schedaAperta ? null : { onClick: () => setSchedaAperta(true) }}
            larga={schedaAperta}
          >
            {schedaAperta ? (
              schedaCompleta(r)
            ) : (
              <RichiestaDettaglio
                r={r}
                admin
                azioni={!CHIUSE.includes(r.stato) ? <CancellaRichiesta r={r} ruolo="admin" onFatto={caricaRichieste} /> : null}
              />
            )}
          </PopupScheda>
        );
      })()}
    </main>
  );
}
