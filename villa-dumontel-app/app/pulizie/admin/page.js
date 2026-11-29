"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { dmy } from "../../../lib/i18n";
import ProcessoPulizie from "../../components/ProcessoPulizie";

export default function PaginaAdminPulizie() {
  const [caricamento, setCaricamento] = useState(true);
  const [erroreAccesso, setErroreAccesso] = useState(null);
  const [turniDaApprovare, setTurniDaApprovare] = useState([]);

  async function caricaTurniDaApprovare() {
    const { data } = await supabase
      .from("turni_pulizia")
      .select("*, alloggi(nome), collaboratori(nome)")
      .eq("stato", "da approvare")
      .order("data", { ascending: false });
    // i turni collegati a una richiesta si gestiscono in "Pulizie da seguire"
    setTurniDaApprovare((data || []).filter((x) => !x.richiesta_id));
  }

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

      await caricaTurniDaApprovare();
      setCaricamento(false);
    }

    carica();
  }, []);

  async function approvaTurno(id) {
    const turno = turniDaApprovare.find((x) => x.id === id);
    const { error } = await supabase
      .from("turni_pulizia")
      .update({ stato: "approvato" })
      .eq("id", id);
    if (!error && turno?.richiesta_id) {
      await supabase.from("richieste").update({ stato: "completata" }).eq("id", turno.richiesta_id);
    }
    if (error) {
      alert("Errore: " + error.message);
      return;
    }
    await caricaTurniDaApprovare();
  }

  async function rifiutaTurno(id) {
    const turno = turniDaApprovare.find((x) => x.id === id);
    const { error } = await supabase
      .from("turni_pulizia")
      .update({ stato: "rifiutato" })
      .eq("id", id);
    if (!error && turno?.richiesta_id) {
      // la pulizia torna alla collaboratrice, che puo' riconfermare
      await supabase.from("richieste").update({ convalidata_il: null }).eq("id", turno.richiesta_id);
    }
    if (error) {
      alert("Errore: " + error.message);
      return;
    }
    await caricaTurniDaApprovare();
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
      <h1>Pulizie</h1>

      <p style={{ marginBottom: "1.5rem" }}>
        <a href="/pulizie/admin/nuova" className="btn">
          + Nuova prenotazione pulizie
        </a>
      </p>

      <ProcessoPulizie />

      <div style={{ display: "grid", gap: "0.75rem", marginBottom: "2rem" }}>
        <a href="/pulizie/admin/collaboratrici" className="card" style={{ display: "block" }}>
          <h2 style={{ marginBottom: "0.25rem" }}>Collaboratrici</h2>
          <p className="muted" style={{ margin: 0 }}>
            Saldo e versamenti verso chi fa le pulizie
          </p>
        </a>
        <a href="/pulizie/admin/zone" className="card" style={{ display: "block" }}>
          <h2 style={{ marginBottom: "0.25rem" }}>Zone degli alloggi</h2>
          <p className="muted" style={{ margin: 0 }}>
            Camere, soggiorno, cucina: le zone tra cui scegliere nelle richieste di pulizia
          </p>
        </a>
        <a href="/pulizie/admin/task" className="card" style={{ display: "block" }}>
          <h2 style={{ marginBottom: "0.25rem" }}>Lista dei task</h2>
          <p className="muted" style={{ margin: 0 }}>
            Aggiungi, modifica o togli le attivit&agrave; tra cui scegliere nelle pulizie
          </p>
        </a>
        <a href="/pulizie/admin/storico" className="card" style={{ display: "block" }}>
          <h2 style={{ marginBottom: "0.25rem" }}>Storico turni</h2>
          <p className="muted" style={{ margin: 0 }}>
            Tutti i turni, compresi quelli storici
          </p>
        </a>
      </div>

      <h2>
        Turni da validare{" "}
        <span className="muted" style={{ fontWeight: 400 }}>
          ({turniDaApprovare.length})
        </span>
      </h2>
      {turniDaApprovare.length === 0 && (
        <p className="muted">Nessun turno in attesa.</p>
      )}
      {turniDaApprovare.length > 0 && (
        <div className="card">
          {turniDaApprovare.map((t) => (
            <div key={t.id} className="richiesta-item">
              <span className="badge badge-nuova">da validare</span>{" "}
              <strong>{t.collaboratori?.nome}</strong> &mdash; {t.alloggi?.nome}{" "}
              &mdash; {dmy(t.data)}{t.ora_inizio ? " alle " + String(t.ora_inizio).slice(0, 5) : ""} &mdash; {t.ore} ore
              {(t.attivita || t.note) && (
                <p className="descrizione">
                  {t.attivita}
                  {t.attivita && t.note ? " — " : ""}
                  {t.note}
                </p>
              )}
              <div className="stato-actions">
                <button className="btn" onClick={() => approvaTurno(t.id)}>
                  Valida
                </button>{" "}
                <button className="btn" onClick={() => rifiutaTurno(t.id)}>
                  Rifiuta
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
