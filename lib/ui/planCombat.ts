import { areaTargets, distance, type AreaPlacement, type Point } from "@/src/core/rules/geometry";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { perceptionConditions } from "@/src/core/rules/perception";
import { hauteurEnVol } from "@/src/core/rules/enVol";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V3.1-170 (ADR 0077) — le plan du combat, sans écran : les conversions entre
 * l'écran (pixels) et le plan (mètres), le zoom, l'arrondi d'affichage, la
 * répartition des jetons, la mise à jour optimiste et l'aperçu de l'outil de
 * zone. La géométrie (distance, qui est dans une zone) n'est PAS réécrite ici :
 * elle vient de `src/core/rules/geometry.ts`, que le serveur emploie aussi.
 */

export type { Point };

// --- La vue : où l'on regarde, et de combien --------------------------------

/** `centre` est le point du plan (mètres) qui tombe au milieu du cadre. */
export interface VuePlan {
  zoom: number;
  centre: Point;
}

/** La taille du cadre, en pixels. */
export interface Cadre {
  largeur: number;
  hauteur: number;
}

/** Pixels par mètre à zoom 1 : 1,5 m (un contact) fait alors 48 px. */
export const PX_PAR_METRE = 32;
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 8;
/** Les bornes du serveur (`zMetres`) : un jeton ne se pose pas au-delà. */
export const LIMITE_PLAN = 1000;

export const VUE_DEPART: VuePlan = { zoom: 1, centre: { x: 0, y: 0 } };

export function pixelsParMetre(vue: VuePlan): number {
  return PX_PAR_METRE * vue.zoom;
}

export function metresVersEcran(p: Point, vue: VuePlan, cadre: Cadre): Point {
  const k = pixelsParMetre(vue);
  return { x: cadre.largeur / 2 + (p.x - vue.centre.x) * k, y: cadre.hauteur / 2 + (p.y - vue.centre.y) * k };
}

export function ecranVersMetres(s: Point, vue: VuePlan, cadre: Cadre): Point {
  const k = pixelsParMetre(vue);
  return { x: vue.centre.x + (s.x - cadre.largeur / 2) / k, y: vue.centre.y + (s.y - cadre.hauteur / 2) / k };
}

const borner = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Faire glisser le plan de `dx`, `dy` pixels : le plan suit le doigt. */
export function deplacerVue(vue: VuePlan, dx: number, dy: number): VuePlan {
  const k = pixelsParMetre(vue);
  return { zoom: vue.zoom, centre: { x: vue.centre.x - dx / k, y: vue.centre.y - dy / k } };
}

/** Zoomer en gardant sous le doigt (ou le curseur) le point du plan qui s'y trouvait. */
export function zoomerAutour(vue: VuePlan, cadre: Cadre, ecran: Point, facteur: number): VuePlan {
  const sous = ecranVersMetres(ecran, vue, cadre);
  const zoom = borner(vue.zoom * facteur, ZOOM_MIN, ZOOM_MAX);
  const apres = ecranVersMetres(ecran, { zoom, centre: vue.centre }, cadre);
  return { zoom, centre: { x: vue.centre.x + (sous.x - apres.x), y: vue.centre.y + (sous.y - apres.y) } };
}

/** Une vue qui montre tous les points, avec une marge ; la vue de départ s'il n'y en a aucun. */
export function vueQuiCadre(points: readonly Point[], cadre: Cadre, marge = 3): VuePlan {
  if (points.length === 0) return VUE_DEPART;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const largeur = Math.max(12, Math.max(...xs) - Math.min(...xs) + 2 * marge);
  const hauteur = Math.max(12, Math.max(...ys) - Math.min(...ys) + 2 * marge);
  const zoom = borner(Math.min(cadre.largeur / (largeur * PX_PAR_METRE), cadre.hauteur / (hauteur * PX_PAR_METRE)), ZOOM_MIN, ZOOM_MAX);
  return { zoom, centre: { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 } };
}

// --- L'affichage des mètres --------------------------------------------------

/** Les mètres s'affichent au demi-mètre (le plan n'est pas une règle graduée). */
export function arrondiDemi(m: number): number {
  return Math.round(m * 2) / 2;
}

export function distanceAffichee(a: Point, b: Point): number {
  return arrondiDemi(distance(a, b));
}

/** Une position posée : au centimètre (pas de bruit de virgule flottante), dans les bornes que le serveur accepte. */
export function arrondiPose(p: Point): Point {
  const net = (n: number) => borner(Math.round(n * 100) / 100, -LIMITE_PLAN, LIMITE_PLAN) + 0;
  return { x: net(p.x), y: net(p.y) };
}

// --- La grille de 1,50 m (V4-155) --------------------------------------------

/** Une case du plan : 1,50 m (5 pieds). Les positions restent en mètres : la grille n'est qu'un aimant. */
export const CASE_M = 1.5;

/** Le centre de la case qui contient ce point : là où un jeton se pose. */
export function centreDeCase(p: Point): Point {
  const centre = (n: number) => (Math.floor(n / CASE_M) + 0.5) * CASE_M;
  return arrondiPose({ x: centre(p.x), y: centre(p.y) });
}

