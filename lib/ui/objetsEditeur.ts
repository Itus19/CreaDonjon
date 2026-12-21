import type { WeaponProposal } from "@/src/core/ai/weaponProposal";
import type { WeaponBlockData } from "@/src/core/schemas/rule-blocks";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";

/**
 * V4-63, PR 5 — ce que les éditeurs des blocs d'objet calculent sans réseau :
 * les dégâts d'arme courants (une pastille chacun), et la proposition du
 * modèle posée sur le bloc d'arme (V1-F2).
 */

/** Les dés de dégâts du livre : un clic, « autre » s'écrit dans le champ. */
export const DEGATS_COURANTS = ["1d4", "1d6", "1d8", "1d10", "1d12", "2d6"] as const;

/** Les types de dégâts d'une arme d'abord ; les autres restent au menu. */
export const TYPES_DEGATS_ARME = ["slashing", "piercing", "bludgeoning"] as const;

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Le type de dégâts que le modèle écrit (« tranchant », « Slashing ») ramené
 * à la clé que lit le moteur (`slashing`). Un mot qu'on ne reconnaît pas
 * reste tel quel : la personne le voit et le corrige.
 */
export function cleDeTypeDeDegats(mot: string): string {
  const m = sansAccent(mot);
  for (const [cle, libelle] of Object.entries(DAMAGE_TYPE_LABELS_FR)) {
    const l = sansAccent(libelle);
    if (m === cle || m === l || l.startsWith(m) || (m.length >= 4 && m.startsWith(l.replace(/s$/, "")))) return cle;
  }
  return mot.trim();
}

/**
 * La proposition du modèle sur le bloc : elle remplace ce qu'elle dit
 * (catégorie, portée, dés, type, polyvalence, poids, prix) et garde le reste
 * (propriétés, botte, portée chiffrée), que le modèle ne propose pas.
 * Renvoie aussi les champs remplis, pour les signaler (`specs/regles-couche.md` §5.2).
 */
export function armeDepuisProposition(avant: WeaponBlockData, p: WeaponProposal): { arme: WeaponBlockData; remplis: string[] } {
  const remplis = ["category", "is_ranged", "damage"];
  const arme: WeaponBlockData = {
    ...avant,
    category: p.category,
    is_ranged: p.is_ranged,
    damage: { dice: { op: "dice", count: p.damage_dice_count, faces: p.damage_dice_faces }, type: cleDeTypeDeDegats(p.damage_type) },
  };
  if (p.versatile_dice_count && p.versatile_dice_faces) {
    arme.versatile_damage = { op: "dice", count: p.versatile_dice_count, faces: p.versatile_dice_faces };
    remplis.push("versatile_damage");
  }
  if (p.weight_lb !== undefined) {
    arme.weight = { value: p.weight_lb, unit: "lb" };
    remplis.push("weight");
  }
  if (p.cost_quantity !== undefined) {
    arme.cost = { value: p.cost_quantity, unit: p.cost_unit ?? "gp" };
    remplis.push("cost");
  }
  return { arme, remplis };
}
