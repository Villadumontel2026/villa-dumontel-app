// Voce speciale delle pulizie: "Pulizie generali" = tutte le task dell'elenco (blocca le singole task)
export const GENERALI = "Pulizie generali";

export function nomeGenerali(lang) {
  return lang === "en" ? "General cleaning (all tasks)" : lang === "fr" ? "Grand nettoyage (toutes les tâches)" : "Pulizie generali (tutte le task)";
}

// Elenco delle task di una pulizia; con "Pulizie generali" diventano tutte le task dell'elenco
export function taskDaFare(descrizione, tutteLeTask = []) {
  const el = String(descrizione || "").split(", ").map((x) => x.trim()).filter(Boolean);
  if (!el.includes(GENERALI)) return el;
  const altre = el.filter((x) => x !== GENERALI);
  const tutte = tutteLeTask.map((t) => t.nome_it || t).filter(Boolean);
  return Array.from(new Set([...tutte, ...altre]));
}

// Pulizie "a più giornate" (sotto-conto): fine soggiorno e preparazione dell'alloggio
export const APERTE = ["fine_soggiorno", "preparazione"];
export const eAperta = (sottoTipo) => APERTE.includes(sottoTipo);
export const etichettaTipoPulizia = (sottoTipo) =>
  sottoTipo === "fine_soggiorno"
    ? "fine soggiorno"
    : sottoTipo === "preparazione"
    ? "preparazione alloggio"
    : sottoTipo === "periodica"
    ? "periodica"
    : "tipo da indicare";