/** La distance en cases, diagonale comprise pour une case (règles 2024), et les mètres qu'elle fait. */
export function casesEntre(a: Point, b: Point): { cases: number; metres: number } {
  const cases = Math.round(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / CASE_M);
  return { cases, metres: cases * CASE_M };
}

/**
 * Chaque jeton occupe sa case : si celle visée est prise, la plus proche libre
 * (les anneaux autour d'elle, du plus proche au plus loin). Le centre d'une
 * case n'est jamais confondu avec celui d'une autre : 0,5 m de tolérance.
 */
export function caseLibre(cible: Point, occupees: readonly Point[]): Point {
  const prise = (p: Point) => occupees.some((o) => Math.abs(o.x - p.x) < CASE_M / 2 && Math.abs(o.y - p.y) < CASE_M / 2);
  const c = centreDeCase(cible);
  if (!prise(c)) return c;
  for (let anneau = 1; anneau <= 20; anneau++) {
    let meilleure: Point | null = null;
    let dMeilleure = Infinity;
    for (let dx = -anneau; dx <= anneau; dx++) {
      for (let dy = -anneau; dy <= anneau; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== anneau) continue;
        const p = arrondiPose({ x: c.x + dx * CASE_M, y: c.y + dy * CASE_M });
        const d = Math.hypot(p.x - cible.x, p.y - cible.y);
        if (!prise(p) && d < dMeilleure) {
          meilleure = p;
          dMeilleure = d;
        }
      }
    }
    if (meilleure) return meilleure;
  }
  return c;
}

/** Les cases qu'il reste à parcourir ce tour-ci (négatif : au-delà de la vitesse), la case glissée comptée. */
export function casesRestantes(vitesseM: number, deplaceM: number, casesGlissees: number): number {
  return Math.floor((vitesseM - deplaceM) / CASE_M + 1e-9) - casesGlissees;
}

const LONGUEURS_RONDES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500] as const;
const ECHELLE_MAX_PX = 120;

/** La barre d'échelle : la plus longue longueur ronde qui tient dans 120 px. */
export function echelleBarre(vue: VuePlan): { metres: number; px: number } {
  const k = pixelsParMetre(vue);
  let choix: number = LONGUEURS_RONDES[0];
  for (const m of LONGUEURS_RONDES) if (m * k <= ECHELLE_MAX_PX) choix = m;
  return { metres: choix, px: choix * k };
}

// --- Les jetons --------------------------------------------------------------

export type CampJeton = "ally" | "enemy" | "neutral";

export interface JetonPlan {
  id: string;
  label: string;
  /** `null` : pas encore posé sur le plan (il attend dans la réserve). */
  pos: Point | null;
  camp: CampJeton;
  /** Hors de combat : le jeton reste, grisé. */
  abattu: boolean;
  /** C'est son tour. */
  actif: boolean;
  /** V3.1-184 : vu du MJ seulement, un jeton Caché ou Invisible est marqué (contour pointillé). */
  discret?: "cache" | "invisible" | null;
  /** V4-182 (esquisse A) : en l'air, sa hauteur en mètres (badge « ↑6 ») ; absent ou `null` : au sol. */
  hauteur?: number | null;
}

export type LigneMj = Pick<CombatParticipantRow, "id" | "label" | "is_ally" | "source_kind" | "pos_x" | "pos_y" | "hp_max" | "hp_current"> &
  Partial<Pick<CombatParticipantRow, "conditions">>;

/** V3.1-184 : Invisible l'emporte sur Caché ; les états sont lus par le noyau (« Caché », « hidden »…). */
export function discretionDe(conditions: unknown): "cache" | "invisible" | null {
  if (!Array.isArray(conditions)) return null;
  const cles = perceptionConditions(conditions.filter((c): c is string => typeof c === "string"));
  if (cles.includes("invisible")) return "invisible";
  if (cles.includes("hidden")) return "cache";
  return null;
}

export type Lumiere = "bright" | "dim" | "dark";

/** V3.1-184 : le voile posé sur le plan selon la lumière du combat (rien en lumière vive). */
export function voileLumiere(lumiere: Lumiere | string | null | undefined): string | null {
  if (lumiere === "dim") return "bg-black/25";
  if (lumiere === "dark") return "bg-black/55";
  return null;
}

/** Une demi-position n'est pas une position : il faut les deux coordonnées. */
export function jetonsDepuisLignes(lignes: readonly LigneMj[], actifId: string | null): JetonPlan[] {
  return lignes.map((l) => ({
    id: l.id,
    label: l.label,
    pos: l.pos_x !== null && l.pos_y !== null ? { x: l.pos_x, y: l.pos_y } : null,
    // Un PJ (ligne venue d'une entité, `estUnPj`) est allié sans porter `is_ally`.
    camp: l.is_ally || l.source_kind === "entity" ? "ally" : "enemy",
    abattu: l.hp_max !== null && l.hp_current === 0,
    actif: l.id === actifId,
    discret: discretionDe(l.conditions),
    hauteur: hauteurEnVol(l.conditions),
  }));
}

