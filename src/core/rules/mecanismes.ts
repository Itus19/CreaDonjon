import { z } from "zod";
import { normalizeForMatching } from "../linker/normalize";
import type { Ecart } from "./donjonsEtat";

/**
 * V4-358 (`specs/histoire-du-monde.md` §32.5) — les huit mécanismes d'énigme,
 * fermés : l'état que la partie garde, le geste qui le change, et une
 * vérification qui ne lit que cet état. Aucun modèle ne juge une réponse. D'où
 * sort la solution : `worldgen/history/donjons/enigmes.ts`. Module PUR.
 */

export const MECANISMES = ["key_lock", "lever_order", "weight_plate", "symbol_match", "light_beam", "water_level", "password", "offering"] as const;
export type Mecanisme = (typeof MECANISMES)[number];

/** La forme de `specs/grammaire-des-mecaniques.md` qui le montre : la demande (§2.1), ou le geste sur le plan (§2.3). */
export const FORME_DU_MECANISME: Readonly<Record<Mecanisme, "demande" | "plan">> = {
  key_lock: "demande", lever_order: "plan", weight_plate: "plan", symbol_match: "demande", light_beam: "plan", water_level: "plan", password: "demande", offering: "demande",
};

/** Les familles d'offrandes, et les mots par lesquels une chose du sac s'y range. */
export const FAMILLES_D_OFFRANDE = ["food", "flame", "metal", "water", "cloth", "bone", "gem"] as const;
export type FamilleDOffrande = (typeof FAMILLES_D_OFFRANDE)[number];

const zCle = z.string().min(1).max(120);
/** Ce que le mécanisme montre, tel qu'on l'a laissé. */
export const zEtatDeMecanisme = z.discriminatedUnion("of", [
  z.object({ of: z.literal("key_lock"), key: zCle.nullable() }),
  z.object({ of: z.literal("lever_order"), pulled: z.array(zCle).max(6) }),
  /** En livres, l'unité des règles. */
  z.object({ of: z.literal("weight_plate"), weight: z.number().min(0).max(100_000) }),
  z.object({ of: z.literal("symbol_match"), wheels: z.array(zCle.nullable()).max(4) }),
  z.object({ of: z.literal("light_beam"), lit: z.array(zCle).max(6), mirror: zCle.nullable() }),
  z.object({ of: z.literal("water_level"), open: z.array(z.number().int().min(1).max(3)).max(3) }),
  z.object({ of: z.literal("password"), word: z.string().max(200).nullable() }),
  z.object({ of: z.literal("offering"), family: z.enum(FAMILLES_D_OFFRANDE).nullable() }),
]);
export type EtatDeMecanisme = z.infer<typeof zEtatDeMecanisme>;

/** La réponse attendue ; ne quitte jamais le serveur (règle absolue 5). */
export type Solution =
  | { of: "key_lock"; key: string }
  | { of: "lever_order"; order: string[] }
  | { of: "weight_plate"; min: number; max: number }
  | { of: "symbol_match"; wheels: string[] }
  | { of: "light_beam"; lit: string[]; mirror: string }
  | { of: "water_level"; level: number }
  /** Le nom, et tout ce qui se dit pour lui, déjà passé par `motSimple`. */
  | { of: "password"; name: string; words: string[] }
  | { of: "offering"; families: FamilleDOffrande[] };

/** Un mot dit, sans accents, casse, ponctuation ni article devant. */
export const motSimple = (mot: string): string =>
  normalizeForMatching(mot).replace(/[^a-z0-9]+/g, " ").trim().replace(/^(?:le|la|les|l|du|des|de|d) (?=.)/, "");

const memesCles = (a: readonly string[], b: readonly string[]): boolean => new Set(a).size === new Set(b).size && a.every((x) => b.includes(x));

/** La seule vérification : l'état, et la solution. */
export function estResolue(etat: EtatDeMecanisme, s: Solution): boolean {
  switch (s.of) {
    case "key_lock":
      return etat.of === s.of && etat.key === s.key;
    case "lever_order":
      return etat.of === s.of && etat.pulled.length === s.order.length && etat.pulled.every((x, k) => x === s.order[k]);
    case "weight_plate":
      return etat.of === s.of && etat.weight >= s.min && etat.weight <= s.max;
    case "symbol_match":
      return etat.of === s.of && etat.wheels.length === s.wheels.length && etat.wheels.every((x, k) => x === s.wheels[k]);
    case "light_beam":
      return etat.of === s.of && etat.mirror === s.mirror && memesCles(etat.lit, s.lit);
    case "water_level":
      return etat.of === s.of && hauteurDeLEau(etat.open) === s.level;
    case "password":
      return etat.of === s.of && etat.word !== null && s.words.includes(motSimple(etat.word));
    case "offering":
      return etat.of === s.of && etat.family !== null && s.families.includes(etat.family);
  }
}

/** Trois vannes, qui font monter l'eau d'un, deux et trois crans. */
export const VANNES = [1, 2, 3] as const;
export const CRANS_D_EAU = 6;
export const hauteurDeLEau = (ouvertes: readonly number[]): number => ouvertes.reduce((s, v) => s + v, 0);

