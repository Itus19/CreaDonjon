import { SeededRng } from "../dice/rng";
import { cleDAge, pieceDAge, vieDeCreature } from "../rules/ageDeCreature";
import { assembler, cleDAssemblage, tirerDesPieces, type CreatureEnBlocs, type FicheDAssemblage } from "../rules/assemblerCreature";
import type { LieuDeNaissance } from "../schemas/rule-blocks/creatureTemplate";
import type { ThreatKind } from "../threats/threats";
import type { Creature, CreatureTiree } from "../voyage/rencontre";
import type { Biome } from "../worldgen/biomes";
import type { NiveauDEmpreinte, Teinte } from "./teintes";

/**
 * V5-46 (`specs/regles-sans-classes.md` §9) — ce qui naît où : d'une rencontre
 * déjà tirée par le budget des règles, la première créature devient parfois un
 * assemblage que sa terre explique. La rencontre ne coûte jamais plus de PX
 * qu'avant : une bête assemblée prend la place d'une plus forte, ou d'une part
 * de sa meute. Module PUR ; le hasard est passé en paramètre.
 */

/** Ce que l'appelant sait de la terre ; rien : une terre ordinaire. */
export interface TerreDeNaissance {
  empreinte?: { niveau: NiveauDEmpreinte; teinte: Teinte | null };
  /** Une terre sacrée (`true`) ou maudite (`false`) par l'histoire. */
  sacree?: boolean | null;
  biome?: Biome;
  menace?: ThreatKind;
  /** Au fond d'un donjon : ce niveau sous la surface. */
  profond?: boolean;
  /** Depuis combien d'années elles tiennent ce lieu. */
  depuis?: number;
}

const CLIMATS: Partial<Record<Biome, readonly LieuDeNaissance[]>> = {
  hot_desert: ["hot"], savanna: ["hot"], tropical_seasonal_forest: ["hot", "wooded"], tropical_rainforest: ["hot", "wet", "wooded"], temperate_deciduous_forest: ["wooded"],
  temperate_rainforest: ["wet", "wooded"], taiga: ["frozen", "wooded"], tundra: ["frozen"], glacier: ["frozen"], cold_desert: ["frozen"], wetland: ["wet"], marine: ["wet"],
};

export function lieuxDe(t: TerreDeNaissance): Set<LieuDeNaissance> {
  const niveau = t.empreinte?.niveau ?? "none";
  // Une trace faible n'a changé personne : il faut une terre nettement marquée.
  const marquee = niveau === "marked" || niveau === "strong";
  return new Set<LieuDeNaissance>([
    ...(marquee ? (["magic"] as const) : []),
    ...(marquee && t.empreinte?.teinte ? [t.empreinte.teinte] : []),
    ...(t.sacree === true ? (["sacred"] as const) : t.sacree === false ? (["cursed"] as const) : []),
    ...(t.biome ? (CLIMATS[t.biome] ?? []) : []),
    ...(t.profond ? (["deep"] as const) : []),
    ...(t.menace ? [t.menace, ...(t.menace === "cursed_place" ? (["cursed"] as const) : [])] : []),
  ]);
}

/** Une pièce chez elle vient tant de fois plus souvent. */
const CHEZ_ELLE = 4;
/** La part de cette pièce au tirage de ce lieu : zéro, elle n'y naît pas. */
export function poidsIci(f: Pick<FicheDAssemblage, "weight" | "born">, lieux: ReadonlySet<LieuDeNaissance>): number {
  const { often, only, never } = f.born ?? {};
  if (never?.some((l) => lieux.has(l)) || (only && !only.some((l) => lieux.has(l)))) return 0;
  return f.weight * (often?.some((l) => lieux.has(l)) || only ? CHEZ_ELLE : 1);
}

/** Combien de rencontres sur cent mènent une créature assemblée *(à régler)*. */
const PART: Readonly<Record<NiveauDEmpreinte, number>> = { none: 15, faint: 20, marked: 45, strong: 70 };
export function partAssemblee(t: TerreDeNaissance): number {
  return Math.max(PART[t.empreinte?.niveau ?? "none"], t.sacree === true || t.sacree === false ? 45 : 0, t.menace || t.profond ? 30 : 0);
}
export const naitAssemblee = (t: TerreDeNaissance, rng: SeededRng): boolean => rng.nextInt(100) < partAssemblee(t);

