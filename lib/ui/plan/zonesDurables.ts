import type { JetonPlan, Lumiere } from "./jetons";
import { murPeint } from "./murs";
import { contourZone, type ContourZone } from "./outilDeZone";
import type { Point } from "./vue";

/** Le plan du combat (V4-208) : les zones, murs, lignes de vent et lumières qui durent, et ce qu'on en peint. */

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
