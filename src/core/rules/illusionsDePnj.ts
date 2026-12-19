import type { Illusion } from "./illusion";
import { SORTS_D_ILLUSION, type SortDIllusion } from "./magieDuLieu";
import { cleDUsage, type IncantationPnj, type SortDePnj } from "./npcSpells";

/**
 * V4-198 — un PNJ lanceur pose une illusion en solo. Choix du moteur (la
 * tactique fixe, ADR 0121) : celui qui prend la fuite et sait une illusion
 * la lance pour couvrir sa retraite, de son action, le meilleur sort qui lui
 * reste (Image majeure, puis Image silencieuse, puis Illusion mineure, un
 * son). Le personnage y croit jusqu'à la percer (Étude contre le DD des sorts
 * de la fiche, ou toucher), comme toute illusion (`illusion.ts`).
 *
 * Simplification : l'illusion d'un PNJ ne tombe pas avec sa concentration
 * (le moteur ne suit pas celle d'un PNJ hors du combat) ; elle tient sa durée.
 *
 * Module PUR.
 */

const PREFERENCE: readonly SortDIllusion[] = ["major-image", "silent-image", "minor-illusion"];
/** Les clés des sorts qui couvrent une fuite. */
export const SORTS_DE_FUITE: ReadonlySet<string> = new Set(PREFERENCE);

/** Ce que montre l'illusion de fuite, selon ce que le sort permet. */
const APPARENCES: Record<SortDIllusion, string> = {
  "major-image": "un éboulis qui barre le passage, dans un fracas de pierres",
  "silent-image": "un éboulis qui barre le passage",
  "minor-illusion": "des pas qui s'éloignent dans la direction opposée",
  "hallucinatory-terrain": "un terrain qui n'est pas le vrai",
};

export function illusionDeFuite(p: {
  incantation: IncantationPnj;
  utilises: Readonly<Record<string, number>>;
  lanceurId: string;
  lanceurNom: string;
  locationId: string;
  piece: string | null;
  /** L'heure de la partie, en minutes absolues. */
  maintenant: number;
  id: string;
}): { illusion: Illusion; sort: SortDePnj; fait: string } | null {
  const dd = p.incantation.dd;
  if (dd === null) return null;
  const reste = (s: SortDePnj) => s.usages === null || (p.utilises[cleDUsage(s)] ?? 0) < s.usages;
  const sort = PREFERENCE.map((cle) => p.incantation.sorts.find((s) => s.key === cle && s.cout === undefined && reste(s))).find((s) => s !== undefined);
  if (!sort) return null;
  const cle = sort.key as SortDIllusion;
  const def = SORTS_D_ILLUSION[cle];
  const apparence = APPARENCES[cle];
  const illusion: Illusion = {
    id: p.id,
    lanceurId: p.lanceurId,
    sortCle: cle,
    sortNom: def.nom,
    apparence,
    sens: def.sens === "image_or_sound" ? "sound" : def.sens,
    tailleM: def.tailleM,
    dd,
    locationId: p.locationId,
    piece: p.piece,
    jusquA: p.maintenant + def.minutes,
    concentration: false,
    transparenteUneFoisPercee: def.transparente,
    percee: [],
    examinee: [],
  };
  return { illusion, sort, fait: `${p.lanceurNom} lance ${def.nom} pour couvrir sa fuite : ${apparence}.` };
}
