import { z } from "zod";
import donnees from "../../../data/srd/deplacement-2024.json";
import { normalizeForMatching } from "../linker/normalize";
import { distance, feetToPlanMetres, type Point } from "./geometry";
import type { TerrainDuPlan } from "./planPaths";
import { freePlaces, PLACE_STEP_METRES } from "./scenePositions";
import type { SpacePlan } from "../worldgen/spacePlan";
import { TAILLES, type Taille } from "./tailles";
import { ETATS_QUI_FONT_TOMBER } from "./enVol";

/**
 * V4-91 — Se déplacer autrement : grimper, nager, ramper, voler, sauter, le
 * terrain difficile, l'espace des autres créatures. Fonctions PURES ; les
 * chiffres du SRD 5.2.1 sont lus dans `data/srd/deplacement-2024.json`.
 *
 * L'idée qui tient tout : un mètre parcouru coûte un mètre, plus un mètre par
 * gêne (grimper, nager, ramper, traîner une prise) ; le terrain multiplie à
 * part (difficile : deux, un Mur d'épines : quatre), et les gênes s'y
 * ajoutent. D'où « ramper en terrain difficile coûte trois mètres » et
 * « grimper en terrain difficile, le triple » (glossaire : Escalade, Reptation).
 * Le terrain difficile ne se cumule pas avec lui-même (« même quand plusieurs
 * critères de la zone en font un Terrain difficile ») : c'est un facteur, le
 * plus fort l'emporte, et c'est à l'appelant de le prendre.
 */

const zDonnees = z.object({
  surcoutParMetre: z.object({ escalade: z.number().min(0), nage: z.number().min(0), reptation: z.number().min(0), traine: z.number().min(0), terrainDifficile: z.number().min(0) }),
  saut: z.object({ elanMinMetres: z.number().positive(), facteurSansElan: z.number().positive().max(1), ddAtterrissageDifficile: z.number().int().positive(), ddObstacleBas: z.number().int().positive(), fractionObstacleBas: z.number().positive().max(1) }),
  traverser: z.object({ ecartDeTailleLibre: z.number().int().positive(), taillesToujoursFranchissables: z.array(z.enum(TAILLES)) }),
});

const D = zDonnees.parse(donnees);

/** Le DD du test de Dextérité (Acrobaties) d'un saut qui finit en terrain difficile ; à défaut, À terre. */
export const DD_ATTERRISSAGE_DIFFICILE = D.saut.ddAtterrissageDifficile;
/** Les mètres courus qui donnent l'élan d'un saut (SRD : 3 m). */
export const METRES_D_ELAN = D.saut.elanMinMetres;

/** Le facteur d'un terrain difficile (un mètre en coûte deux). */
export const FACTEUR_TERRAIN_DIFFICILE = 1 + D.surcoutParMetre.terrainDifficile;

export const MODES_DE_DEPLACEMENT = ["marche", "escalade", "nage", "vol", "saut"] as const;
export type ModeDeDeplacement = (typeof MODES_DE_DEPLACEMENT)[number];

/** Comment la créature bouge ce pas-ci. Les vitesses spéciales sont en mètres, absentes sans elles. */
export interface Allure {
  mode: ModeDeDeplacement;
  /** À terre : elle rampe (sauf en vol, où elle tombe : `tombeEnVol`). */
  aTerre: boolean;
  /** Elle traîne une prise qui la ralentit (`vitesseEnTrainant`, V4-68). */
  traine: boolean;
  vitesses: { climb?: number; swim?: number; fly?: number };
}

/**
 * V4-132 (règles 2014) — le pas prudent : traverser à la moitié de sa Vitesse,
 * chaque mètre en coûte deux (terrain et allure compris). Les chausse-trappes et
 * les billes 2014 ne demandent alors pas de jet (`evitePrudemment`).
 */
export const FACTEUR_DU_PAS_PRUDENT = 2;