export type LigneJoueuse = Pick<PlayerCombatParticipant, "id" | "label" | "side" | "position" | "wound" | "isCurrent"> & Partial<Pick<PlayerCombatParticipant, "conditions">>;

export function jetonsDepuisVue(participants: readonly LigneJoueuse[]): JetonPlan[] {
  // V3.1-184 : un adversaire sans position n'a rien à faire dans la réserve « À poser » de la joueuse (elle ne le pose
  // jamais), et une ligne masquée (« Quelqu'un ») arrive sans position : elle n'y apparaît donc pas non plus.
  return participants.filter((p) => p.side !== "enemy" || p.position !== null).map((p) => ({
    id: p.id,
    label: p.label,
    pos: p.position,
    camp: p.side,
    abattu: p.wound === "down",
    actif: p.isCurrent,
    hauteur: hauteurEnVol(p.conditions),
  }));
}

export type JetonPose = JetonPlan & { pos: Point };

export function repartir(jetons: readonly JetonPlan[]): { poses: JetonPose[]; reserve: JetonPlan[] } {
  const poses: JetonPose[] = [];
  const reserve: JetonPlan[] = [];
  for (const j of jetons) {
    if (j.pos) poses.push({ ...j, pos: j.pos });
    else reserve.push(j);
  }
  return { poses, reserve };
}

/** Deux lettres au plus, pour l'intérieur du jeton ; `?` pour un nom vide. */
export function initiales(label: string): string {
  const mots = label.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return "?";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return (mots[0][0] + mots[1][0]).toUpperCase();
}

// --- La mise à jour optimiste ------------------------------------------------

/** Un déplacement lâché, en attente de l'écho du serveur : la position AVANT et celle où l'on a posé. */
export interface Surcharge {
  base: Point | null;
  pos: Point | null;
}

function memePoint(a: Point | null, b: Point | null): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a.x - b.x) < 0.005 && Math.abs(a.y - b.y) < 0.005;
}

/**
 * La position à montrer. Tant que la donnée reçue est encore celle d'avant le
 * lâcher, le jeton reste où on l'a posé ; dès qu'elle change (le serveur a
 * rattrapé, ou quelqu'un d'autre l'a bougé), elle l'emporte.
 */
export function positionAffichee(recue: Point | null, surcharge: Surcharge | undefined): Point | null {
  if (!surcharge) return recue;
  if (memePoint(recue, surcharge.base)) return surcharge.pos;
  return recue;
}

// --- Le mouvement du tour ----------------------------------------------------

export interface MouvementRecu {
  moved: number;
  speed: number;
  over: boolean;
}

export function resumeMouvement(m: MouvementRecu | null): { deplace: number; vitesse: number; depasse: boolean } | null {
  if (!m) return null;
  return { deplace: arrondiDemi(m.moved), vitesse: arrondiDemi(m.speed), depasse: m.over };
}

// --- L'outil de zone ---------------------------------------------------------

export interface ZoneAPoser {
  spec: AreaPlacement;
  /** Le participant qui lance : son jeton est l'origine d'une zone « depuis soi ». */
  lanceurId: string;
  /** Portée en mètres d'une zone posée à un point. */
  portee?: number;
}

export type EtapeZone = "point" | "aim";

/** Ce que le joueur doit poser : un point (origine « point »), une direction (cône, ligne). */
export function etapesZone(spec: AreaPlacement): EtapeZone[] {
  const etapes: EtapeZone[] = [];
  if (spec.origin === "point") etapes.push("point");
  if (spec.shape === "cone" || spec.shape === "line") etapes.push("aim");
  return etapes;
}

export function etapeSuivante(spec: AreaPlacement, pose: { point?: Point; aim?: Point }): EtapeZone | null {
  return etapesZone(spec).find((e) => pose[e] === undefined) ?? null;
}

export type ApercuZone =
  | { etat: "ok"; ids: string[]; origine: Point; aim?: Point }
  | { etat: "incomplet"; manque: "no_position" | "no_point" | "no_aim" | "out_of_range" };

/** Qui est dans la zone posée : le calcul du serveur, vu avant de valider (les jetons non posés ne sont jamais dedans). */
export function apercuZone(p: { zone: ZoneAPoser; jetons: readonly JetonPlan[]; point?: Point; aim?: Point }): ApercuZone {
  const lanceur = p.jetons.find((j) => j.id === p.zone.lanceurId);
  const r = areaTargets({
    area: p.zone.spec,
    caster: { id: p.zone.lanceurId, pos: lanceur?.pos ?? null },
    point: p.point,
    aim: p.aim,
    range: p.zone.portee,
    others: p.jetons.filter((j) => j.id !== p.zone.lanceurId || p.zone.spec.origin === "point").map((j) => ({ id: j.id, pos: j.pos })),
  });
  if (!r.ok) return { etat: "incomplet", manque: r.reason };
  const origine = p.zone.spec.origin === "self" ? (lanceur?.pos ?? { x: 0, y: 0 }) : (p.point ?? { x: 0, y: 0 });
  return { etat: "ok", ids: r.ids, origine, ...(p.aim ? { aim: p.aim } : {}) };
}

export type ContourZone = { type: "cercle"; centre: Point; rayon: number } | { type: "polygone"; points: Point[] };

