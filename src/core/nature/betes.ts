import { SeededRng } from "../dice/rng";
import { deNom } from "../rules/conduite";
import type { Creature } from "../voyage/rencontre";
import { deriveSeed } from "../worldgen/seed";
import { ANIMALS, type Animal, type AnimalRole, type ReserveFamily } from "./catalogue";
import { choisirLeGroupe, estAlteree, formesDIci, ordinaireDe, signeDeLaBete, TERRE_ORDINAIRE, type TerreDesBetes } from "./betesAlterees";
import { climatDeNature } from "./recolte";
import type { PrelevementGarde } from "./memoire";
import { NIVEAUX_DE_RESERVE, niveauxDeLaContree, pressionDeLaContree, type Contree, type DateDeNature, type NiveauDeReserve } from "./reserve";

/**
 * V4-78 (specs/faune-et-flore.md §4.4) — les bêtes d'une contrée : celles que
 * la route fait surgir, leurs signes, et combien la réserve en envoie. Pur ;
 * les tirages sont à graine fixe.
 */

export type PaysDesBetes = Pick<Contree, "biome" | "relief" | "climat" | "perdue">;

/** Celles qui ne quittent pas l'eau : ni route, ni traque. */
const DANS_L_EAU: ReadonlySet<string> = new Set(["archelon", "giant-octopus", "giant-shark", "hunter-shark", "killer-whale", "plesiosaurus", "reef-shark", "swarm-of-piranhas"]);

/** Le gros gibier qui charge au lieu de fuir : dangereux sur la route, et au bout d'une piste. */
const QUI_CHARGENT: ReadonlySet<string> = new Set(["boar", "giant-boar", "warthog", "giant-goat", "hippopotamus", "rhinoceros", "buffalo", "aurochs", "musk_ox", "elephant", "mammoth", "walrus", "triceratops", "ankylosaurus"]);
/** … dont celui qui s'en prend à des voyageurs sans qu'on le cherche. */
const QUI_CHARGENT_SUR_LA_ROUTE: ReadonlySet<string> = new Set(["boar", "giant-boar", "warthog", "giant-goat", "hippopotamus", "rhinoceros", "triceratops", "ankylosaurus"]);

export const especeDeBete = (key: string): Animal | null => ANIMALS.find((a) => a.key === key) ?? null;
/** Fait-elle face quand elle voit venir quelqu'un ? Un prédateur ou un gibier qui charge, oui ; les autres détalent. */
export const faitFace = (a: Pick<Animal, "key" | "role">): boolean => a.role !== "big_game" || QUI_CHARGENT.has(a.key);

/** La famille de réserve d'une bête ; `null` : elle n'est pas dans la réserve (une goule, un gobelin). */
export function familleDeLaBete(role: AnimalRole): ReserveFamily | null {
  return role === "big_game" || role === "small_game" || role === "fish" ? role : role === "predator" ? "predators" : null;
}

/** La famille où compter sa mort : une forme altérée qu'aucune réserve ne porte pèse sur l'espèce dont elle vient. */
export function familleDeLEspece(a: Pick<Animal, "key" | "role">): ReserveFamily | null {
  const ordinaire = ordinaireDe(a.key);
  return familleDeLaBete(a.role) ?? (ordinaire ? familleDeLaBete(ordinaire.role) : null);
}

const estPerdue = (a: Pick<Animal, "habitats">): boolean => a.habitats?.includes("lost_lands") === true;

/** Vit-elle ici ? Le biome, le relief et le climat ; jamais une bête du fond de l'eau. V4-101 : celles des terres perdues ne vivent que là. */
export function vitIci(a: Animal, c: PaysDesBetes): boolean {
  if (estPerdue(a)) return c.perdue === true && !DANS_L_EAU.has(a.key);
  if (DANS_L_EAU.has(a.key) || !a.biomes.includes(c.biome)) return false;
  const climat = climatDeNature(c.climat);
  const convient = (x: Pick<Animal, "climates" | "relief">) => (!x.climates || x.climates.includes(climat)) && (!x.relief || x.relief.some((r) => c.relief.includes(r)));
  const ici = a.restrictions?.[c.biome];
  return convient(a) && (!ici || convient(ici));
}

const creature = (a: Animal): Creature[] => {
  const cle = a.srd ?? a.modelSrd;
  return cle && a.xp !== undefined ? [{ key: cle, xp: a.xp, nom: a.name, espece: a.key, ...(estPerdue(a) ? { perdue: true as const } : {}) }] : [];
};

/**
 * Les bêtes qui peuvent surgir sur la route : prédateurs, créatures sauvages,
 * nuées et gibier qui charge. V4-100 : les formes altérées portent ce qui les
 * distingue ; une terre marquée en enhardit même de paisibles (un lézard géant).
 */
export function betesDeLaRoute(c: PaysDesBetes, terre: TerreDesBetes = TERRE_ORDINAIRE): Creature[] {
  const surgitSurLaRoute = (a: Animal) => a.role === "predator" || a.role === "monster" || QUI_CHARGENT_SUR_LA_ROUTE.has(a.key) || a.key === "swarm-of-insects";
  const signe = signeDeLaBete(terre.teinte);
  return [
    ...ANIMALS.filter((a) => !estAlteree(a.key) && surgitSurLaRoute(a) && vitIci(a, c)).flatMap(creature),
    ...formesDIci(terre, (a) => vitIci(a, c)).filter((a) => terre.teinte !== null || surgitSurLaRoute(a)).flatMap(creature).map((x) => ({ ...x, alteree: signe })),
  ];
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
  rencontre: { betes: Creature[]; terre: TerreDesBetes["niveau"]; contree: string; joursParAn: number };
}

export function betesDuPays(c: Contree, date: DateDeNature, prelevements: readonly PrelevementGarde[], terre: TerreDesBetes = TERRE_ORDINAIRE): BetesDuPays {
  return {
    facteur: facteurDesBetes(niveauxDeLaContree(c, date, pressionDeLaContree(prelevements, c.id, date))),
    rencontre: { betes: betesDeLaRoute(c, terre), terre: terre.niveau, contree: c.id, joursParAn: date.joursParAn },
  };
}

// ——— Les signes ———

const SANS_EMPREINTES = /snake|swarm|hawk|eagle|wasp|spider|bat$|scorpion|vulture/;
export const laisseDesTraces = (a: Pick<Animal, "key">): boolean => !SANS_EMPREINTES.test(a.key);

/** Des traces sur le chemin : la bête d'ici qui les a laissées. `null` : aucune qui en laisse. */
export function phraseDesTraces(c: PaysDesBetes, seed: number, terre: TerreDesBetes = TERRE_ORDINAIRE): string | null {
  const rng = new SeededRng(deriveSeed(seed, "traces"));
  const ordinaires = ANIMALS.filter((a) => (a.role === "predator" || a.role === "big_game") && !estAlteree(a.key) && laisseDesTraces(a) && vitIci(a, c));
  const betes = choisirLeGroupe(ordinaires, formesDIci(terre, (a) => vitIci(a, c)).filter(laisseDesTraces), terre.niveau, rng);
  if (betes.length === 0) return null;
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
