import type { WeaponData } from "../rules/srdMapping";
import { capaciteDe } from "./objetAssemble";
import { reglagesConnus, type Pose } from "./proprietes";
import { capaciteEmployee } from "./rarete";
import { proprietesDe, type ObjetFait } from "./recette";
import { famillesDeBase, TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/** V4-402 (specs/butin-procedural.md §5 et §6) — ce que la recette d'un objet n'a pas le droit d'être. Fonctions PURES. */

/** Les focaliseurs du SRD : ce qui se tient pour lancer ; V4-411 : et le livre ou le cor d'une figure. */
const FOCALISEURS: ReadonlySet<string> = new Set(["crystal", "orb", "rod", "staff", "wand", "yew-wand", "wooden-staff", "quarterstaff", "sprig-of-mistletoe", "emblem", "reliquary", "book", "horn"]);

/** Où l'on peut poser une propriété sur cette base. */
export function posesDeBase(base: string, arme: Pick<WeaponData, "isRanged"> | null, armure: boolean): Pose[] {
  const poses: Pose[] = [];
  if (arme) poses.push("weapon", arme.isRanged ? "ranged" : "melee");
  if (base === "shield") poses.push("shield");
  else if (armure) poses.push("armor");
  if (FOCALISEURS.has(base)) poses.push("focus");
  if (!arme && !armure && base !== "shield") {
    const familles = famillesDeBase(base);
    if (familles.includes("jewel")) poses.push("jewel");
    if (familles.includes("cloth") || familles.includes("leather")) poses.push("cloth");
  }
  return poses;
}

export type RefusDeRecette = { cause: "unknown" | "settings" | "misfit" | "same_family"; key: string } | { cause: "over_capacity"; employee: number; capacite: number };

/** Ce qui rend une recette impossible ; `null` : elle se tient. `danger` (0 à 4) : celui de la bête d'où vient la matière. */
export function refusDeLaRecette(
  made: ObjetFait,
  lu: { base: string; arme: Pick<WeaponData, "isRanged"> | null; armure: boolean; danger?: number },
  tables: TablesDuButin = TABLES_DU_BUTIN,
): RefusDeRecette | null {
  const poses = posesDeBase(lu.base, lu.arme, lu.armure);
  const prises = new Set<string>();
  for (const p of proprietesDe(made)) {
    const lue = tables.proprietes.get(p.key);
    if (!lue) return { cause: "unknown", key: p.key };
    if (!reglagesConnus(lue.settings, p.set)) return { cause: "settings", key: p.key };
    if (!lue.tags.some((t) => poses.includes(t))) return { cause: "misfit", key: p.key };
    if (prises.has(lue.family)) return { cause: "same_family", key: p.key };
    prises.add(lue.family);
  }
  const vus = new Set<string>();
  for (const d of made.flaws ?? []) {
    const lu2 = tables.defauts.get(d.key);
    if (!lu2) return { cause: "unknown", key: d.key };
    if (!reglagesConnus(lu2.settings, d.set)) return { cause: "settings", key: d.key };
    if (lu2.tags && !lu2.tags.some((t) => poses.includes(t))) return { cause: "misfit", key: d.key };
    if (vus.has(d.key)) return { cause: "same_family", key: d.key };
    vus.add(d.key);
  }
  const employee = capaciteEmployee(made, lu.base, tables);
  const capacite = capaciteDe(made, lu.base, tables, lu.danger);
  return employee > capacite ? { cause: "over_capacity", employee, capacite } : null;
}
