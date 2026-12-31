import type { CauseDeDepart, GesteDEmploi, RefusDEmploi, SaisonDesGens } from "@/src/core/fonctions/employer";
import type { Employe } from "@/src/core/fonctions/fonction";
import { formatCpFr } from "./fr";

/** V4-296 (`specs/societes.md` §12.2) — les gens que le personnage emploie, en mots : ce que le moteur a décidé, et les phrases que l'écran propose. */

const CAUSE: Readonly<Record<CauseDeDepart, string>> = {
  death: "n'est plus de ce monde", gone: "a quitté la ville", prison: "est en prison", no_room: "n'a plus d'établi et s'en va", unpaid: "s'en va : ses gages ne sont pas payés", low_wages: "s'en va : on paie mieux ailleurs",
  hard_conditions: "s'en va : le travail est trop dur", illness: "tombe malade et ne revient pas", better_place: "a trouvé une meilleure place",
};
const PLURIEL: Readonly<Record<CauseDeDepart, string>> = {
  death: "ne sont plus de ce monde", gone: "ont quitté la ville", prison: "sont en prison", no_room: "n'ont plus d'établi et s'en vont", unpaid: "s'en vont : leurs gages ne sont pas payés", low_wages: "s'en vont : on paie mieux ailleurs",
  hard_conditions: "s'en vont : le travail est trop dur", illness: "tombent malades et ne reviennent pas", better_place: "ont trouvé une meilleure place",
};
const enListe = (mots: readonly string[]) => (mots.length < 2 ? (mots[0] ?? "") : `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`);

/** Un départ par cause ; un vol se dit à part, avec son nom. */
export function phrasesDesDeparts(partis: SaisonDesGens["partis"]): string[] {
  const causes = [...new Set(partis.map((p) => p.cause))];
  return [
    ...causes.map((c) => {
      const noms = partis.filter((p) => p.cause === c).map((p) => p.qui.nom);
      return `${enListe(noms)} ${noms.length === 1 ? CAUSE[c] : PLURIEL[c]}.`;
    }),
    ...partis.filter((p) => p.voleCp > 0).map((p) => `${p.qui.nom} a emporté de quoi se payer en partant : il manque ${formatCpFr(p.voleCp)}.`),
  ];
}
export const phraseDesFormes = (formes: readonly Employe[]): string => `${enListe(formes.map((e) => `${e.nom} ${e.talent === "high" ? "excelle désormais dans son métier" : "connaît désormais son métier"}`))}.`;
export const phraseDeLArret = (combien: number): string => (combien === 1 ? "Le travail s'est arrêté : on réclame, et on n'est pas entendu." : `Le travail s'est arrêté ${combien} saisons : on réclame, et on n'est pas entendu.`);
export const phraseDesDemandes = (gens: readonly Employe[]): string => {
  const pour = (d: Employe["demande"]) => gens.filter((e) => e.demande === d).map((e) => e.nom);
  const [gages, rythme] = [pour("wages"), pour("conditions")];
  const dit = (noms: string[], quoi: string) => (noms.length === 0 ? [] : [`${enListe(noms)} ${noms.length === 1 ? "réclame" : "réclament"} ${quoi}.`]);
  return [...dit(gages, "de meilleurs gages"), ...dit(rythme, "un travail moins dur")].join(" ");
};

const REFUS: Readonly<Record<RefusDEmploi, (qui: string) => string>> = {
  place: () => "Il n'y a plus d'établi libre : personne de plus ne peut travailler là.",
  deja: (q) => `${q} travaille déjà pour le personnage.`,
  enfant: (q) => `${q} est trop jeune : le personnage n'embauche pas d'enfant.`,
  pas_libre: (q) => `${q} n'est pas libre de s'engager : quelqu'un d'autre décide de son travail.`,
  hostile: (q) => `${q} refuse de travailler pour le personnage.`,
  en_place: (q) => `${q} a déjà une bonne place, et ne la quitterait que pour de meilleurs gages.`,
};
const TALENT: Readonly<Record<Employe["talent"], string>> = { low: "débute dans le métier", fair: "connaît son métier", high: "excelle dans son métier" };
const GAGES: Readonly<Record<string, string>> = { low: "plus bas que l'usage", usual: "au prix d'usage", high: "plus hauts que l'usage" };
const RYTHME: Readonly<Record<string, string>> = { hard: "soutenu", usual: "ordinaire", kind: "doux" };

export const EMPLOI_FR = {
  nom: "Tes gens",
  refus: (r: RefusDEmploi, qui: string) => REFUS[r](qui),
  sansAtelier: "Pour embaucher, il faut une échoppe à soi, ici, qui ne soit pas louée.",
  embauche: (e: Employe, parSaison: number) => `Le personnage embauche ${e.nom}, qui ${TALENT[e.talent]} : ${formatCpFr(parSaison)} par saison.`,
  renvoie: (qui: string) => `Le personnage renvoie ${qui}. Les autres s'en inquiètent.`,
  renvoieSeul: (qui: string) => `Le personnage renvoie ${qui}.`,
  accorde: "Le personnage accorde ce que ses gens réclamaient.",
  rienDemande: "Personne ne réclame rien en ce moment.",
  personne: "Le personnage n'emploie personne ici.",
  dejaCela: "C'est déjà le cas.",
  gages: (cran: string) => `Les gages de ses gens sont désormais ${GAGES[cran]}.`,
  rythme: (cran: string) => `Le rythme de travail est désormais ${RYTHME[cran]}.`,
} as const;

export interface LigneDEmploi {
  /** V4-299 : la fonction dont parle la ligne, si c'en est une ; elle va alors dans « Mes charges ». */
  id?: string;
  ville?: string;
  texte: string;
  gestes: { cle: GesteDEmploi; phrase: string }[];
}
export const PHRASE_DEMPLOI: Readonly<Record<Exclude<GesteDEmploi, "renvoyer">, string>> = {
  embaucher: "J'embauche quelqu'un pour mon échoppe.", accorder: "J'accorde ce que demandent mes gens.", augmenter: "J'augmente les gages de mes gens.", baisser: "Je baisse les gages de mes gens.", menager: "Je ménage mes gens.", presser: "Je presse mes gens.",
};
export const texteDeLEquipe = (n: number, p: { gages: string; rythme: string; parSaison: number; libres: number }): string =>
  n === 0
    ? `Ton échoppe a ${p.libres} établis vides. Une personne de métier coûte ${formatCpFr(p.parSaison)} par saison.`
    : `${n === 1 ? "Une personne travaille" : `${n} personnes travaillent`} pour toi. Gages ${GAGES[p.gages]}, ${formatCpFr(p.parSaison)} par saison ; rythme ${RYTHME[p.rythme]}. ${p.libres > 0 ? `Établis libres : ${p.libres}.` : "Tous les établis sont pris."}`;
export const texteDeLEmploye = (e: Employe): string =>
  `${e.nom} ${TALENT[e.talent]}, ${e.loyaute >= 60 ? "et te reste fidèle" : e.loyaute >= 30 ? "et ne se plaint pas" : "et n'en peut plus"}.${e.demande ? ` Réclame ${e.demande === "wages" ? "de meilleurs gages" : "un travail moins dur"}.` : ""}`;
export const phraseDeRenvoi = (qui: string): string => `Je renvoie ${qui}.`;
