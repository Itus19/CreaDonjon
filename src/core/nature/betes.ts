import { SeededRng } from "../dice/rng";
import { deNom } from "../rules/conduite";
import type { Creature } from "../voyage/rencontre";
import { deriveSeed } from "../worldgen/seed";
import { ANIMALS, type Animal, type AnimalRole, type ReserveFamily } from "./catalogue";
import { climatDeNature } from "./recolte";
import type { PrelevementGarde } from "./memoire";
import { NIVEAUX_DE_RESERVE, niveauxDeLaContree, pressionDeLaContree, type Contree, type DateDeNature, type NiveauDeReserve } from "./reserve";

/**
 * V4-78 (specs/faune-et-flore.md §4.4) — les bêtes d'une contrée : celles que
 * la route fait surgir, leurs signes, et combien la réserve en envoie. Pur ;
 * les tirages sont à graine fixe.
 */

export type PaysDesBetes = Pick<Contree, "biome" | "relief" | "climat">;

/** Celles qui ne quittent pas l'eau : ni route, ni traque. */
const DANS_L_EAU: ReadonlySet<string> = new Set(["archelon", "giant-octopus", "giant-shark", "hunter-shark", "killer-whale", "plesiosaurus", "reef-shark", "swarm-of-piranhas"]);

/** Le gros gibier qui charge au lieu de fuir : dangereux sur la route, et au bout d'une piste. */
const QUI_CHARGENT: ReadonlySet<string> = new Set(["boar", "giant-boar", "warthog", "giant-goat", "hippopotamus", "rhinoceros", "buffalo", "aurochs", "musk_ox", "elephant", "mammoth", "walrus"]);
/** … dont celui qui s'en prend à des voyageurs sans qu'on le cherche. */
const QUI_CHARGENT_SUR_LA_ROUTE: ReadonlySet<string> = new Set(["boar", "giant-boar", "warthog", "giant-goat", "hippopotamus", "rhinoceros"]);

export const especeDeBete = (key: string): Animal | null => ANIMALS.find((a) => a.key === key) ?? null;
/** Fait-elle face quand elle voit venir quelqu'un ? Un prédateur ou un gibier qui charge, oui ; les autres détalent. */
export const faitFace = (a: Pick<Animal, "key" | "role">): boolean => a.role !== "big_game" || QUI_CHARGENT.has(a.key);

/** La famille de réserve d'une bête ; `null` : elle n'est pas dans la réserve (une goule, un gobelin). */
export function familleDeLaBete(role: AnimalRole): ReserveFamily | null {
  return role === "big_game" || role === "small_game" || role === "fish" ? role : role === "predator" ? "predators" : null;
}

/** Vit-elle ici ? Le biome, le relief et le climat ; jamais une bête des terres perdues ni du fond de l'eau. */
export function vitIci(a: Animal, c: PaysDesBetes): boolean {
  if (DANS_L_EAU.has(a.key) || !a.biomes.includes(c.biome)) return false;
  const climat = climatDeNature(c.climat);
  const convient = (x: Pick<Animal, "climates" | "relief">) => (!x.climates || x.climates.includes(climat)) && (!x.relief || x.relief.some((r) => c.relief.includes(r)));
  const ici = a.restrictions?.[c.biome];
  return convient(a) && (!ici || convient(ici));
}

/** Les bêtes qui peuvent surgir sur la route : prédateurs, créatures sauvages, nuées et gibier qui charge. */
export function betesDeLaRoute(c: PaysDesBetes): Creature[] {
  return ANIMALS.flatMap((a): Creature[] => {
    const cle = a.srd ?? a.modelSrd;
    const surgit = a.role === "predator" || a.role === "monster" || QUI_CHARGENT_SUR_LA_ROUTE.has(a.key) || a.key === "swarm-of-insects";
    return surgit && cle && a.xp !== undefined && vitIci(a, c) ? [{ key: cle, xp: a.xp, nom: a.name, espece: a.key }] : [];
  });
}