/**
 * V4-132 (règles 2014) — un PNJ va-t-il à la moitié de sa Vitesse ? Oui quand
 * tout ce qu'il a parcouru ce tour, ce pas compris, tient dans la moitié de sa
 * Vitesse : aller prudemment ne lui coûte rien, il le fait. Le personnage, lui,
 * le dit (« prudemment ») et paie double.
 */
export function vaPrudemment(dejaParcouru: number, metres: number, vitesse: number): boolean {
  return vitesse > 0 && dejaParcouru + metres <= vitesse / FACTEUR_DU_PAS_PRUDENT + 1e-6;
}

const aLaVitesse = (v: number | undefined) => (v ?? 0) > 0;

/** Les mètres de plus par mètre, hors terrain : grimper, nager, ramper, traîner. */
export function surcoutDeLAllure(a: Allure): number {
  const s = D.surcoutParMetre;
  let n = 0;
  if (a.mode === "escalade" && !aLaVitesse(a.vitesses.climb)) n += s.escalade;
  if (a.mode === "nage" && !aLaVitesse(a.vitesses.swim)) n += s.nage;
  // En vol, on ne rampe pas (on tombe) ; partout ailleurs, à terre, on rampe.
  if (a.aTerre && !(a.mode === "vol" && aLaVitesse(a.vitesses.fly))) n += s.reptation;
  if (a.traine) n += s.traine;
  return n;
}

/** Ce que coûte un mètre, sur un terrain de facteur `terrain` (1 ordinaire, 2 difficile, plus pour un mur lent). */
export function coutParMetre(a: Allure, terrain: number): number {
  return Math.max(1, terrain) + surcoutDeLAllure(a);
}

/** Les mètres qu'un reste de mouvement permet, à cette allure, sur ce terrain (arrondis au centimètre, par défaut). */
export function metresPourUnReste(reste: number, a: Allure, terrain: number): number {
  return Math.floor((Math.max(0, reste) / coutParMetre(a, terrain)) * 100) / 100;
}

/**
 * La vitesse qui compte pour cette allure : la vitesse d'escalade, de nage
 * ou de vol si la créature en a une et l'emploie, sinon sa vitesse au sol.
 * (Glossaire, Vitesse : on retire de la nouvelle vitesse ce qu'on a déjà parcouru.)
 */
export function vitesseDeLAllure(a: Allure, auSol: number): number {
  if (a.mode === "escalade" && aLaVitesse(a.vitesses.climb)) return a.vitesses.climb!;
  if (a.mode === "nage" && aLaVitesse(a.vitesses.swim)) return a.vitesses.swim!;
  if (a.mode === "vol" && aLaVitesse(a.vitesses.fly)) return a.vitesses.fly!;
  return auSol;
}

/**
 * La portée d'un saut, en mètres, d'après le saut de la fiche (`sheet.jump`,
 * en pieds : la valeur de Force en longueur, 3 + son modificateur en hauteur,
 * avec élan). Sans élan, la moitié.
 */
export function porteeDuSaut(p: { saut: { long: number; high: number }; genre: "longueur" | "hauteur"; elan: boolean }): number {
  const pieds = p.genre === "longueur" ? p.saut.long : p.saut.high;
  return feetToPlanMetres(Math.max(0, pieds) * (p.elan ? 1 : D.saut.facteurSansElan));
}

/**
 * L'élan d'un saut : 3 m courus juste avant. Le moteur l'accorde quand le
 * personnage a déjà couru 3 m ce tour, ou quand il dit prendre son élan et
 * qu'il lui reste de quoi courir puis sauter (les 3 m se paient alors).
 */
export function elanDuSaut(p: { dejaParcouru: number; demandeElan: boolean; reste: number; saut: number }): { elan: boolean; coutElan: number } {
  const min = D.saut.elanMinMetres;
  if (p.dejaParcouru >= min - 1e-9) return { elan: true, coutElan: 0 };
  if (p.demandeElan && p.reste >= min + p.saut - 1e-9) return { elan: true, coutElan: min };
  return { elan: false, coutElan: 0 };
}

