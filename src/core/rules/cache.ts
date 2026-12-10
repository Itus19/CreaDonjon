import type { Rng } from "../dice/rng";

/**
 * V4-125 — Se cacher en combat solo, et chercher qui s'est caché (règles 2024,
 * SRD 5.2.1 « Se cacher », « Chercher »), en fonctions PURES.
 *
 * Le solo n'a pas toujours de plan : on ne mesure pas l'abri ni les lignes de
 * vue. La règle tenue : on ne se cache pas au contact d'un ennemi debout (il
 * vous voit) ; ailleurs, le récit trouve l'abri. Le total du test est ce
 * contre quoi un adversaire cherchera (`stealth_total`, comme à la table).
 */

export const DD_SE_CACHER = 15;

export function peutSeCacherEnCombat(p: { total: number; ennemisAuContact: number }): { cache: true } | { cache: false; raison: "rate" | "au_contact" } {
  if (p.ennemisAuContact > 0) return { cache: false, raison: "au_contact" };
  return p.total >= DD_SE_CACHER ? { cache: true } : { cache: false, raison: "rate" };
}

/**
 * Un adversaire cherche : sa Perception passive (10 + bonus) contre le total
 * du Caché d'abord, sans rien dépenser ; sinon l'action Chercher, un test de
 * Sagesse (Perception) lancé ici (le serveur fournit le dé, règle 8).
 */
export function chercherLeCache(
  p: { bonusPerception: number; stealthTotal: number },
  rng: Rng,
): { trouve: boolean; parPassive: true } | { trouve: boolean; parPassive: false; jet: { naturel: number; total: number } } {
  if (10 + p.bonusPerception >= p.stealthTotal) return { trouve: true, parPassive: true };
  const naturel = rng.nextInt(20) + 1;
  const total = naturel + p.bonusPerception;
  return { trouve: total >= p.stealthTotal, parPassive: false, jet: { naturel, total } };
}

/** V4-140 — le bonus de Discrétion d'une fiche allégée : la compétence écrite (« Stealth », « Discrétion »), sinon le modificateur de Dextérité. */
export function bonusDeDiscretion(fiche: { skills?: Readonly<Record<string, number>>; abilities: { dex: number } }): number {
  const ecrit = Object.entries(fiche.skills ?? {}).find(([nom]) => /^(stealth|discr[ée]tion)$/i.test(nom.trim()));
  return ecrit ? ecrit[1] : Math.floor((fiche.abilities.dex - 10) / 2);
}

/** Le bonus de Perception d'une fiche allégée : la compétence écrite (« Perception »), sinon le modificateur de Sagesse. */
export function bonusDePerception(fiche: { skills?: Readonly<Record<string, number>>; abilities: { wis: number } }): number {
  const ecrit = Object.entries(fiche.skills ?? {}).find(([nom]) => /^perception$/i.test(nom.trim()));
  return ecrit ? ecrit[1] : Math.floor((fiche.abilities.wis - 10) / 2);
}
