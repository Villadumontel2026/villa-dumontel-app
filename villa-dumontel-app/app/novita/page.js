"use client";

import { campo } from "../../lib/lingua";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { useApp } from "../components/AppProvider";
import { fmtData } from "../../lib/i18n";
import NuovoBadge from "../components/NuovoBadge";
import Testo from "../components/Testo";
import { nomeGruppo } from "../components/GruppoTitolo";

const PAGINA = { ristorante: "/info/ristoranti", bar: "/info/bar", food_drink: "/info/food-drink", attivita: "/info/attivita" };

export default function NovitaPage() {
  const { t, lang } = useApp();
  const [righe, setRighe] = useState(null);
  const [posti, setPosti] = useState([]);

  useEffect(() => {
    supabase
      .from("novita")
      .select("*")
      .eq("attiva", true)
      .order("data_pubblicazione", { ascending: false })
      .then(({ data }) => setRighe(data || []));
  }, []);

  useEffect(() => {
    const da = new Date(Date.now() - 92 * 86400000).toISOString().slice(0, 10);
    supabase
      .from("posti")
      .select("*")
      .gte("nuovo_dal", da)
      .order("nuovo_dal", { ascending: false })
      .then(({ data }) => setPosti(data || []));
  }, []);

  const titolo = (n) => campo(n, "titolo", lang);
  const testo = (n) => campo(n, "testo", lang);

  return (
    <main>
      <h1>{t("nov.titolo")}</h1>
      {righe === null && <p>{t("c.caricamento")}</p>}
      {righe && righe.length === 0 && posti.length === 0 && <p className="muted">{t("nov.vuoto")}</p>}
      <div style={{ display: "grid", gap: "1rem" }}>
        {(righe || []).map((n) => (
          <div key={n.id} className="card">
            <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
              {fmtData(lang, n.data_pubblicazione)}
            </p>
            <h2 style={{ margin: "0.2rem 0 0.4rem" }}>{titolo(n)}</h2>
            {testo(n) && <p style={{ whiteSpace: "pre-line", margin: "0.25rem 0" }}>{testo(n)}</p>}
            {n.link && (
              <p style={{ margin: "0.5rem 0 0" }}>
                <a href={n.link} className="btn btn-light">
                  {t("nov.apri")}
                </a>
              </p>
            )}
          </div>
        ))}
      </div>

      {posti.length > 0 && (
        <>
          <h2 style={{ marginTop: "2rem" }}>{t("nov.locali")}</h2>
          <div style={{ display: "grid", gap: "1rem" }}>
            {posti.map((p) => (
              <a key={p.id} href={PAGINA[p.categoria] || "/info"} className="card" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
                <h3 style={{ margin: "0 0 0.25rem" }}>
                  {p.nome}
                  <NuovoBadge dal={p.nuovo_dal} />
                </h3>
                {p.sotto_categoria && (
                  <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
                    {nomeGruppo(p.sotto_categoria, lang)}
                  </p>
                )}
                <Testo en={p.perche} it={p.perche_it} fr={p.perche_fr} style={{ margin: "0.4rem 0 0" }} />
              </a>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
