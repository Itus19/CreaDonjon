import { LIEUX_DE_FOSSILES } from "../../nature/restes";
import { z } from "zod";
import { CLES_D_ALTERATION } from "../../nature/clesDAlteration";
import { RESERVE_FAMILIES } from "../../nature/familles";
import { ORIGINES_D_EMPREINTE, TEINTES } from "../../nature/teintes";
import { zBlockReference } from "./reference";

/**
 * V4-76 (specs/faune-et-flore.md §5) — ce que le personnage sait de la nature,
 * écrit par le moteur à la découverte. Deux blocs, hors palette :
 *
 * - `species` (« Espèce »), sur la page d'une plante ou d'une bête : ce qu'on
 *   en voit, son usage, le rappel de l'espèce réelle, et où on en a trouvé ;
 * - `place_finds` (« Trouvailles »), sur la page d'un lieu : ce qu'on y a pris,
 *   et ce qu'on sait de sa magie (V4-98).
 *
 * Ce sont des souvenirs datés, comme « Cours connus » (ADR 0186) : ni le
 * niveau d'une réserve ni une chance d'y trouver quelque chose n'y est. Une
 * espèce qu'on ne reconnaît pas n'y laisse que ses signes, jamais sa clé
 * (règle 5).
 */

const zJourDeTrouvaille = {
  /** Le jour de jeu de la dernière fois. */
  day: z.number().int(),
  /** Ce jour, dans le calendrier du monde ; `null` sans calendrier réglé. */
  date: z.string().trim().min(1).max(80).nullable(),
};

export const SPECIES_PLACES_MAX = 40;
export const PLACE_FINDS_MAX = 120;

export const zSpeciesBlockData = z.object({
  __v: z.literal(1),
  /** La clé du catalogue de la nature. */
  key: z.string().regex(/^[a-z]+([_-][a-z]+)*$/),
  kind: z.enum(["plant", "animal"]),
  family: z.enum(RESERVE_FAMILIES),
  /** « Dans notre monde : … » : l'espèce réelle, hors jeu. */
  real_name: z.string().min(1).max(120),
  signs: z.string().max(300),
  parts: z.array(z.string().min(1).max(60)).max(8),
  uses: z.array(z.string().regex(/^[a-z]+$/)).max(12),
  periods: z.array(z.string().regex(/^[a-z_]+$/)).max(8),
  /** V4-99 — ce que cette espèce devient, altérée par la magie, dans ce monde : appris une fois, vrai partout. */
  altered: z.object({ property: z.enum(CLES_D_ALTERATION), name: z.string().min(1).max(200), sign: z.string().min(1).max(200), ...zJourDeTrouvaille }).optional(),
  finds: z.array(z.object({ place: zBlockReference, name: z.string().min(1).max(200), ...zJourDeTrouvaille })).max(SPECIES_PLACES_MAX),
});
export type SpeciesBlockData = z.infer<typeof zSpeciesBlockData>;

export const zPlaceFind = z.object({
  /** La page de l'espèce ; `null` tant qu'on ne l'a pas reconnue. */
  page: zBlockReference.nullable(),
  /** Son nom, ou ses signes tant qu'on ne la connaît pas. */
  name: z.string().min(1).max(300),
  family: z.enum(RESERVE_FAMILIES),
  ...zJourDeTrouvaille,
});
/**
 * V4-98 — ce que le personnage sait de la magie de cette terre, et depuis
 * quand : un souvenir, pas l'empreinte du jour, qui se recalcule. Tant qu'il
 * n'a vu ou entendu que des signes, ni le niveau ni la teinte n'y sont
 * (règle 5).
 */
export const zPlaceMagic = z.object({
  level: z.enum(["faint", "marked", "strong"]).nullable(),
  tint: z.enum(TEINTES).nullable(),
  origin: z.enum(ORIGINES_D_EMPREINTE).nullable(),
  /** La marque vient d'une contrée voisine. */
  nearby: z.boolean(),
  sign: z.string().min(1).max(200).nullable(),
  how: z.enum(["sign", "arcana", "told"]),
  /** Qui l'a dit. */
  from: z.string().min(1).max(200).nullable(),
  ...zJourDeTrouvaille,
});
export type PlaceMagic = z.infer<typeof zPlaceMagic>;
/**
 * V4-101 — ce que le personnage sait des os de pierre d'un pays, ou d'une terre
 * perdue : l'endroit, ce qu'on en raconte, et la bête une fois comprise.
 */
