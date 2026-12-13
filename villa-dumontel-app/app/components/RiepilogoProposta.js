"use client";

import { fmtData } from "../../lib/i18n";

// Confronto tra la prenotazione attuale e la proposta: cio' che cambia e' evidenziato, il resto e' invariato.
export function righeProposta(r, p, lang = "it") {
  const en = lang === "en";
  const ora = (x) => (x ? String(x).slice(0, 5) : "");
  const righe = [];
  righe.push({
    k: en ? "Date" : "Data",
    da: r.data ? fmtData(lang, r.data, false) : "—",
    a: p.data ? fmtData(lang, p.data, false) : "—",
    cambiato: !!p.data && String(p.data).slice(0, 10) !== String(r.data || "").slice(0, 10),
  });
  righe.push({
    k: en ? "Time" : "Ora",
    da: ora(r.ora) || "—",
    a: ora(p.ora) || ora(r.ora) || "—",
    cambiato: !!ora(p.ora) && ora(p.ora) !== ora(r.ora),
  });
  if (r.pax) {
    righe.push({
      k: en ? "People" : "Persone",
      da: String(r.pax),
      a: String(p.pax || r.pax),
      cambiato: !!p.pax && Number(p.pax) !== Number(r.pax),
    });
  }
  return righe;
}

export default function RiepilogoProposta({ righe, lang = "it" }) {
  const en = lang === "en";
  return (
    <div style={{ display: "grid", gap: "0.4rem", margin: "0.5rem 0" }}>
      {righe.map((x) => (
        <div
          key={x.k}
          style={{
            display: "grid",
            gridTemplateColumns: "5.5rem 1fr",
            gap: "0.6rem",
            alignItems: "baseline",
            padding: "0.45rem 0.7rem",
            borderRadius: 8,
            background: x.cambiato ? "#fff1d0" : "#f4f2ec",
            border: x.cambiato ? "1px solid #e0b24a" : "1px solid transparent",
          }}
        >
          <span className="muted" style={{ fontSize: "0.88em" }}>{x.k}</span>
          {x.cambiato ? (
            <span>
              <span style={{ textDecoration: "line-through", opacity: 0.6 }}>{x.da}</span> &rarr; <strong>{x.a}</strong>
            </span>
          ) : (
            <span className="muted">
              {x.da} <span style={{ fontSize: "0.85em" }}>({en ? "unchanged" : "invariato"})</span>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
