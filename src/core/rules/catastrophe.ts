import { z } from "zod";
import { titreDeLaCatastrophe } from "@/src/i18n/poigneesFr";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { EffectsBlockData, SPELL_DAMAGE_TYPES } from "../schemas/rule-blocks/spellBlocks";
import type { EffectNode } from "./triggers";
import { idDeFait } from "../worldgen/history/sim/idDeFait";
import type { FaitQuiPese } from "../worldgen/history/sim/faits";
import type { QuandDuFait } from "./faitsDuTour";

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md` §4) — un sort de dégâts
 * assez vaste, lancé sur une ville, n'est plus un combat : c'est une
 * catastrophe. Sa surface et son élément disent combien de gens meurent ; un
 * fait daté le porte à l'histoire du monde. Chiffres maison. Module PUR.
 */

export type TypeDeDegats = (typeof SPELL_DAMAGE_TYPES)[number];

/** En dessous de ce rayon, le combat ordinaire suffit. */
export const RAYON_D_UNE_CATASTROPHE = 150;
/** Les gens au kilomètre carré d'une ville close. */
const DENSITE = 15_000;
/** Une tranche de 2d6, réduite de moitié par qui esquive, en laisse debout ; deux ne laissent personne. */
const SEVERITE_D_UNE_TRANCHE = 0.6;
/** Ce que les murs n'arrêtent pas, selon ce qui frappe. */
const EXPOSITION: Readonly<Partial<Record<string, number>>> = { psychic: 1, necrotic: 0.9, poison: 0.8, fire: 0.7, thunder: 0.6, force: 0.6, lightning: 0.4 };
const EXPOSITION_ORDINAIRE = 0.5;
/** Le feu et le tonnerre abattent les murs et vident les greniers ; le reste les laisse presque entiers. */
const ABAT_LES_MURS: ReadonlySet<string> = new Set(["fire", "thunder"]);

export interface Desastre {
  /** La part de la ville sous le sort (0 à 1). */
  touchee: number;
  /** La part des gens tués (0 à 1). */
  morts: number;
  nombre: number;
  /** La part des réserves détruite. */
  reserves: number;
  /** La chance qu'un lieu de la ville tombe. */
  lieux: number;
}

/** Ce que ce sort fait d'une ville ; `null` : trop petit pour en faire une catastrophe. */
export function desastreDuSort(p: { rayon: number; tranches: number; type: string; population: number }): Desastre | null {
  if (p.rayon < RAYON_D_UNE_CATASTROPHE || p.population <= 0) return null;
  const touchee = Math.min(1, (Math.PI * (p.rayon / 1000) ** 2) / (p.population / DENSITE));
  const morts = touchee * (EXPOSITION[p.type] ?? EXPOSITION_ORDINAIRE) * (p.tranches >= 2 ? 1 : SEVERITE_D_UNE_TRANCHE);
  return { touchee, morts, nombre: Math.round(p.population * morts), reserves: touchee * (p.type === "fire" ? 0.8 : 0.3), lieux: touchee * (ABAT_LES_MURS.has(p.type) ? 0.8 : 0.2) };
}

/** Les dégâts qu'un sort verse sur toute sa zone : leur type, et combien de fois 2d6. `null` : il ne blesse pas. */
export function degatsDeLaZone(effects: Pick<EffectsBlockData, "effects">): { type: string; tranches: number } | null {
  const lire = (nodes: readonly EffectNode[]): { type: string; tranches: number } | null => {
    for (const n of nodes) {
      if (n.action === "deal_damage" && n.amount.op === "dice" && typeof n.amount.count === "number") return { type: n.damage_type ?? "force", tranches: n.amount.count / 2 };
      const r = n.action === "saving_throw" ? lire(n.on_fail ?? []) : null;
      if (r) return r;
    }
    return null;
  };
  return lire(effects.effects as readonly EffectNode[]);
}

/** Le sort tombe-t-il sur cette personne, sur ce lieu ? Le même tirage à chaque relecture. */
export const estFrappe = (graine: string, id: string, chance: number): boolean => new SeededRng(deriveSeed(0, "catastrophe", graine, id)).nextInt(1000) < chance * 1000;

const millieme = (x: number) => Math.round(x * 1000) / 1000;

/** Les faits que l'histoire du monde vivra : les morts, les greniers, et l'ordre qui vacille. */
export function faitsDUneCatastrophe(p: { quand: QuandDuFait; siteId: string; ville: string; type: string; desastre: Desastre }): FaitQuiPese[] {
  const { morts, reserves, nombre } = p.desastre;
  const commun = { ...p.quand, ville: p.siteId, source: "personnage" as const };
  const id = (genre: FaitQuiPese["genre"], plus = "") => idDeFait(genre, p.quand.annee, `${p.siteId}${plus}`);
  return [
    { ...commun, id: id("catastrophe"), genre: "catastrophe", force: millieme(morts), titre: titreDeLaCatastrophe(p.type, p.ville, nombre) },
    { ...commun, id: id("reserves_detruites"), genre: "reserves_detruites", force: millieme(reserves) },
    { ...commun, id: id("choc_de_regime", ":stability"), genre: "choc_de_regime", agregat: "stability", force: -Math.round(100 * morts) },
  ];
}

/** Au-delà, les plus anciennes tombes s'oublient. */
const TOMBES_GARDEES = 200;
/** Ce que la scène en garde, par ville : des faits résolus, que l'annulation du tour défait. */
export const zCatastropheVecue = z.object({
  jour: z.number().int(),
  type: z.string().min(1).max(40),
  /** La part des gens tués en tout. */
  morts: z.number().min(0).max(1),
  nombre: z.number().int().min(0),
  /** La population de la page quand le sort est tombé : tant que la page dit ce nombre, les morts n'y sont pas comptés. */
  avant: z.number().int().min(0),
  /** Les gens de la ville qu'on connaissait et qui n'en sont plus. */
  tombes: z.array(z.string().min(1).max(64)).max(TOMBES_GARDEES),
});
export type CatastropheVecue = z.infer<typeof zCatastropheVecue>;

const restants = (c: CatastropheVecue): number => Math.round(c.avant * (1 - c.morts));

/** La ville frappée une fois de plus : `population`, celle qu'on y voit aujourd'hui, les morts d'avant déjà comptés. */
export function noterLaCatastrophe(deja: CatastropheVecue | undefined, p: { jour: number; type: string; population: number; desastre: Desastre; tombes: readonly string[] }): CatastropheVecue {
  const suite = deja && restants(deja) === p.population ? deja : null;
  return { jour: p.jour, type: p.type, morts: 1 - (1 - (suite?.morts ?? 0)) * (1 - p.desastre.morts), nombre: (suite?.nombre ?? 0) + p.desastre.nombre, avant: suite?.avant ?? p.population, tombes: [...new Set([...(deja?.tombes ?? []), ...p.tombes])].slice(-TOMBES_GARDEES) };
}

/**
 * La ville telle qu'elle reste après la catastrophe, tant que l'histoire du
 * monde n'a pas récrit sa page. Appliquée deux fois, elle ne change plus.
 */
export function villeApresLaCatastrophe(page: SettlementBlockData, c: CatastropheVecue | undefined): SettlementBlockData {
  return c && page.population === c.avant ? { ...page, population: restants(c) } : page;
}
