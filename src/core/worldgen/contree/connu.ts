import type { Voyage } from "../../voyage/etat";
import { lireLHabitat, pasDuVoyage } from "./campagne";
import type { MondeDeLaContree } from "./monde";
import { pointsDesPas, type PasDansLaContree } from "./pas";
import type { PointKm } from "./trace";

/**
 * V5-12 (§12.3) — d'où vient ce que le personnage connaît d'une contrée : où il
 * se tient, et les trajets qu'il a faits. Rien n'est stocké de plus : les routes
 * parcourues ont leur page, la scène garde les pas hors des routes, et le voyage
 * en cours dit jusqu'où il en est. Module PUR.
 */

const longueur = (l: readonly PointKm[]) => l.slice(1).reduce((n, q, k) => n + Math.hypot(q.x - l[k]!.x, q.y - l[k]!.y), 0);

/** Le début d'une ligne, jusqu'à cette part de sa longueur ; son dernier point est l'endroit où l'on est. */
export function debutDeLaLigne(ligne: readonly PointKm[], part: number): PointKm[] {
  let reste = Math.max(0, Math.min(1, part)) * longueur(ligne);
  const out = ligne.slice(0, 1);
  for (let k = 1; k < ligne.length; k++) {
    const [p, q] = [ligne[k - 1]!, ligne[k]!];
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d >= reste) {
      if (reste > 0) out.push({ x: p.x + ((q.x - p.x) * reste) / d, y: p.y + ((q.y - p.y) * reste) / d });
      break;
    }
    out.push(q);
    reste -= d;
  }
  return out;
}

const milieu = (c: { i: number; j: number }): PointKm => ({ x: c.i + 0.5, y: c.j + 0.5 });

/** Le trajet en cours, du départ jusqu'à l'endroit où l'on est : jamais la route qui reste à faire. */
export function trajetEnCours(monde: MondeDeLaContree, v: Voyage): PointKm[][] {
  const routes = v.troncons.slice(0, v.index + 1).flatMap((t, k) => {
    if (t.kind === "sea") return [];
    const ligne = monde.traceDuLien(t.from, t.to);
    return ligne ? [debutDeLaLigne(ligne, k < v.index ? 1 : v.kmFaits / t.km)] : [];
  });
  const pas = pasDuVoyage(v, false);
  return [...routes, ...(pas ? [pas.cases.map(milieu)] : [])];
}

/** Où se tient le personnage : en route, là où il en est ; sinon à sa ville ou à son hameau. `null` : la carte ne le dit pas. */
export function ouEstLePersonnage(monde: MondeDeLaContree, p: { voyage?: Voyage | undefined; lieu: string | null }): PointKm | null {
  if (p.voyage) {
    const t = p.voyage.troncons[p.voyage.index]!;
    const surUneRoute = t.kind !== "sea" && monde.traceDuLien(t.from, t.to) !== null;
    const trajets = trajetEnCours(monde, p.voyage);
    // Les routes d'abord, les pas de campagne en dernier : le tronçon en cours dit lequel regarder.
    const bout = (surUneRoute ? trajets.filter((_, k) => k < trajets.length - (p.voyage!.campagne ? 1 : 0)) : trajets).at(-1)?.at(-1);
    if (bout) return bout;
  }
  const lieu = p.lieu ?? p.voyage?.originSiteId ?? null;
  if (lieu === null) return null;
  const habitat = lireLHabitat(lieu);
  if (habitat) return milieu(habitat);
  const ville = monde.villes.get(lieu);
  return ville ? { x: ville.x, y: ville.y } : null;
}

/**
 * Tous les trajets faits. `routes` : les clés `a|b|genre` des routes qui ont leur
 * page. Celle où l'on est a la sienne dès le premier pas : elle ne compte que
 * jusqu'à l'endroit atteint.
 */
export function trajetsConnus(monde: MondeDeLaContree, p: { routes: readonly string[]; pas: PasDansLaContree | undefined; voyage?: Voyage | undefined; ici: PointKm | null }): (readonly PointKm[])[] {
  const t = p.voyage?.troncons[p.voyage.index];
  const enChemin = (a: string, b: string) => t !== undefined && ((t.from === a && t.to === b) || (t.from === b && t.to === a));
  const routes = p.routes.flatMap((cle) => {
    const [a, b, genre] = cle.split("|") as [string, string, string];
    if (genre === "sea" || enChemin(a, b)) return [];
    const ligne = monde.traceDuLien(a, b);
    return ligne ? [ligne] : [];
  });
  return [...routes, ...pointsDesPas(p.pas).map((c) => [milieu(c)]), ...(p.voyage ? trajetEnCours(monde, p.voyage) : []), ...(p.ici ? [[p.ici]] : [])];
}
