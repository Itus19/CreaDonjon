import { z } from "zod";
import donnee from "@/data/nature/alterations.json";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { PLANTS, type PlantUse } from "./catalogue";
import { CLES_D_ALTERATION, type CleDAlteration } from "./clesDAlteration";
import { PIEDS_SUIVIS_MAX, type PiedPris } from "./memoire";
import { portionEnKg, type Trouvaille } from "./recolte";
import { TEINTES, type NiveauDEmpreinte, type Teinte } from "./teintes";

/**
 * V4-99 (specs/faune-et-flore.md §3.8) — les plantes altérées par la magie :
 * ce qu'une espèce devient dans un monde, et la chance d'en trouver un pied.
 * Pur, à graine fixe. Ce que chacune fait est une règle (`reglesDesPlantes.ts`).
 *
 * Dans un monde, une espèce altérée a TOUJOURS la même propriété, où qu'on la
 * cueille : la teinte de la terre n'y change rien. Elle décide de ce qui y
 * pousse : une terre de feu altère surtout les espèces dont la propriété est
 * de feu, et seules la mort et l'ombre en gâtent.
 */

const zAlteration = z.object({
  key: z.enum(CLES_D_ALTERATION),
  /** Le nom que la propriété donne à la plante ; `null` : elle garde le sien (« pied altéré »). */
  name: z.string().min(1).nullable(),
  tints: z.array(z.enum(TEINTES)),
  sign: z.string().min(1),
});
export type Alteration = z.infer<typeof zAlteration>;
export const ALTERATIONS: readonly Alteration[] = z.array(zAlteration).parse(donnee);

export function alteration(cle: CleDAlteration): Alteration {
  return ALTERATIONS.find((a) => a.key === cle)!;
}

const TIREES = ALTERATIONS.filter((a) => a.name !== null);

/** Sur cent espèces : une sur cinq tire une propriété, une comestible sur dix se gâte, les autres font leur usage en mieux. */
const PART_DES_TIREES = 20;
const PART_DES_GATEES = 10;

/** L'usage qui s'améliore : l'un des siens, au hasard ; le fourrage seulement quand il n'a rien d'autre. */
function enMieux(uses: readonly PlantUse[], rng: SeededRng): CleDAlteration | null {
  const utiles = uses.filter((u) => u !== "magic");
  const choix = utiles.length > 1 ? utiles.filter((u) => u !== "fodder") : utiles;
  return choix.length > 0 ? (`better_${choix[rng.nextInt(choix.length)]!}` as CleDAlteration) : null;
}

/** Ce que cette espèce devient, altérée, dans ce monde. `null` : ce n'est pas une plante qu'on cueille. */
export function proprieteAlteree(graineDuMonde: number, espece: string): CleDAlteration | null {
  const uses = PLANTS.find((p) => p.key === espece)?.wild?.uses;
  if (!uses) return null;
  const rng = new SeededRng(deriveSeed(graineDuMonde, "plante-alteree", espece));
  const de = rng.nextInt(100);
  const tiree = () => TIREES[rng.nextInt(TIREES.length)]!.key;
  if (de < PART_DES_TIREES) return tiree();
  if (de < PART_DES_TIREES + PART_DES_GATEES && uses.includes("edible") && !uses.includes("toxic")) return "spoiled";
  return enMieux(uses, rng) ?? tiree();
}

/** Combien cette terre porte cette altération-là, de 0 à 1. */
export function affinite(cle: CleDAlteration, teinte: Teinte): number {
  const a = alteration(cle);
  if (a.tints.includes(teinte)) return 1;
  if (cle === "spoiled") return 0;
  return a.name === null ? 0.6 : 0.2;
}

/** Sur cent trouvailles, au plus : jamais plus d'une sur dix. */
const CHANCE: Record<NiveauDEmpreinte, number> = { none: 0, faint: 2, marked: 5, strong: 10 };
/** Un pied altéré pris, la contrée n'en redonne pas avant autant d'années. */
export const ANNEES_AVANT_UN_AUTRE_PIED = 3;

/** Une trouvaille dont le pied est altéré ; la propriété ne quitte pas le serveur tant qu'elle n'est pas sue (règle 5). */
export interface PiedAltere extends Trouvaille {
  alteration: CleDAlteration;
}

/** Reste-t-il à attendre, là, qu'un pied altéré revienne ? */
export function piedEnRepos(pieds: readonly PiedPris[], contree: string, jour: number, joursParAn: number): boolean {
  return pieds.some((p) => p.contree === contree && jour - p.jour < ANNEES_AVANT_UN_AUTRE_PIED * joursParAn);
}

/**
 * Parmi les plantes trouvées en une heure, le pied altéré s'il y en a un : une
 * portion, prise sur son espèce. Même endroit, même jour : même réponse.
 * `reconnues` : les espèces que le personnage sait nommer ; qui ne connaît pas
 * l'ordinaire ne voit pas ce qui en diffère, et le pied reste là.
 */
export function chercherUnPied(p: {
  graineDuMonde: number;
  graineDeLaPartie: number;
  contree: string;
  empreinte: { niveau: NiveauDEmpreinte; teinte: Teinte | null };
  jour: number;
  joursParAn: number;
  pieds: readonly PiedPris[];
  trouvailles: readonly Trouvaille[];
  reconnues: ReadonlySet<string>;
}): PiedAltere | null {
  const { niveau, teinte } = p.empreinte;
  if (niveau === "none" || teinte === null || piedEnRepos(p.pieds, p.contree, p.jour, p.joursParAn)) return null;
  for (const t of p.trouvailles) {
    if (t.kind !== "plant" || !p.reconnues.has(t.key)) continue;
    const cle = proprieteAlteree(p.graineDuMonde, t.key);
    if (!cle) continue;
    const rng = new SeededRng(deriveSeed(p.graineDeLaPartie, "pied-altere", p.contree, p.jour, t.key));
    if (rng.nextInt(1000) < CHANCE[niveau] * affinite(cle, teinte) * 10) return { ...t, portions: 1, kg: portionEnKg(t.family), alteration: cle };
  }
  return null;
}

/** La trace d'un pied pris ; les pieds revenus s'oublient. */
export function noterUnPied(pieds: readonly PiedPris[], contree: string, jour: number, joursParAn: number): PiedPris[] {
  return [...pieds.filter((x) => x.contree !== contree && piedEnRepos([x], x.contree, jour, joursParAn)), { contree, jour }].slice(-PIEDS_SUIVIS_MAX);
}

// ——— Ses noms ———

/** Le nom de la variante reconnue : celui de sa propriété, ou celui de l'espèce. */
export function nomAltere(cle: CleDAlteration, espece: string): string {
  const nom = alteration(cle).name;
  return nom ? `${nom} (${espece.charAt(0).toLowerCase()}${espece.slice(1)})` : `${espece} (pied ${cle === "spoiled" ? "gâté" : "altéré"})`;
}

/** Le nom d'un pied qu'on n'a pas su lire : l'espèce, avec quelque chose d'étrange. */
export const nomEtrange = (espece: string): string => `${espece} étrange`;

/** Le DD du test d'Intelligence (Arcanes) qui lit l'altération : celui d'une question moyenne (SRD). */
export const DD_DE_L_ALTERATION = 15;
