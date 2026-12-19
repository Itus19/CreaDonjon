import type { Illusion } from "./illusion";
import { SORTS_D_ILLUSION, type SortDIllusion } from "./magieDuLieu";
import { cleDUsage, type IncantationPnj, type SortDePnj } from "./npcSpells";

/**
 * V4-198 — un PNJ lanceur pose une illusion en solo. Choix du moteur (la
 * tactique fixe, ADR 0121), deux usages :
 * - **couvrir sa fuite** : qui prend la fuite et sait une illusion la lance de
 *   son action, le meilleur sort qui lui reste (Image majeure, puis Image
 *   silencieuse, puis Illusion mineure, un son) ;
 * - **se cacher** (tendre une embuscade) : qui ne peut frapper personne ce
 *   tour, loin de tout ennemi, s'entoure d'une image (une pile de caisses) et
 *   s'y cache ; il faut Image silencieuse ou Image majeure.
 * Le personnage y croit jusqu'à la percer (Étude contre le DD des sorts de la
 * fiche, ou toucher), comme toute illusion (`illusion.ts`). Une image tenue
 * par concentration tombe avec elle (le serveur pose la concentration du PNJ
 * sur sa ligne de combat) ; un PNJ déjà concentré ne prend qu'Illusion mineure.
 *
 * Module PUR.
 */

const PREFERENCE: readonly SortDIllusion[] = ["major-image", "silent-image", "minor-illusion"];
/** Les clés des sorts qu'un PNJ sait poser ainsi. */
export const SORTS_DE_FUITE: ReadonlySet<string> = new Set(PREFERENCE);

/** Ce que montre l'illusion de fuite, selon ce que le sort permet. */
const APPARENCES: Record<SortDIllusion, string> = {
  "major-image": "un éboulis qui barre le passage, dans un fracas de pierres",
  "silent-image": "un éboulis qui barre le passage",
  "minor-illusion": "des pas qui s'éloignent dans la direction opposée",
  "hallucinatory-terrain": "un terrain qui n'est pas le vrai",
};
export const CACHETTE = "une pile de caisses";

interface Lancer {
  incantation: IncantationPnj;
  utilises: Readonly<Record<string, number>>;
  lanceurId: string;
  lanceurNom: string;
  locationId: string;
  piece: string | null;
  /** L'heure de la partie, en minutes absolues. */
  maintenant: number;
  id: string;
  /** Faux : il tient déjà une concentration ; seul un sort sans concentration lui reste. */
  peutSeConcentrer: boolean;
}

function choisir(p: Lancer, permis: readonly SortDIllusion[]): SortDePnj | null {
  if (p.incantation.dd === null) return null;
  const reste = (s: SortDePnj) => s.usages === null || (p.utilises[cleDUsage(s)] ?? 0) < s.usages;
  const ok = (cle: SortDIllusion) => p.peutSeConcentrer || !SORTS_D_ILLUSION[cle].concentration;
  return permis.filter(ok).map((cle) => p.incantation.sorts.find((s) => s.key === cle && s.cout === undefined && reste(s))).find((s) => s !== undefined) ?? null;
}

function poser(p: Lancer, sort: SortDePnj, apparence: string): Illusion {
  const cle = sort.key as SortDIllusion;
  const def = SORTS_D_ILLUSION[cle];
  return {
    id: p.id,
    lanceurId: p.lanceurId,
    sortCle: cle,
    sortNom: def.nom,
    apparence,
    sens: def.sens === "image_or_sound" ? "sound" : def.sens,
    tailleM: def.tailleM,
    dd: p.incantation.dd!,
    locationId: p.locationId,
    piece: p.piece,
    jusquA: p.maintenant + def.minutes,
    concentration: def.concentration,
    transparenteUneFoisPercee: def.transparente,
    percee: [],
    examinee: [],
  };
}

export function illusionDeFuite(p: Lancer): { illusion: Illusion; sort: SortDePnj; fait: string } | null {
  const sort = choisir(p, PREFERENCE);
  if (!sort) return null;
  const illusion = poser(p, sort, APPARENCES[sort.key as SortDIllusion]);
  return { illusion, sort, fait: `${p.lanceurNom} lance ${illusion.sortNom} pour couvrir sa fuite : ${illusion.apparence}.` };
}

/** Se cacher dans une image : Image majeure ou Image silencieuse seulement (une image qui l'entoure). */
export function illusionDeCachette(p: Lancer): { illusion: Illusion; sort: SortDePnj } | null {
  const sort = choisir(p, ["silent-image", "major-image"]);
  return sort ? { illusion: poser(p, sort, CACHETTE), sort } : null;
}