/** Le DD du test de Force (Athlétisme) pour franchir un obstacle bas d'un saut en longueur (option du MJ, SRD). */
export const DD_OBSTACLE_BAS = D.saut.ddObstacleBas;

/**
 * V4-182 — un obstacle sur la trajectoire d'un saut en longueur (SRD, Saut en
 * longueur : « un obstacle bas, pas plus haut que le quart de la longueur du
 * saut, demande un test de Force (Athlétisme) DD 10 ; sinon, on le heurte »).
 * Hauteur inconnue : `libre` (le moteur n'invente pas la hauteur). Plus haut
 * que le quart : `trop_haut`, on ne le franchit pas d'un saut en longueur.
 */
export function obstacleDuSaut(p: { hauteur: number | null; longueur: number }): "libre" | "test" | "trop_haut" {
  if (p.hauteur === null) return "libre";
  return p.hauteur <= p.longueur * D.saut.fractionObstacleBas + 1e-9 ? "test" : "trop_haut";
}

/**
 * V4-182 — un saut à la table : le jeton glissé en ligne droite, d'une
 * longueur `horizontal`. En longueur, il ne va pas au-delà de la portée (le
 * terrain survolé ne coûte rien de plus) ; en hauteur, la portée est la
 * hauteur franchie, qui se paie en plus du pas (SRD : chaque mètre franchi
 * coûte un mètre de mouvement). L'élan suit `elanDuSaut`.
 */
export function sautALaTable(p: {
  saut: { long: number; high: number };
  genre: "longueur" | "hauteur";
  demandeElan: boolean;
  dejaParcouru: number;
  reste: number;
  horizontal: number;
}): { ok: true; cout: number; elan: boolean; portee: number } | { ok: false; elan: boolean; portee: number } {
  const avecElan = porteeDuSaut({ saut: p.saut, genre: p.genre, elan: true });
  const prix = (portee: number) => (p.genre === "hauteur" ? p.horizontal + portee : p.horizontal);
  const { elan, coutElan } = elanDuSaut({ dejaParcouru: p.dejaParcouru, demandeElan: p.demandeElan, reste: p.reste, saut: prix(avecElan) });
  const portee = elan ? avecElan : porteeDuSaut({ saut: p.saut, genre: p.genre, elan: false });
  if (p.genre === "longueur" && p.horizontal > portee + 1e-9) return { ok: false, elan, portee };
  return { ok: true, cout: Math.round((prix(portee) + coutElan) * 100) / 100, elan, portee };
}

/** Une créature en vol tombe si elle est À terre, Neutralisée ou sans vitesse de vol, sauf en vol stationnaire (glossaire : Vol). */
export function tombeEnVol(p: { enVol: boolean; stationnaire: boolean; aTerre: boolean; neutralise: boolean; vitesseVol: number }): boolean {
  if (!p.enVol || p.stationnaire) return false;
  return p.aTerre || p.neutralise || p.vitesseVol <= 0;
}

/** V4-182 — une créature en l'air, à cette hauteur (mètres ; 0 : au ras du sol, aucune hauteur dite). */
export interface EnVol {
  metres: number;
  /** V4-195 (Lévitation) : suspendue par le sort, sans vitesse de vol : elle ne tombe pas, et redescend doucement à sa fin. */
  levitation?: true;
}

const HAUTEUR_DITE = /(\d+(?:[.,]\d+)?)\s*(?:m|mètres?|metres?)\b/i;
const contientUnMot = (texte: string, mots: readonly string[]) => {
  const t = ` ${normalizeForMatching(texte)} `;
  return mots.some((m) => t.includes(` ${normalizeForMatching(m)} `));
};

