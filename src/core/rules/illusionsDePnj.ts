import { trompe, type Illusion } from "./illusion";
import { normaliserNomPiece } from "./rooms";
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
 *   s'y cache ; il faut Image silencieuse ou Image majeure ;
 * - **piéger le lieu**, hors combat : un PNJ hostile de la pièce où arrive le
 *   personnage mure la sortie d'une image (Image silencieuse ou majeure).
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
/** V4-198 : le piège d'un lieu, hors combat : la sortie paraît murée. */
export const MUR_DU_PIEGE = "un mur de pierre qui ferme la sortie";
/** V4-198 : l'appât d'un lieu, hors combat, d'Illusion mineure (un son) : de quoi attirer le personnage. */
export const BRUIT_D_APPAT = "une voix qui appelle à l'aide, un peu plus loin";
/** La voix qui vient d'une pièce voisine : suivie du nom de la pièce. */
export const BRUIT_D_APPAT_VOISIN = "une voix qui appelle à l'aide, depuis la pièce voisine";
/** L'appât d'Image majeure : suivi du nom de la pièce voisine. */
export const SILHOUETTE_D_APPAT = "une silhouette blessée qui appelle à l'aide, au fond de la pièce voisine";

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

/** Piéger le lieu hors combat : la sortie murée d'une image (Image silencieuse ou majeure). */
export function illusionDePiege(p: Lancer): { illusion: Illusion; sort: SortDePnj } | null {
  const sort = choisir(p, ["silent-image", "major-image"]);
  return sort ? { illusion: poser(p, sort, MUR_DU_PIEGE), sort } : null;
}

/** Attirer le personnage hors combat, faute d'image : un bruit trompeur d'Illusion mineure (sans concentration). */
export function illusionDAppat(p: Lancer & { vers?: { name: string; description: string } | null }): { illusion: Illusion; sort: SortDePnj } | null {
  const sort = choisir(p, ["minor-illusion"]);
  if (!sort) return null;
  const vers = p.vers ?? null;
  const illusion: Illusion = { ...poser(p, sort, vers ? `${BRUIT_D_APPAT_VOISIN} « ${vers.name} »` : BRUIT_D_APPAT), appat: { vers } };
  // À volonté, il relance son bruit tant qu'il attend : l'appât tient une demi-heure, le temps que le personnage le suive.
  return { illusion: sort.usages === null ? { ...illusion, jusquA: p.maintenant + APPAT_RELANCE_MINUTES } : illusion, sort };
}

/**
 * L'appât d'Image majeure (une image avec ses sons, tenue par concentration) : une silhouette blessée qui appelle
 * à l'aide au fond de la pièce voisine. Il lui faut une pièce voisine ; sans elle, son image mure la sortie.
 */
export function illusionDAppatEnImage(p: Lancer & { vers: { name: string; description: string } }): { illusion: Illusion; sort: SortDePnj } | null {
  const sort = choisir(p, ["major-image"]);
  return sort ? { illusion: { ...poser(p, sort, `${SILHOUETTE_D_APPAT} « ${p.vers.name} »`), appat: { vers: p.vers } }, sort } : null;
}

/**
 * V4-198 — la pièce voisine d'où vient la voix : une pièce du wiki du lieu autre que celle où se tient le
 * personnage, tirée à graine fixe ; `null` : le lieu n'en a pas d'autre, la voix vient de la pièce même.
 */
export function pieceDeLAppat<R extends { name: string }>(pieces: readonly R[], ici: string | null, graine: number): R | null {
  const autres = pieces.filter((r) => ici === null || normaliserNomPiece(r.name) !== normaliserNomPiece(ici));
  return autres.length > 0 ? autres[Math.abs(graine) % autres.length]! : null;
}

/** V4-198 : combien de temps un PNJ qui sait Illusion mineure à volonté relance son appât. */
export const APPAT_RELANCE_MINUTES = 30;

const VERS = String.raw`(?:suis|suivre|suit|vais|va|aller|allons|me dirige|se dirige|m'approche|approche|cours|courir|rejoins|rejoindre|cherche|chercher)`;
const LE_BRUIT = String.raw`(?:voix|appel|appels|appelle|cri|cris|bruit|bruits)`;
const SUIT = new RegExp(String.raw`\b${VERS}\b.*\b${LE_BRUIT}\b|\b${LE_BRUIT}\b.*\b${VERS}\b`, "i");

/** La phrase du personnage va-t-elle vers le bruit (« je suis la voix », « je vais voir d'où vient l'appel à l'aide ») ? */
export function suitLAppat(texte: string): boolean {
  return SUIT.test(texte);
}

/** L'appât d'un PNJ que le personnage, trompé, suit ce tour ; `null` : aucun. */
export function appatSuivi(illusions: readonly Illusion[], pcId: string, texte: string): Illusion | null {
  if (!suitLAppat(texte)) return null;
  return illusions.find((i) => i.appat !== undefined && i.lanceurId !== pcId && trompe(i, pcId)) ?? null;
}

/**
 * L'appât que le personnage a percé (son Étude a réussi) et qu'il suit quand même : il sait le piège et y
 * entre prêt ; c'est lui qui prend de court ceux qui l'attendent. `null` : aucun.
 */
export function appatDejoue(illusions: readonly Illusion[], pcId: string, texte: string): Illusion | null {
  if (!suitLAppat(texte)) return null;
  return illusions.find((i) => i.appat !== undefined && i.lanceurId !== pcId && !trompe(i, pcId)) ?? null;
}

/**
 * Le personnage qui suit l'appât tombe sur son lanceur, caché à l'attendre : il est surpris (désavantage à
 * l'Initiative, règles 2024) si la Discrétion du PNJ dépasse sa Perception passive ; le DD de ce jet.
 */
export function ddDeLEmbuscade(perceptionPassive: number): number {
  return perceptionPassive + 1;
}

/**
 * V4-198 — la concentration d'un PNJ sur une image, suivie par la scène :
 * `combatId` dit qu'elle est passée sur sa ligne de ce combat (le tour des PNJ
 * l'y pose et la relit). Tient-elle encore cette illusion ?
 */
export function imageTenueParLePnj(
  illusion: Pick<Illusion, "concentration" | "sortNom" | "lanceurId">,
  p: { entree: { sort: string; combatId?: string } | undefined; combatEnCours: string | null; ligne: string | null | undefined }
): boolean {
  if (!illusion.concentration) return true;
  if (!p.entree || p.entree.sort !== illusion.sortNom) return false;
  // Sur la ligne du combat en cours : la ligne fait foi (un coup a pu la rompre).
  if (p.entree.combatId && p.entree.combatId === p.combatEnCours && p.ligne !== undefined) return p.ligne === illusion.sortNom;
  return true;
}