/** Le dessin de la zone, en mètres ; `null` s'il manque la direction d'un cône ou d'une ligne. */
export function contourZone(spec: AreaPlacement, origine: Point, aim?: Point): ContourZone | null {
  if (spec.shape === "sphere") return { type: "cercle", centre: origine, rayon: spec.size };
  if (spec.shape === "cube") {
    const h = spec.size / 2;
    return {
      type: "polygone",
      points: [
        { x: origine.x - h, y: origine.y - h },
        { x: origine.x + h, y: origine.y - h },
        { x: origine.x + h, y: origine.y + h },
        { x: origine.x - h, y: origine.y + h },
      ],
    };
  }
  if (!aim) return null;
  const longueur = distance(origine, aim);
  if (longueur === 0) return null;
  const ux = (aim.x - origine.x) / longueur;
  const uy = (aim.y - origine.y) / longueur;
  const bout = { x: origine.x + ux * spec.size, y: origine.y + uy * spec.size };
  // Le cône s'ouvre comme sa distance (largeur au bout = longueur) ; la ligne garde sa largeur (1,5 m par défaut).
  const demi = spec.shape === "cone" ? spec.size / 2 : (spec.width ?? 1.5) / 2;
  const nx = -uy * demi;
  const ny = ux * demi;
  const cote = (s: 1 | -1): Point => ({ x: bout.x + s * nx, y: bout.y + s * ny });
  if (spec.shape === "cone") return { type: "polygone", points: [origine, cote(1), cote(-1)] };
  return {
    type: "polygone",
    points: [
      { x: origine.x + nx, y: origine.y + ny },
      cote(1),
      cote(-1),
      { x: origine.x - nx, y: origine.y - ny },
    ],
  };
}

/**
 * Le MJ peut décocher des cibles d'une zone. Toutes gardées : on n'envoie rien
 * (le serveur calcule). Certaines retirées : on envoie celles qu'il garde.
 * Toutes retirées serait lu « aucune restriction » : refusé.
 */
export function ciblesAEnvoyer(dedans: readonly string[], gardees: readonly string[]): { ids: string[]; valide: boolean } {
  if (dedans.length === 0) return { ids: [], valide: true };
  const gardes = dedans.filter((id) => gardees.includes(id));
  if (gardes.length === dedans.length) return { ids: [], valide: true };
  if (gardes.length === 0) return { ids: [], valide: false };
  return { ids: gardes, valide: true };
}

// --- V4-108 (esquisse A) : les zones qui durent, peintes sur le plan ---

/** Une zone qui dure, telle que la route des zones la rend (`ZoneDuPlan` côté serveur). */
export interface ZoneDurable {
  id: string;
  label: string;
  forme: "cercle" | "carre";
  /** Rayon d'un cercle, côté d'un carré (mètres). */
  taille: number;
  /** Le jeton au centre : la zone le suit, même pendant qu'on le glisse. */
  ancreId: string;
  /** Ténèbres ou visibilité nulle : un disque sombre. */
  opaque: boolean;
  /** Les jetons que la zone épargne (Esprits gardiens) : un anneau pointillé vert. */
  epargnes?: string[];
  /** Ce qui reste de la zone ; rendu au MJ seulement. */
  duree?: DureeDeZone;
  /** V4-143 : la zone est un mur (miroir de `MurDuPlan`, côté serveur). */
  mur?: MurDurable;
  /** V4-187 (esquisse A) : une ligne de vent dirigée depuis son porteur (miroir de `LigneDuPlan`). */
  ligne?: LigneDurable;
  /** V4-187 (esquisse A) : le cône d'une lanterne sourde (miroir de `FaisceauDuPlan`). */
  faisceau?: FaisceauDurable;
  /** V4-187 (esquisse A du halo) : la lumière en rond que porte le jeton, peinte seulement dans la pénombre ou le noir. */
  halo?: { vive: number; faible: number };
  /** V4-195 (Toile d'araignée) : les cases que le feu a prises (miroir de `ToileDuPlan`). */
  toile?: { cases: number; brulees: { i: number; j: number; enFeu: boolean }[] };
}

/**
 * V4-195 — les carrés des cases brûlées d'une toile, en mètres sur le plan, autour de son centre : la case
 * (i, j) part du coin haut gauche. `enFeu` : elle brûle encore ce round.
 */
export function casesBruleesDuPlan(z: Pick<ZoneDurable, "taille" | "toile">, centre: Point): { x: number; y: number; cote: number; enFeu: boolean }[] {
  if (!z.toile || z.toile.cases <= 0) return [];
  const cote = z.taille / z.toile.cases;
  return z.toile.brulees.map((b) => ({ x: centre.x - z.taille / 2 + cote * b.i, y: centre.y - z.taille / 2 + cote * b.j, cote, enFeu: b.enFeu }));
}

/** V4-187 (esquisse A) — une lanterne sourde : sa direction (`null` : pas encore tournée), sa portée, la fiche qui la porte. */
export interface FaisceauDurable {
  angle: number | null;
  vive: number;
  faible: number;
  entityId: string;
  tournable: boolean;
}