/**
 * V4-182 — l'état de vol après la phrase du tour : « je m'envole (à 6 m) »
 * le met en l'air (à la hauteur dite, sinon au ras du sol : le moteur
 * n'invente pas la hauteur) ; « je me pose », ou une autre allure dite
 * (grimper, nager), le ramène au sol ; toute autre phrase garde l'état.
 */
export function etatDeVolApres(p: {
  texte: string;
  avant: EnVol | null;
  vitesseVol: number;
  lexique: Readonly<Partial<Record<Exclude<ModeDeDeplacement, "marche">, readonly string[]>>>;
  atterrir: readonly string[];
  /** V4-195 (Lévitation) : la hauteur où le sort peut porter la créature (mètres), ou absente. */
  levitation?: number;
}): EnVol | null {
  if (contientUnMot(p.texte, p.atterrir)) return null;
  const allure = allureDuTexte(p.texte, p.lexique);
  if (allure === "vol" && !aLaVitesse(p.vitesseVol) && p.levitation !== undefined && p.levitation > 0) {
    const h = HAUTEUR_DITE.exec(p.texte);
    const dite = h?.[1] ? Number(h[1].replace(",", ".")) : NaN;
    const metres = Number.isFinite(dite) && dite > 0 ? dite : (p.avant?.metres ?? p.levitation);
    return { metres: Math.min(metres, p.levitation), levitation: true };
  }
  if (allure === "vol") {
    if (!aLaVitesse(p.vitesseVol)) return p.avant;
    const h = HAUTEUR_DITE.exec(p.texte);
    const metres = h?.[1] ? Number(h[1].replace(",", ".")) : NaN;
    return { metres: Number.isFinite(metres) && metres > 0 ? metres : (p.avant?.metres ?? 0) };
  }
  if (allure === "escalade" || allure === "nage") return null;
  return p.avant;
}


/** V4-195 (Lévitation) : la créature portée par le sort, qui ne lévite plus : elle redescend doucement au sol. */
export function finDeLaLevitation(enVol: EnVol | null, levite: boolean): boolean {
  return enVol?.levitation === true && !levite;
}

/** V4-182 — la hauteur dont tombe une créature en vol (`tombeEnVol`), ou `null` si elle reste en l'air. */
export function chuteDuVol(p: { enVol: EnVol | null; etats: readonly string[]; vitesseVol: number; stationnaire?: boolean }): number | null {
  if (!p.enVol) return null;
  // V4-195 (Lévitation) : suspendue par le sort, elle ne tombe pas ; le sort fini, elle redescend doucement (`finDeLaLevitation`).
  if (p.enVol.levitation) return null;
  const tombe = tombeEnVol({
    enVol: true,
    stationnaire: p.stationnaire ?? false,
    aTerre: p.etats.includes("prone"),
    neutralise: p.etats.some((e) => e !== "prone" && ETATS_QUI_FONT_TOMBER.includes(e)),
    vitesseVol: p.vitesseVol,
  });
  return tombe ? p.enVol.metres : null;
}

const rang = (t: Taille) => TAILLES.indexOf(t);

/** Peut-on traverser l'espace de cette créature ? Une alliée, une Neutralisée, une très petite, ou deux crans de taille d'écart. */
export function peutTraverser(p: { soi: Taille; autre: Taille; allie: boolean; neutralise: boolean }): boolean {
  if (p.allie || p.neutralise) return true;
  if (D.traverser.taillesToujoursFranchissables.includes(p.autre)) return true;
  return Math.abs(rang(p.soi) - rang(p.autre)) >= D.traverser.ecartDeTailleLibre;
}

/** L'espace d'une autre créature est un terrain difficile, sauf si elle est alliée ou très petite. */
export function espaceDifficilePour(p: { autre: Taille; allie: boolean }): boolean {
  return !p.allie && !D.traverser.taillesToujoursFranchissables.includes(p.autre);
}

/** Le côté de l'espace d'une taille, en mètres (table « Tailles et espaces des créatures »). */
const COTE: Record<Taille, number> = { tiny: 0.75, small: 1.5, medium: 1.5, large: 3, huge: 4.5, gargantuan: 6 };

