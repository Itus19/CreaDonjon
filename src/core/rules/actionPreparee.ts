import { normalizeForMatching } from "../linker/normalize";

/**
 * V4-67 — l'action Se tenir prêt (SRD 5.2.1, « Actions ») en fonctions PURES,
 * pour le personnage comme pour les PNJ (CAP §2 ter).
 *
 * À son tour, une créature prépare une action (une attaque, un sort) ou un
 * déplacement, et nomme ce qui la déclenche. Quand le déclencheur arrive, elle
 * joue cette action avec sa réaction, juste après lui ; sinon, l'action est
 * perdue au début de son tour suivant. Un sort préparé est lancé à la
 * préparation : son emplacement est dépensé, et sa magie tenue par la
 * concentration jusqu'au déclenchement ; une concentration rompue le perd.
 *
 * Règle 8 : le déclencheur est une LISTE FERMÉE, lue par le lexique
 * (`SE_TENIR_PRET_FR`), jamais une condition qu'un modèle interpréterait.
 * Ces fonctions ne tirent aucun dé.
 */

/** Ce qui déclenche : une créature arrive à portée, attaque, lance un sort, sort (franchit une porte, quitte la pièce, s'enfuit). */
export type Declencheur = "approche" | "attaque" | "sort" | "sortie";
export const DECLENCHEURS: readonly Declencheur[] = ["approche", "attaque", "sort", "sortie"];

/** Ce qui est préparé : une attaque (l'arme en main), un recul (jusqu'à sa Vitesse), un sort de sa fiche. */
export type ActionPrepareeKind = "attaque" | "recul" | "sort";

export interface LexiqueSeTenirPret {
  /** Les tournures qui ouvrent l'action (« je me tiens prêt », « je guette »…). */
  entree: readonly string[];
  declencheurs: Readonly<Record<Declencheur, readonly string[]>>;
  actions: Readonly<Record<ActionPrepareeKind, readonly string[]>>;
}

export interface SeTenirPretLu {
  action: ActionPrepareeKind;
  declencheur: Declencheur;
  /** Faux quand la phrase ne nommait aucun déclencheur : « approche » est pris par défaut, et le fait le dit. */
  declencheurDit: boolean;
  /** Le sort nommé (sa clé dans `sorts`), pour une action `sort`. */
  sortKey?: string;
}

/** Ce qui ouvre une hypothèse : « si je me tiens prêt… » n'est pas un geste. */
const HYPOTHESE = /(?:^|[\s,;])(si|au cas ou|imaginons|et si)\s/;

function normaliser(texte: string): string {
  return normalizeForMatching(texte.replace(/[’‘]/g, "'"));
}

const lettre = (c: string | undefined) => c !== undefined && /[a-z0-9]/.test(c);

/** Les occurrences de `v` dans `t`, en mots entiers (une tournure qui finit par une apostrophe colle au mot suivant). */
function occurrences(t: string, v: string): number[] {
  const out: number[] = [];
  let depuis = 0;
  for (;;) {
    const i = t.indexOf(v, depuis);
    if (i === -1) return out;
    depuis = i + 1;
    if (lettre(t[i - 1])) continue;
    if (lettre(v[v.length - 1]) && lettre(t[i + v.length])) continue;
    out.push(i);
  }
}

/** La plus longue tournure trouvée dans `t` parmi les familles du lexique (à longueur égale, la première dans le texte). */
function plusLongue<K extends string>(t: string, familles: Readonly<Record<K, readonly string[]>>, ordre: readonly K[]): { cle: K; i: number; n: number } | null {
  let mieux: { cle: K; i: number; n: number } | null = null;
  for (const cle of ordre) {
    for (const tournure of familles[cle]) {
      const v = normaliser(tournure);
      const [i] = occurrences(t, v);
      if (i === undefined) continue;
      if (!mieux || v.length > mieux.n || (v.length === mieux.n && i < mieux.i)) mieux = { cle, i, n: v.length };
    }
  }
  return mieux;
}

/** Efface un passage (des espaces à sa place : les index des autres restent justes). */
const effacer = (t: string, i: number, n: number) => t.slice(0, i) + " ".repeat(n) + t.slice(i + n);

