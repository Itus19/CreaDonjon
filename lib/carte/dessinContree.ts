import { rangDe, type Cadre } from "@/src/core/worldgen/contree/cadre";
import { EAU, OUVRAGE, SOL, VOIE } from "@/src/core/worldgen/contree/codes";
import { lireLesCases, type VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";
import { COULEURS_CARTE } from "@/lib/carte/dessinCarte";

/**
 * V5-12 (ADR 0133, specs/generation-du-monde.md §12.7) — le dessin de la
 * contrée : une couleur par genre de sol, l'eau et les voies par-dessus, les
 * lieux en dernier (le composant les pose). Une unité vaut une case, d'un
 * kilomètre ; l'origine est le coin du cadre.
 *
 * Les couleurs sont celles d'une carte peinte, accordées à la carte du monde :
 * elles ne suivent pas les modes de l'interface (docs/CHARTE-UI.md §2).
 */
const COULEUR_DU_SOL: Readonly<Record<number, string>> = {
  [SOL.eau]: COULEURS_CARTE.lac,
  [SOL.champ]: "#e2cf86",
  [SOL.pature]: "#b9d28a",
  [SOL.verger]: "#a3bf5f",
  [SOL.bois]: "#5e9a52",
  [SOL.lande]: "#cbd0a0",
  [SOL.marais]: "#7fa88c",
  [SOL.roche]: "#a79c8e",
  [SOL.sable]: "#f0dda2",
  [SOL.neige]: "#eef4f6",
};
/** Un genre sans couleur (un serveur plus récent que la page) se montre par un caractère, jamais par un trou. */
export const CARACTERE_DE_REPLI = "?";

export interface TraitDeContree {
  genre: "riviere" | "chemin" | "sentier" | "route";
  d: string;
}
export interface DessinDeContree {
  sols: { couleur: string; d: string }[];
  eaux: string;
  mer: string;
  traits: TraitDeContree[];
  ponts: { x: number; y: number }[];
  gues: { x: number; y: number }[];
  replis: { x: number; y: number }[];
  /** Aucune case connue : le cadre est vide. */
  vide: boolean;
}

/** Les cases qui répondent, par bandes horizontales : un seul tracé par couleur. */
function bandes(c: Cadre, dedans: (k: number) => boolean): string {
  let d = "";
  for (let v = 0; v < c.h; v++) for (let u = 0; u < c.l; u++) {
    if (!dedans(v * c.l + u)) continue;
    let fin = u + 1;
    while (fin < c.l && dedans(v * c.l + fin)) fin++;
    d += `M${u} ${v}h${fin - u}v1h${u - fin}z`;
    u = fin;
  }
  return d;
}

/** Les cases d'un même tracé reliées de centre à centre ; une case sans voisine se marque d'un point. */
function liens(c: Cadre, dedans: (k: number) => boolean, avec: (k: number) => boolean = dedans): string {
  let d = "";
  for (let v = 0; v < c.h; v++) for (let u = 0; u < c.l; u++) {
    const k = v * c.l + u;
    if (!dedans(k)) continue;
    const lie = (du: number, dv: number) => {
      const n = rangDe(c, c.i0 + u + du, c.j0 + v + dv);
      return n >= 0 && avec(n);
    };
    let seule = true;
    for (const [du, dv] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      // Une diagonale ne se trace que si aucun des deux côtés ne relie déjà les cases.
      if (!lie(du, dv) || (du !== 0 && dv !== 0 && (lie(du, 0) || lie(0, dv)))) continue;
      seule = false;
      // Chaque paire une fois, sauf vers une case d'un autre genre, qui ne la tracera pas.
      if (dv > 0 || (dv === 0 && du > 0) || !dedans(rangDe(c, c.i0 + u + du, c.j0 + v + dv))) d += `M${u + 0.5} ${v + 0.5}l${du} ${dv}`;
    }
    if (seule) d += `M${u + 0.5} ${v + 0.5}h0`;
  }
  return d;
}

export interface Etiquette {
  cle: string;
  texte: string;
  /** Le milieu de la ligne d'écriture. */
  x: number;
  y: number;
  taille: number;
}
/** Une lettre fait en moyenne un peu plus de la moitié de sa hauteur. */
const LARGEUR_D_UNE_LETTRE = 0.56;

/** Les noms qui tiennent sans se chevaucher, dans l'ordre d'importance reçu ; les autres se lisent en approchant la chose. */
export function etiquettesLisibles(voulues: readonly Etiquette[]): Set<string> {
  const posees: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const out = new Set<string>();
  for (const e of voulues) {
    const demi = (e.texte.length * LARGEUR_D_UNE_LETTRE * e.taille) / 2;
    const b = { x0: e.x - demi, x1: e.x + demi, y0: e.y - e.taille, y1: e.y + 0.2 };
    if (posees.some((p) => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0)) continue;
    posees.push(b);
    out.add(e.cle);
  }
  return out;
}

export function dessinDeLaContree(view: Pick<VueDeContree, "cadre" | "cases">): DessinDeContree {
  const { cadre: c } = view;
  const cases = lireLesCases(view.cases);
  const est = (f: (x: NonNullable<(typeof cases)[number]>) => boolean) => (k: number) => {
    const x = cases[k];
    return x !== null && x !== undefined && f(x);
  };
  const ou = (f: (k: number) => boolean) => cases.flatMap((_, k) => (f(k) ? [{ x: (k % c.l) + 0.5, y: Math.floor(k / c.l) + 0.5 }] : []));
  // Une rivière qui traverse un lac ou un estuaire s'y fond : on ne la redessine pas dedans.
  const nappe = est((x) => x.eau === EAU.lac || x.eau === EAU.mer);
  const riviere = (k: number) => {
    if (cases[k]?.eau !== EAU.riviere) return false;
    const [u, v] = [k % c.l, Math.floor(k / c.l)];
    let autour = 0;
    for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) {
      const n = rangDe(c, c.i0 + u + du, c.j0 + v + dv);
      if (n >= 0 && nappe(n)) autour++;
    }
    return autour < 4;
  };
  const voie = (g: number) => est((x) => x.voie === g);
  const uneVoie = est((x) => x.voie !== VOIE.aucune);
  return {
    vide: cases.every((x) => x === null),
    sols: Object.entries(COULEUR_DU_SOL).flatMap(([sol, couleur]) => {
      // Sous une rivière, sa rive : le trait dit l'eau, qui ne fait pas un kilomètre de large.
      const d = bandes(c, (k) => (riviere(k) ? Number(sol) === SOL.pature : cases[k]?.sol === Number(sol)));
      return d ? [{ couleur, d }] : [];
    }),
    mer: bandes(c, est((x) => x.eau === EAU.mer)),
    eaux: bandes(c, est((x) => x.eau === EAU.lac || x.eau === EAU.oasis)),
    traits: (
      [
        ["riviere", liens(c, riviere, est((x) => x.eau !== EAU.aucune))],
        ["chemin", liens(c, voie(VOIE.chemin), uneVoie)],
        ["sentier", liens(c, voie(VOIE.sentier), uneVoie)],
        ["route", liens(c, voie(VOIE.route))],
      ] as const
    ).flatMap(([genre, d]) => (d ? [{ genre, d }] : [])),
    ponts: ou(est((x) => x.ouvrage === OUVRAGE.pont)),
    gues: ou(est((x) => x.ouvrage === OUVRAGE.gue)),
    replis: ou(est((x) => COULEUR_DU_SOL[x.sol] === undefined)),
  };
}
