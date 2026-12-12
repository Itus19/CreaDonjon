import { normalizeForMatching } from "../linker/normalize";
import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "./geometry";
import type { TurnUsage } from "./rollWindow";
import { abilityKey } from "./creatureRecharge";

/**
 * V4-65 — l'attaque d'opportunité et les réactions de bloc de stats, en
 * fonctions PURES (règles SRD 5.2.1).
 *
 * Attaque d'opportunité : une créature qui sort de l'allonge d'un ennemi
 * qu'elle voit, sans s'être désengagée ni être déplacée de force, subit de
 * sa part une attaque au corps à corps, payée sur sa réaction (une par
 * round). Sur le plan (ADR 0132), les distances réelles disent qui sort de
 * l'allonge ; sans plan, le passage de « au contact » à « proche » ou
 * « loin » en tient lieu (zones de l'ADR 0059).
 *
 * Réaction de bloc de stats : une réaction dont la réponse ajoute un nombre à
 * la CA contre l'attaque qui touche (Parade, Parade-riposte) se lit dans son
 * texte (anglais ou français du SRD), sans nom codé en dur : toute créature
 * qui porte ce texte la joue. Les dés sont ceux du serveur (règle 8) ; ces
 * fonctions ne tirent rien.
 */

export type Zone = "engaged" | "near" | "far";

/** Une petite tolérance : une créature posée pile au bord de l'allonge (diagonales arrondies) est dedans. */
const EPS = 0.01;

/** Sur le plan : dans l'allonge avant le pas, dehors après. */
export function sortDeLAllonge(p: { avant: number; apres: number; allonge: number }): boolean {
  return p.avant <= p.allonge + EPS && p.apres > p.allonge + EPS;
}

/**
 * Sur le plan, tout le pas compte, pas seulement son arrivée : on suit son
 * trajet (le chemin à pied qui contourne le mobilier, `walkPath`, ou la ligne
 * droite) par pas de 25 cm, et il provoque dès qu'un point dans l'allonge est
 * suivi d'un point dehors (partir de l'allonge, ou la traverser sans s'y
 * arrêter).
 */