/**
 * La phrase demande-t-elle Se tenir prêt ? Une tournure d'entrée, hors
 * hypothèse ; puis, dans ce qui suit : l'action (un verbe d'attaque, de recul,
 * ou « lancer » suivi d'un sort connu — « lancer ma dague » reste une attaque),
 * et le déclencheur (la plus longue tournure : « lance un sort » l'emporte sur
 * « sort »). Le nom du sort et le verbe de l'action sont effacés avant de
 * chercher le déclencheur (« Frappe piégeuse » n'est pas « s'il frappe »).
 * Sans action dite : une attaque. Sans déclencheur dit : « approche ».
 */
export function lireSeTenirPret(texte: string, lexique: LexiqueSeTenirPret, sorts: readonly { key: string; label: string }[] = []): SeTenirPretLu | null {
  const t = normaliser(texte);
  let debut: number | null = null;
  for (const tournure of lexique.entree) {
    const v = normaliser(tournure);
    for (const i of occurrences(t, v)) {
      const avant = t.slice(0, i);
      const clause = avant.slice(Math.max(avant.lastIndexOf("."), avant.lastIndexOf("!"), avant.lastIndexOf("?")) + 1);
      if (HYPOTHESE.test(` ${clause}`)) continue;
      if (debut === null || i + v.length < debut) debut = i + v.length;
      break;
    }
  }
  if (debut === null) return null;
  let reste = " ".repeat(debut) + t.slice(debut);

  // Le sort nommé : le plus long nom connu, en mots entiers.
  let sort: { key: string; i: number; n: number } | null = null;
  for (const s of sorts) {
    const v = normaliser(s.label).trim();
    if (v.length < 3) continue;
    const [i] = occurrences(reste, v);
    if (i !== undefined && (!sort || v.length > sort.n)) sort = { key: s.key, i, n: v.length };
  }
  if (sort) reste = effacer(reste, sort.i, sort.n);

  const verbe = plusLongue(reste, lexique.actions, ["recul", "attaque", "sort"]);
  // « Lancer » sans sort connu : une arme lancée (une dague, une hachette), une attaque.
  const action: ActionPrepareeKind = verbe?.cle === "sort" ? (sort ? "sort" : "attaque") : (verbe?.cle ?? (sort ? "sort" : "attaque"));
  if (verbe) reste = effacer(reste, verbe.i, verbe.n);

  const declencheur = plusLongue(reste, lexique.declencheurs, DECLENCHEURS);
  return {
    action,
    declencheur: declencheur?.cle ?? "approche",
    declencheurDit: declencheur !== null,
    ...(action === "sort" && sort ? { sortKey: sort.key } : {}),
  };
}

/**
 * Une action préparée, telle que la scène la garde jusqu'au déclenchement ou
 * au début du tour suivant de celui qui la tient (`participantId`, sa ligne de
 * combat). `round` : le round de la préparation.
 */
export interface Preparation {
  combatId: string;
  participantId: string;
  declencheur: Declencheur;
  action: ActionPrepareeKind;
  round: number;
  sortKey?: string;
  sortLabel?: string;
  slotLevel?: number;
}

/** Ce qui vient de se passer pendant le tour d'un autre : son auteur, et s'il est un ennemi de celui qui guette. */
export interface EvenementDeCombat {
  kind: Declencheur;
  auteurId: string;
  ennemi: boolean;
}

/**
 * L'action préparée part-elle ? Le bon déclencheur, venu d'un ennemi ; sa
 * réaction libre ce round ; libre d'agir (ni Neutralisé, ni à 0 PV) ; et sa
 * cible à portée de l'action (une attaque au corps à corps veut l'allonge —
 * l'appelant le dit). Sinon elle attend le déclencheur suivant.
 */
export function preparationDeclenchee(prep: Preparation, evt: EvenementDeCombat, etat: { reactionLibre: boolean; peutAgir: boolean; aPortee: boolean }): boolean {
  if (prep.declencheur !== evt.kind || !evt.ennemi || evt.auteurId === prep.participantId) return false;
  return etat.reactionLibre && etat.peutAgir && etat.aPortee;
}

/** Celles de ce combat que tient ce participant (il n'en tient qu'une : la dernière préparée remplace). */
export function preparationDe(preps: readonly Preparation[] | undefined, combatId: string, participantId: string): Preparation | null {
  return preps?.find((p) => p.combatId === combatId && p.participantId === participantId) ?? null;
}

