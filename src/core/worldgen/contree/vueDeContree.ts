import type { Contree } from "./assemblage";
import type { Cadre } from "./cadre";
import { METIERS_DE_CAMPAGNE, SOL } from "./codes";
import type { Habitat } from "./habitats";
import type { GenreDeLieuConnu } from "./lieux";
import type { PointKm } from "./trace";

/**
 * V5-11 (§12.3) — la contrée telle que la connaît la personne qui joue
 * (brouillard de guerre, ADR 0117), comme `vueDeVille.ts` pour la ville.
 * Filtrée ici, avant l'envoi (règle absolue 5) : une case jamais approchée
 * part vide, un village inconnu ne part pas, un lieu secret non découvert ne
 * dit même pas qu'il existe.
 *
 * Se connaît ce qui est à moins de 3 km d'un trajet fait. Un lieu ou une ville
 * découverts ailleurs se montrent comme un point, sans le pays autour.
 */
export const KM_CONNUS = 3;

export interface VueDeContree {
  cadre: Cadre;
  /** Deux octets par case, en base 64 ; voir `lireLaCase`. Une case inconnue vaut zéro. */
  cases: string;
  villes: { id: string; nom: string; i: number; j: number }[];
  /** À plat, pour tenir les 20 ko d'une fenêtre : genre, métier (leur rang), place dans le cadre, nom. Voir `lireLesHabitats`. */
  habitats: [genre: number, metier: number, u: number, v: number, nom: string][];
  lieux: { id: string; nom: string; genre: GenreDeLieuConnu; i: number; j: number }[];
}

const GENRES_D_HABITAT = ["village", "hameau"] as const;
export interface HabitatDeVue extends Pick<Habitat, "id" | "genre" | "metier" | "i" | "j"> {
  nom: string;
}
export const lireLesHabitats = (v: Pick<VueDeContree, "cadre" | "habitats">): HabitatDeVue[] =>
  v.habitats.map(([g, m, u, w, nom]) => {
    const [genre, i, j] = [GENRES_D_HABITAT[g]!, v.cadre.i0 + u, v.cadre.j0 + w];
    return { id: `${genre}:${i}:${j}`, nom, genre, metier: METIERS_DE_CAMPAGNE[m]!, i, j };
  });

/** Ce que le personnage connaît du pays ; `null` : qui mène la partie voit tout. */
export interface Connaissance {
  /** Les trajets faits et les points de marche, en km. */
  traces: readonly (readonly PointKm[])[];
  /** Les identifiants des villes, habitats et lieux découverts. */
  decouverts: ReadonlySet<string>;
}

export interface CaseDeVue {
  sol: number;
  eau: number;
  gue: boolean;
  voie: number;
  ouvrage: number;
  /** L'altitude, de 0 (la mer) à 15 (4 500 m et plus). */
  hauteur: number;
}
const METRES_PAR_CRAN_AU_CARRE = 20;

const octets = (c: Contree, k: number): [number, number] => [
  c.sol[k]! | (c.eau[k]! << 4) | (c.gue[k]! << 7),
  c.voie[k]! | (c.ouvrage[k]! << 2) | (Math.min(15, Math.round(Math.sqrt(c.altitude[k]! / METRES_PAR_CRAN_AU_CARRE))) << 4),
];

/** Les cases de `cases`, à décoder une fois à la réception ; `null` : une case inconnue. */
export function lireLesCases(cases: string): (CaseDeVue | null)[] {
  const brut = atob(cases);
  return Array.from({ length: brut.length / 2 }, (_, k) => {
    const [a, b] = [brut.charCodeAt(2 * k), brut.charCodeAt(2 * k + 1)];
    return (a & 15) === SOL.hors ? null : { sol: a & 15, eau: (a >> 4) & 7, gue: a >> 7 === 1, voie: b & 3, ouvrage: (b >> 2) & 3, hauteur: b >> 4 };
  });
}

/** Les cases à moins de `KM_CONNUS` d'un trajet. */
function casesConnues(cadre: Cadre, traces: Connaissance["traces"]): Uint8Array {
  const connu = new Uint8Array(cadre.l * cadre.h);
  const autour = (p: PointKm) => {
    const [ci, cj] = [Math.floor(p.x) - cadre.i0, Math.floor(p.y) - cadre.j0];
    for (let v = Math.max(0, cj - KM_CONNUS); v <= Math.min(cadre.h - 1, cj + KM_CONNUS); v++) for (let u = Math.max(0, ci - KM_CONNUS); u <= Math.min(cadre.l - 1, ci + KM_CONNUS); u++) {
      if (Math.hypot(u - ci, v - cj) <= KM_CONNUS) connu[v * cadre.l + u] = 1;
    }
  };
  for (const trace of traces) trace.forEach((q, k) => {
    const p = trace[k - 1] ?? q;
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y)));
    for (let s = 1; s <= n; s++) autour({ x: p.x + ((q.x - p.x) * s) / n, y: p.y + ((q.y - p.y) * s) / n });
  });
  return connu;
}

export function vueDeContreeConnue(p: {
  contree: Contree;
  villes: readonly { id: string; name: string; x: number; y: number }[];
  /** Le nom d'un village ou d'un hameau : tiré seulement pour ceux qui partent. */
  nommer: (h: Habitat) => string;
  connu: Connaissance | null;
}): VueDeContree {
  const { contree: c, connu } = p;
  const { cadre } = c;
  const vues = connu && casesConnues(cadre, connu.traces);
  const enVue = (o: { i: number; j: number }) => vues === null || vues[(o.j - cadre.j0) * cadre.l + (o.i - cadre.i0)] === 1;
  const sue = (id: string) => connu === null || connu.decouverts.has(id);
  let brut = "";
  for (let k = 0; k < cadre.l * cadre.h; k++) {
    const [a, b] = vues === null || vues[k] === 1 ? octets(c, k) : [0, 0];
    brut += String.fromCharCode(a, b);
  }
  return {
    cadre,
    cases: btoa(brut),
    villes: p.villes.flatMap((v) => {
      const o = { i: Math.floor(v.x), j: Math.floor(v.y) };
      const dedans = o.i >= cadre.i0 && o.j >= cadre.j0 && o.i < cadre.i0 + cadre.l && o.j < cadre.j0 + cadre.h;
      return dedans && (sue(v.id) || enVue(o)) ? [{ id: v.id, nom: v.name, ...o }] : [];
    }),
    habitats: c.habitats.filter((h) => sue(h.id) || enVue(h)).map((h) => [GENRES_D_HABITAT.indexOf(h.genre), METIERS_DE_CAMPAGNE.indexOf(h.metier), h.i - cadre.i0, h.j - cadre.j0, p.nommer(h)]),
    // Un relais se voit de la route. Un camp, une ruine, une source ne se montrent qu'à qui les a découverts.
    lieux: c.lieux.filter((l) => sue(l.id) || (l.genre === "relais" && enVue(l))).map((l) => ({ id: l.id, nom: l.nom, genre: l.genre, i: l.i, j: l.j })),
  };
}
