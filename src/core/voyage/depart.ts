import type { Pace } from "./terrain";
import type { Moyen } from "./vitesse";

/**
 * V3.2-225 — Ce que la personne qui joue écrit pour voyager. Le départ, la
 * reprise et la marche forcée viennent toujours de son texte, jamais de la
 * narration (ADR 0112, ADR 0139). Lexiques fermés, sans IA ; les répliques
 * entre guillemets sont des paroles, pas des gestes.
 */

function normaliser(texte: string): string {
  return texte
    .replace(/«[^»]*»/g, " ")
    .replace(/"[^"]*"/g, " ")
    .replace(/“[^”]*”/g, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’]/g, "'")
    .toLowerCase();
}

const DEPART = [
  /\b(je|on|nous) (pars|part|partons|repars|repart|repartons)\b/,
  /\b(je|on|nous) (me|se|nous) (mets?|mettons|remets?|remettons) en route\b/,
  /\b(je|on|nous) (prends|prend|prenons|reprends|reprend|reprenons) (la route|le chemin|la mer|le large)\b/,
  /\b(je|on|nous) (me|se|nous) (rends?|rendons) (a|au|aux|en|jusqu'a)\b/,
  /\b(je|on|nous) (voyage|voyageons|chevauche|chevauchons|embarque|embarquons)\b/,
  /\b(partir|voyager|aller) (pour|vers|jusqu'a|a)\b/,
  /\ben route (pour|vers)\b/,
];

const NEGATION = [/\bne (pars|part|partons|voyage)\b/, /\bpas (partir|encore)\b/, /\bsans partir\b/];

/** Le texte dit-il que le personnage part (pour un lieu que l'appelant cherche ensuite dans le texte) ? */
export function departEcrit(texte: string): boolean {
  const t = normaliser(texte);
  if (NEGATION.some((re) => re.test(t))) return false;
  return DEPART.some((re) => re.test(t));
}

const REPRISE = [
  /\b(je|on|nous) (reprends|reprend|reprenons) (la route|le chemin|la marche|le voyage|ma route|notre route)\b/,
  /\b(je|on|nous) (repars|repart|repartons)\b/,
  /\b(je|on|nous) (continue|continuons) (la route|le chemin|le voyage|ma route|mon chemin|notre route|a marcher|d'avancer)\b/,
  /\b(je|on|nous) (me|se|nous) (remets?|remettons) en (route|marche)\b/,
  /\ben route\s*[!.]?\s*$/,
];

/** Pendant un voyage : le texte dit-il qu'on reprend la route ? */
export function repriseEcrite(texte: string): boolean {
  const t = normaliser(texte);
  if (NEGATION.some((re) => re.test(t))) return false;
  return REPRISE.some((re) => re.test(t));
}

/** « Je force la marche », « je marche toute la nuit » : passer les 8 heures, ou marcher de nuit (voyage prolongé). */
export function marcheForcee(texte: string): boolean {
  const t = normaliser(texte);
  return /\b(force|forcer|forcons) la marche\b|\bmarche forcee\b|\b(marche|marcher|avance|avancer|continue|continuer|chevauche|chevaucher) (toute la nuit|de nuit|sans (m'|nous |s')arreter)\b|\bsans faire halte\b/.test(t);
}

/** V5-15 — « je force le passage », « je traverse quand même » : passer un col sous la neige, ou un gué en crue. */
export function passageForce(texte: string): boolean {
  return /\b(force|forcer|forcons) le (passage|col|gue)\b|\b(passe|passons|traverse|traversons|franchis|franchissons)\b[^.!?]{0,40}\bquand meme\b|\bmalgre la (neige|crue)\b/.test(normaliser(texte));
}

/** Le rythme écrit, ou `null` (le rythme normal, ou celui du voyage en cours). */
export function rythmeEcrit(texte: string): Pace | null {
  const t = normaliser(texte);
  if (/\b(d'un bon pas|a vive allure|au galop|rapidement|a marche rapide|en hate|au pas de course)\b/.test(t)) return "fast";
  if (/\b(lentement|prudemment|discretement|sans me presser|sans nous presser|a pas lents|furtivement)\b/.test(t)) return "slow";
  return null;
}

/** Le moyen écrit, ou `null` (rien d'écrit : à pied au départ, inchangé en route). */
export function moyenEcrit(texte: string): Moyen | null {
  const t = normaliser(texte);
  // V3.2-235 — descendre de selle ou laisser la charrette, en route.
  if (/\b(a pied|descends? de (cheval|selle|ma monture|la charrette)|mets? pied a terre|laisse (mon cheval|ma monture|la charrette))\b/.test(t)) return "pied";
  if (/\b(a cheval|en selle|sur ma monture|sur mon cheval|a dos de|au galop|chevauche)\b/.test(t)) return "monture";
  if (/\b(en charrette|en chariot|en carriole|en diligence|en roulotte)\b/.test(t)) return "charrette";
  return null;
}

/** La mer : `true` si le texte la demande, `false` s'il l'écarte, `null` s'il n'en dit rien. */
export function merEcrite(texte: string): boolean | null {
  const t = normaliser(texte);
  if (/\b(par la route|a pied|par voie de terre|par la terre|sans bateau)\b/.test(t)) return false;
  if (/\b(en bateau|par la mer|par bateau|en navire|embarque|embarquons|prends la mer|prend la mer|le large|une traversee)\b/.test(t)) return true;
  return null;
}

/**
 * V3.2-235 — Pendant un voyage : renoncer et revenir sur ses pas (« je fais
 * demi-tour », « je rebrousse chemin », « j'annule le voyage »).
 */
export function demiTourEcrit(texte: string): boolean {
  const t = normaliser(texte);
  return /\b(fais|faisons|fait) demi-tour\b|\b(rebrousse|rebroussons) chemin\b|\b(fais|faisons) marche arriere\b|\bj'annule (le|mon|ce) voyage\b|\b(je|on|nous) (renonce|renoncons) (au|a ce) voyage\b|\b(je|on|nous) (reviens|revenons|retourne|retournons) sur (mes|nos) pas\b/.test(t);
}