/** Le cône d'une lanterne sourde depuis son porteur : vers `vers` (l'aperçu qui suit le doigt), sinon selon son angle. */
export function coneDeLanterne(f: Pick<FaisceauDurable, "angle" | "vive" | "faible">, depuis: Point, vers?: Point): ContourZone | null {
  const r = f.angle === null ? null : (f.angle * Math.PI) / 180;
  const aim = vers ?? (r === null ? undefined : { x: depuis.x + Math.cos(r), y: depuis.y + Math.sin(r) });
  return contourZone({ shape: "cone", size: f.vive + f.faible, origin: "self" }, depuis, aim);
}

/** V4-187 (esquisse A) — une ligne de vent (Bourrasque) : sa direction (`null` : elle attend la touche), sa taille. */
export interface LigneDurable {
  angle: number | null;
  longueur: number;
  largeur: number;
  dirigeable: boolean;
}

/** Le dessin d'une ligne de vent depuis son porteur : vers `vers` (l'aperçu qui suit le doigt), sinon selon son angle. */
export function ligneDeVent(ligne: Pick<LigneDurable, "angle" | "longueur" | "largeur">, depuis: Point, vers?: Point): ContourZone | null {
  const r = ligne.angle === null ? null : (ligne.angle * Math.PI) / 180;
  const aim = vers ?? (r === null ? undefined : { x: depuis.x + Math.cos(r), y: depuis.y + Math.sin(r) });
  return contourZone({ shape: "line", size: ligne.longueur, width: ligne.largeur, origin: "self" }, depuis, aim);
}

/** V4-143 — un mur sur le plan : sa forme, son orientation, son côté actif. */
export interface MurDurable {
  forme: "ligne" | "anneau";
  angle: number;
  taille: number;
  tailleMax: number;
  epaisseur: number;
  cote: "left" | "right" | "inside" | "outside" | null;
  portee: number | null;
  bloquePassage: boolean;
  bloqueVue: boolean;
  posable: boolean;
  /** V4-179 (esquisse A) : un mur qu'on brise, pan par pan (miroir de `PansDuPlan`). */
  pans?: { nombre: number; longueur: number; ca: number; pv: number; degats: [number, number][]; breches: number[] };
  /** V4-179 : les sorts qui le font tomber d'un coup. */
  tombeSous?: string[];
  /** V4-181 : sa première pose repousse qui est pris dedans ; le lanceur choisit le côté de chacun. */
  repousseALaPose?: boolean;
  /** V4-181 (esquisse A) : un mur en couches (Mur prismatique), détruites une à une (miroir de `CouchesDuPlan`). */
  couches?: CouchesDurables;
  /** V4-181 (esquisse A) : un mur à forme libre, posé par coudes (Mur de vent). */
  formeLibre?: boolean;
  /** V4-181 : son tracé à coudes, en points relatifs à son jeton. */
  trace?: Point[];
}

/** V4-181 — les couches d'un mur, dans l'ordre (de la rouge à la violette) : tombée ou non, et ce qui la défait. */
export interface CouchesDurables {
  ca: number;
  liste: { id: string; label: string; tombee: boolean; degats: number; seuil: number | null; typeDeDegats: string | null; sorts: string[] }[];
}

/** Durée d'une zone (miroir de `DureeDeLaZone`, côté serveur). */
export interface DureeDeZone {
  tours: number | null;
  finDeTourDe: string | null;
  concentration: boolean;
  repos: boolean;
}

export interface ZonePeinte {
  id: string;
  label: string;
  contour: ContourZone;
  /** Classes de remplissage et de contour (teinte de la zone). */
  teinte: string;
  /** Classe du nom. */
  texte: string;
  opaque: boolean;
  /** Où écrire le nom, en mètres : au-dessus de la forme. */
  etiquette: Point;
  /** V4-143 : un anneau se peint d'un trait, sans remplir le dedans. */
  traitSeul?: boolean;
  /** V4-143 : la bande du côté actif d'un mur (Mur de feu), teintée de rouge. */
  bande?: ContourZone;
}

/** Les teintes des zones, une par zone dans l'ordre ; littérales pour Tailwind. */
const TEINTES: readonly { teinte: string; texte: string }[] = [
  { teinte: "fill-accent/15 stroke-accent/60", texte: "fill-accent" },
  { teinte: "fill-link-rule/15 stroke-link-rule/60", texte: "fill-link-rule" },
  { teinte: "fill-success/15 stroke-success/60", texte: "fill-success" },
  { teinte: "fill-gm/15 stroke-gm/60", texte: "fill-gm" },
  { teinte: "fill-players/15 stroke-players/60", texte: "fill-players" },
];
const OPAQUE = { teinte: "fill-black/70 stroke-edge-strong", texte: "fill-ink-soft" };
/** V4-187 (esquisse A du halo) : les deux cercles dorés d'une lumière. */
export const HALO_FAIBLE = "fill-accent/10 stroke-accent/35 [stroke-dasharray:4_3]";
export const HALO_VIVE = "fill-accent/20 stroke-none";

