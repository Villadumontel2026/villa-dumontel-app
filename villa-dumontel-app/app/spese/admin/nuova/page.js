"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../../lib/supabaseClient";
import { caricaDocumento } from "../../../../lib/documenti";
import { VOCI_SPESA, BIMESTRI, componiSpesa } from "../../../../lib/categorieSpese";

export default function NuovaSpesaPage() {
  const [caricamento, setCaricamento] = useState(true);
  const [erroreAccesso, setErroreAccesso] = useState(null);
  const [famiglie, setFamiglie] = useState([]);
  const router = useRouter();
  const [file, setFile] = useState([]);
  const [invio, setInvio] = useState(false);
  const [voce, setVoce] = useState("");
  const def = VOCI_SPESA.find((x) => x.id === voce);

  useEffect(() => {
    async function carica() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setErroreAccesso("Devi accedere per vedere questa pagina.");
        setCaricamento(false);
        return;
      }

      const { data: profilo } = await supabase
        .from("profili")
        .select("*")
        .eq("id", session.user.id)
        .single();

      if (!profilo || profilo.ruolo !== "admin") {
        setErroreAccesso("Questa pagina e' riservata all'amministratore.");
        setCaricamento(false);
        return;
      }

      const { data: famiglieData } = await supabase.from("famiglie").select("*");
      setFamiglie(famiglieData || []);

      setCaricamento(false);
    }

    carica();
  }, []);

  async function registraSpesa(e) {
    e.preventDefault();
    const form = e.target;
    const famiglia_id = form.famiglia_id.value;
    const val = (n) => (form[n] ? form[n].value : "");
    const comp = componiSpesa(def, {
      bimestre: val("bimestre"), mese: val("mese"), da: val("da"), a: val("a"),
      rata: val("rata"), quale: val("quale"), dettaglio: val("dettaglio"),
    });
    if (comp.errore) {
      alert(comp.errore);
      return;
    }
    const oggetto = comp.oggetto;
    const data = form.data.value;
    const importo = parseFloat(form.importo.value);
    const note = form.note.value;
    const anno_riferimento = parseInt(form.anno_riferimento.value, 10) || parseInt(data.slice(0, 4), 10);

    setInvio(true);
    const { data: nuova, error } = await supabase
      .from("spese_famiglia")
      .insert({ famiglia_id, oggetto, data, importo, note, anno_riferimento, voce: def.id, periodo: comp.periodo })
      .select()
      .single();

    if (error) {
      setInvio(false);
      alert("Errore: " + error.message);
      return;
    }
    const errori = [];
    for (const f of file) {
      const r = await caricaDocumento(f, { categoria: "fattura", visibilita: "admin", spesaIds: [nuova.id] });
      if (r.errore) errori.push(f.name + ": " + r.errore);
    }
    setInvio(false);
    if (errori.length) alert("Spesa registrata, ma alcuni allegati non sono stati caricati:\n" + errori.join("\n"));
    router.push("/spese/admin");
  }

  if (caricamento) {
    return (
      <main>
        <p>Caricamento...</p>
      </main>
    );
  }

  if (erroreAccesso) {
    return (
      <main>
        <div className="card">
          <p>{erroreAccesso}</p>
          <p>
            <a href="/login" className="btn">Vai al login</a>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main>
      <p>
        <a href="/spese/admin" className="btn btn-light">&larr; Spese</a>
      </p>
      <h1>Aggiungi una spesa</h1>

      <div className="card">
        <form onSubmit={registraSpesa}>
          <label>
            Famiglia
            <select name="famiglia_id" required>
              {famiglie.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Categoria
            <select value={voce} onChange={(e) => setVoce(e.target.value)} required>
              <option value="">Scegli...</option>
              <optgroup label="Periodiche">
                {VOCI_SPESA.filter((x) => x.gruppo === "periodiche").map((x) => (
                  <option key={x.id} value={x.id}>{x.it}</option>
                ))}
              </optgroup>
              <optgroup label="A evento">
                {VOCI_SPESA.filter((x) => x.gruppo === "evento").map((x) => (
                  <option key={x.id} value={x.id}>{x.it}</option>
                ))}
              </optgroup>
            </select>
          </label>
          {def && def.periodo === "bimestre" && (
            <label>
              Mesi di consumo
              <select name="bimestre" required defaultValue="">
                <option value="">Scegli...</option>
                {BIMESTRI.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </label>
          )}
          {def && def.periodo === "mese" && (
            <label>
              Mese
              <input type="month" name="mese" required />
            </label>
          )}
          {def && def.periodo === "da_a" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
              <label>
                Dal mese
                <input type="month" name="da" required />
              </label>
              <label>
                Al mese
                <input type="month" name="a" required />
              </label>
            </div>
          )}
          {def && def.periodo === "rata" && (
            <>
              {def.chiediNome && (
                <label>
                  Quale imposta (es. IMU)
                  <input type="text" name="quale" required />
                </label>
              )}
              <label>
                Rata
                <select name="rata" required defaultValue="">
                  <option value="">Scegli...</option>
                  <option value="1">1ª rata</option>
                  <option value="2">2ª rata</option>
                  <option value="3">3ª rata</option>
                  <option value="unica">Unica</option>
                </select>
              </label>
            </>
          )}
          {def && def.periodo === "nessuno" && (
            <label>
              Dettaglio (facoltativo, es. fornitore)
              <input type="text" name="dettaglio" />
            </label>
          )}
          {def && def.periodo === "libero" && (
            <label>
              Di che spesa si tratta
              <input type="text" name="dettaglio" required />
            </label>
          )}
          <label>
            Data
            <input type="date" name="data" required />
          </label>
          <label>
            Anno di riferimento (lascia vuoto = anno della data)
            <input type="number" name="anno_riferimento" min="2020" max="2100" placeholder="es. 2025" />
          </label>
          <label>
            Importo (&euro;)
            <input type="number" step="0.01" name="importo" required />
          </label>
          <label>
            Note
            <textarea name="note"></textarea>
          </label>
          <div style={{ marginBottom: "1rem" }}>
            <p style={{ margin: "0 0 0.4rem", fontWeight: 600 }}>Allegati (facoltativi)</p>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <label className="btn btn-light" style={{ cursor: "pointer", margin: 0 }}>
                Scatta foto
                <input type="file" accept="image/*" capture="environment" hidden
                  onChange={(e) => { setFile([...file, ...Array.from(e.target.files || [])]); e.target.value = ""; }} />
              </label>
              <label className="btn btn-light" style={{ cursor: "pointer", margin: 0 }}>
                Foto / file
                <input type="file" accept="application/pdf,image/*" multiple hidden
                  onChange={(e) => { setFile([...file, ...Array.from(e.target.files || [])]); e.target.value = ""; }} />
              </label>
            </div>
            {file.map((f, i) => (
              <p key={i} className="descrizione" style={{ margin: "0.3rem 0 0" }}>
                {f.name}{" "}
                <button type="button" className="btn btn-light" onClick={() => setFile(file.filter((_, j) => j !== i))}>Togli</button>
              </p>
            ))}
          </div>
          <button type="submit" className="btn" disabled={invio}>
            {invio ? "Salvataggio..." : "Registra spesa"}
          </button>
        </form>
      </div>
    </main>
  );
}