/** Le mécanisme avant qu'on y touche. */
export function etatInitial(s: Solution): EtatDeMecanisme {
  switch (s.of) {
    case "key_lock":
      return { of: s.of, key: null };
    case "lever_order":
      return { of: s.of, pulled: [] };
    case "weight_plate":
      return { of: s.of, weight: 0 };
    case "symbol_match":
      return { of: s.of, wheels: s.wheels.map(() => null) };
    case "light_beam":
      return { of: s.of, lit: [], mirror: null };
    case "water_level":
      return { of: s.of, open: [] };
    case "password":
      return { of: s.of, word: null };
    case "offering":
      return { of: s.of, family: null };
  }
}

/** Un geste sur le mécanisme, tel qu'il arrive du client. */
export const zGesteDeMecanisme = z.discriminatedUnion("do", [
  z.object({ do: z.literal("turn_key"), key: zCle }),
  z.object({ do: z.literal("pull"), lever: zCle }),
  z.object({ do: z.literal("weigh"), weight: z.number().min(0).max(100_000) }),
  z.object({ do: z.literal("wheel"), wheel: z.number().int().min(0).max(3), symbol: zCle }),
  z.object({ do: z.literal("light"), source: zCle }),
  z.object({ do: z.literal("mirror"), target: zCle }),
  z.object({ do: z.literal("valve"), valve: z.number().int().min(1).max(3) }),
  z.object({ do: z.literal("say"), word: z.string().trim().min(1).max(200) }),
  /** La famille vient du serveur, d'après la chose du sac (`familleDeLOffrande`), jamais du client. */
  z.object({ do: z.literal("offer"), family: z.enum(FAMILLES_D_OFFRANDE) }),
]);
export type GesteDeMecanisme = z.infer<typeof zGesteDeMecanisme>;

/** Ce que le mécanisme propose ; se montre à l'écran, et ne dit pas la réponse. */
export type Choix =
  | { of: "key_lock"; keys: string[] }
  | { of: "lever_order"; levers: string[] }
  /** Des poids posés là, tous pareils. */
  | { of: "weight_plate"; unit: number; pieces: number }
  | { of: "symbol_match"; wheels: string[][] }
  | { of: "light_beam"; sources: string[]; targets: string[] }
  /** L'année gravée à chaque cran, de bas en haut. */
  | { of: "water_level"; marks: number[] }
  | { of: "password" }
  | { of: "offering" };

/** Bascule : dedans, elle sort ; dehors, elle entre. */
const basculer = <T>(liste: readonly T[], x: T): T[] => (liste.includes(x) ? liste.filter((y) => y !== x) : [...liste, x]);

/** Le mécanisme après le geste ; `null` : ce geste n'a pas de prise ici. */
export function jouerLeGeste(etat: EtatDeMecanisme, g: GesteDeMecanisme, choix: Choix): EtatDeMecanisme | null {
  if (g.do === "turn_key" && etat.of === "key_lock" && choix.of === "key_lock") return choix.keys.includes(g.key) ? { ...etat, key: g.key } : null;
  if (g.do === "pull" && etat.of === "lever_order" && choix.of === "lever_order") return choix.levers.includes(g.lever) && !etat.pulled.includes(g.lever) ? { ...etat, pulled: [...etat.pulled, g.lever] } : null;
  if (g.do === "weigh" && etat.of === "weight_plate") return { ...etat, weight: g.weight };
  if (g.do === "wheel" && etat.of === "symbol_match" && choix.of === "symbol_match") return choix.wheels[g.wheel]?.includes(g.symbol) ? { ...etat, wheels: etat.wheels.map((x, k) => (k === g.wheel ? g.symbol : x)) } : null;
  if (g.do === "light" && etat.of === "light_beam" && choix.of === "light_beam") return choix.sources.includes(g.source) ? { ...etat, lit: basculer(etat.lit, g.source) } : null;
  if (g.do === "mirror" && etat.of === "light_beam" && choix.of === "light_beam") return choix.targets.includes(g.target) ? { ...etat, mirror: g.target } : null;
  if (g.do === "valve" && etat.of === "water_level") return { ...etat, open: basculer(etat.open, g.valve) };
  if (g.do === "say" && etat.of === "password") return { ...etat, word: g.word };
  if (g.do === "offer" && etat.of === "offering") return { ...etat, family: g.family };
  return null;
}

/** Tout est-il en place pour essayer ? Tant que non, on n'a pas répondu, donc pas pu se tromper. */
export function estPret(etat: EtatDeMecanisme, s: Solution): boolean {
  switch (etat.of) {
    case "key_lock":
      return etat.key !== null;
    case "lever_order":
      return s.of === etat.of && etat.pulled.length === s.order.length;
    case "weight_plate":
      return etat.weight > 0;
    case "symbol_match":
      return etat.wheels.every((x) => x !== null);
    case "light_beam":
      return etat.lit.length > 0 && etat.mirror !== null;
    case "water_level":
      return etat.open.length > 0;
    case "password":
      return etat.word !== null && motSimple(etat.word) !== "";
    case "offering":
      return etat.family !== null;
  }
}

