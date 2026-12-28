import { calcolaPeriodi } from "./gasolio";

// Saldo gasolio di ogni famiglia e di Le Four (stessa logica della pagina Gasolio, solo il saldo finale).
// Saldo negativo = da versare, positivo = credito.
export function saldiGasolio({ unita, contatori, letture, tariffe, acquisti, anticipi, consumiDef, contiDal, ponderazioneDal, offsetLitri, famiglie }) {
  const periodi = calcolaPeriodi({ unita, contatori, letture, tariffe, acquisti, ponderazioneDal, offsetLitri });
  const def = (p, unitaId) =>
    consumiDef.find((c) => String(c.data_da).slice(0, 10) === p.da && String(c.data_a).slice(0, 10) === p.a && c.unita_id === unitaId);

  const perFamiglia = {};
  for (const f of famiglie) {
    let saldo = 0;
    let haDati = false;
    for (const p of periodi) {
      if (contiDal && p.da < contiDal) continue;
      for (const r of p.righe.filter((x) => x.unita.famiglia_id === f.id)) {
        const sv = def(p, r.unita.id);
        if (sv) {
          saldo -= Number(sv.importo);
          haDati = true;
        } else if (r.totale !== null && r.totale !== undefined) {
          saldo -= r.totale;
          haDati = true;
        }
      }
    }
    for (const m of anticipi.filter((x) => x.famiglia_id === f.id)) {
      saldo += m.tipo === "pagamento" ? Number(m.importo) : -Number(m.importo);
      haDati = true;
    }
    perFamiglia[f.id] = haDati ? saldo : null;
  }

  let leFour = null;
  const lf = unita.find((u) => u.nome === "Le Four");
  if (lf) {
    let saldo = 0;
    let haDati = false;
    for (const p of periodi) {
      if (contiDal && p.da < contiDal) continue;
      const r = p.righe.find((x) => x.unita.id === lf.id);
      if (!r) continue;
      const sv = def(p, lf.id);
      const tot = sv ? Number(sv.importo) : r.totale;
      if (tot === null || tot === undefined) continue;
      saldo -= tot;
      haDati = true;
    }
    for (const a of acquisti) {
      if (String(a.pagato_da || "").replace(/\s/g, "").toUpperCase() !== "M&P") continue;
      if (contiDal && String(a.data).slice(0, 10) < contiDal) continue;
      saldo += Number(a.costo);
      haDati = true;
    }
    leFour = haDati ? saldo : null;
  }
  return { perFamiglia, leFour };
}
