import { rangDe, rectDe, type Cadre } from "./cadre";
import type { TirageDeCellule } from "./cellule";
import { EAU } from "./eau";
import type { MondeDeLaContree } from "./monde";
import { SOL } from "./sol";
import type { PointKm } from "./trace";
import { OUVRAGE, VOIE } from "./voies";

/**
 * V5-11 — une fenêtre sur la contrée (§12.2) : un carré de cases qu'on
 * déplace, assemblé des cellules qu'il touche. Elle ne tire rien.
 */
export const COTE_DE_LA_FENETRE = 48;

export const fenetreAutour = (p: PointKm, cote: number = COTE_DE_LA_FENETRE): Cadre => ({ i0: Math.floor(p.x - cote / 2), j0: Math.floor(p.y - cote / 2), l: cote, h: cote });

/** Les cellules dont une case au moins est dans la fenêtre, dans l'ordre de leur numéro. */
export function cellulesDeLaFenetre(monde: MondeDeLaContree, f: Cadre): number[] {
  const candidates = monde.autour(rectDe(f), 2 * monde.espacement);
  const vues = new Set<number>();
  for (let j = f.j0; j < f.j0 + f.h; j++) for (let i = f.i0; i < f.i0 + f.l; i++) {
    const [x, y] = [i + 0.5, j + 0.5];
    if (x < 0 || y < 0 || x > monde.largeurKm || y > monde.hauteurKm) continue;
    let [ici, mieux] = [-1, Infinity];
    for (const c of candidates) {
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d < mieux) [mieux, ici] = [d, c.numero];
    }
    if (ici >= 0) vues.add(ici);
  }
  return [...vues].sort((a, b) => a - b);
}

/** Ce qu'une cellule dit d'une case qui est à elle ; `null` : la case est d'une autre. */
export function rangChezElle(t: TirageDeCellule, i: number, j: number): number | null {
  const k = rangDe(t.socle.terrain.cadre, i, j);
  return k >= 0 && t.sol[k] !== SOL.hors ? k : null;
}

const SIGNES: Readonly<Record<number, string>> = { [SOL.hors]: " ", [SOL.eau]: "~", [SOL.champ]: ":", [SOL.pature]: '"', [SOL.verger]: "%", [SOL.bois]: "♣", [SOL.lande]: ".", [SOL.marais]: ",", [SOL.roche]: "^", [SOL.sable]: "·", [SOL.neige]: "*" };
export const LEGENDE = `V ville  o village  - hameau  ! lieu  # route  = sentier  + chemin  H pont  g gué  ≈ mer ou lac  ~ rivière  O oasis  : champ  " pâture  % verger  ♣ bois  . lande  , marais  ^ roche  · sable  * neige`;

/** La fenêtre en caractères, une ligne par rangée de cases (aperçu en ligne de commande). */
export function dessiner(f: Cadre, cellules: readonly TirageDeCellule[], villes: readonly PointKm[]): string[] {
  const dessus = new Map<string, string>();
  for (const c of cellules) {
    for (const h of c.habitats) dessus.set(`${h.i},${h.j}`, h.genre === "village" ? "o" : "-");
    for (const l of c.lieux) dessus.set(`${l.i},${l.j}`, "!");
  }
  for (const v of villes) dessus.set(`${Math.floor(v.x)},${Math.floor(v.y)}`, "V");
  return Array.from({ length: f.h }, (_, v) =>
    Array.from({ length: f.l }, (_, u) => {
      const [i, j] = [f.i0 + u, f.j0 + v];
      for (const c of cellules) {
        const k = rangChezElle(c, i, j);
        if (k === null) continue;
        const pose = dessus.get(`${i},${j}`);
        if (pose) return pose;
        const { eaux, voies } = c.socle;
        if (voies.ouvrage[k] === OUVRAGE.pont) return "H";
        if (voies.ouvrage[k] === OUVRAGE.gue) return "g";
        if (c.voie[k] !== VOIE.aucune) return c.voie[k] === VOIE.route ? "#" : c.voie[k] === VOIE.sentier ? "=" : "+";
        if (eaux.eau[k] === EAU.oasis) return "O";
        if (eaux.eau[k] === EAU.mer || eaux.eau[k] === EAU.lac) return "≈";
        return SIGNES[c.sol[k]!]!;
      }
      return " ";
    }).join("")
  );
}