const BASES_ESSAYEES = 3;
/** Celle qui mène, puis des plus faibles de la même liste : assemblées, elles peuvent valoir autant qu'elle. Une forme déjà altérée par la terre a son signe à elle. */
export function basesPossibles(tirage: readonly CreatureTiree[], parmi: readonly Creature[], rng: SeededRng): Creature[] {
  const [mene] = tirage;
  if (!mene || mene.alteree) return [];
  const moindres = parmi.filter((c) => c.xp > 0 && c.xp < mene.xp && c.key !== mene.key && !c.alteree).sort((a, b) => b.xp - a.xp || (a.key < b.key ? -1 : 1));
  // Les plus fortes d'abord, mais pas toujours la même.
  const voisines = moindres.slice(0, 6);
  const autres: Creature[] = [];
  while (autres.length < BASES_ESSAYEES - 1 && voisines.length > 0) autres.push(...voisines.splice(rng.nextInt(voisines.length), 1));
  return [mene, ...autres.sort((a, b) => b.xp - a.xp)];
}

/** Les façons de poser moins de pièces quand toutes coûtent trop : on ôte des traits, puis le gabarit. */
function allegements(pieces: readonly FicheDAssemblage[], garder: FicheDAssemblage | null): FicheDAssemblage[][] {
  const debuts = pieces.map((_, i) => pieces.slice(0, pieces.length - i));
  const sansGabarit = pieces[0]?.kind === "template" ? pieces.slice(1).map((_, i, t) => t.slice(0, t.length - i)) : [];
  return [...debuts, ...sansGabarit].filter((v) => v.length > 0 && (!garder || v.includes(garder)));
}

export interface Assemblage {
  /** La rencontre, la créature assemblée en tête. Son `label` garde un nom propre qu'elle avait déjà. */
  tirage: CreatureTiree[];
  pieces: FicheDAssemblage[];
}

/**
 * Assemble la créature de tête de cette rencontre, d'après les fiches du
 * ruleset et sa terre. `agee` : c'est son âge qu'on veut dire (la puissance d'un
 * grand donjon). `sansBorne` : le danger est celui du lieu, il ne se mesure pas
 * à qui entre. `null` : rien ne va à cette rencontre, elle reste ce qu'elle était.
 */
export function assemblerLaRencontre(p: {
  tirage: readonly CreatureTiree[];
  bases: readonly { creature: Creature; blocs: CreatureEnBlocs }[];
  fiches: readonly FicheDAssemblage[];
  terre: TerreDeNaissance;
  rng: SeededRng;
  nommer: (base: string, pieces: readonly FicheDAssemblage[]) => string;
  agee?: boolean;
  sansBorne?: boolean;
}): Assemblage | null {
  const [mene, ...suite] = p.tirage;
  if (!mene) return null;
  const lieux = lieuxDe(p.terre);
  const budget = p.tirage.reduce((s, c) => s + c.xp, 0);
  for (const { creature, blocs } of p.bases) {
    const age = p.terre.depuis !== undefined && (p.agee || p.rng.nextInt(2) === 0) ? pieceDAge(cleDAge(anneesDe(creature, blocs, p.terre.depuis)), creature.key, blocs) : null;
    const tirees = tirerDesPieces(blocs, p.fiches, p.rng, { poids: (f) => poidsIci(f, lieux), ...(age ? { gabarit: false } : {}), ...(p.agee ? { traits: 0 } : {}) });
    for (const pieces of allegements([...(age ? [age] : []), ...tirees], p.agee ? age : null)) {
      const xp = assembler(blocs, pieces).bloc.xp ?? creature.xp;
      if (!p.sansBorne && xp > budget) continue;
      const nom = p.nommer(creature.nom, pieces);
      const propre = mene.label !== mene.nom && !/ \d+$/.test(mene.label);
      const tete: CreatureTiree = { ...creature, espece: creature.espece ?? creature.key, key: cleDAssemblage(creature.key, pieces.map((x) => x.key)), nom, xp, label: propre ? mene.label : nom };
      // La suite tient dans ce qui reste : une meute perd des loups quand l'un d'eux en vaut trois.
      let reste = p.sansBorne ? Infinity : budget - xp;
      const gardee = suite.filter((c) => (reste -= c.xp) >= 0);
      return { tirage: [tete, ...renommer(gardee)], pieces };
    }
  }
  return null;
}

/** Venue adulte, elle a vieilli depuis. */
const anneesDe = (creature: Creature, blocs: CreatureEnBlocs, depuis: number): number => (vieDeCreature(creature.key, blocs.bloc.creature_type)?.adulte ?? 0) + depuis;

/** « Loup 2 » et « Loup 4 » redeviennent « Loup 1 » et « Loup 2 » ; resté seul, « Loup ». */
function renommer(suite: readonly CreatureTiree[]): CreatureTiree[] {
  const rang = new Map<string, number>();
  return suite.map((c) => {
    const semblables = suite.filter((x) => x.nom === c.nom).length;
    if (!c.label.startsWith(c.nom)) return c;
    const k = (rang.get(c.nom) ?? 0) + 1;
    rang.set(c.nom, k);
    return { ...c, label: semblables > 1 ? `${c.nom} ${k}` : c.nom };
  });
}