/** Poser une préparation : elle remplace celle que ce participant tenait déjà, et oublie celles d'un autre combat. */
export function poserPreparation(preps: readonly Preparation[] | undefined, prep: Preparation): Preparation[] {
  return [...(preps ?? []).filter((p) => p.combatId === prep.combatId && p.participantId !== prep.participantId), prep];
}

/** Retirer celle de ce participant (jouée, perdue, ou sa concentration rompue). */
export function retirerPreparation(preps: readonly Preparation[] | undefined, participantId: string): Preparation[] {
  return (preps ?? []).filter((p) => p.participantId !== participantId);
}

/**
 * Au début du tour de `participantId`, ce qu'il avait préparé et qui ne s'est
 * pas déclenché est perdu. Rend celles qui restent, et la perdue (ou `null`).
 */
export function debutDuTour(preps: readonly Preparation[] | undefined, participantId: string): { gardees: Preparation[]; perdue: Preparation | null } {
  const perdue = (preps ?? []).find((p) => p.participantId === participantId) ?? null;
  return { gardees: retirerPreparation(preps, participantId), perdue };
}

/**
 * Un PNJ se tient-il prêt plutôt que d'avancer ? Le garde qui défend
 * (but `defendre`, ADR 0122), indemne, loin du contact de tout ennemi, et
 * qui ne frappe qu'au corps à corps : il tient sa place et frappe le premier
 * qui vient à lui. Blessé, il charge (on ne l'attend plus sans risque). Une
 * règle fixe, choisie par le moteur, jamais par un modèle.
 */
export function pnjSeTientPret(p: { but: string | null; pvPleins: boolean; auContactDUnEnnemi: boolean; contactSeulement: boolean; peutAgir: boolean }): boolean {
  return p.but === "defendre" && p.pvPleins && !p.auContactDUnEnnemi && p.contactSeulement && p.peutAgir;
}

/** Les mots du fait, pour le récit et le journal. */
export const DECLENCHEUR_FR: Record<Declencheur, string> = {
  approche: "dès qu'un ennemi arrive à sa portée",
  attaque: "dès qu'un ennemi attaque",
  sort: "dès qu'un ennemi lance un sort",
  sortie: "dès qu'un ennemi quitte la pièce ou s'enfuit",
};

/**
 * À la table (esquisse A, choix de l'auteur), l'action préparée vit sur la
 * ligne de celui qui la tient, dans ses usages « une fois par tour »
 * (`turn_usage.once`), comme l'offre d'attaque d'opportunité : la clé
 * `pret:<déclencheur>:<action>`, datée du tour de sa préparation (son propre
 * tour). Elle ne vaut que tant que ce tour-là est le dernier des siens : au
 * début de son tour suivant, la date ne correspond plus, elle est perdue.
 * Aucune colonne neuve.
 */
const PRET = "pret:";

export function clePret(declencheur: Declencheur, action: ActionPrepareeKind): string {
  return `${PRET}${declencheur}:${action}`;
}

/** Pose la préparation : elle remplace celle d'avant (une seule à la fois). */
export function poserPret(once: Readonly<Record<string, string>>, declencheur: Declencheur, action: ActionPrepareeKind, stamp: string): Record<string, string> {
  const gardes = Object.entries(once).filter(([cle]) => !cle.startsWith(PRET));
  return { ...Object.fromEntries(gardes), [clePret(declencheur, action)]: stamp };
}

/** La préparation encore valable (datée de son dernier tour, `stampDeSonTour`), ou `null`. */
export function pretOuvert(once: Readonly<Record<string, string>>, stampDeSonTour: string): { declencheur: Declencheur; action: ActionPrepareeKind } | null {
  for (const [cle, quand] of Object.entries(once)) {
    if (!cle.startsWith(PRET) || quand !== stampDeSonTour) continue;
    const [declencheur, action] = cle.slice(PRET.length).split(":");
    if (DECLENCHEURS.includes(declencheur as Declencheur) && (action === "attaque" || action === "recul" || action === "sort")) return { declencheur: declencheur as Declencheur, action };
  }
  return null;
}

/** Retire la préparation (jouée, ou laissée tomber). */
export function retirerPret(once: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(once).filter(([cle]) => !cle.startsWith(PRET)));
}