const cran = (n: NiveauDeReserve) => NIVEAUX_DE_RESERVE.indexOf(n);
/** Même sans prédateurs, le pays garde ses gobelins et ses goules. */
const FACTEUR_MIN = 0.25;

/** Ce que la réserve fait au taux des bêtes : leur nombre, et la faim qui les enhardit quand le gibier manque. */
export function facteurDesBetes(niveaux: Readonly<Record<ReserveFamily, NiveauDeReserve>>): number {
  const nombre = Math.max(FACTEUR_MIN, cran(niveaux.predators) / 2);
  const gibier = Math.max(cran(niveaux.big_game), cran(niveaux.small_game));
  return nombre * (gibier <= 1 ? 1.5 : gibier >= 3 ? 0.75 : 1);
}

/** Ce que la route sait des bêtes d'ici : leur taux, et celles qui peuvent surgir. */
export interface BetesDuPays {
  facteur: number;
  rencontre: { betes: Creature[]; contree: string; joursParAn: number };
}

export function betesDuPays(c: Contree, date: DateDeNature, prelevements: readonly PrelevementGarde[]): BetesDuPays {
  return {
    facteur: facteurDesBetes(niveauxDeLaContree(c, date, pressionDeLaContree(prelevements, c.id, date))),
    rencontre: { betes: betesDeLaRoute(c), contree: c.id, joursParAn: date.joursParAn },
  };
}

// ——— Les signes ———

const SANS_EMPREINTES = /snake|swarm|hawk|eagle|wasp|spider|bat$|scorpion|vulture/;

/** Des traces sur le chemin : la bête d'ici qui les a laissées. `null` : aucune qui en laisse. */
export function phraseDesTraces(c: PaysDesBetes, seed: number): string | null {
  const betes = ANIMALS.filter((a) => (a.role === "predator" || a.role === "big_game") && !SANS_EMPREINTES.test(a.key) && vitIci(a, c));
  if (betes.length === 0) return null;
  const rng = new SeededRng(deriveSeed(seed, "traces"));
  const a = betes[rng.nextInt(betes.length)]!;
  const nom = deNom(a.name.toLowerCase());
  return [`Des empreintes ${nom}, encore fraîches, croisent le chemin.`, `Des traces ${nom} suivent le chemin un moment, puis s'en écartent.`, `Dans la boue, au bord du chemin, des empreintes ${nom}.`][rng.nextInt(3)]!;
}

const VOIX: readonly (readonly [RegExp, string])[] = [
  [/^(dire-)?wolf$/, "Des hurlements de loups montent dans la nuit et se répondent."],
  [/hyena$/, "Des ricanements d'hyènes courent dans le noir."],
  [/^jackal$/, "Des chacals jappent dans la nuit, de plus en plus près."],
  [/^lion$/, "Un rugissement roule dans la nuit, au loin."],
  [/^(tiger|panther|saber-toothed-tiger)$/, "Un feulement rauque, dans le noir, tout près du campement."],
  [/bear$/, "Quelque chose de lourd flaire autour du campement, grogne, puis s'éloigne."],
  [/crocodile$/, "Un corps lourd glisse dans l'eau, non loin du campement."],
];

/** Ce qu'on entend la nuit : la voix d'un prédateur d'ici, sinon un rôdeur qu'on ne nomme pas. */
export function phraseDeLaNuit(c: PaysDesBetes, seed: number): string {
  const voix = [...new Set(ANIMALS.filter((a) => a.role === "predator" && vitIci(a, c)).flatMap((a) => VOIX.find(([cle]) => cle.test(a.key))?.[1] ?? []))];
  return voix.length > 0 ? voix[new SeededRng(deriveSeed(seed, "voix")).nextInt(voix.length)]! : "Des pas tournent autour du campement, puis s'éloignent.";
}
