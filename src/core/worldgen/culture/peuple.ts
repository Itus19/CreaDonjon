import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { deriveSeed } from "../seed";
import { graineDuPeuple, peupleDeLaVille, tirerPlusieurs, tirerPondere, unAlea, v0 } from "./tirage";

/**
 * V4-270 (`specs/societes.md` §1.6, §1.11) — ce qu'un peuple fait et qu'on
 * reconnaît : ses motifs, ses arts, ses rites de passage, son geste
 * d'hospitalité, son deuil. Tiré une fois par peuple à graine fixe, penché par
 * le pays de son berceau et par les valeurs de la ville ; rien n'est gardé.
 * Les listes sont fermées ; leurs libellés vivent dans `src/i18n/cultureFr.ts`.
 * Module PUR.
 */

export const MOTIFS = [
  "salt", "glass", "stars", "iron", "stag", "spring", "ash", "honey", "rope", "wind",
  "bone", "bread", "mask", "bell", "river", "yew", "raven", "lamp", "wool", "amber",
  "standing_stone", "wave", "fire", "snow", "vine", "horse", "bee", "wolf", "key", "mirror",
  "needle", "moon", "sun", "grain", "hammer", "shell", "mist", "serpent", "tower", "hand",
] as const;
export type Motif = (typeof MOTIFS)[number];

/** Les motifs qui sont une bête : le peuple qui la porte ne la mange pas, quand les mets défendus y sont jugés. */
export const BETES_DES_MOTIFS: Partial<Record<Motif, true>> = { stag: true, raven: true, horse: true, bee: true, wolf: true, serpent: true };

/** Ce que le pays du berceau donne plus souvent (choix maison, à régler au banc). */
const MOTIFS_DU_FROID: readonly Motif[] = ["snow", "wolf", "amber", "standing_stone", "mist", "wool"];
const MOTIFS_DU_CHAUD: readonly Motif[] = ["sun", "serpent", "vine", "honey", "bee", "spring"];

