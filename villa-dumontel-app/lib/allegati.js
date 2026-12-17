import { supabase } from "./supabaseClient";

const BUCKET = "allegati_prenotazioni";

function nomeSicuro(nome) {
  return String(nome || "file")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .slice(-80);
}

// Admin: carica uno o piu' file e li collega alla prenotazione. Ritorna un messaggio di errore o null.
export async function salvaAllegati(files, { richiesta_id, famiglia_id, visibile_ospite = true }) {
  for (const f of files || []) {
    const id = (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).slice(0, 12);
    const percorso = `${richiesta_id}/${id}-${nomeSicuro(f.name)}`;
    const up = await supabase.storage.from(BUCKET).upload(percorso, f, { contentType: f.type || undefined, upsert: false });
    if (up.error) return up.error.message;
    const { error } = await supabase
      .from("richieste_allegati")
      .insert({ richiesta_id, famiglia_id, nome: f.name, percorso, mime: f.type || null, visibile_ospite });
    if (error) {
      await supabase.storage.from(BUCKET).remove([percorso]);
      return error.message;
    }
  }
  return null;
}

export async function urlAllegato(percorso) {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(percorso, 3600);
  return data ? data.signedUrl : null;
}

export async function eliminaAllegato(a) {
  const { error } = await supabase.from("richieste_allegati").delete().eq("id", a.id);
  if (error) return error.message;
  await supabase.storage.from(BUCKET).remove([a.percorso]);
  return null;
}
