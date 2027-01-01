import type { PrixDuGeste, RefusDEnchanter } from "@/src/core/butin/enchanter";
import { formatCpFr } from "@/src/i18n/fr";

/** V4-412 — enchanter, défaire et étudier un objet, dits en mots. */
const points = (n: number): string => `${n} point${n > 1 ? "s" : ""} de magie`;
const jours = (n: number): string => (n > 1 ? `${n} journées` : "Une journée");

export const ENCHANTER_FR = {
  prix: (p: Pick<PrixDuGeste, "jours" | "points">): string => (p.jours > 1 ? `${p.jours} jours, ${p.points} point${p.points > 1 ? "s" : ""} par jour` : `1 jour, ${p.points} point${p.points > 1 ? "s" : ""}`),
  essai: (qui: string, nom: string, total: number, dd: number, reussi: boolean): string => `${qui} cherche comment poser ${nom} : Arcanes ${total} contre ${dd}, ${reussi ? "la magie prend" : "elle se retourne"}.`,
  matieres: (cp: number): string => `Matières rares : ${formatCpFr(cp)}.`,
  pose: (p: { objet: string; nom: string; texte: string; jours: number; points: number }): string => `${jours(p.jours)} de travail : ${p.objet} porte désormais ${p.nom} (${p.texte}). ${points(p.points)[0]!.toUpperCase()}${points(p.points).slice(1)} ${p.points > 1 ? "dépensés" : "dépensé"}${p.jours > 1 ? " chaque jour" : ""}.`,
  rate: (p: { objet: string; defaut: string | null; gemme: boolean }): string => (p.gemme ? `La pierre se fêle : ${p.objet} ne portera plus de magie.` : p.defaut ? `${p.objet} en garde un défaut : ${p.defaut}.` : `${p.objet} n'en garde rien.`),
  defait: (p: { objet: string; nom: string; jours: number }): string => `${jours(p.jours)} de travail : ${p.objet} a perdu ${p.nom}.`,
  etudie: (p: { objet: string; nom: string; jours: number; sort: string | null; fermees: boolean }): string =>
    `${jours(p.jours)} d'étude sur ${p.objet} : le personnage sait désormais poser ${p.nom} sans tâtonner.${p.sort ? ` Il en tire un sort : ${p.sort}.` : p.fermees ? " Un sort s'en tirerait, mais il ne peut pas s'inscrire dans les règles de cette partie." : ""}`,
  origine: (qui: string): string => `Tiré d'un objet enchanté par ${qui}.`,
  dejaSu: (nom: string): string => `Le personnage connaît déjà la recette : ${nom}.`,
  etudeDUnDefaut: "Un défaut n'a pas de recette : c'est une magie qui a mal tourné.",
  magieDesRegles: "Dans cette partie, la magie vient des sorts du jeu de règles : un objet magique se fabrique à l'Atelier, avec ses outils.",
  jamaisPratique: "Il faut d'abord avoir pratiqué la magie.",
  bourse: (faut: number, reste: number): string => `Les matières rares coûtent ${formatCpFr(faut)} ; la bourse n'a que ${formatCpFr(reste)}.`,
  sansPoints: (faut: number, reste: number): string => `Il faut ${points(faut)} par jour, et il en reste ${reste}.`,
  tropHaut: (de: number): string => `C'est trop haut : même le plus long rituel laisserait ${de} niveau${de > 1 ? "x" : ""} à gagner dans la plus faible des compétences engagées.`,
  change: "Le sac a changé pendant le travail : rien n'a été compté, recommence.",
} as const;

export function refusDEnchanterFr(r: RefusDEnchanter, objet: string): string {
  switch (r.cause) {
    case "gone":
      return "Cet objet n'est plus dans le sac.";
    case "several":
      return `${objet} : il y en a plusieurs sur la même ligne, il faut en séparer un.`;
    case "no_base":
      return `${objet} : rien n'y tient une magie.`;
    case "relic":
      return `${objet} : une relique garde sa magie telle qu'elle est.`;
    case "official_magic":
      return `${objet} porte déjà une magie qui ne se compose pas.`;
    case "unknown_magic":
      return `${objet} : il faut d'abord reconnaître tout ce que cet objet porte.`;
    case "rough_gem":
      return `${objet} : une pierre brute ne tient aucune magie, il faut d'abord la tailler.`;
    case "cracked_gem":
      return `${objet} : une pierre fêlée ne tient plus de magie.`;
    case "gem_taken":
      return `${objet} : une pierre ne tient qu'une magie.`;
    case "gem_capacity":
      return `${objet} ne contient pas tant de magie : ${r.poids} points, pour une capacité de ${r.capacite}.`;
    case "not_there":
      return `${objet} ne porte pas cette magie.`;
    case "awakened":
      return `${objet} s'est éveillé de lui-même : personne ne peut lui ôter cela.`;
    case "recipe":
      switch (r.refus.cause) {
        case "over_capacity":
          return `${objet} ne peut pas porter plus de magie : ${r.refus.employee} points avec ${r.nom}, pour une capacité de ${r.refus.capacite}.`;
        case "same_family":
          return `${objet} a déjà une magie de cette sorte : il faut d'abord la défaire.`;
        default:
          return `${r.nom} n'agit pas sur un objet de ce genre.`;
      }
  }
}
