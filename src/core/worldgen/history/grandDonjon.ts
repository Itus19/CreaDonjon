import { SeededRng } from "../../dice/rng";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { GENRES_DE_PUISSANCE, type GenreDePuissance } from "../puissances";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import { ALTITUDE_D_UNE_MINE_M, deNom, GENRES_DE_LIEU, KM_MAX, KM_MIN, type LieuDAventure } from "./lieuxAventure";
import type { Occupant } from "./pagesDesLieux";

/**
 * V4-360 (`specs/histoire-du-monde.md` §32.9) — le grand donjon : une mine, une
 * ville morte ou un antre qu'une puissance encore en place (V4-42) creuse et
 * repeuple, et dont la ville voisine vit. Aucun genre de plus : c'est un lieu
 * d'aventure dont le fait est la venue de cette puissance (`power_rise:…`).
 * Ce que l'histoire en fait est dans `sim/puissances.ts`. Module PUR.
 */

type Puissance = NonNullable<NonNullable<HistorySummary["present"]>["powers"]>[number];

/** Jusqu'où chaque puissance creuse (choix maison, dans l'ordre des antres ordinaires) ; un gardien ne creuse pas. */
export const NIVEAUX_DU_GRAND_DONJON: Readonly<Record<GenreDePuissance, number>> = { dragon: 20, archmage: 10, undead_lord: 30, fiend: 20, guardian: 0 };
export const creuse = (genre: GenreDePuissance): boolean => NIVEAUX_DU_GRAND_DONJON[genre] > 0;

/** Ce qui vit auprès de chaque puissance. */
export const DE_LA_PUISSANCE: Readonly<Record<GenreDePuissance, Exclude<Occupant, "personne">>> = { dragon: "monstres", archmage: "gardiens", undead_lord: "morts", fiend: "adeptes", guardian: "gardiens" };

/** Le fait de la venue d'une puissance du résumé. */
const venueDe = (p: Puissance): string => `power_rise:${p[3]}:${p[0]}:${GENRES_DE_PUISSANCE[p[1]]!}`;

/** La puissance qui a creusé ce lieu ; `null` : ce n'est pas un grand donjon. */
export function puissanceDuLieu(lieu: Pick<LieuDAventure, "factId">): GenreDePuissance | null {
  const faits = lieu.factId.split(":");
  return faits[0] === "power_rise" ? (GENRES_DE_PUISSANCE.find((g) => g === faits.at(-1)) ?? null) : null;
}

/** Elle y est encore : son nom, et son fait. `null` : le lieu n'est pas un grand donjon, ou elle n'y est plus. */
export function puissanceAuFond(lieu: Pick<LieuDAventure, "factId">, resume: Pick<HistorySummary, "present"> | undefined): { genre: GenreDePuissance; nom: string } | null {
  const genre = puissanceDuLieu(lieu);
  const p = genre && resume?.present?.powers?.find((x) => venueDe(x) === lieu.factId);
  return genre && p ? { genre, nom: p[4] } : null;
}

/** Les faits qui ont fait naître les grands donjons d'aujourd'hui : la frise les garde toujours. */
export const venuesDesGrandsDonjons = (powers: readonly Puissance[] | undefined): Set<string> => new Set((powers ?? []).filter((p) => p[6] !== undefined).map(venueDe));

/** Le lieu que creuse cette puissance ; `null` : personne sur la carte n'habite assez près. */
function lieuQueCreuse(p: Puissance, world: AbstractWorld, ruines: HistorySummary["ruins"]): LieuDAventure | null {
  const ancre = world.sites.find((s) => s.id === p[6])?.id ?? world.freeSites?.find((f) => f.id === p[6])?.link.siteId;
  const ville = world.sites.find((s) => s.id === ancre);
  if (!ville) return null;
  const [siege, , , year, nom] = p;
  const rng = new SeededRng(deriveSeed(world.seed, "history:grand-donjon", siege, year));
  const tire = KM_MIN + rng.nextInt(KM_MAX - KM_MIN + 1);
  const commun = { anchorSiteId: ville.id, factId: venueDe(p), year, stateId: null };
  if (siege !== p[6]) {
    // Elle siège dans une ville morte : c'est elle qu'on creuse, et l'on y va de la ville la plus proche.
    const ruine = ruines.find((r) => r[0] === siege);
    const name = ruine?.[1] ?? world.sites.find((s) => s.id === siege)?.name;
    if (name === undefined) return null;
    return { ...commun, id: `lieu:${GENRES_DE_LIEU.indexOf("ville_morte")}:${siege}`, genre: "ville_morte", name, km: ruine?.[2]?.[0] === ville.id ? ruine[2][1] : tire, ruinSiteId: siege };
  }
  const genre = (ville.settlement.climate?.elevation_m ?? 0) >= ALTITUDE_D_UNE_MINE_M ? "mine" : "antre";
  const name = genre === "mine" ? `${["Mine", "Grande mine", "Fosses"][rng.nextInt(3)]!} ${deNom(ville.name)}` : `${["Antre", "Repaire", "Demeure"][rng.nextInt(3)]!} ${deNom(nom)}`;
  return { ...commun, id: `lieu:${GENRES_DE_LIEU.indexOf(genre)}:${ville.id}`, genre, name, km: tire, ruinSiteId: null };
}

/** Les lieux du monde, et ceux que creusent ses puissances. Un lieu déjà là au même endroit descend plus bas : il garde son nom et sa route. */
export function avecLesGrandsDonjons(lieux: readonly LieuDAventure[], p: { world: AbstractWorld; powers: readonly Puissance[] | undefined; ruins: HistorySummary["ruins"] }): LieuDAventure[] {
  const out = [...lieux];
  for (const x of p.powers ?? []) {
    const lieu = x[6] === undefined ? null : lieuQueCreuse(x, p.world, p.ruins);
    if (!lieu) continue;
    const k = out.findIndex((l) => l.id === lieu.id);
    if (k < 0) out.push(lieu);
    else out[k] = { ...lieu, name: out[k]!.name, anchorSiteId: out[k]!.anchorSiteId, km: out[k]!.km };
  }
  return out;
}
