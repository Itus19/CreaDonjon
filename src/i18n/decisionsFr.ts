import type { SimEvent } from "@/src/core/worldgen/history/sim/journal";
import type { Decideur, GenreDeSiege } from "@/src/core/worldgen/sieges";
import { raisonVraie } from "./mobilesFr";

/** V4-364 — ce qu'une personne en place a décidé, et pourquoi. Pour le MJ seul : la vraie raison n'est jamais publique (règle 5). */
const QUI: Readonly<Partial<Record<GenreDeSiege, string>>> = { throne: "la personne qui règne", command: "la personne qui commande l'armée", house: "une grande maison", heir: "une personne écartée du trône" };
const SAISONS = ["Au printemps", "En été", "À l'automne", "En hiver"] as const;
/** Ce qui donne raison à une décision, d'après le genre du fait au journal. */
const FONDEMENT: Readonly<Record<string, string>> = {
  war_end: "la guerre finie", town_taken: "la ville prise", violence: "le sang versé", famine: "la famine commencée", drought: "la sécheresse", epidemic: "l'épidémie", locusts: "les sauterelles", fire: "l'incendie",
  vice_policy: "le commerce interdit", pact_broken: "le pacte rompu", ruler_death: "le trône vide", uprising: "la révolte", independence: "la sécession", state_birth: "la sécession", succession: "la succession disputée", shared_rite: "le rite profané",
};

function quoi(e: SimEvent, nomDEtat: (id: string) => string): string | null {
  switch (e.kind) {
    case "war":
      return `la guerre contre ${e.defenders[0] === undefined ? "un voisin" : nomDEtat(e.defenders[0])}`;
    case "succession":
      return e.outcome === "marriage" ? "une union entre deux maisons qui règnent" : "de disputer le trône";
    case "edict":
      return "un édit";
    case "violence":
      return e.form === "purge" ? "une purge" : "de laisser massacrer";
    case "pact_broken":
      return e.reason === "absent" ? "de ne pas venir quand un pacte l'exigeait" : null;
    default:
      return null;
  }
}

/** La ligne du MJ ; `null` quand ce fait n'est pas une décision du présent. */
export function phraseDeLaDecision(e: SimEvent, par: Decideur, nomDEtat: (id: string) => string): string | null {
  const objet = quoi(e, nomDEtat);
  if (par.saison === undefined || objet === null) return null;
  const [genre = "", annee = ""] = (par.fondement?.[0] ?? "").split(":");
  const fait = FONDEMENT[genre];
  return `${SAISONS[par.saison] ?? SAISONS[0]}, ${QUI[par.genre] ?? "une personne en place"} décide ${objet}, ${raisonVraie(par.raisons[0] ?? "hold")}.${fait ? ` Ce qui lui donne raison : ${fait}${annee === String(e.year) ? " cette année-là" : ` en l'an ${annee}`}.` : ""}`;
}