export const FORMES_D_ART = ["call_and_response", "lament", "recited_epic", "verse_joust", "round_dance", "weapon_dance", "masked_dance", "polyphony", "drums"] as const;
export type FormeDArt = (typeof FORMES_D_ART)[number];
export const INSTRUMENTS = ["flute", "fiddle", "horn", "harp", "drum", "bells", "voice"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
export const OCCASIONS = ["dead", "weddings", "work", "vigil", "war"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const RITES_DE_NAISSANCE = ["named_seventh_day", "hidden_name", "shown_to_ancestors", "tree_planted"] as const;
export type RiteDeNaissance = (typeof RITES_DE_NAISSANCE)[number];
export const RITES_DE_MAJORITE = ["ordeal", "vigil", "body_mark", "first_journey", "first_work"] as const;
export type RiteDeMajorite = (typeof RITES_DE_MAJORITE)[number];
export const GESTES_D_HOSPITALITE = ["bread_and_salt", "shared_cup", "offered_bath", "shared_fire", "exchanged_names", "knotted_thread"] as const;
export type GesteDHospitalite = (typeof GESTES_D_HOSPITALITE)[number];
export const SIGNES_DE_DEUIL = ["colour", "shaved_head", "covered_head", "thread"] as const;
export type SigneDeDeuil = (typeof SIGNES_DE_DEUIL)[number];

/** Le geste d'hospitalité que chaque motif rend plus probable. */
const HOSPITALITE_DES_MOTIFS: Partial<Record<Motif, GesteDHospitalite>> = {
  salt: "bread_and_salt", bread: "bread_and_salt", grain: "bread_and_salt",
  vine: "shared_cup", honey: "shared_cup",
  spring: "offered_bath", river: "offered_bath", wave: "offered_bath",
  fire: "shared_fire", ash: "shared_fire", lamp: "shared_fire",
  rope: "knotted_thread", needle: "knotted_thread", wool: "knotted_thread",
  key: "exchanged_names", hand: "exchanged_names",
};

export interface Art {
  forme: FormeDArt;
  instrument: Instrument;
  occasion: Occasion;
}

export interface CultureDuPeuple {
  /** La clé du peuple, `null` quand la ville n'en dit aucun (ses formes se tirent alors à sa graine). */
  peuple: string | null;
  motifs: Motif[];
  arts: Art[];
  naissance: RiteDeNaissance;
  majorite: RiteDeMajorite;
  hospitalite: GesteDHospitalite;
  /** Le deuil : sa durée en jours (9 à 365) et son signe. */
  deuil: { jours: number; signe: SigneDeDeuil };
  /** Le délai des funérailles, en jours (1 à 9) : le compte à rebours de qui voudrait relever un mort. */
  funerailles: number;
}

const poidsDe = <K extends string>(cles: readonly K[], base = 1): Record<K, number> => Object.fromEntries(cles.map((k) => [k, base])) as Record<K, number>;

function motifsDe(graine: number, climat: number | null): Motif[] {
  const poids = poidsDe(MOTIFS);
  if (climat !== null && climat <= 4) for (const m of MOTIFS_DU_FROID) poids[m] += 3;
  if (climat !== null && climat >= 18) for (const m of MOTIFS_DU_CHAUD) poids[m] += 3;
  return tirerPlusieurs(graine, "motifs", poids, unAlea(graine, "nb-motifs") < 0.5 ? 2 : 3);
}

/** V4-384 — les signes d'un peuple sans ville : les mêmes que ceux que ses villes montrent. */
export const motifsDuPeuple = (monde: number, peuple: string, climat: number | null): Motif[] => motifsDe(deriveSeed(monde, "culture", peuple, "formes"), climat);

function artsDe(graine: number, ville: Pick<SettlementBlockData, "history_present">): Art[] {
  const eloquence = v0(ville, "eloquence");
  const guerre = v0(ville, "warlike");
  const joie = v0(ville, "merriment");
  const piete = v0(ville, "piety");
  const formes = poidsDe(FORMES_D_ART);
  formes.recited_epic += 3 * Math.max(0, eloquence);
  formes.verse_joust += 3 * Math.max(0, eloquence);
  formes.weapon_dance += 4 * Math.max(0, guerre) - 0.8 * Math.max(0, -guerre);
  formes.round_dance += 2 * Math.max(0, joie);
  formes.masked_dance += 2 * Math.max(0, joie);
  formes.polyphony += 2 * Math.max(0, piete);
  formes.lament += 2 * Math.max(0, -joie);
  const occasions = poidsDe(OCCASIONS);
  occasions.war += 3 * Math.max(0, guerre);
  occasions.dead += 2 * Math.max(0, v0(ville, "ancestors"));
  occasions.work += 2 * Math.max(0, v0(ville, "labour"));
  const choisies = tirerPlusieurs(graine, "arts", formes, unAlea(graine, "nb-arts") < 0.6 ? 1 : 2);
  return choisies.map((forme, k) => ({
    forme,
    instrument: forme === "drums" ? "drum" : tirerPondere(graine, `instrument:${k}`, poidsDe(INSTRUMENTS)),
    occasion: forme === "weapon_dance" ? "war" : forme === "lament" ? "dead" : tirerPondere(graine, `occasion:${k}`, occasions),
  }));
}

/** Les formes du peuple de cette ville. */
export function cultureDuPeuple(ville: Pick<SettlementBlockData, "seed" | "history_present">): CultureDuPeuple {
  const graine = graineDuPeuple(ville, "formes");
  const peuple = peupleDeLaVille(ville);
  const motifs = motifsDe(graine, peuple?.climat ?? null);
  const naissance = poidsDe(RITES_DE_NAISSANCE);
  naissance.shown_to_ancestors += 3 * Math.max(0, v0(ville, "ancestors"));
  naissance.tree_planted += 3 * Math.max(0, v0(ville, "nature"));
  naissance.hidden_name += 2 * Math.max(0, -v0(ville, "candour"));
  const majorite = poidsDe(RITES_DE_MAJORITE);
  majorite.ordeal += 3 * Math.max(0, v0(ville, "warlike"));
  majorite.first_work += 3 * Math.max(0, v0(ville, "craft"));
  majorite.first_journey += 2 * Math.max(0, v0(ville, "openness"));
  majorite.vigil += 2 * Math.max(0, v0(ville, "piety"));
  const hote = poidsDe(GESTES_D_HOSPITALITE);
  for (const m of motifs) {
    const g = HOSPITALITE_DES_MOTIFS[m];
    if (g) hote[g] += 2;
  }
  // Le deuil dure d'autant plus que les morts et le sang comptent.
  const attache = Math.max(0, (v0(ville, "ancestors") + v0(ville, "kinship")) / 2);
  const jours = Math.round(9 + (365 - 9) * Math.min(1, unAlea(graine, "deuil") * 0.6 + attache * 0.5));
  return {
    peuple: peuple?.key ?? null,
    motifs,
    arts: artsDe(graine, ville),
    naissance: tirerPondere(graine, "naissance", naissance),
    majorite: tirerPondere(graine, "majorite", majorite),
    hospitalite: tirerPondere(graine, "hospitalite", hote),
    deuil: { jours, signe: tirerPondere(graine, "signe-du-deuil", poidsDe(SIGNES_DE_DEUIL)) },
    funerailles: 1 + Math.floor(unAlea(graine, "funerailles") * 9),
  };
}

/** La bête que ce peuple ne mange pas : la première bête de ses motifs, `null` s'il n'en porte aucune. */
export const beteInterdite = (c: Pick<CultureDuPeuple, "motifs">): Motif | null => c.motifs.find((m) => BETES_DES_MOTIFS[m]) ?? null;

/** Le peuple a-t-il un art d'armes (une danse d'armes, ou un art joué à la guerre) ? */
export const aUnArtDArmes = (c: Pick<CultureDuPeuple, "arts">): boolean => c.arts.some((a) => a.forme === "weapon_dance" || a.occasion === "war");
