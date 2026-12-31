import { z } from "zod";
import bases from "@/data/butin/bases.json";
import type { WeaponData } from "../rules/srdMapping";

/** V4-404 — les bases que le moteur sait assembler : les armes, les armures et ce qui se porte ou se tient, à leur prix du SRD. */
const zBase = z.strictObject({
  key: z.string(),
  /** Le nom du SRD français, pour ce qui se dit sans fiche de règle (l'outil du MJ). */
  name: z.string().min(1),
  price_cp: z.number().int().positive(),
  weapon: z.strictObject({ ranged: z.boolean(), damage_type: z.string(), properties: z.array(z.string()) }).optional(),
  armor: z.literal(true).optional(),
  shield: z.literal(true).optional(),
});

export interface BaseDeButin {
  key: string;
  nom: string;
  prixCp: number;
  arme: Pick<WeaponData, "isRanged" | "damageType" | "properties"> | null;
  /** Une armure de corps ; le bouclier n'en est pas une. */
  armure: boolean;
}

export const BASES: ReadonlyMap<string, BaseDeButin> = new Map(
  z.array(zBase).parse(bases.bases).map((b) => [
    b.key,
    { key: b.key, nom: b.name, prixCp: b.price_cp, armure: b.armor === true, arme: b.weapon ? { isRanged: b.weapon.ranged, damageType: b.weapon.damage_type, properties: b.weapon.properties } : null },
  ]),
);

/** Ce qui se porte au combat : une arme, une armure, un bouclier. */
export const estDeCombat = (b: BaseDeButin): boolean => b.arme !== null || b.armure || b.key === "shield";
