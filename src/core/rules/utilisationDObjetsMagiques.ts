import type { Rng } from "../dice/rng";

/**
 * V4-191 — Utilisation d'objets magiques (Voleur 13), en fonctions PURES :
 * « Chaque fois que vous utilisez une propriété d'objet magique qui dépense des
 * charges, lancez 1d6. Sur un résultat de 6, vous utilisez la propriété sans
 * dépenser la moindre charge. » L'harmonisation à quatre objets est jouée
 * ailleurs (V4-125, `setItemEquipped`).
 *
 * Le dé passe par le `Rng` injecté : en jeu, celui du serveur (règle 8). Un
 * seul dé par usage, quel que soit le nombre de charges payées.
 */
export const UTILISATION_D_OBJETS_MAGIQUES = "thief-use-magic-device";

/** Ce qu'une dépense lit d'une ressource de la fiche. */
export interface RessourceDepensee {
  key: string;
  recharge_amount?: unknown;
  last_charge?: unknown;
}

/**
 * Une ressource est-elle des CHARGES d'objet ? Une ressource d'objet
 * (`item.<id>.<clé>`, `cleChargesObjet`) qui se recharge d'un nombre tiré, a un
 * jet de dernière charge ou s'appelle `charges`. « Une fois par aube » (Sac à
 * malices, `uses`) n'est pas une charge.
 */
export function estUneChargeDObjet(r: RessourceDepensee): boolean {
  if (!r.key.startsWith("item.")) return false;
  return r.recharge_amount !== undefined || r.last_charge !== undefined || r.key.endsWith(".charges");
}

export type JetDEpargne = { jet: number; epargnee: boolean };

/**
 * Le d6 de l'usage : seulement pour qui a l'aptitude ET paie au moins une
 * charge d'objet ; sinon `null`, sans dé.
 */
export function jetDUtilisationDObjet(p: { featureKeys: readonly string[]; depenses: readonly { key: string; amount: number }[]; ressources: readonly RessourceDepensee[]; rng: Rng }): JetDEpargne | null {
  if (!p.featureKeys.includes(UTILISATION_D_OBJETS_MAGIQUES)) return null;
  const charges = p.depenses.filter((d) => d.amount > 0 && p.ressources.some((r) => r.key === d.key && estUneChargeDObjet(r)));
  if (charges.length === 0) return null;
  const jet = p.rng.nextInt(6) + 1;
  return { jet, epargnee: jet === 6 };
}

/** Les compteurs après un 6 : les charges payées reviennent (les autres dépenses restent). */
export function sansLesCharges(used: Readonly<Record<string, number>>, avant: Readonly<Record<string, number>>, ressources: readonly RessourceDepensee[]): Record<string, number> {
  const out = { ...used };
  for (const r of ressources) if (estUneChargeDObjet(r) && out[r.key] !== undefined) out[r.key] = avant[r.key] ?? 0;
  return out;
}

/** La phrase du journal. */
export function phraseDUtilisation(j: JetDEpargne): string {
  return j.epargnee ? "Utilisation d'objets magiques : 6 au d6, aucune charge dépensée." : `Utilisation d'objets magiques : ${j.jet} au d6, la charge est dépensée.`;
}