/** Les zones à peindre : leur forme autour de leur jeton central ; une zone dont le jeton n'est pas posé n'est nulle part. */
export function zonesPeintes(zones: readonly ZoneDurable[], jetons: readonly Pick<JetonPlan, "id" | "pos">[], lumiere?: Lumiere | string | null): ZonePeinte[] {
  const out: ZonePeinte[] = [];
  const sombre = lumiere === "dim" || lumiere === "dark";
  zones.forEach((z, i) => {
    const centre = jetons.find((j) => j.id === z.ancreId)?.pos;
    if (!centre) return;
    if (z.halo) {
      // V4-187 (esquisse A du halo) : un anneau pâle en pointillés (lumière faible), un disque doré (vive) ; rien en pleine lumière.
      if (!sombre) return;
      const pres = { x: centre.x, y: centre.y };
      if (z.halo.faible > 0) out.push({ id: `${z.id}:faible`, label: "", contour: { type: "cercle", centre: pres, rayon: z.halo.vive + z.halo.faible }, teinte: HALO_FAIBLE, texte: "fill-accent", opaque: false, etiquette: pres });
      if (z.halo.vive > 0) out.push({ id: `${z.id}:vive`, label: "", contour: { type: "cercle", centre: pres, rayon: z.halo.vive }, teinte: HALO_VIVE, texte: "fill-accent", opaque: false, etiquette: pres });
      return;
    }
    if (z.mur) {
      const peint = murPeint(z.mur, centre);
      const couleur = z.mur.bloqueVue ? OPAQUE : TEINTES[i % TEINTES.length];
      out.push({ id: z.id, label: z.label, ...peint, teinte: couleur.teinte, texte: couleur.texte, opaque: false });
      return;
    }
    if (z.faisceau) {
      // V4-187 : une lanterne sourde pas encore tournée n'est pas peinte (elle éclaire en rond, comme une torche).
      const cone = coneDeLanterne(z.faisceau, centre);
      if (!cone) return;
      out.push({ id: z.id, label: z.label, contour: cone, teinte: "fill-accent/10 stroke-accent/40", texte: "fill-accent", opaque: false, etiquette: { x: centre.x, y: centre.y - 0.6 } });
      return;
    }
    if (z.ligne) {
      // V4-187 : une ligne de vent pas encore dirigée n'est nulle part.
      const trace = ligneDeVent(z.ligne, centre);
      if (!trace) return;
      const couleur = TEINTES[i % TEINTES.length];
      out.push({ id: z.id, label: z.label, contour: trace, teinte: couleur.teinte, texte: couleur.texte, opaque: false, etiquette: { x: centre.x, y: centre.y - 0.6 } });
      return;
    }
    const contour = contourZone({ shape: z.forme === "carre" ? "cube" : "sphere", size: z.taille, origin: "point" }, centre);
    if (!contour) return;
    const couleur = z.opaque ? OPAQUE : TEINTES[i % TEINTES.length];
    const haut = z.forme === "carre" ? z.taille / 2 : z.taille;
    out.push({ id: z.id, label: z.label, contour, teinte: couleur.teinte, texte: couleur.texte, opaque: z.opaque, etiquette: { x: centre.x, y: centre.y - haut } });
  });
  return out;
}

/** Les deux bouts d'un mur en ligne autour de son centre (mêmes conventions que le noyau : angle en degrés, y vers le bas). */
export function boutsDUnMur(mur: Pick<MurDurable, "angle" | "taille">, centre: Point): [Point, Point] {
  const r = (mur.angle * Math.PI) / 180;
  const h = mur.taille / 2;
  return [
    { x: centre.x - Math.cos(r) * h, y: centre.y - Math.sin(r) * h },
    { x: centre.x + Math.cos(r) * h, y: centre.y + Math.sin(r) * h },
  ];
}

// --- V4-181 (esquisse A) : le Mur de vent posé à coudes ---

/** La longueur d'un tracé à coudes (mètres). */
export function longueurDesCoudes(coudes: readonly Point[]): number {
  return coudes.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - coudes[i]!.x, q.y - coudes[i]!.y), 0);
}

/** Ce qui reste à tracer (mètres, au dixième), jamais moins de 0. */
export function longueurRestante(coudes: readonly Point[], tailleMax: number): number {
  return Math.max(0, Math.round((tailleMax - longueurDesCoudes(coudes)) * 10) / 10);
}

/**
 * Une touche ajoute un coude ; le dernier tronçon est coupé à la longueur qui reste (le serveur recoupe de
 * même). Une touche sur le dernier coude, ou quand tout est tracé, ne change rien.
 */
export function ajouterUnCoude(coudes: readonly Point[], p: Point, tailleMax: number): Point[] {
  const prec = coudes.at(-1);
  if (!prec) return [p];
  const d = Math.hypot(p.x - prec.x, p.y - prec.y);
  const reste = tailleMax - longueurDesCoudes(coudes);
  if (d < 0.05 || reste <= 0.05) return [...coudes];
  const t = Math.min(1, reste / d);
  return [...coudes, { x: Math.round((prec.x + (p.x - prec.x) * t) * 100) / 100, y: Math.round((prec.y + (p.y - prec.y) * t) * 100) / 100 }];
}

