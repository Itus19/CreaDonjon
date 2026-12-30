import { estUnPeuple } from "../../bandes";
import type { BandeSim, WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import type { FaitQuiPese } from "./faits";
import type { HistoryEvent } from "../simulate";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4) — Ce que les bandes font aux liens
 * qu'elles tiennent, relu de l'état : à part de la couche (`bandes.ts`), pour
 * que l'économie et le présent le lisent sans tirer les révoltes et la politique.
 */

/** Une bande ne ferme jamais un lien : au pire, il garde sept dixièmes de son passage. */
export const PRESSION_MAX = 0.3;
/** Ce que chaque membre arrête de passage en un an. */
const TRAFIC_PAR_TETE = 20;

/** Une compagnie qui attend un contrat vit de sa solde, un peuple sans ville de ses bêtes et de son troc : ils ne tiennent pas la route. */
export const pille = (b: Pick<BandeSim, "genre">): boolean => b.genre !== "mercenaires" && !estUnPeuple(b.genre);

/** Des pirates tiennent des liens de mer, tous les autres des liens de terre. */
export const enMer = (b: Pick<BandeSim, "genre">): boolean => b.genre === "pirates" || b.genre === "seafarers";

/** La place du lien `i` → `j` dans les tableaux à plat des demi-liens, −1 s'il n'existe pas. */
export function demiLien(monde: MondeSim, i: number, j: number, mer: boolean): number {
  const voisins = monde.voisins[i];
  for (let v = 0; v < voisins.length; v++) if (voisins[v] === j && (monde.voisinsMer[i][v] === 1) === mer) return monde.debutLiens[i] + v;
  return -1;
}

/** Ce qu'il reste de l'ouverture d'un lien tenu, selon l'effectif et ce qui passe sur tout le territoire. */
export function ouvertureSousPression(effectif: number, trafic: number): number {
  return 1 - PRESSION_MAX * (trafic <= 0 ? 1 : Math.min(1, (TRAFIC_PAR_TETE * effectif) / trafic));
}

/** Applique la pression de chaque bande au commerce de l'année, dans les deux sens de ses liens. */
export function presserLesLiens(state: WorldSimState, monde: MondeSim, volume: Float64Array, ouverture: Float64Array): void {
  for (const b of state.bandes ?? []) {
    if (!pille(b)) continue;
    const mer = enMer(b);
    let total = 0;
    for (const j of b.liens) {
      const d = demiLien(monde, b.origine, j, mer);
      if (d >= 0) total += volume[d];
    }
    const reste = ouvertureSousPression(b.effectif, total);
    for (const j of b.liens) {
      for (const d of [demiLien(monde, b.origine, j, mer), demiLien(monde, j, b.origine, mer)]) {
        if (d < 0) continue;
        volume[d] *= reste;
        ouverture[d] *= reste;
      }
    }
  }
}

/** La bande qui tient ce lien (deux villes, par indice), ou `null` ; un lien n'en a jamais qu'une. Un peuple sans ville y passe et n'y tient rien. */
export function bandeEntre(state: Pick<WorldSimState, "bandes">, i: number, j: number, mer: boolean): BandeSim | null {
  return (state.bandes ?? []).find((b) => !estUnPeuple(b.genre) && enMer(b) === mer && ((b.origine === i && b.liens.includes(j)) || (b.origine === j && b.liens.includes(i)))) ?? null;
}

/** Une bande plus petite se disperse. */
export const EFFECTIF_MIN = 10;

/** Ce que le personnage lui a fait : ses morts, et la moitié du reste qui s'en va quand le chef tombe. Sous dix, il n'y a plus de bande. */
export function apresLesPertes(effectif: number, morts: number, chefs: number): number {
  return Math.round(Math.max(0, effectif - Math.max(0, morts)) / 2 ** chefs);
}

type EvenementDeBande = Extract<HistoryEvent, { kind: "band" }>;

/** L'événement d'une bande, à sa fin (ou à la clôture, si elle vit encore) : un seul, daté de sa naissance. */
export function evenementDeBande(b: BandeSim, monde: MondeSim, end: EvenementDeBande["end"], endYear: number | null): EvenementDeBande {
  return {
    kind: "band",
    year: b.naissance,
    endYear,
    bandId: b.id,
    band: b.genre,
    siteId: monde.siteIds[b.origine],
    stateId: b.etat,
    linkedSiteIds: b.liens.map((j) => monde.siteIds[j]),
    size: b.effectifMax,
    end,
  };
}

export type Pertes = Pick<FaitQuiPese, "genre" | "bande" | "force" | "chefs">;

/** Ce que les faits en attente ont fait à une bande : son effectif, et combien de chefs sont tombés. */
export function pertesEnAttente(id: string, effectif: number, faits: readonly Pertes[]): { effectif: number; chefsTues: number } {
  let reste = effectif;
  let chefsTues = 0;
  for (const f of faits) {
    if (f.genre !== "bande_touchee" || f.bande !== id) continue;
    reste = apresLesPertes(reste, f.force, f.chefs ?? 0);
    chefsTues += f.chefs ?? 0;
  }
  return { effectif: reste, chefsTues };
}
