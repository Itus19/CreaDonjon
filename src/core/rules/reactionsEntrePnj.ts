import { SHIELD_MARKER } from "./actionsCommunes";
import { BONUS_DE_BOUCLIER, paradeRetourneLeCoup, reactionDeCa } from "./opportunite";

/**
 * V4-224 — les réactions d'un PNJ touché par l'attaque d'un autre PNJ, en solo (un compagnon du personnage contre
 * un ennemi, ou l'inverse). Les mêmes règles que contre le personnage (`paradeDuPnj`, `opportunite.ts` du serveur),
 * lues sur les lignes du tour des PNJ, sans relire la base.
 */

export interface ParadeContreUnPnj {
  nom: string;
  /** La CA contre cette attaque, le bonus compris. */
  ca: number;
  /** Sa réaction est-elle dépensée ? Non quand son Bouclier, levé plus tôt dans le round, tient encore. */
  reaction: boolean;
  /** Le sort Bouclier lancé en réaction : la clé de ses usages du jour, et leur nombre (`null` : sans limite). */
  bouclier: { cle: string; usages: number | null } | null;
}

/**
 * La Parade (ou le Bouclier en réaction) du PNJ visé, si elle fait rater un coup qui le touchait ; `null` sinon.
 * Le moteur ne gaspille pas sa réaction : un coup qui toucherait quand même, ou un critique, la laisse.
 */
export function paradeContreUnPnj(p: {
  reactions: Parameters<typeof reactionDeCa>[0];
  etats: readonly string[];
  total: number;
  naturel: number;
  ca: number;
  corpsACorps: boolean;
  /** A-t-il une arme en main (une attaque au contact sur sa fiche) ? */
  armeEnMain: boolean;
  /** Les usages du jour déjà pris sous la clé du Bouclier. */
  usagesDuBouclier: number;
  /** Sa réaction est-elle libre ce round, et peut-il réagir (debout, ni Neutralisé) ? */
  reactionLibre: boolean;
}): ParadeContreUnPnj | null {
  const critRange = 20;
  if (p.etats.includes(SHIELD_MARKER)) {
    return paradeRetourneLeCoup({ total: p.total, naturel: p.naturel, critRange, ca: p.ca, bonus: BONUS_DE_BOUCLIER })
      ? { nom: "Bouclier", ca: p.ca + BONUS_DE_BOUCLIER, reaction: false, bouclier: null }
      : null;
  }
  if (!p.reactionLibre) return null;
  const r = reactionDeCa(p.reactions);
  if (!r || (r.corpsACorpsSeulement && !p.corpsACorps) || (r.armeEnMain && !p.armeEnMain)) return null;
  if (r.bouclier && r.bouclier.usages !== null && p.usagesDuBouclier >= r.bouclier.usages) return null;
  if (!paradeRetourneLeCoup({ total: p.total, naturel: p.naturel, critRange, ca: p.ca, bonus: r.bonus })) return null;
  return { nom: r.nom, ca: p.ca + r.bonus, reaction: true, bouclier: r.bouclier ?? null };
}
