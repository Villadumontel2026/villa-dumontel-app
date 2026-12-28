// Categorie fisse delle spese. Il nome salvato (oggetto) e' in inglese, come lo storico, perche' lo vedono anche gli ospiti.
// periodo: bimestre | da_a | rata | mese | nessuno | libero
export const VOCI_SPESA = [
  { id: "elettricita", it: "Elettricità", en: "Electricity", periodo: "bimestre", gruppo: "periodiche" },
  { id: "conguaglio_elettricita", it: "Conguaglio elettricità", en: "Electricity adjustment", periodo: "mese", gruppo: "periodiche" },
  { id: "acqua", it: "Acqua", en: "Water", periodo: "da_a", gruppo: "periodiche" },
  { id: "condominio", it: "Spese condominiali (anche corrente del condominio)", en: "Condominium expenses", periodo: "da_a", gruppo: "periodiche" },
  { id: "caldaia", it: "Corrente locale caldaia", en: "Boiler room electricity", periodo: "da_a", gruppo: "periodiche" },
  { id: "rifiuti", it: "Rifiuti (TARI)", en: "Waste taxation", periodo: "rata", gruppo: "periodiche" },
  { id: "imposte", it: "Imposte e tasse (IMU e simili)", en: "Tax", periodo: "rata", chiediNome: true, gruppo: "periodiche" },
  { id: "camino", it: "Pulizia camino", en: "Chimney cleaning", periodo: "nessuno", gruppo: "periodiche" },
  { id: "contratto", it: "Registrazione contratto", en: "Contract registration fee", periodo: "nessuno", gruppo: "periodiche" },
  { id: "legna", it: "Legna", en: "Wood purchase", periodo: "nessuno", gruppo: "evento" },
  { id: "vino", it: "Vino", en: "Wine purchase", periodo: "nessuno", gruppo: "evento" },
  { id: "biglietti", it: "Biglietti e navette (Arriva, Malpensa)", en: "Bus tickets and shuttles", periodo: "nessuno", gruppo: "evento" },
  { id: "tintoria", it: "Tintoria e sartoria", en: "Dry cleaning and tailor", periodo: "nessuno", gruppo: "evento" },
  { id: "riparazioni", it: "Riparazioni e tecnici", en: "Repairs and technicians", periodo: "nessuno", gruppo: "evento" },
  { id: "arredi", it: "Arredi e acquisti per la casa", en: "Furniture and household purchases", periodo: "nessuno", gruppo: "evento" },
  { id: "altro", it: "Altro (scrivo io)", en: "", periodo: "libero", gruppo: "evento" },
];

export const BIMESTRI = ["01 02", "02 03", "03 04", "04 05", "05 06", "06 07", "07 08", "08 09", "09 10", "10 11", "11 12", "12 01"];

const mmYY = (v) => {
  // v = "2026-01" (input type=month) -> "01/26"
  const [a, m] = String(v || "").split("-");
  return a && m ? `${m}/${a.slice(2)}` : "";
};

// Compone nome e periodo della spesa dai valori del modulo. Ritorna { oggetto, periodo } oppure { errore }.
export function componiSpesa(def, v) {
  if (!def) return { errore: "Scegli la categoria." };
  const dett = (v.dettaglio || "").trim();
  switch (def.periodo) {
    case "libero":
      if (!dett) return { errore: "Scrivi di che spesa si tratta." };
      return { oggetto: dett, periodo: null };
    case "bimestre":
      if (!v.bimestre) return { errore: "Scegli i due mesi." };
      return { oggetto: `${def.en} (${v.bimestre})`, periodo: v.bimestre };
    case "mese": {
      if (!v.mese) return { errore: "Scegli il mese." };
      const [a, m] = v.mese.split("-");
      return { oggetto: `${def.en} (${m}/${a})`, periodo: `${m}/${a}` };
    }
    case "da_a": {
      const da = mmYY(v.da);
      const a = mmYY(v.a);
      if (!da || !a) return { errore: "Scegli il primo e l'ultimo mese del periodo." };
      if (v.da > v.a) return { errore: "Il mese iniziale è dopo quello finale." };
      return { oggetto: `${def.en} (${da} - ${a})`, periodo: `${da} - ${a}` };
    }
    case "rata": {
      if (!v.rata) return { errore: "Scegli la rata." };
      const r = v.rata === "unica" ? "single payment" : `${v.rata}° slot`;
      if (def.chiediNome) {
        const nome = (v.quale || "").trim();
        if (!nome) return { errore: "Scrivi quale imposta." };
        return { oggetto: `${def.en}: ${nome} (${r})`, periodo: r };
      }
      return { oggetto: `${def.en} (${r})`, periodo: r };
    }
    default:
      return { oggetto: dett ? `${def.en} (${dett})` : def.en, periodo: null };
  }
}
