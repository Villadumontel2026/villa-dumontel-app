"use client";

import GrigliaTask from "./GrigliaTask";
import { nomeGruppo } from "./GruppoTitolo";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "./AppProvider";
import SelettoreNumero from "./SelettoreNumero";
import ChipZone from "./ChipZone";
import { campo } from "../../lib/lingua";
import FotoInput from "./FotoInput";
import PopupScheda from "./PopupEvento";
import FormManutenzione from "./FormManutenzione";

const CHECKLIST_PULIZIE = [
  "Cambio lenzuola",
  "Cambio asciugamani",
  "Pulizia bagni",
  "Pulizia cucina",
  "Pulizia terrazzo/balcone",
  "Riordino generale",
];

// Tappe del servizio aeroporto: navetta Aosta - Malpensa, con bus Courmayeur - Aosta
const TAPPE = ["Courmayeur", "Aosta", "Malpensa T1", "Malpensa T2"];
const e_malpensa = (x) => String(x || "").startsWith("Malpensa");

const ALTRO = "__altro__";

// Fasce orarie dei pasti (minuti dalla mezzanotte)
const PRANZO = [11 * 60, 15 * 60];
const CENA = [18 * 60, 24 * 60];

function minuti(ora) {
  if (!ora) return null;
  const [h, m] = String(ora).split(":");
  return parseInt(h, 10) * 60 + parseInt(m || "0", 10);
}

function raggruppa(posti) {
  const g = {};
  posti.forEach((p) => {
    const k = p.sotto_categoria || "Altro";
    if (!g[k]) g[k] = [];
    g[k].push(p);
  });
  return g;
}

