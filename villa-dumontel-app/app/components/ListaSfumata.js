"use client";

import { useState } from "react";

// Mostra i primi `quanti` elementi; il successivo compare sfumato, con il pulsante per vedere tutto.
export default function ListaSfumata({ elementi, render, quanti = 3, etichetta = "Vedi tutte" }) {
  const [tutte, setTutte] = useState(false);
  const n = elementi.length;
  if (n <= quanti || tutte) {
    return (
      <>
        {elementi.map(render)}
        {tutte && n > quanti && (
          <p style={{ margin: "0.4rem 0 0" }}>
            <button type="button" className="btn btn-light" style={{ padding: "0.25rem 0.9rem" }} onClick={() => setTutte(false)}>
              Mostra meno
            </button>
          </p>
        )}
      </>
    );
  }
  return (
    <>
      {elementi.slice(0, quanti).map(render)}
      <div style={{ position: "relative", maxHeight: 74, overflow: "hidden", pointerEvents: "none", userSelect: "none" }} aria-hidden="true">
        {render(elementi[quanti])}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(to bottom, rgba(255,255,255,0.15), rgba(255,255,255,0.98))",
          }}
        />
      </div>
      <p style={{ margin: "0.3rem 0 0" }}>
        <button type="button" className="btn btn-light" style={{ padding: "0.25rem 0.9rem" }} onClick={() => setTutte(true)}>
          {etichetta} ({n})
        </button>
      </p>
    </>
  );
}