export type IssueDeLEssai = { issue: "pending" } | { issue: "solved" | "reset"; ecarts: Ecart[] } | { issue: "trap"; piege: string; ecarts: Ecart[] };

/**
 * On répond. Une erreur déclenche le piège du mécanisme s'il en a un et qu'il
 * n'est pas parti, et le remet toujours à zéro : on peut toujours recommencer.
 */
export function essayer(p: { etat: EtatDeMecanisme; solution: Solution; salle: string; porte: readonly [string, string]; piege: string | null; jour: number }): IssueDeLEssai {
  const { etat, solution, salle, jour } = p;
  if (!estPret(etat, solution)) return { issue: "pending" };
  if (estResolue(etat, solution)) return { issue: "solved", ecarts: [{ kind: "puzzle", room: salle, day: jour }, { kind: "door", link: [...p.porte], how: "opened", day: jour }] };
  const aZero: Ecart = { kind: "mechanism", room: salle, state: etatInitial(solution), day: jour };
  return p.piege ? { issue: "trap", piege: p.piege, ecarts: [{ kind: "trap", room: salle, how: "sprung", day: jour }, aZero] } : { issue: "reset", ecarts: [aZero] };
}

/** Un mot sans accents, au singulier ou au pluriel, qui range une chose dans sa famille. */
const MOTS_DES_OFFRANDES: readonly (readonly [FamilleDOffrande, RegExp])[] = [
  ["flame", /\b(?:torches?|bougies?|chandelles?|cierges?|lampes?|lanternes?|encens|huile|braises?|briquet)\b/],
  ["water", /\b(?:eau|coquilles?|coquillages?|outres?|gourdes?|fioles?|poissons?)\b/],
  ["food", /\b(?:pains?|miel|sel|vins?|bieres?|rations?|fromages?|viandes?|fruits?|pommes?|grains?|epis?|ble|gerbes?|gateaux?|vivres|repas|raisins?)\b/],
  ["cloth", /\b(?:tissus?|laine|lin|soie|toiles?|cordes?|fils?|rubans?|capes?|manteaux?|robes?|vetements?|masques?|couvertures?|fourrures?)\b/],
  ["bone", /\b(?:os|ossements?|cranes?|cornes?|dents?|crocs?|griffes?|plumes?|bois de cerf|cendres?|peaux?|cuirs?)\b/],
  ["gem", /\b(?:verres?|miroirs?|ambre|gemmes?|pierres?|perles?|cristal|cristaux|rubis|saphirs?|emeraudes?|diamants?|jades?|quartz|obsidiennes?)\b/],
  ["metal", /\b(?:fer|acier|bronze|cuivre|argent|or|pieces?|monnaies?|epees?|dagues?|haches?|lances?|marteaux?|masses?|clous?|cles?|cloches?|clochettes?|chaines?|boucliers?|aiguilles?|couteaux?|armures?|cottes?)\b/],
];

/** La famille de cette chose du sac, d'après son nom ; `null` : elle n'est d'aucune, le mécanisme n'en veut pas. */
export function familleDeLOffrande(nom: string): FamilleDOffrande | null {
  const net = normalizeForMatching(nom);
  return MOTS_DES_OFFRANDES.find(([, r]) => r.test(net))?.[0] ?? null;
}

/** Investigation, sur le mécanisme ; Histoire, sur qui l'a bâti. */
export const COMPETENCES_D_ENIGME = ["investigation", "history"] as const;
export type CompetenceDEnigme = (typeof COMPETENCES_D_ENIGME)[number];
/** Au plus tant d'indices par énigme viennent d'un jet. */
export const INDICES_PAR_JET = 2;

export type IndicesObtenus = Extract<Ecart, { kind: "clue" }>;

/** Peut-on chercher un indice de plus ? Une compétence qui n'a rien donné ne redonne sa chance que le lendemain ; jamais de réussite automatique. */
export function peutChercher(avant: IndicesObtenus | undefined, competence: CompetenceDEnigme, jour: number): "yes" | "enough" | "tried_today" {
  if ((avant?.found.length ?? 0) >= INDICES_PAR_JET) return "enough";
  return avant?.day === jour && avant.failed.includes(competence) ? "tried_today" : "yes";
}

/** Le DD de la recherche, d'après la profondeur (choix maison, sur l'échelle des règles : moyen, puis difficile). */
export const ddDeLaRecherche = (rang: number): number => (rang <= 3 ? 15 : 20);

/** Ce qu'on garde du jet. */
export function apresLaRecherche(avant: IndicesObtenus | undefined, p: { salle: string; competence: CompetenceDEnigme; reussi: boolean; jour: number }): IndicesObtenus {
  const rates = avant?.day === p.jour ? avant.failed : [];
  return {
    kind: "clue",
    room: p.salle,
    found: p.reussi ? [...(avant?.found ?? []), p.competence].slice(0, INDICES_PAR_JET) : (avant?.found ?? []),
    failed: p.reussi || rates.includes(p.competence) ? rates : [...rates, p.competence],
    day: p.jour,
  };
}
