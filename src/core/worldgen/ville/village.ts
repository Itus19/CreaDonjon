import { SeededRng } from "../../dice/rng";
import { deriveSeed } from "../seed";
import type { PlanPoint, TownPlan, TownPlanInput, TownWard } from "./planDeVille";
import { distanceALaLigne, LARGEUR_DU_QUAI, toucheLaLigne, tracerLeFleuve } from "./riviere";
import { ecartDeDirection, vecteurDe, type SiteDeVille } from "./site";

/**
 * V5-13 (specs/generation-du-monde.md §12.8) — le plan d'un village ou d'un
 * hameau : une rue, ou un carrefour, bordé de maisons, chacune avec sa
 * parcelle derrière, puis des champs en lanières. Ni quartiers, ni mur. Un
 * générateur à part, plus simple que celui de la ville, écrit d'après la
 * méthode et sans rien reprendre d'un autre outil. Pur.
 */

/** En dessous, et sans mur ni citadelle, un lieu est un village. */
export const AMES_D_UN_VILLAGE = 500;
const AMES_PAR_MAISON = 5;

const arrondi = (v: number) => Math.round(v * 10) / 10;
const pt = (x: number, y: number): PlanPoint => ({ x: arrondi(x), y: arrondi(y) });

interface Bout {
  readonly rue: readonly PlanPoint[];
}

/** Les directions du village : celles de ses voies, trois au plus ; sinon une rue qui traverse, au hasard de la graine. */
function directionsDe(site: SiteDeVille, rng: SeededRng): number[] {
  const alEau = (d: number) => site.sea !== undefined && ecartDeDirection(d, site.sea) < 60;
  const voies = site.roads.filter((d) => !alEau(d)).slice(0, 3);
  if (voies.length === 0) {
    const le = site.sea !== undefined ? (site.sea + 90) % 360 : site.river ? (site.river.from + 90) % 360 : rng.nextInt(360);
    return [le, (le + 180) % 360];
  }
  // Une seule voie : la rue se prolonge vers les champs, avec un léger coude.
  if (voies.length === 1) {
    const suite = (voies[0]! + 165 + rng.nextInt(31)) % 360;
    return alEau(suite) ? [voies[0]!, (site.sea! + 90) % 360] : [voies[0]!, suite];
  }
  return voies;
}

/** Une rue du cœur vers le dehors, qui ondule un peu. */
function tracerLaRue(direction: number, depart: number, longueur: number, rng: SeededRng): PlanPoint[] {
  const v = vecteurDe(direction);
  const [nx, ny] = [-v.y, v.x];
  const n = Math.max(1, Math.round(longueur / 40));
  let ecart = 0;
  return Array.from({ length: n + 1 }, (_, k) => {
    if (k > 0) ecart += (rng.nextInt(1000) / 1000 - 0.5) * 10;
    const d = depart + (longueur * k) / n;
    return pt(v.x * d + nx * ecart, v.y * d + ny * ecart);
  });
}

function rectangle(c: { x: number; y: number }, u: { x: number; y: number }, long: number, large: number): PlanPoint[] {
  const n = { x: -u.y, y: u.x };
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => pt(c.x + (u.x * a * long + n.x * b * large) / 2, c.y + (u.y * a * long + n.y * b * large) / 2));
}

const centre = (f: readonly PlanPoint[]) => ({ x: f.reduce((s, p) => s + p.x, 0) / f.length, y: f.reduce((s, p) => s + p.y, 0) / f.length });

const dedans = (p: PlanPoint, f: readonly PlanPoint[]) => f.every((a, k) => {
  const b = f[(k + 1) % f.length]!;
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0;
});
/** Les rectangles, dans l'ordre, moins ceux qui en couvrent un déjà gardé. */
function sansSeCouvrir(champs: readonly PlanPoint[][]): PlanPoint[][] {
  const gardes: PlanPoint[][] = [];
  const points = (f: readonly PlanPoint[]) => [...f, centre(f), ...f.map((a, k) => ({ x: (a.x + f[(k + 1) % 4]!.x) / 2, y: (a.y + f[(k + 1) % 4]!.y) / 2 }))];
  for (const c of champs) if (!gardes.some((g) => points(c).some((p) => dedans(p, g)) || points(g).some((p) => dedans(p, c)))) gardes.push(c);
  return gardes;
}