/** Une bande d'épaisseur `largeur` autour d'un tracé à coudes (un polygone : un bord à l'aller, l'autre au retour). */
export function bandeDesCoudes(points: readonly Point[], largeur: number): Point[] {
  const h = largeur / 2;
  const normale = (a: Point, b: Point) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  };
  const normales = points.map((_, i) => {
    const avant = i > 0 ? normale(points[i - 1]!, points[i]!) : null;
    const apres = i < points.length - 1 ? normale(points[i]!, points[i + 1]!) : null;
    const n = avant && apres ? { x: (avant.x + apres.x) / 2, y: (avant.y + apres.y) / 2 } : (avant ?? apres)!;
    const l = Math.hypot(n.x, n.y) || 1;
    return { x: n.x / l, y: n.y / l };
  });
  const gauche = points.map((p, i) => ({ x: p.x + normales[i]!.x * h, y: p.y + normales[i]!.y * h }));
  const droite = points.map((p, i) => ({ x: p.x - normales[i]!.x * h, y: p.y - normales[i]!.y * h }));
  return [...gauche, ...droite.reverse()];
}

/**
 * V4-143 — le dessin d'un mur : une bande fine le long du tracé (au moins
 * 30 cm, pour qu'on la voie), ou un anneau ; et la bande de son côté actif
 * (Mur de feu : 3 m du côté qui brûle), à droite ou à gauche du tracé tel
 * qu'on le voit, dedans ou dehors de l'anneau.
 */