/**
 * Le rayon de l'espace d'une créature sur un plan d'espace : on s'y tient à
 * un demi-mètre les uns des autres (`freePlaces`), c'est donc l'espace d'une
 * créature Moyenne ; les autres tailles suivent leur côté.
 */
export function rayonDeLEspace(t: Taille): number {
  return (PLACE_STEP_METRES * COTE[t]) / COTE.medium;
}

/** L'allure que dit la phrase (« je grimpe », « je nage »…), d'après un lexique fermé ; `null` : à pied. */
export function allureDuTexte(texte: string, lexique: Readonly<Partial<Record<Exclude<ModeDeDeplacement, "marche">, readonly string[]>>>): Exclude<ModeDeDeplacement, "marche"> | null {
  const t = ` ${normalizeForMatching(texte)} `;
  let mieux: { mode: Exclude<ModeDeDeplacement, "marche">; i: number } | null = null;
  for (const [mode, mots] of Object.entries(lexique) as [Exclude<ModeDeDeplacement, "marche">, readonly string[]][]) {
    for (const mot of mots) {
      const i = t.indexOf(` ${normalizeForMatching(mot)} `);
      if (i !== -1 && (!mieux || i < mieux.i)) mieux = { mode, i };
    }
  }
  return mieux?.mode ?? null;
}

/**
 * Sans plan (ou partout sur le plan), le lieu dit si le sol est difficile :
 * un mot du lexique dans son nom ou celui de la pièce (marais, éboulis,
 * broussailles…), ou la neige qui tombe dehors.
 */
export function terrainDifficileDuLieu(p: { noms: readonly string[]; mots: readonly string[]; neigeDehors: boolean }): boolean {
  if (p.neigeDehors) return true;
  const mots = p.mots.map((m) => normalizeForMatching(m));
  return p.noms.some((nom) => {
    const t = ` ${normalizeForMatching(nom)} `;
    return mots.some((m) => t.includes(` ${m} `));
  });
}

/** Une autre créature posée sur le plan, vue par celle qui bouge. */
export interface AutreSurLePlan {
  point: Point;
  taille: Taille;
  allie: boolean;
  neutralise: boolean;
}

/**
 * Le terrain d'un pas sur le plan, pour `walkDistances` / `stepToward` : le
 * sol du lieu (`terrainDifficileDuLieu`), les zones posées (`facteurDesZones`,
 * terrain difficile ou mur lent), l'espace des autres (terrain difficile
 * qu'on traverse, ou barré), et les gênes de l'allure.
 */
export function terrainPourLePas(p: {
  allure: Allure;
  soi: Taille;
  autres: readonly AutreSurLePlan[];
  lieuDifficile: boolean;
  facteurDesZones?: (pt: Point) => number;
  /** V4-181 : il entre dans l'espace d'une autre créature et l'occupe (Forme gazeuse) : aucun espace ne le barre. */
  penetre?: boolean;
}): TerrainDuPlan {
  const sol = p.lieuDifficile ? FACTEUR_TERRAIN_DIFFICILE : 1;
  const dansLEspace = (o: AutreSurLePlan, pt: Point) => distance(o.point, pt) < rayonDeLEspace(o.taille) - 1e-9;
  const barres = p.penetre ? [] : p.autres.filter((o) => !peutTraverser({ soi: p.soi, autre: o.taille, allie: o.allie, neutralise: o.neutralise }));
  const genants = p.autres.filter((o) => !barres.includes(o) && espaceDifficilePour({ autre: o.taille, allie: o.allie }));
  return {
    surcout: surcoutDeLAllure(p.allure),
    facteur: (pt) => Math.max(sol, p.facteurDesZones?.(pt) ?? 1, genants.some((o) => dansLEspace(o, pt)) ? FACTEUR_TERRAIN_DIFFICILE : 1),
    ...(barres.length > 0 ? { bloque: (pt: Point) => barres.some((o) => dansLEspace(o, pt)) } : {}),
  };
}