export const zPlaceFossils = z.object({
  /** La ville du pays où c'est. */
  country: z.string().min(1).max(200),
  spot: z.enum([...LIEUX_DE_FOSSILES, "lost_land"]),
  place: z.string().min(1).max(200).nullable(),
  legend: z.string().min(1).max(300).nullable(),
  /** Qui a raconté la légende. */
  from: z.string().min(1).max(200).nullable(),
  species: z.string().min(1).max(200).nullable(),
  ...zJourDeTrouvaille,
});
export type PlaceFossils = z.infer<typeof zPlaceFossils>;
export const zPlaceFindsBlockData = z.object({ __v: z.literal(1), magic: zPlaceMagic.optional(), fossils: z.array(zPlaceFossils).max(6).optional(), entries: z.array(zPlaceFind).max(PLACE_FINDS_MAX) });
export type PlaceFind = z.infer<typeof zPlaceFind>;
export type PlaceFindsBlockData = z.infer<typeof zPlaceFindsBlockData>;

export const DEFAULT_PLACE_FINDS_BLOCK_DATA: PlaceFindsBlockData = { __v: 1, entries: [] };
export const DEFAULT_SPECIES_BLOCK_DATA: SpeciesBlockData = { __v: 1, key: "inconnue", kind: "plant", family: "herbs", real_name: "Inconnue", signs: "", parts: [], uses: [], periods: [], finds: [] };

/** Une ligne par trouvaille, la plus récente en tête ; la plus ancienne s'efface au-delà du plafond. */
export function noterDesTrouvailles(data: PlaceFindsBlockData, neuves: readonly PlaceFind[]): PlaceFindsBlockData {
  const cle = (e: PlaceFind) => (e.page?.kind === "entity" ? e.page.id : `${e.family}:${e.name}`);
  const cles = new Set(neuves.map(cle));
  return { ...data, entries: [...neuves, ...data.entries.filter((e) => !cles.has(cle(e)))].slice(0, PLACE_FINDS_MAX) };
}

/** Une ligne par lieu, la plus récente en tête. */
export function noterUnLieu(data: SpeciesBlockData, lieu: SpeciesBlockData["finds"][number]): SpeciesBlockData {
  const id = (f: SpeciesBlockData["finds"][number]) => (f.place.kind === "entity" ? f.place.id : f.name);
  return { ...data, finds: [lieu, ...data.finds.filter((f) => id(f) !== id(lieu))].slice(0, SPECIES_PLACES_MAX) };
}

/** V4-77 — l'inconnue a un nom : la ligne de ses signes devient celle de sa page, à sa date. `null` : elle n'y est pas. */
export function nommerUneTrouvaille(data: PlaceFindsBlockData, p: { signs: string; page: PlaceFind["page"]; name: string }): { data: PlaceFindsBlockData; trouvee: PlaceFind } | null {
  const avant = data.entries.find((e) => e.page === null && e.name.toLowerCase() === p.signs.toLowerCase());
  if (!avant) return null;
  const trouvee: PlaceFind = { ...avant, page: p.page, name: p.name };
  const memePage = (e: PlaceFind) => e.page?.kind === "entity" && p.page?.kind === "entity" && e.page.id === p.page.id;
  return { data: { ...data, entries: data.entries.flatMap((e) => (e === avant ? [trouvee] : memePage(e) ? [] : [e])) }, trouvee };
}

/** V4-77 — on s'était trompé ici : la vraie plante prend la date du sosie, et sa place s'il n'y en avait pas de vrai. */
export function corrigerUneTrouvaille(data: PlaceFindsBlockData, p: { sosie: string; page: PlaceFind["page"]; name: string; family: PlaceFind["family"]; toutEtaitFaux: boolean }): { data: PlaceFindsBlockData; trouvee: PlaceFind } | null {
  const sosie = data.entries.find((e) => e.page?.kind === "entity" && e.page.id === p.sosie);
  if (!sosie) return null;
  const trouvee: PlaceFind = { ...sosie, page: p.page, name: p.name, family: p.family };
  return { data: noterDesTrouvailles({ ...data, entries: p.toutEtaitFaux ? data.entries.filter((e) => e !== sosie) : data.entries }, [trouvee]), trouvee };
}

/** V4-77 — ce lieu n'en portait pas : on s'était trompé. */
export function oublierUnLieu(data: SpeciesBlockData, lieu: string): SpeciesBlockData {
  return { ...data, finds: data.finds.filter((f) => !(f.place.kind === "entity" && f.place.id === lieu)) };
}
