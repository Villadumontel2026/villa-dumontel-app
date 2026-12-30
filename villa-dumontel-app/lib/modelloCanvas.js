// Disegna il modello di comunicazione su un canvas (stessa impaginazione dell'anteprima) e lo trasforma in PDF.
// Cosi' la stampa non dipende dalla pagina web: funziona uguale da computer e da telefono.

function righe(ctx, testo, larghezza) {
  const out = [];
  String(testo || "").split("\n").forEach((riga) => {
    if (!riga.trim()) return out.push("");
    let cur = "";
    riga.split(/\s+/).forEach((w) => {
      const prova = cur ? cur + " " + w : w;
      if (ctx.measureText(prova).width <= larghezza || !cur) cur = prova;
      else {
        out.push(cur);
        cur = w;
      }
    });
    out.push(cur);
  });
  return out;
}

export async function disegnaModello(o, dpi = 200) {
  const { f, hex, titolo, paragrafi, qr, qrPath, qrViewBox, url, fontTesto, dimTestoMm, mano, firma, luogoData } = o;
  const s = dpi / 25.4; // pixel per mm
  const W = Math.round(f.w * s);
  const H = Math.round(f.h * s);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  try {
    await Promise.all([
      document.fonts.load("600 20px Fraunces"),
      document.fonts.load("20px Fraunces"),
      document.fonts.load("italic 20px Fraunces"),
      document.fonts.load("500 20px Caveat"),
    ]);
  } catch (e) {}
  const serif = "'Fraunces', Georgia, serif";
  const corsivo = mano ? "'Caveat', 'Segoe Script', cursive" : serif;

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, W, H * 0.03);
  ctx.fillRect(0, H - H * 0.03, W, H * 0.03);
  ctx.strokeStyle = hex;
  ctx.lineWidth = Math.max(1, s * 0.26);
  ctx.globalAlpha = 0.55;
  [H * 0.045, H - H * 0.045].forEach((yy) => {
    ctx.beginPath();
    ctx.moveTo(W * 0.09, yy);
    ctx.lineTo(W * 0.91, yy);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  const padT = H * 0.08;
  const cw = W - 2 * W * 0.11;
  ctx.textBaseline = "top";
  ctx.textAlign = "center";
  let y = padT;

  // intestazione con le lettere spaziate
  const hs = f.w * 0.045 * s;
  ctx.font = `600 ${hs}px ${serif}`;
  ctx.fillStyle = hex;
  const nome = "VILLA DUMONTEL";
  const sp = hs * 0.32;
  const larg = [...nome].reduce((t, c) => t + ctx.measureText(c).width + sp, -sp);
  let xx = W / 2 - larg / 2;
  ctx.textAlign = "left";
  [...nome].forEach((c) => {
    ctx.fillText(c, xx, y);
    xx += ctx.measureText(c).width + sp;
  });
  ctx.textAlign = "center";
  y += hs * 1.2 + H * 0.02;
  ctx.beginPath();
  ctx.moveTo(W / 2 - (W * 0.12) / 2, y);
  ctx.lineTo(W / 2 + (W * 0.12) / 2, y);
  ctx.stroke();
  y += H * 0.05;

  // firma in fondo
  const fs = f.w * 0.05 * s;
  const ls = f.w * 0.03 * s;
  const altFirma = fs * 1.2 + (luogoData ? ls * 1.2 + s * 1 : 0);
  const firmaTop = H - padT - H * 0.03 - altFirma;

  // corpo: misura i blocchi per centrarli
  const ts = f.w * 0.075 * s;
  ctx.font = `${ts}px ${serif}`;
  const righeTitolo = titolo ? righe(ctx, titolo, cw) : [];
  const hTitolo = titolo ? righeTitolo.length * ts * 1.15 + H * 0.035 : 0;
  const qrSize = W * 0.42;
  const hQr = qr ? qrSize + H * 0.03 : 0;
  const ps = dimTestoMm * (f.w / 148) * s;
  ctx.font = `${mano ? "500 " : ""}${ps}px ${fontTesto}`;
  const blocchi = paragrafi.map((p) => righe(ctx, p, cw));
  const hPar = blocchi.reduce((t, b) => t + b.length * ps * 1.45 + H * 0.02, 0);
  const us = f.w * 0.026 * s;
  const hUrl = qr ? us * 1.2 + H * 0.01 : 0;
  const totale = hTitolo + hQr + hPar + hUrl;
  let by = y + Math.max(0, (firmaTop - H * 0.03 - y - totale) / 2);

  if (titolo) {
    ctx.font = `${ts}px ${serif}`;
    ctx.fillStyle = hex;
    righeTitolo.forEach((r) => {
      ctx.fillText(r, W / 2, by);
      by += ts * 1.15;
    });
    by += H * 0.035;
  }
  if (qr) {
    const [, , vw, vh] = qrViewBox.split(" ").map(Number);
    const vbW = vw + 4;
    const vbH = vh + 4;
    ctx.save();
    ctx.translate(W / 2 - qrSize / 2, by);
    ctx.scale(qrSize / vbW, qrSize / vbH);
    ctx.translate(2, 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-2, -2, vbW, vbH);
    ctx.fillStyle = hex;
    ctx.fill(new Path2D(qrPath));
    ctx.restore();
    by += qrSize + H * 0.03;
  }
  ctx.font = `${mano ? "500 " : ""}${ps}px ${fontTesto}`;
  ctx.fillStyle = "#2a2a26";
  blocchi.forEach((b) => {
    b.forEach((r) => {
      ctx.fillText(r, W / 2, by);
      by += ps * 1.45;
    });
    by += H * 0.02;
  });
  if (qr) {
    ctx.font = `${us}px ${serif}`;
    ctx.fillStyle = "#777";
    ctx.fillText(String(url).replace("https://", ""), W / 2, by + H * 0.01);
  }

  // firma
  ctx.font = `italic ${fs}px ${corsivo}`;
  ctx.fillStyle = hex;
  ctx.fillText(firma, W / 2, firmaTop);
  if (luogoData) {
    ctx.font = `italic ${ls}px ${serif}`;
    ctx.fillStyle = "#777";
    ctx.fillText(luogoData, W / 2, firmaTop + fs * 1.2 + s * 1);
  }
  return canvas;
}

// PDF a pagina singola con l'immagine JPEG a tutta pagina (dimensioni in mm)
export function creaPdf(jpeg, wPx, hPx, wMm, hMm) {
  const enc = new TextEncoder();
  const parti = [];
  const off = [];
  let len = 0;
  const push = (u8) => {
    parti.push(u8);
    len += u8.length;
  };
  const str = (t) => push(enc.encode(t));
  const pt = (mm) => ((mm * 72) / 25.4).toFixed(2);
  const obj = (n, corpo) => {
    off[n] = len;
    str(`${n} 0 obj\n${corpo}\nendobj\n`);
  };
  str("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(wMm)} ${pt(hMm)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  const contenuto = `q ${pt(wMm)} 0 0 ${pt(hMm)} 0 0 cm /Im0 Do Q`;
  obj(4, `<< /Length ${contenuto.length} >>\nstream\n${contenuto}\nendstream`);
  off[5] = len;
  str(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  str("\nendstream\nendobj\n");
  const xref = len;
  let x = "xref\n0 6\n0000000000 65535 f \n";
  for (let n = 1; n <= 5; n++) x += String(off[n]).padStart(10, "0") + " 00000 n \n";
  str(x + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(len);
  let p = 0;
  parti.forEach((u) => {
    out.set(u, p);
    p += u.length;
  });
  return out;
}