export function planDuVillage(input: TownPlanInput & { site: SiteDeVille }): TownPlan {
  const { site } = input;
  const seed = deriveSeed(input.seed, "village");
  const rng = new SeededRng(seed);
  const f = input.townFeatures ?? {};
  const maisons = Math.max(3, Math.round(input.population / AMES_PAR_MAISON));
  const directions = directionsDe(site, rng);
  const place = f.plaza === true || (directions.length >= 3 && maisons >= 30);
  const coeur = place ? 14 : 0;
  // Une maison tous les 18 m environ, des deux côtés de chaque rue ; de quoi loger tout le monde, et le bout de la route.
  const pas = 18;
  const longueur = Math.max(45, ((maisons + 4) * pas) / (2 * directions.length));
  const rues: Bout[] = directions.map((d) => ({ rue: tracerLaRue(d, coeur, longueur + 30, rng) }));
  const plaza = place ? Array.from({ length: 8 }, (_, k) => pt(Math.sin((k * Math.PI) / 4) * coeur, -Math.cos((k * Math.PI) / 4) * coeur)) : null;
  const rayonVoulu = coeur + longueur + 30;

  const streets = rues.map((r) => r.rue);
  const fleuve = site.river ? tracerLeFleuve({ seed: input.seed, river: site.river, rayon: rayonVoulu, streets, interdits: plaza ? [plaza] : [] }) : null;
  // La grève : l'eau commence derrière les jardins.
  const rive = site.sea === undefined ? null : { v: vecteurDe(site.sea), d: Math.min(60, rayonVoulu * 0.6) };
  const dansLeau = (q: PlanPoint) => rive !== null && q.x * rive.v.x + q.y * rive.v.y > rive.d - 3;

  const batis: PlanPoint[][] = [];
  const places: { x: number; y: number }[] = [];
  const libre = (forme: PlanPoint[], c: { x: number; y: number }) =>
    !forme.some(dansLeau) &&
    !(fleuve && toucheLaLigne(forme, fleuve.axe, fleuve.largeur / 2 + LARGEUR_DU_QUAI)) &&
    streets.every((r) => distanceALaLigne(c, r) > 6.5 && forme.every((q) => distanceALaLigne(q, r) > 3)) &&
    (plaza === null || Math.hypot(c.x, c.y) > coeur + 5) &&
    places.every((q) => Math.hypot(q.x - c.x, q.y - c.y) > 13);
  const poser = (d: number, r: readonly PlanPoint[], cote: 1 | -1, long: number, large: number, recul: number): boolean => {
    let reste = d;
    for (let i = 1; i < r.length; i++) {
      const [a, b] = [r[i - 1]!, r[i]!];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (reste > l) {
        reste -= l;
        continue;
      }
      const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
      const ecart = cote * (3.5 + recul + large / 2);
      const c = { x: a.x + u.x * reste - u.y * ecart, y: a.y + u.y * reste + u.x * ecart };
      const forme = rectangle(c, u, long, large);
      if (!libre(forme, c)) return false;
      batis.push(forme);
      places.push(c);
      return true;
    }
    return false;
  };

  // La chapelle d'abord, près du cœur : le plus grand bâtiment du village.
  if (f.temple === true || (f.temple === undefined && maisons >= 30)) {
    for (let essai = 0; essai < 20; essai++) if (poser(12 + essai * 6, streets[essai % streets.length]!, essai % 4 < 2 ? 1 : -1, 18, 9, 5)) break;
  }
  // Puis les maisons, du cœur vers les champs, un côté après l'autre ; un trou ici ou là.
  for (let rang = 0; batis.length < maisons && rang < maisons * 4; rang++) {
    for (const r of streets) {
      for (const cote of [1, -1] as const) {
        if (batis.length >= maisons) break;
        const d = 9 + rang * pas + (rng.nextInt(1000) / 1000 - 0.5) * 7;
        const [long, large, recul] = [8 + rng.nextInt(8), 5 + rng.nextInt(4), 1 + rng.nextInt(5)];
        if (rng.nextInt(100) >= 12) poser(d, r, cote, long, large, recul);
      }
    }
    if (9 + rang * pas > longueur + 30) break;
  }
  // Ce qui n'a pas trouvé place au bord de la rue se bâtit derrière, au bout d'un jardin.
  for (let essai = 0; batis.length < maisons && essai < maisons * 12; essai++) {
    const r = streets[rng.nextInt(streets.length)]!;
    poser(6 + rng.nextInt(Math.max(1, Math.floor(longueur + 20))), r, rng.nextInt(2) === 0 ? 1 : -1, 8 + rng.nextInt(6), 5 + rng.nextInt(3), 18 + rng.nextInt(24));
  }

  const rayon = arrondi(Math.max(40, ...batis.flatMap((b) => b.map((q) => Math.hypot(q.x, q.y)))));
  const bord = Array.from({ length: 12 }, (_, k) => pt(Math.sin((k * Math.PI) / 6) * rayon, -Math.cos((k * Math.PI) / 6) * rayon));
  const ward = (kind: TownWard["kind"], shape: PlanPoint[], withinCity: boolean, buildings: PlanPoint[][]): TownWard => ({ kind, shape, withinCity, withinWalls: false, buildings });
  // Les champs en lanières, derrière les parcelles, de part et d'autre de chaque rue ; deux rues proches ne se les disputent pas.
  const champs = sansSeCouvrir(streets.flatMap((r) => {
    const [a, b] = [r[0]!, r[r.length - 1]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    return ([1, -1] as const).flatMap((cote) =>
      Array.from({ length: Math.floor(l / 30) }, (_, k) => {
        const [le, ecart] = [15 + k * 30, cote * 95];
        const c = { x: a.x + u.x * le - u.y * ecart, y: a.y + u.y * le + u.x * ecart };
        return rectangle(c, u, 26, 90);
      })
    );
  }).filter((c) => !c.some(dansLeau) && !(fleuve && toucheLaLigne(c, fleuve.axe, fleuve.largeur / 2)) && streets.every((r) => distanceALaLigne(centre(c), r) > 48 && !toucheLaLigne(c, r, 0))));

  const large = rayon * 3;
  const greve = rive && [[-1, rive.d], [1, rive.d], [1, rive.d + large], [-1, rive.d + large]].map(([a, d]) => pt(rive.v.x * d! - rive.v.y * a! * large, rive.v.y * d! + rive.v.x * a! * large));
  return {
    seed,
    patchCount: 1,
    wards: [ward("village", bord, true, batis), ...champs.map((c) => ward("farm", c, false, []))],
    wall: null,
    citadel: null,
    plaza,
    streets,
    water: [...(greve ? [greve] : []), ...(fleuve ? [fleuve.lit] : [])],
    radius: rayon,
    bridges: fleuve?.ponts ?? [],
    quays: [],
  };
}
