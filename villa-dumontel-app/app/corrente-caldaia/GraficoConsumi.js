"use client";

import { useMemo, useState } from "react";
import { giorni } from "../../lib/caldaia";

const ETICHETTE = ["Gen-Feb", "Mar-Apr", "Mag-Giu", "Lug-Ago", "Set-Ott", "Nov-Dic"];
const COLORI = ["#f2a600", "#00b894", "#257de0", "#f47230", "#6a4ce2", "#ee7fac"];

// Confronto dei consumi (kWh) per bimestre tra gli anni, con vista totale o al giorno.
export default function GraficoConsumi({ bollette, riferimento }) {
  const [alGiorno, setAlGiorno] = useState(false);
  const { anni, dati, max } = useMemo(() => {
    const dati = {};
    bollette.forEach((b) => {
      if (b.kwh == null) return;
      const dal = String(b.dal).slice(0, 10);
      const anno = dal.slice(0, 4);
      const i = Math.floor((parseInt(dal.slice(5, 7), 10) - 1) / 2);
      const n = giorni(dal, String(b.al).slice(0, 10));
      (dati[anno] = dati[anno] || [])[i] = { v: alGiorno ? Number(b.kwh) / n : Number(b.kwh), giorni: n, kwh: Number(b.kwh) };
    });
    const anni = Object.keys(dati).sort();
    let max = 0;
    anni.forEach((a) => dati[a].forEach((x) => x && (max = Math.max(max, x.v))));
    return { anni, dati, max };
  }, [bollette, alGiorno]);

  const W = 640;
  const H = 300;
  const m = { l: 44, r: 12, t: 12, b: 28 };
  const passo = alGiorno ? 5 : 250;
  const top = Math.ceil((max || 1) / passo) * passo;
  const x = (i) => m.l + ((W - m.l - m.r) * i) / 5;
  const y = (v) => H - m.b - ((H - m.t - m.b) * v) / top;
  const tacche = [];
  for (let v = 0; v <= top; v += passo) tacche.push(v);

  return (
    <div className="card">
      <p style={{ marginTop: 0, display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
        <button type="button" className={!alGiorno ? "btn" : "btn btn-light"} onClick={() => setAlGiorno(false)}>kWh totali</button>
        <button type="button" className={alGiorno ? "btn" : "btn btn-light"} onClick={() => setAlGiorno(true)}>kWh al giorno</button>
      </p>
      <p style={{ display: "flex", flexWrap: "wrap", gap: "1rem", fontSize: "0.85em", margin: "0 0 0.4rem" }}>
        {anni.map((a, k) => (
          <span key={a} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: COLORI[k % COLORI.length] }} />
            {a}
            {String(a) === String(riferimento) ? " (riferimento)" : ""}
          </span>
        ))}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="Consumi in kWh per bimestre, confronto tra gli anni">
        {tacche.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="#e7e1d2" strokeWidth="1" />
            <text x={m.l - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#666">{v}</text>
          </g>
        ))}
        {ETICHETTE.map((e, i) => (
          <text key={e} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#666">{e}</text>
        ))}
        {anni.map((a, k) => {
          const col = COLORI[k % COLORI.length];
          const punti = dati[a].map((p, i) => (p ? { i, p } : null)).filter(Boolean);
          const spessa = String(a) === String(riferimento);
          return (
            <g key={a}>
              <polyline
                fill="none"
                stroke={col}
                strokeWidth={spessa ? 3 : 2}
                strokeLinejoin="round"
                strokeDasharray={spessa ? "6 4" : undefined}
                points={punti.map(({ i, p }) => `${x(i)},${y(p.v)}`).join(" ")}
              />
              {punti.map(({ i, p }) => (
                <circle key={i} cx={x(i)} cy={y(p.v)} r="4" fill={col} stroke="#fff" strokeWidth="1.5">
                  <title>{`${a} ${ETICHETTE[i]}: ${Math.round(p.kwh)} kWh (${p.giorni} giorni, ${(p.kwh / p.giorni).toFixed(1)} al giorno)`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <p className="muted" style={{ fontSize: "0.82em", margin: "0.4rem 0 0" }}>
        Tocca un punto per i dettagli. La linea tratteggiata è l&apos;anno di riferimento. Un bimestre più corto (inizio contratto, cambio contatore) si legge meglio in &quot;kWh al giorno&quot;.
      </p>
    </div>
  );
}