export function murPeint(mur: MurDurable, centre: Point): Pick<ZonePeinte, "contour" | "etiquette" | "traitSeul" | "bande"> {
  const portee = mur.cote && mur.portee ? mur.portee : 0;
  if (mur.forme === "anneau") {
    const bande: ContourZone | undefined = portee > 0 ? { type: "cercle", centre, rayon: mur.cote === "inside" ? Math.max(0.1, mur.taille - portee / 2) : mur.taille + portee / 2 } : undefined;
    return { contour: { type: "cercle", centre, rayon: mur.taille }, etiquette: { x: centre.x, y: centre.y - mur.taille }, traitSeul: true, ...(bande ? { bande } : {}) };
  }
  if (mur.trace && mur.trace.length >= 2) {
    // V4-181 : un tracé à coudes (Mur de vent) : une bande qui suit chaque tronçon.
    const pts = mur.trace.map((p) => ({ x: centre.x + p.x, y: centre.y + p.y }));
    return { contour: { type: "polygone", points: bandeDesCoudes(pts, Math.max(mur.epaisseur, 0.3)) }, etiquette: { x: centre.x, y: centre.y - 0.6 } };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const contour = contourZone({ shape: "line", size: mur.taille, width: Math.max(mur.epaisseur, 0.3), origin: "point" }, a, b) ?? { type: "polygone" as const, points: [a, b] };
  let bande: ContourZone | undefined;
  if (portee > 0) {
    // La normale « à droite » du tracé a→b sur le plan (y vers le bas) : (−uy, ux).
    const r = (mur.angle * Math.PI) / 180;
    const s = mur.cote === "left" ? -1 : 1;
    const nx = -Math.sin(r) * s * portee;
    const ny = Math.cos(r) * s * portee;
    bande = { type: "polygone", points: [a, b, { x: b.x + nx, y: b.y + ny }, { x: a.x + nx, y: a.y + ny }] };
  }
  return { contour, etiquette: { x: centre.x, y: centre.y - 0.6 }, ...(bande ? { bande } : {}) };
}

// --- V4-179 (esquisse A) : un mur qu'on brise, pan par pan ---

/** Un pan de mur touché sur le plan : ce que sa petite carte montre, et de quoi le viser. */
export interface PanDeMurTouche {
  zoneId: string;
  /** L'objet du sort du mur : la cible du jet. */
  objetId: string;
  rang: number;
  /** « Mur de glace, pan 5 ». */
  label: string;
  /** `null` : un mur sans pans, qu'un sort fait tomber d'un coup (`tombeSous`). */
  ca: number | null;
  pv: number;
  restants: number;
  tombeSous?: string[];
  /** V4-181 (esquisse A) : un pan tombé (une brèche) et ses voisins encore debout, que le MJ peut faire s'effondrer. */
  tombe?: { voisins: number[] };
  /** V4-181 (esquisse A) : un mur en couches ; `rang` est la couche du dessus, la première debout. */
  couches?: CouchesDurables["liste"];
}

/** La place d'un point le long du tracé d'un mur : sa distance au tracé et son abscisse (mètres, depuis le premier bout ; l'angle × rayon pour un anneau). */
function surLeTrace(mur: MurDurable, centre: Point, p: Point): { distance: number; abscisse: number; longueur: number } {
  if (mur.forme === "anneau") {
    const d = Math.hypot(p.x - centre.x, p.y - centre.y);
    const angle = Math.atan2(p.y - centre.y, p.x - centre.x);
    return { distance: Math.abs(d - mur.taille), abscisse: (angle < 0 ? angle + 2 * Math.PI : angle) * mur.taille, longueur: 2 * Math.PI * mur.taille };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { distance: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), abscisse: t * Math.sqrt(l2), longueur: Math.sqrt(l2) };
}

/** Un point le long du tracé, à cette abscisse. */
function pointDuTrace(mur: MurDurable, centre: Point, abscisse: number): Point {
  if (mur.forme === "anneau") {
    const angle = mur.taille === 0 ? 0 : abscisse / mur.taille;
    return { x: centre.x + Math.cos(angle) * mur.taille, y: centre.y + Math.sin(angle) * mur.taille };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const t = mur.taille === 0 ? 0 : abscisse / mur.taille;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Le pan de mur sous le doigt : le mur qu'on brise (ou qu'un sort fait
 * tomber) dont le tracé passe à moins d'une demi-case du point. Une brèche ne
 * se touche plus. Mêmes conventions que le noyau (`panDuPoint`).
 */
export function panDeMurSous(zones: readonly ZoneDurable[], jetons: readonly Pick<JetonPlan, "id" | "pos">[], p: Point): PanDeMurTouche | null {
  for (const z of zones) {
    const mur = z.mur;
    if (!mur || (!mur.pans && !mur.tombeSous && !mur.couches)) continue;
    const centre = jetons.find((j) => j.id === z.ancreId)?.pos;
    if (!centre) continue;
    const trace = surLeTrace(mur, centre, p);
    if (trace.distance > Math.max(mur.epaisseur / 2, 0.75)) continue;
    if (mur.couches) {
      const rang = mur.couches.liste.findIndex((c) => !c.tombee);
      const dessus = mur.couches.liste[rang];
      if (!dessus) continue;
      const pv = dessus.seuil ?? 0;
      return { zoneId: z.id, objetId: z.ancreId, rang, label: `${z.label}, couche ${dessus.label}`, ca: mur.couches.ca, pv, restants: Math.max(0, pv - dessus.degats), couches: mur.couches.liste };
    }
    if (!mur.pans) return { zoneId: z.id, objetId: z.ancreId, rang: 0, label: z.label, ca: null, pv: 0, restants: 0, tombeSous: mur.tombeSous ?? [] };
    const rang = Math.min(mur.pans.nombre - 1, Math.max(0, Math.floor(trace.abscisse / mur.pans.longueur)));
    if (mur.pans.breches.includes(rang)) {
      return { zoneId: z.id, objetId: z.ancreId, rang, label: `${z.label}, pan ${rang + 1}`, ca: mur.pans.ca, pv: mur.pans.pv, restants: 0, tombe: { voisins: voisinsDebout(mur.pans, rang, mur.forme === "anneau") } };
    }
    const subis = mur.pans.degats.find(([r]) => r === rang)?.[1] ?? 0;
    return {
      zoneId: z.id,
      objetId: z.ancreId,
      rang,
      label: `${z.label}, pan ${rang + 1}`,
      ca: mur.pans.ca,
      pv: mur.pans.pv,
      restants: Math.max(0, mur.pans.pv - subis),
      ...(mur.tombeSous ? { tombeSous: mur.tombeSous } : {}),
    };
  }
  return null;
}

/** V4-181 — les pans contigus d'un pan, encore debout (un anneau se referme : le dernier touche le premier). */
export function voisinsDebout(pans: { nombre: number; breches: number[] }, rang: number, anneau: boolean): number[] {
  const n = pans.nombre;
  const autour = [rang - 1, rang + 1].map((r) => (anneau ? (r + n) % n : r)).filter((r) => r >= 0 && r < n && r !== rang);
  return [...new Set(autour)].filter((r) => !pans.breches.includes(r));
}

/** Le dessin des pans : un trait à chaque jointure, et le tracé de chaque brèche (des points le long du tracé, pour un anneau). */
export function traitsDesPans(mur: MurDurable, centre: Point): { jointures: [Point, Point][]; breches: Point[][] } {
  const pans = mur.pans;
  if (!pans) return { jointures: [], breches: [] };
  const longueur = mur.forme === "anneau" ? 2 * Math.PI * mur.taille : mur.taille;
  const demi = Math.max(mur.epaisseur, 0.3) / 2 + 0.25;
  const jointures: [Point, Point][] = [];
  for (let r = 1; r < pans.nombre; r++) {
    const p = pointDuTrace(mur, centre, r * pans.longueur);
    // La normale au tracé en ce point.
    const n = mur.forme === "anneau" ? { x: (p.x - centre.x) / (mur.taille || 1), y: (p.y - centre.y) / (mur.taille || 1) } : { x: -Math.sin((mur.angle * Math.PI) / 180), y: Math.cos((mur.angle * Math.PI) / 180) };
    jointures.push([
      { x: p.x - n.x * demi, y: p.y - n.y * demi },
      { x: p.x + n.x * demi, y: p.y + n.y * demi },
    ]);
  }
  const breches = pans.breches.map((r) => {
    const de = r * pans.longueur;
    const a = Math.min(longueur, (r + 1) * pans.longueur);
    const pas = Math.max(1, Math.ceil((a - de) / 0.5));
    return Array.from({ length: pas + 1 }, (_, i) => pointDuTrace(mur, centre, de + ((a - de) * i) / pas));
  });
  return { jointures, breches };
}
