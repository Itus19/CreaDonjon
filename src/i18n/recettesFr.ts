import type { SortsDeVille } from "@/src/core/worldgen/sortsDeLaVille";
import { formatCpFr } from "@/src/i18n/fr";
import type { RefusDeDecouverte } from "@/src/server/services/recettes";
import { EFFORT_FR, refusDeComposerFr } from "@/src/i18n/magieFr";

/** V5-32 — les recettes, dites en mots : lancer en points, découvrir, étudier. */
const points = (n: number): string => `${n} point${n > 1 ? "s" : ""} de magie`;
const nombre = (h: number): string => String(h).replace(".", ",");

export const RECETTES_FR = {
  paye: (qui: string, sort: string, n: number, reste: number, naturel: boolean) => (!naturel ? `${qui} lance ${sort} : ${points(n)}, il en reste ${reste}.` : `${qui} lance ${sort} sans rien puiser : ce sort lui est devenu naturel.`),
  rituel: (qui: string, sort: string, heures: number, aides: readonly { nom: string; points: number }[]) => `${qui} mène un rituel de ${heures} heure${heures > 1 ? "s" : ""} pour lancer ${sort}${aides.length > 0 ? `, avec ${aides.map((a) => `${a.nom} (${points(a.points)})`).join(", ")}` : ""}.`,
  source_naturelle: "La magie sourd de cette terre : elle porte le sort plus haut.",
  force: (qui: string, total: number, dd: number, tenu: boolean) => `${qui} force sa magie : Volonté ${total} contre ${dd}, ${tenu ? "le sort tient" : "le sort se brise et se retourne"}.`,
  decouverte: (qui: string, nom: string, total: number, dd: number, trouve: boolean) => `${qui} cherche ${nom} : Arcanes ${total} contre ${dd}, ${trouve ? "le sort est trouvé" : "le sort échappe et se retourne"}.`,
  /** V5-33 — un sort cherché depuis le fil, sans passer par l'atelier. */
  pasCompris: "Aucune magie connue du personnage ne répond à ces mots. L'atelier de l'onglet Grimoire montre ce qu'il peut composer.",
  temps: (heures: number) => `L'essai a pris ${heures} heure${heures > 1 ? "s" : ""}.`,
  nomParDefaut: (pouvoir: string, element: string) => `${pouvoir.charAt(0).toUpperCase()}${pouvoir.slice(1)} (${element})`,
  perdus: (n: number, reste: number) => (n > 0 ? `${points(n)} ${n > 1 ? "dépensés" : "dépensé"}, il en reste ${reste}.` : "Aucun point dépensé."),
  contrecoup: (label: string, degats: number) => `Contrecoup : ${label.toLowerCase()}${degats > 0 ? `, ${degats} dégât${degats > 1 ? "s" : ""}` : ""}.`,
  horsDePortee: (qui: string, sort: string) => `${qui} n'a pas de quoi lancer ${sort}.`,
  auteur: (qui: string) => `Découvert par ${qui}.`,
  pasDePersonne: (qui: string, sort: string) => `${qui} ne connaît pas ce sort : ${sort}.`,
  source: (sort: string) => `Il faut quelqu'un qui connaisse ce sort, ou un parchemin où il est écrit : ${sort}.`,
  /** V5-38 — la ville tient ce sort, mais y a mis la magie au ban. */
  banni: (sort: string) => `Des gens d'ici connaissent ce sort, mais la magie est au ban : personne n'ose l'enseigner. ${sort} attendra.`,
  rien: (sort: string) => `Le personnage n'a plus rien à en apprendre ainsi : ${sort}.`,
  etude: (p: { sort: string; jours: number; heures: number; appris: boolean; affine: 0 | 1 | 2; change: boolean; cp: number }) =>
    `${p.jours > 1 ? `${p.jours} journées` : "Une journée"} d'étude. ${p.sort} : ${nombre(p.heures)} h.${p.appris ? " Le personnage sait désormais le lancer." : ""}${p.change && p.affine > 0 ? ` Il lui coûte ${p.affine === 1 ? "un point" : "deux points"} de moins qu'à ses débuts.` : ""}${p.cp > 0 ? ` Les leçons ont coûté ${formatCpFr(p.cp)}.` : ""}`,
};

export function refusDeDecouverteFr(r: RefusDeDecouverte): string {
  switch (r.raison) {
    case "introuvable":
      return "Fiche de personnage introuvable ou sans ruleset résolvable.";
    case "magie_des_regles":
      return "Dans cette partie, la magie vient des sorts du jeu de règles : on n'en compose pas.";
    case "en_combat":
      return "On ne cherche pas un sort nouveau en plein combat.";
    case "regles_fermees":
      return "Un sort nouveau s'inscrit dans les règles de la partie : seule la personne qui les tient peut le faire, et tant qu'elles ne sont pas publiées.";
    case "composition":
      return refusDeComposerFr(r.refus);
    case "trop_haut":
      return EFFORT_FR.refus(r.de);
    case "sans_points":
      return `Il faut ${points(r.points)}, et il en reste ${r.reste}.`;
  }
}

/** V5-38 — ce que la page d'une ville dit au MJ des sorts qu'elle tient de son histoire. */
export function phraseDesSorts(s: SortsDeVille): string {
  const tenus = s.known.length === 0 ? "On n'y connaît plus aucun sort." : `On y connaît ${s.known.length === 1 ? "un sort" : `${s.known.length} sorts`} : ${s.known.map(([, nom]) => nom).join(", ")}.`;
  const trouves = (s.found ?? []).map(([nom, annee, qui]) => `${nom}, par ${qui}, en l'an ${annee}`);
  return trouves.length > 0 ? `${tenus} Trouvés ici : ${trouves.join(" ; ")}.` : tenus;
}