// Props:
//  alloggi, posti [{id, nome, categoria, sotto_categoria}]
//  tipoIniziale, nomeIniziale (per i pulsanti "Prenota" delle pagine Info)
//  collaboratori: se presente e' il form dell'admin (puo' indicare il tipo di pulizia)
//  onSubmit(valori) -> Promise che ritorna un messaggio di errore oppure null
//  etichettaBottone
export default function FormRichiesta({
  alloggi,
  posti = [],
  collaboratori = null,
  tipoIniziale = "ristorante",
  soloTipo = false,
  conManutenzione = true,
  preferiti = [],
  nomeIniziale = "",
  onSubmit,
  etichettaBottone = "Invia richiesta",
}) {
  const { t, task, lang } = useApp();
  const [tipo, setTipo] = useState(tipoIniziale);
  const postiTipo = (tp) => posti.filter((p) => p.categoria === tp);

  const trovaIniziale = (tp) => {
    if (!nomeIniziale || tp !== tipoIniziale) return "";
    const p = postiTipo(tp).find((x) => x.nome === nomeIniziale);
    if (p) return String(p.id);
    return nomeIniziale ? ALTRO : "";
  };

  const [posto, setPosto] = useState(trovaIniziale(tipoIniziale));
  const [variante, setVariante] = useState("");
  const [chiediVariante, setChiediVariante] = useState(false);
  const [tipologia, setTipologia] = useState("aeroporto");
  const [aeroDa, setAeroDa] = useState("Aosta");
  const [aeroA, setAeroA] = useState("Malpensa T1");
  const [errore, setErrore] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [zoneTutte, setZoneTutte] = useState([]);
  const [zoneSel, setZoneSel] = useState([]);
  const [altri, setAltri] = useState([]);
  const [foto, setFoto] = useState([]);

  useEffect(() => {
    supabase
      .from("zone_alloggio")
      .select("*")
      .order("ordine", { ascending: true })
      .then(({ data }) => setZoneTutte(data || []));
  }, []);

  const isAdmin = !!collaboratori;

  // Posti con piu' ristoranti (es. La Chaumiere): si chiede quale prenotare
  const postoScelto = posti.find((x) => String(x.id) === String(posto));
  const varianti = postoScelto && postoScelto.varianti ? postoScelto.varianti.split("|").map((x) => x.trim()).filter(Boolean) : [];
  useEffect(() => {
    setVariante("");
    setChiediVariante(varianti.length > 0);
  }, [posto, posti.length]);

  // Nome prenotazione: si ricorda l'ultimo usato su questo dispositivo
  const [nomeRicordato, setNomeRicordato] = useState("");
  useEffect(() => {
    try {
      setNomeRicordato(window.localStorage.getItem("vd_nome_prenotazione") || "");
    } catch (e) {}
  }, []);

  // Pulizie (admin): se la data coincide con la fine di un soggiorno suggerisco "fine soggiorno"
  const [finiSoggiorno, setFiniSoggiorno] = useState([]);
  const [pulAlloggio, setPulAlloggio] = useState(alloggi && alloggi[0] ? String(alloggi[0].id) : "");
  const [pulData, setPulData] = useState("");
  const [pulTipo, setPulTipo] = useState("");
  const [pulTocco, setPulTocco] = useState(false);
  useEffect(() => {
    if (!isAdmin) return;
    supabase
      .from("eventi")
      .select("per_famiglia_id, tipo_evento, data_inizio, data_fine")
      .in("tipo_evento", ["partenza", "arrivo"])
      .then(({ data }) => {
        const out = [];
        (data || []).forEach((e) => {
          if (e.tipo_evento === "partenza") out.push({ fam: e.per_famiglia_id, data: e.data_inizio });
          else if (e.data_fine) out.push({ fam: e.per_famiglia_id, data: e.data_fine });
        });
        setFiniSoggiorno(out);
      });
  }, [isAdmin]);
  const alloggioScelto = (alloggi || []).find((x) => String(x.id) === String(pulAlloggio || (alloggi && alloggi[0] ? alloggi[0].id : "")));
  const zoneFam = zoneTutte.filter((z) => alloggioScelto && z.famiglia_id === alloggioScelto.famiglia_id);
  const suggerisceFine = (() => {
    const idA = pulAlloggio || (alloggi && alloggi[0] ? String(alloggi[0].id) : "");
    const a = (alloggi || []).find((x) => String(x.id) === String(idA));
    return !!(a && pulData && finiSoggiorno.some((f) => String(f.fam) === String(a.famiglia_id) && f.data === pulData));
  })();
  useEffect(() => {
    if (!pulTocco) setPulTipo(suggerisceFine ? "fine_soggiorno" : "");
  }, [suggerisceFine, pulTocco]);

  // Courmayeur non ha corsa diretta per Malpensa: avviso con pop-up
  function cambiaTappa(lato, valore) {
    const nuovoDa = lato === "da" ? valore : aeroDa;
    const nuovoA = lato === "a" ? valore : aeroA;
    if (lato === "da") setAeroDa(valore);
    else setAeroA(valore);
    if ((nuovoDa === "Courmayeur" || nuovoA === "Courmayeur") && (e_malpensa(nuovoDa) || e_malpensa(nuovoA))) {
      window.alert(t("f.avvisoCambio"));
    }
  }

  function cambiaTipo(tp) {
    setTipo(tp);
    setPosto(trovaIniziale(tp));
    setErrore(null);
  }

  async function invia(e) {
    e.preventDefault();
    setErrore(null);
    const f = e.target;
    const val = (n) => (f[n] && f[n].value ? f[n].value : null);

    let sotto_tipo = val("sotto_tipo");
    let descrizione = null;
    let posto_id = null;
    let tipologia_trasporto = null;
    let orario_tipo = null;
    let zone = null;

    if (tipo === "trasporto") {
      tipologia_trasporto = tipologia;
      orario_tipo = val("orario_tipo") || "partenza";
      if (tipologia === "aeroporto") orario_tipo = e_malpensa(aeroA) ? "partenza" : "arrivo";
      if (tipologia === "aeroporto") {
        const da = aeroDa === ALTRO ? (val("aero_da_altro") || "").trim() : aeroDa;
        const a = aeroA === ALTRO ? (val("aero_a_altro") || "").trim() : aeroA;
        if (!da || !a || da === a) {
          setErrore(t("f.errTratta"));
          return;
        }
        if (!e_malpensa(da) && !e_malpensa(a)) {
          setErrore(t("f.errAeroporto"));
          return;
        }
        sotto_tipo = `${da} → ${a}`;
        if (da === "Courmayeur" || a === "Courmayeur") descrizione = t("f.noteCambio");
      } else {
        sotto_tipo = `${(val("da_luogo") || "").trim()} → ${(val("a_luogo") || "").trim()}`;
      }
    } else if (tipo === "ristorante" || tipo === "attivita") {
      if (posto === ALTRO || !posto) {
        descrizione = val("altro_testo");
      } else {
        const p = posti.find((x) => String(x.id) === String(posto));
        posto_id = p ? p.id : null;
        descrizione = p ? p.nome : null;
        const vv = p && p.varianti ? p.varianti.split("|").map((x) => x.trim()).filter(Boolean) : [];
        if (vv.length) {
          if (!variante) {
            setChiediVariante(true);
            setErrore(lang === "en" ? "Please choose which restaurant to book." : "Scegli quale ristorante prenotare.");
            return;
          }
          descrizione = p.nome + " — " + variante;
        }
      }
      if (!descrizione) {
        setErrore(t(tipo === "ristorante" ? "f.errRistorante" : "f.errAttivita"));
        return;
      }
    } else if (tipo === "pulizie") {
      sotto_tipo = isAdmin ? val("tipo_pulizia") : null;
      const voci = Array.from(
        f.querySelectorAll('input[name="voci"]:checked')
      ).map((c) => c.value);
      const extra = Array.from(f.querySelectorAll('input[name="altro_voce"]'))
        .map((i) => i.value.trim())
        .filter(Boolean);
      const tutte = [...voci, ...extra];
      descrizione = tutte.length ? tutte.join(", ") : null;
      zone = zoneSel.length ? zoneSel.join(", ") : null;
    }

    // Controlli sui campi obbligatori
    if (tipo !== "pulizie") {
      if (!val("data") || (tipo !== "trasporto" && !val("ora")) || !val("pax")) {
        setErrore(t("f.errObbligatori"));
        return;
      }
    }

    // Avviso (non bloccante) sull'orario di pranzo/cena
    if (tipo === "ristorante") {
      const m = minuti(val("ora"));
      const pasto = sotto_tipo === "cena" ? "cena" : "pranzo";
      const [a, b] = pasto === "cena" ? CENA : PRANZO;
      if (m !== null && (m < a || m >= b)) {
        const ok = window.confirm(
          t(pasto === "cena" ? "f.avvisoCena" : "f.avvisoPranzo").replace("{ora}", val("ora"))
        );
        if (!ok) return;
      }
    }

    const nomeP = (val("nome_prenotazione") || "").trim();
    if (nomeP && tipo !== "pulizie") {
      try {
        window.localStorage.setItem("vd_nome_prenotazione", nomeP);
      } catch (e) {}
    }

    const err = await onSubmit({
      tipo,
      alloggio_id: val("alloggio_id"),
      sotto_tipo,
      data: val("data"),
      ora: val("ora"),
      pax: val("pax") ? parseInt(val("pax"), 10) : null,
      durata_ore: tipo === "pulizie" && val("durata_ore") ? parseFloat(val("durata_ore")) : null,
      collaboratore_id: tipo === "pulizie" ? val("collaboratore_id") : null,
      descrizione,
      posto_id,
      note: val("note"),
      nome_prenotazione: tipo === "pulizie" ? null : (val("nome_prenotazione") || "").trim() || null,
      tipologia_trasporto,
      orario_tipo,
      zone,
      ...(tipo === "trasporto" && isAdmin
        ? {
            navetta_partenza: val("navetta_partenza"),
            navetta_arrivo: val("navetta_arrivo"),
            prezzo: val("prezzo") ? parseFloat(val("prezzo")) : null,
            costo_stato: val("prezzo") ? val("costo_stato") || "da_sostenere" : null,
          }
        : {}),
    }, foto);

    if (err) {
      setErrore(err);
    } else {
      f.reset();
      setPosto("");
      setAeroDa("Aosta");
      setAeroA("Malpensa T1");
      setTipologia("aeroporto");
      setZoneSel([]);
      setAltri([]);
      setFoto([]);
      setFormKey((k) => k + 1);
    }
  }

  const preferitiTipo = (tp) => postiTipo(tp).filter((p) => preferiti.includes(p.id));

  function selezionePosto(tp, etichetta) {
    const gruppi = raggruppa(postiTipo(tp));
    return (
      <>
        <label>
          {etichetta}
          <select value={posto} onChange={(e) => setPosto(e.target.value)} required>
            <option value="">{t("f.scegli")}</option>
            {preferitiTipo(tp).length > 0 && (
              <optgroup label={lang === "en" ? "★ Favourites" : "★ Preferiti"}>
                {preferitiTipo(tp).map((p) => (
                  <option key={"pf" + p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </optgroup>
            )}
            {Object.keys(gruppi).map((g) => (
              <optgroup key={g} label={nomeGruppo(g, lang)}>
                {gruppi[g].map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={ALTRO}>{t("f.altroScrivo")}</option>
          </select>
        </label>
        {varianti.length > 0 && (
          <p style={{ margin: "0.3rem 0 0.6rem" }}>
            {variante ? <strong>{postoScelto.nome} — {variante}</strong> : <span className="muted">{lang === "en" ? "Choose which restaurant" : "Scegli quale ristorante"}</span>}{" "}
            <button type="button" className="btn btn-light" style={{ padding: "0.15rem 0.6rem" }} onClick={() => setChiediVariante(true)}>
              {variante ? (lang === "en" ? "Change" : "Cambia") : lang === "en" ? "Choose" : "Scegli"}
            </button>
          </p>
        )}
        {chiediVariante && varianti.length > 0 && (
          <PopupScheda titolo={lang === "en" ? "Which one do you want to book?" : "Quale vuoi prenotare?"} sottotitolo={postoScelto.nome} onChiudi={() => setChiediVariante(false)}>
            <div style={{ display: "grid", gap: "0.6rem" }}>
              {varianti.map((v) => (
                <button
                  key={v}
                  type="button"
                  className="btn"
                  onClick={() => {
                    setVariante(v);
                    setChiediVariante(false);
                    setErrore(null);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          </PopupScheda>
        )}
        {posto === ALTRO && (
          <label>
            {t("f.indicaQuale")}
            <input
              type="text"
              name="altro_testo"
              defaultValue={tipo === tipoIniziale ? nomeIniziale : ""}
              required
            />
          </label>
        )}
      </>
    );
  }

  const campoNome = (
    <label>
      {t("f.nomePrenotazione")}
      <input
        type="text"
        name="nome_prenotazione"
        key={"np" + nomeRicordato}
        defaultValue={nomeRicordato}
        required
        placeholder={t("f.nomePrenotazioneHint")}
      />
    </label>
  );

  const selettoreTipo = !soloTipo && (
    <label>
      {t("f.cosa")}
      <select value={tipo} onChange={(e) => cambiaTipo(e.target.value)}>
        <option value="ristorante">{t("tipo.ristorante")}</option>
        <option value="attivita">{t("tipo.attivita")}</option>
        <option value="trasporto">{t("tipo.trasporto")}</option>
        <option value="pulizie">{t("tipo.pulizie")}</option>
        {conManutenzione && <option value="manutenzione">{t("tipo.manutenzione")}</option>}
      </select>
    </label>
  );

  if (tipo === "manutenzione") {
    return (
      <div>
        {selettoreTipo}
        <FormManutenzione alloggi={alloggi} zone={zoneTutte} />
      </div>
    );
  }

  return (
    <form onSubmit={invia} key={formKey}>
      {errore && <p style={{ color: "#a32d2d" }}>{errore}</p>}

      {selettoreTipo}

      <label>
        {t("f.alloggio")}
        <select
          name="alloggio_id"
          required
          onChange={(e) => {
            setPulAlloggio(e.target.value);
            setZoneSel([]);
          }}
        >
          {alloggi.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>
          ))}
        </select>
      </label>

      {tipo === "trasporto" && (
        <>
          <label>
            {t("f.tipologia")}
            <select value={tipologia} onChange={(e) => setTipologia(e.target.value)} required>
              <option value="aeroporto">{t("f.tipAeroporto")}</option>
              <option value="transfer">{t("f.tipTransfer")}</option>
            </select>
          </label>

          {tipologia === "aeroporto" && (
            <>
              <label>
                {t("f.partenzaDa")}
                <select value={aeroDa} onChange={(e) => cambiaTappa("da", e.target.value)} required>
                  {TAPPE.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value={ALTRO}>{t("c.altro")}</option>
                </select>
              </label>
              {aeroDa === ALTRO && (
                <label>
                  {t("f.indicaQuale")}
                  <input type="text" name="aero_da_altro" required />
                </label>
              )}
              <label>
                {t("f.arrivoA")}
                <select value={aeroA} onChange={(e) => cambiaTappa("a", e.target.value)} required>
                  {TAPPE.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value={ALTRO}>{t("c.altro")}</option>
                </select>
              </label>
              {aeroA === ALTRO && (
                <label>
                  {t("f.indicaQuale")}
                  <input type="text" name="aero_a_altro" required />
                </label>
              )}
              {(aeroDa === "Courmayeur" || aeroA === "Courmayeur") && (
                <p style={{ background: "#fff6e0", borderRadius: 8, padding: "0.5rem 0.7rem", margin: "0 0 0.8rem" }}>
                  {t("f.avvisoCambio")}
                </p>
              )}
            </>
          )}

          {tipologia === "transfer" && (
            <>
              <label>
                {t("f.da")}
                <input type="text" name="da_luogo" required />
              </label>
              <label>
                {t("f.a")}
                <input type="text" name="a_luogo" required />
              </label>
            </>
          )}

          <label>
            {t("f.data")}
            <input type="date" name="data" required />
          </label>
          {tipologia !== "aeroporto" && (
            <label>
              {t("f.orarioDi")}
              <select name="orario_tipo" defaultValue="partenza" required>
                <option value="partenza">{t("f.oraPartenza")}</option>
                <option value="arrivo">{t("f.oraArrivo")}</option>
              </select>
            </label>
          )}
          <label>
            {tipologia === "aeroporto"
              ? e_malpensa(aeroA)
                ? t("f.oraVoloPartenza")
                : t("f.oraVoloArrivo")
              : t("f.ora")}
            <input type="time" name="ora" />
            {tipologia === "aeroporto" && (
              <span className="muted" style={{ fontSize: "0.85em" }}>
                {t("f.navettaHint")}
              </span>
            )}
          </label>
          <label>
            {t("f.passeggeri")}
            <SelettoreNumero name="pax" min={1} max={20} required vuoto={t("f.scegliNumero")} />
          </label>
          {campoNome}
          {isAdmin && (
            <fieldset style={{ border: "1px solid var(--color-border)", borderRadius: 8, padding: "0.6rem 0.8rem", margin: "0.5rem 0" }}>
              <legend style={{ padding: "0 0.4rem", fontSize: "0.9em" }}>Solo admin: orari navetta e costo</legend>
              {tipologia === "aeroporto" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  <label>
                    Navetta: partenza
                    <input type="time" name="navetta_partenza" required />
                  </label>
                  <label>
                    Navetta: arrivo
                    <input type="time" name="navetta_arrivo" />
                  </label>
                </div>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                <label>
                  Prezzo (euro, facoltativo)
                  <input type="number" name="prezzo" min="0" step="0.01" inputMode="decimal" />
                </label>
                <label>
                  Costo
                  <select name="costo_stato" defaultValue="da_sostenere">
                    <option value="da_sostenere">Da sostenere</option>
                    <option value="sostenuto">Sostenuto da me</option>
                  </select>
                </label>
              </div>
              <p className="muted" style={{ fontSize: "0.85em", margin: "0.2rem 0 0" }}>
                La prenotazione nasce già confermata. Se il costo è &quot;sostenuto da me&quot;, la spesa viene registrata da sola.
              </p>
            </fieldset>
          )}
        </>
      )}

      {tipo === "ristorante" && (
        <>
          {selezionePosto("ristorante", t("f.ristorante"))}
          <label>
            {t("f.pasto")}
            <select name="sotto_tipo" required>
              <option value="pranzo">{t("sotto.pranzo")}</option>
              <option value="cena">{t("sotto.cena")}</option>
            </select>
          </label>
          <label>
            {t("f.data")}
            <input type="date" name="data" required />
          </label>
          <label>
            {t("f.ora")}
            <input type="time" name="ora" required />
          </label>
          <label>
            {t("f.persone")}
            <SelettoreNumero name="pax" min={1} max={20} required vuoto={t("f.scegliNumero")} />
          </label>
          {campoNome}
        </>
      )}

      {tipo === "attivita" && (
        <>
          {selezionePosto("attivita", t("f.attivita"))}
          <label>
            {t("f.data")}
            <input type="date" name="data" required />
          </label>
          <label>
            {t("f.ora")}
            <input type="time" name="ora" required />
          </label>
          <label>
            {t("f.partecipanti")}
            <SelettoreNumero name="pax" min={1} max={20} required vuoto={t("f.scegliNumero")} />
          </label>
          {campoNome}
        </>
      )}

      {tipo === "pulizie" && (
        <>
          {isAdmin && (
            <label>
              {t("f.tipoPulizia")}
              <select
                name="tipo_pulizia"
                value={pulTipo}
                onChange={(e) => {
                  setPulTocco(true);
                  setPulTipo(e.target.value);
                }}
              >
                <option value="">{t("f.pulDaIndicare")}</option>
                <option value="periodica">{t("f.pulPeriodica")}</option>
                <option value="fine_soggiorno">{t("f.pulFine")}</option>
                <option value="preparazione">{t("f.pulPrep")}</option>
              </select>
              {suggerisceFine && !pulTocco && (
                <span className="muted" style={{ fontSize: "0.85em" }}>
                  {t("f.suggFine")}
                </span>
              )}
            </label>
          )}
          <p className="muted" style={{ margin: "0 0 0.6rem", fontSize: "0.9em" }}>
            {t("f.dataOraFacolt")}
          </p>
          <label>
            {t("f.dataDesiderata")}
            <input type="date" name="data" onChange={(e) => setPulData(e.target.value)} />
          </label>
          <label>
            {t("f.oraInizio")}
            <input type="time" name="ora" />
          </label>
          {collaboratori && (
            <label>
              {t("f.collab")}
              <select name="collaboratore_id" defaultValue="">
                <option value="">{t("f.daAssegnare")}</option>
                {collaboratori.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            {t("f.durata")}
            <SelettoreNumero name="durata_ore" min={0.5} max={12} passo={0.5} defaultValue="3" required suffisso=" h" />
          </label>
          {zoneFam.length > 0 && (
            <>
              <label>{lang === "en" ? "Areas to clean" : "Zone da pulire"}</label>
              <ChipZone zone={zoneFam} selezionate={zoneSel} onChange={setZoneSel} conTutta />
            </>
          )}
          <label>{t("f.cosaServe")}</label>
          <GrigliaTask task={task} lang={lang}>
            <label className="vd-voce">
              <input
                type="checkbox"
                checked={false}
                onChange={() => setAltri([...altri, ""])}
              />
              {lang === "en" ? "Other" : "Altro"}
            </label>
          </GrigliaTask>
          {altri.map((v, i) => (
            <div key={i} style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.5rem" }}>
              <input
                type="text"
                name="altro_voce"
                value={v}
                autoFocus
                placeholder={lang === "en" ? "Other task" : "Altra cosa da fare"}
                onChange={(e) => setAltri(altri.map((x, k) => (k === i ? e.target.value : x)))}
                style={{ marginBottom: 0 }}
              />
              <button type="button" className="btn btn-light" aria-label="Togli" onClick={() => setAltri(altri.filter((_, k) => k !== i))}>
                ×
              </button>
            </div>
          ))}
          <FotoInput files={foto} onChange={setFoto} />
        </>
      )}

      <label>
        {t("f.note")}
        <textarea name="note"></textarea>
      </label>

      <button type="submit" className="btn">
        {etichettaBottone}
      </button>
    </form>
  );
}
