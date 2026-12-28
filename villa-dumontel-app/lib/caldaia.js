// Calcolo della corrente del locale caldaia: confronto con l'anno di riferimento e ripartizione tra le quote.
const MS = 86400000;
const D = (s) => new Date(String(s).slice(0, 10) + "T00:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);
export const giorni = (dal, al) => Math.round((D(al) - D(dal)) / MS) + 1;
export const arr = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function perGiorno(dal, al, fn) {
  for (let t = D(dal).getTime(); t <= D(al).getTime(); t += MS) fn(new Date(t));
}

// Costo e kWh che le bollette dell'anno di riferimento attribuiscono agli stessi giorni (stesso mese e giorno)
export function riferimentoPeriodo(bollette, anno, dal, al) {
  const rif = bollette.filter((b) => String(b.dal).slice(0, 4) === String(anno));
  const tassi = {};
  rif.forEach((b) => {
    const n = giorni(b.dal, b.al);
    perGiorno(b.dal, b.al, (d) => {
      tassi[iso(d).slice(5)] = { euro: Number(b.importo) / n, kwh: b.kwh == null ? 0 : Number(b.kwh) / n };
    });
  });
  let euro = 0;
  let kwh = 0;
  let mancanti = 0;
  perGiorno(dal, al, (d) => {
    const chiave = iso(d).slice(5);
    const r = tassi[chiave] || tassi["02-28"];
    if (!tassi[chiave] && chiave !== "02-29") mancanti++;
    if (r) {
      euro += r.euro;
      kwh += r.kwh;
    }
  });
  return { euro, kwh, mancanti };
}

function notti(affitti, famigliaId, dal, al) {
  if (!famigliaId) return 0;
  let n = 0;
  affitti
    .filter((a) => a.famiglia_id === famigliaId)
    .forEach((a) => {
      const da = String(a.dal).slice(0, 10) > dal ? String(a.dal).slice(0, 10) : dal;
      const fine = a.al ? String(a.al).slice(0, 10) : "9999-12-31";
      const a2 = fine < al ? fine : al;
      if (a2 >= da) n += giorni(da, a2);
    });
  return n;
}

// ricarica: { modo: "quota", quotaId } oppure { modo: "presenze" }
export function calcolaCaldaia({ bollette, quote, affitti, dal, al, anno, pompaAnno, ricarica }) {
  const nelPeriodo = bollette.filter((b) => String(b.dal).slice(0, 10) >= dal && String(b.al).slice(0, 10) <= al);
  const righe = nelPeriodo.map((b) => {
    const rif = riferimentoPeriodo(bollette, anno, String(b.dal).slice(0, 10), String(b.al).slice(0, 10));
    const importo = Number(b.importo);
    const kwh = b.kwh == null ? null : Number(b.kwh);
    return {
      b,
      giorni: giorni(b.dal, b.al),
      importo,
      kwh,
      rifEuro: rif.euro,
      rifKwh: rif.kwh,
      extraEuro: Math.max(0, importo - rif.euro),
      extraKwh: kwh == null ? null : Math.max(0, kwh - rif.kwh),
      mancanti: rif.mancanti,
    };
  });
  const totale = righe.reduce((s, r) => s + r.importo, 0);
  const sovra = righe.reduce((s, r) => s + r.extraEuro, 0);
  const gg = righe.reduce((s, r) => s + r.giorni, 0);
  const pompa = (Number(pompaAnno) || 0) * (gg / 365);

  // assegnazione della ricarica
  const ric = {};
  quote.forEach((q) => (ric[q.id] = 0));
  let nonAssegnata = 0;
  righe.forEach((r) => {
    if (ricarica.modo === "quota") {
      ric[ricarica.quotaId] = (ric[ricarica.quotaId] || 0) + r.extraEuro;
      r.assegnata = { [ricarica.quotaId]: r.extraEuro };
    } else {
      const n = {};
      let tot = 0;
      quote.forEach((q) => {
        n[q.id] = notti(ricarica.affitti || affitti, q.famiglia_id, String(r.b.dal).slice(0, 10), String(r.b.al).slice(0, 10));
        tot += n[q.id];
      });
      if (tot === 0) {
        nonAssegnata += r.extraEuro;
        r.assegnata = {};
      } else {
        r.assegnata = {};
        quote.forEach((q) => {
          const v = (r.extraEuro * n[q.id]) / tot;
          ric[q.id] += v;
          r.assegnata[q.id] = v;
        });
      }
    }
  });

  const assegnata = Object.values(ric).reduce((s, v) => s + v, 0);
  const base = totale - pompa - assegnata; // include l'eventuale ricarica senza ospiti
  const perQuota = base / (quote.length || 1);
  const out = quote.map((q) => ({
    q,
    base: arr(perQuota),
    pompa: q.pompa ? arr(pompa) : 0,
    ricarica: arr(ric[q.id] || 0),
  }));
  out.forEach((o) => (o.totale = arr(o.base + o.pompa + o.ricarica)));
  // l'arrotondamento va sulla quota che paga la pompa (o sulla prima)
  const diff = arr(totale - out.reduce((s, o) => s + o.totale, 0));
  if (diff !== 0 && out.length) {
    const t = out.find((o) => o.q.pompa) || out[0];
    t.totale = arr(t.totale + diff);
    t.base = arr(t.base + diff);
  }
  return { righe, totale: arr(totale), sovra: arr(sovra), pompa: arr(pompa), gg, base: arr(base), nonAssegnata: arr(nonAssegnata), quote: out };
}
