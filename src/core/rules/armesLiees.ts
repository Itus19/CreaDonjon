/**
 * V4-197 — les armes liées (briques `bond_weapon` et `summon_bonded` d'une activation), en fonctions PURES.
 * Le lien est un fait de jeu posé sur la ligne du sac (`bonded_to` : l'entité liée), pas une valeur dérivée :
 * il suit l'arme d'un sac à l'autre. Le Désarmement le lit (`gardeSonArme`), la convocation la remet en main.
 */

import { normalizeForMatching } from "../linker/normalize";

export interface LigneLiable {
  id: string;
  equipped?: boolean;
  attuned?: boolean;
  bonded_to?: string;
}

export type RefusDeLien = "item_not_found" | "bonded_to_other" | "attuned" | "too_many_bonds";

/** Les armes du sac liées à `moi`, dans l'ordre du sac. */
export function armesLieesA<T extends LigneLiable>(items: readonly T[], moi: string): T[] {
  return items.filter((i) => i.bonded_to === moi);
}

/**
 * Lier `itemId` à `moi` : refusé si l'arme n'est pas dans le sac, si elle est liée à une autre entité, ou portée
 * harmonisée (« un objet magique avec lequel quelqu'un est harmonisé »). Au-delà de `max` liens, il faut renoncer
 * à l'un d'eux (`renonce`, une arme liée à soi, autre que celle qu'on lie).
 */
export function lierUneArme<T extends LigneLiable>(
  items: readonly T[],
  p: { itemId: string; moi: string; max: number; renonce?: string },
): { ok: true; items: T[] } | { ok: false; reason: RefusDeLien } {
  const arme = items.find((i) => i.id === p.itemId);
  if (!arme) return { ok: false, reason: "item_not_found" };
  if (arme.bonded_to === p.moi) return { ok: true, items: [...items] };
  if (arme.bonded_to !== undefined) return { ok: false, reason: "bonded_to_other" };
  if (arme.attuned === true) return { ok: false, reason: "attuned" };
  const dejaLiees = armesLieesA(items, p.moi);
  const delie = p.renonce !== undefined && p.renonce !== p.itemId && dejaLiees.some((i) => i.id === p.renonce) ? p.renonce : null;
  if (dejaLiees.length - (delie ? 1 : 0) >= p.max) return { ok: false, reason: "too_many_bonds" };
  return {
    ok: true,
    items: items.map((i) => {
      if (i.id === p.itemId) return { ...i, bonded_to: p.moi };
      if (i.id === delie) {
        const reste = { ...i };
        delete reste.bonded_to;
        return reste;
      }
      return i;
    }),
  };
}

/** La convocation : l'arme liée à `moi`, dans son sac, passe en main. */
export function convoquerLArme<T extends LigneLiable>(items: readonly T[], p: { itemId: string; moi: string }): { ok: true; items: T[] } | { ok: false; reason: "not_bonded" } {
  const arme = items.find((i) => i.id === p.itemId);
  if (!arme || arme.bonded_to !== p.moi) return { ok: false, reason: "not_bonded" };
  return { ok: true, items: items.map((i) => (i.id === p.itemId ? { ...i, equipped: true } : i)) };
}

/** Où se trouve l'arme liée : dans le sac de `moi`, dans celui d'une autre entité (elle revient par la convocation), ou nulle part. */
export function ouEstLArmeLiee(
  sacs: { moi: readonly LigneLiable[]; autres: readonly { entityId: string; items: readonly LigneLiable[] }[] },
  itemId: string,
  moi: string,
): { ou: "moi" } | { ou: "autre"; entityId: string } | { ou: "nulle_part" } {
  if (sacs.moi.some((i) => i.id === itemId && i.bonded_to === moi)) return { ou: "moi" };
  const chez = sacs.autres.find((s) => s.items.some((i) => i.id === itemId && i.bonded_to === moi));
  return chez ? { ou: "autre", entityId: chez.entityId } : { ou: "nulle_part" };
}

/**
 * Le solo : l'arme que la phrase nomme parmi les candidates (le nom le plus long d'abord : « épée longue » avant
 * « épée »). Sans nom reconnu, la seule candidate s'il n'y en a qu'une ; sinon `null` (la phrase doit la nommer).
 */
export function armeNommeeDansLaPhrase(candidates: readonly { id: string; nom: string }[], phrase: string | undefined): string | null {
  const plier = (t: string) => normalizeForMatching(t).replace(/[^a-z0-9]+/g, " ").trim();
  const dite = phrase ? ` ${plier(phrase)} ` : "";
  const parLongueur = [...candidates].filter((c) => plier(c.nom) !== "").sort((a, b) => b.nom.length - a.nom.length);
  const nommee = dite ? parLongueur.find((c) => dite.includes(` ${plier(c.nom)} `)) : undefined;
  if (nommee) return nommee.id;
  return candidates.length === 1 ? candidates[0]!.id : null;
}