export function sortDeLAllongeSurLeTrajet(p: { trajet: readonly Point[]; ennemi: Point; allonge: number }): boolean {
  const dans = (q: Point) => distance(q, p.ennemi) <= p.allonge + EPS;
  if (p.trajet.length === 0) return false;
  let dedans = dans(p.trajet[0]!);
  for (let k = 1; k < p.trajet.length; k++) {
    const a = p.trajet[k - 1]!;
    const b = p.trajet[k]!;
    const pas = Math.max(1, Math.ceil(distance(a, b) / 0.25));
    for (let i = 1; i <= pas; i++) {
      const t = i / pas;
      const ici = dans({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      if (dedans && !ici) return true;
      dedans = ici;
    }
  }
  return false;
}

/** La même chose en ligne droite, sans plan de mobilier (le plan de la table). */
export function sortDeLAllongeEnChemin(p: { depuis: Point; vers: Point; ennemi: Point; allonge: number }): boolean {
  return sortDeLAllongeSurLeTrajet({ trajet: [p.depuis, p.vers], ennemi: p.ennemi, allonge: p.allonge });
}

/** Sans plan : quitter « au contact ». */
export function sortDuContact(avant: Zone, apres: Zone): boolean {
  return avant === "engaged" && apres !== "engaged";
}

const ALLONGE_PIEDS = /reach\s+(\d+)\s*ft/i;
const ALLONGE_METRES = /allonge\s*(?:de\s*)?(\d+(?:[,.]\d+)?)\s*m/i;

/** L'allonge d'un PNJ, en mètres : la plus longue de ses attaques au contact, 1,5 m par défaut. */
export function allongeDuPnj(actions: readonly { name: string; text: string }[]): number {
  let allonge = CONTACT_METRES;
  for (const a of actions) {
    const pieds = ALLONGE_PIEDS.exec(a.text);
    const metres = ALLONGE_METRES.exec(a.text);
    const m = pieds ? feetToPlanMetres(Number(pieds[1])) : metres ? Number(metres[1]!.replace(",", ".")) : null;
    if (m !== null && m > allonge) allonge = m;
  }
  return allonge;
}

/**
 * La réaction d'un participant est-elle libre ce round ? `reaction_at`
 * (`turn_usage`, ADR 0075) date la dernière dépensée ; en solo, le round
 * avance après le tour des PNJ, et `turn_index` ne bouge pas : seul le round
 * compte. Une par round.
 */
export function reactionLibreCeRound(usage: TurnUsage, round: number): boolean {
  if (usage.reaction_at === null) return true;
  return usage.reaction_at.split(":")[0] !== String(round);
}

export interface MenaceDOpportunite {
  id: string;
  /** La créature qui part quitte son allonge. */
  sortDeSonAllonge: boolean;
  reactionLibre: boolean;
  /** Ni Neutralisé, ni en fuite, ni rendu, ni à 0 PV. */
  peutAgir: boolean;
  aUneAttaqueAuContact: boolean;
  /** Voit-il celle qui part ? Absent : oui (les états de vue viennent plus tard). */
  voit?: boolean;
}

/** Ceux qui portent une attaque d'opportunité à la créature qui part. */
export function attaquantsDOpportunite(p: { menaces: readonly MenaceDOpportunite[]; desengage: boolean; deplaceDeForce?: boolean }): string[] {
  if (p.desengage || p.deplaceDeForce) return [];
  return p.menaces.filter((m) => m.sortDeSonAllonge && m.reactionLibre && m.peutAgir && m.aUneAttaqueAuContact && m.voit !== false).map((m) => m.id);
}

export interface ReactionDeCa {
  nom: string;
  bonus: number;
  /** « hit by a melee attack » : contre le corps à corps seulement. */
  corpsACorpsSeulement: boolean;
  /** « while holding a weapon » : il lui faut une arme en main. */
  armeEnMain: boolean;
  /**
   * V4-139 : le sort Bouclier lancé en réaction (Magie protectrice) : +5 à la CA contre toute attaque ; ses
   * utilisations du jour (`null` : sans limite), comptées sous `cle` : `spell:shield` comme les sorts de PNJ,
   * ou la clé de l'action quand elle a ses propres usages, partagés avec ses autres sorts (V4-140).
   */
  bouclier?: { usages: number | null; cle: string };
}

/** V4-139 — le bonus de Bouclier (règles 2024). */
export const BONUS_DE_BOUCLIER = 5;

const BONUS_CA = [/adds?\s+(\d+)\s+to\s+(?:its|his|her|their)\s+AC/i, /ajoute\s+(\d+)\s+(?:à|a)\s+sa\s+CA/i];
const CORPS_A_CORPS = /melee attack|corps\s+(?:à|a)\s+corps/i;
const ARME_EN_MAIN = /holding a weapon|tient une arme/i;

/** La première réaction du bloc dont la réponse ajoute à la CA contre l'attaque (Parade, ou Bouclier lancé en réaction) ; `null` s'il n'y en a pas. */
export function reactionDeCa(
  reactions: readonly { name: string; text: string; play?: { spellcasting?: { spells: readonly { key: string }[] }; usage?: { kind: string; times?: number } } }[],
): ReactionDeCa | null {
  for (const r of reactions) {
    if (r.play?.spellcasting?.spells.some((s) => s.key === "shield")) {
      const usages = r.play.usage?.kind === "per_day" ? (r.play.usage.times ?? null) : null;
      return { nom: r.name, bonus: BONUS_DE_BOUCLIER, corpsACorpsSeulement: false, armeEnMain: false, bouclier: { usages, cle: usages !== null ? abilityKey(r.name) : "spell:shield" } };
    }
    const texte = r.text.replace(/\s+/g, " ");
    const m = BONUS_CA.map((re) => re.exec(texte)).find((x) => x !== null);
    if (!m) continue;
    return { nom: r.name, bonus: Number(m[1]), corpsACorpsSeulement: CORPS_A_CORPS.test(texte), armeEnMain: ARME_EN_MAIN.test(texte) };
  }
  return null;
}

/** Le bonus fait-il rater un coup qui touchait ? Un critique touche quoi qu'il arrive (règles 2024). */
export function paradeRetourneLeCoup(p: { total: number; naturel: number; critRange: number; ca: number; bonus: number }): boolean {
  if (p.naturel >= p.critRange) return false;
  return p.total >= p.ca && p.total < p.ca + p.bonus;
}

/** Ce qui ouvre une hypothèse : « si je recule… » n'est pas un geste. */
const HYPOTHESE = /(?:^|[\s,;])(si|au cas ou|imaginons)\s/;

/** La phrase fait-elle reculer le personnage (`RETREAT_VERBS_FR`) ? */
export function estRetraite(texte: string, verbes: readonly string[]): boolean {
  const t = normalizeForMatching(texte.replace(/’/g, "'"));
  for (const v of verbes) {
    const i = t.indexOf(normalizeForMatching(v));
    if (i === -1) continue;
    const apres = t[i + v.length] ?? " ";
    if (/[a-z0-9]/.test(apres)) continue;
    const avant = t.slice(0, i);
    const clause = avant.slice(Math.max(avant.lastIndexOf("."), avant.lastIndexOf("!"), avant.lastIndexOf("?")) + 1);
    if (HYPOTHESE.test(` ${clause}`)) continue;
    return true;
  }
  return false;
}

/**
 * Sur le plan, où reculer : parmi les places libres à portée de son
 * mouvement, celle qui l'éloigne le plus de l'ennemi le plus proche ; à
 * égalité, la plus proche de lui. `null` sans place ni ennemi.
 */
export function placeDeRecul(p: { places: readonly Point[]; depuis: Point; ennemis: readonly Point[]; portee: number }): Point | null {
  if (p.ennemis.length === 0) return null;
  const marge = (q: Point) => Math.min(...p.ennemis.map((e) => distance(q, e)));
  const aPortee = p.places.filter((q) => distance(q, p.depuis) <= p.portee + EPS);
  let mieux: Point | null = null;
  for (const q of aPortee) {
    if (mieux === null) {
      mieux = q;
      continue;
    }
    const d = marge(q) - marge(mieux);
    if (d > EPS || (Math.abs(d) <= EPS && distance(q, p.depuis) < distance(mieux, p.depuis))) mieux = q;
  }
  return mieux !== null && marge(mieux) > marge(p.depuis) + EPS ? mieux : null;
}

/**
 * V4-65 (table, esquisse A, choix de l'auteur) — l'offre d'attaque
 * d'opportunité vit sur la ligne de celui qui peut frapper, dans les usages
 * « une fois par tour » de son compte (`turn_usage.once`), sous la clé
 * `opportunite:<ligne de celui qui part>`, datée du tour où le pas a eu lieu.
 * Elle ne vaut que ce tour-là ; la réponse la retire. Aucune colonne neuve.
 */
const OFFRE = "opportunite:";
/** V4-169 : la clé de l'offre d'attaque d'opportunité sur ce partant, dans `turn_usage.once`. */
export const cleDOpportunite = (partantId: string): string => `${OFFRE}${partantId}`;

/** Pose l'offre, et retire au passage celles des tours passés (le compte ne grossit pas). */
export function poserOffre(usage: TurnUsage, partantId: string, stamp: string): TurnUsage {
  const gardes = Object.entries(usage.once).filter(([cle, quand]) => !cle.startsWith(OFFRE) || quand === stamp);
  return { ...usage, once: { ...Object.fromEntries(gardes), [`${OFFRE}${partantId}`]: stamp } };
}

/** Ceux qu'il peut frapper au passage maintenant : les offres datées du tour en cours. */
export function offresOuvertes(once: Readonly<Record<string, string>>, stamp: string): string[] {
  return Object.entries(once).flatMap(([cle, quand]) => (cle.startsWith(OFFRE) && quand === stamp ? [cle.slice(OFFRE.length)] : []));
}

/** La réponse retire l'offre ; `reactionAt` (il frappe) date sa réaction du même geste. */
export function retirerOffre(usage: TurnUsage, partantId: string, reactionAt?: string): TurnUsage {
  const once = Object.fromEntries(Object.entries(usage.once).filter(([cle]) => cle !== `${OFFRE}${partantId}`));
  return { ...usage, once, ...(reactionAt ? { reaction_at: reactionAt } : {}) };
}