type Rect = { x: number; y: number; w: number; d: number };

/**
 * Le segment `a`→`b` passe-t-il au-dessus du rectangle, franchement ? Il doit
 * le survoler sur au moins la moitié de son petit côté : frôler un coin ne
 * compte pas comme sauter par-dessus. (Échantillonné tous les 5 cm.)
 */
function survole(a: Point, b: Point, r: Rect): boolean {
  const pasDe = 0.05;
  const n = Math.max(1, Math.ceil(distance(a, b) / pasDe));
  const longueur = distance(a, b) / n;
  let dessus = 0;
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const y = a.y + ((b.y - a.y) * i) / n;
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d) dessus += longueur;
  }
  return dessus >= Math.min(r.w, r.d) / 2 - 1e-9;
}

const arrondiDm = (n: number) => Math.round(n * 10) / 10;

/**
 * V4-91 — où retombe un saut en longueur sur le plan, en ligne droite (on
 * saute par-dessus, on ne contourne pas) : vers un point déjà choisi, ou
 * par-dessus un meuble (la place libre la plus proche de l'autre côté). Au-
 * delà de la portée, `trop` dit la longueur qu'il aurait fallu. La hauteur
 * des meubles n'est pas connue du plan : un saut en longueur passe au-dessus.
 */
export function atterrissageDuSaut(p: {
  plan: SpacePlan;
  at: Record<string, Point>;
  actorId: string;
  portee: number;
  vers?: Point;
  parDessus?: readonly Rect[];
}): { point: Point; metres: number } | { trop: number } | null {
  const from = p.at[p.actorId];
  if (!from) return null;
  if (p.vers) {
    const d = distance(from, p.vers);
    return d <= p.portee + 1e-9 ? { point: p.vers, metres: arrondiDm(d) } : { trop: arrondiDm(d) };
  }
  if (!p.parDessus || p.parDessus.length === 0) return null;
  const obstacles = p.parDessus;
  let mieux: { point: Point; metres: number } | null = null;
  let plusCourt = Number.POSITIVE_INFINITY;
  for (const q of freePlaces(p.plan, p.at, p.actorId)) {
    if (!obstacles.some((r) => survole(from, q, r))) continue;
    const d = distance(from, q);
    plusCourt = Math.min(plusCourt, d);
    if (d <= p.portee + 1e-9 && (!mieux || d < mieux.metres)) mieux = { point: q, metres: d };
  }
  if (mieux) return { point: mieux.point, metres: arrondiDm(mieux.metres) };
  return plusCourt === Number.POSITIVE_INFINITY ? null : { trop: arrondiDm(plusCourt) };
}

/**
 * V4-182 — la place de prendre son élan : les 3 m courus juste avant le saut,
 * en ligne droite derrière le point de départ (à l'opposé du saut), dans le
 * plan et sans meuble qui barre (un tas ou un meuble brisé se court, au prix
 * du terrain difficile que l'appelant ne compte pas ici : l'élan payé reste
 * 3 m). `false` quand un mur ou un meuble est trop près derrière.
 */
export function placePourLElan(p: { plan: SpacePlan; depart: Point; vers: Point }): boolean {
  const d = distance(p.depart, p.vers);
  if (d < 1e-9) return false;
  const recul = D.saut.elanMinMetres;
  const ux = (p.depart.x - p.vers.x) / d;
  const uy = (p.depart.y - p.vers.y) / d;
  const pas = 0.1;
  for (let t = pas; t <= recul + 1e-9; t += pas) {
    const x = p.depart.x + ux * t;
    const y = p.depart.y + uy * t;
    if (x < 0 || y < 0 || x > p.plan.width || y > p.plan.depth) return false;
    if (p.plan.furniture.some((f) => !f.difficult && !f.broken && x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.d)) return false;
  }
  return true;
}
