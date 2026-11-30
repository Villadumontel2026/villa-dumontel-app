"use client";

import { useEffect, useState } from "react";
import { zoneAlloggio } from "../../lib/zoneAlloggio";
import ChipZone from "./ChipZone";
import { useApp } from "./AppProvider";

// Scelta delle zone di un alloggio (con "Tutta la casa"). Scrive il valore in un campo nascosto name="zone".
export default function ZoneSelettore({ famigliaId, iniziale = "" }) {
  const { lang } = useApp();
  const [tutte, setTutte] = useState([]);
  const [sel, setSel] = useState(String(iniziale || "").split(", ").map((x) => x.trim()).filter(Boolean));
  useEffect(() => {
    zoneAlloggio().then(setTutte);
  }, []);
  const zone = tutte.filter((z) => String(z.famiglia_id) === String(famigliaId));
  if (!zone.length) return null;
  return (
    <>
      <label>{lang === "en" ? "Areas to clean" : "Zone da pulire"}</label>
      <ChipZone zone={zone} selezionate={sel} onChange={setSel} conTutta />
      <input type="hidden" name="zone" value={sel.join(", ")} />
    </>
  );
}
