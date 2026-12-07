import { COORD_SCALE, CELL_WATER } from "@/src/core/schemas/blocks/mapGeometry";
import { smoothPolyline, stateBorders, type MapView, type MapViewSite } from "@/src/core/worldgen/mapView";

/**
 * V3.2-142 (ADR 0133) — le dessin de la carte du monde dans le style
 * d'Azgaar, en canvas 2D, depuis une `MapView` déjà filtrée par le serveur.
 *
 * Deux temps :
 * - `preparerCarte` construit une fois tous les tracés (`Path2D`), en unités
 *   de la carte : un tracé par couleur de terrain, les côtes lissées, les
 *   rivières, les routes, les frontières, les icônes de relief et de forêt ;
 * - `dessinerCarte` les remplit à la caméra du moment. Un déplacement ou un
 *   zoom ne refait que des remplissages : la carte entière d'Anteau tient
 *   dans une image, bien sous la seconde, même sur un téléphone.
 *
 * Les couleurs de biome sont celles d'Azgaar (MIT), dans l'ordre de `BIOMES`.
 * Ce sont des couleurs d'image, comme celles d'une carte peinte : elles ne
 * suivent pas les modes de l'interface et ne sont pas des jetons
 * (docs/CHARTE-UI.md §2 vise les contrôles, pas le contenu dessiné).
 */

const BIOME_COLORS = ["#466eab", "#fbe79f", "#b5b887", "#d2d082", "#c8d68f", "#b6d95d", "#29bc56", "#7dcb35", "#409c43", "#4b6b32", "#96784b", "#d5e7eb", "#0b9131"];
const FOREST_BIOMES = new Set([5, 6, 7, 8, 9]);
const WETLAND = 12;

export const COULEURS_CARTE = {
  inconnu: "#16181d",
  mer: "#4a74aa",
  hauteMer: "#3a5f92",
  lac: "#74aad9",
  cote: "#33343c",
  riviere: "#5b95c4",
  route: "rgba(122,72,40,.92)",
  sentier: "rgba(112,72,46,.75)",
  routeMer: "rgba(235,245,255,.55)",
  frontiere: "rgba(96,40,110,.6)",
  encre: "#2a1c12",
  halo: "rgba(255,250,240,.88)",
  ville: "#fffaf0",
} as const;

export interface Camera {
  /** Le centre de la vue, en unités de la carte. */
  x: number;
  y: number;
  /** Pixels (CSS) par unité de la carte. */
  scale: number;
}

interface Icone {
  genre: "montagne" | "sommet" | "colline" | "arbre" | "marais";
  x: number;
  y: number;
  /** En unités de la carte, au palier 1. */
  taille: number;
}

interface TracesIcones {
  montagnes: Path2D;
  neiges: Path2D;
  collines: Path2D;
  arbres: Path2D;
  marais: Path2D;
}

interface Calque {
  path: Path2D;
  fill?: string;
  stroke?: string;
}

export interface CartePreparee {
  view: MapView;
  terrain: Calque[];
  /** Les terres, découpées par les côtes lissées quand elles sont toutes connues. */
  decoupe: Path2D | null;
  cotes: Path2D;
  rivieres: { path: Path2D; width: number }[];
  routes: Path2D;
  sentiers: Path2D;
  routesMer: Path2D;
  frontieres: Path2D;
  /** V3.2-143 : tout ce qui est connu (l'union des cellules), et son bord avec l'inconnu. */
  connu: Path2D;
  bordConnu: Path2D;
  icones: Icone[];
  /** Les tracés des icônes, un jeu par palier de zoom (puissance de deux), gardés une fois faits. */
  paliers: Map<number, TracesIcones>;
  /** Le cadre de ce qui est connu, en unités de la carte. */
  cadre: { minX: number; minY: number; maxX: number; maxY: number };
  etats: { name: string; x: number; y: number }[];
  /** V3.2-198 — les terres de chaque État, quand la vue demande des teintes (la carte à une date). */
  teintes: { id: string; path: Path2D }[];
}

/**
 * V3.2-198 — la couleur d'un État sur la carte à une date : une teinte tirée
 * de son identifiant, stable d'une année à l'autre, même clarté pour tous.
 * Une couleur d'image, comme celles du terrain ; la légende reprend la même.
 */
export function couleurDEtat(id: string): string {
  let h = 0;
  for (let k = 0; k < id.length; k++) h = (Math.imul(h, 31) + id.charCodeAt(k)) | 0;
  return `hsl(${((h >>> 0) % 360 + 360) % 360} 55% 52%)`;
}

const u = (n: number) => n / COORD_SCALE;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): string {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Un hasard stable, tiré de la position : la même cellule garde ses icônes, quelle que soit la vue. */
function hash(x: number, y: number, k: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** La couleur d'une terre : son biome, bruni en altitude, blanchi sur les sommets. Par bandes, pour peu de tracés. */
function couleurTerre(biome: number, height: number): string {
  const base = hexToRgb(BIOME_COLORS[biome] ?? BIOME_COLORS[4]);
  if (height >= 80) return mix(base, [236, 236, 238], 0.7);
  if (height >= 67) return mix(base, [176, 160, 134], 0.6);
  if (height >= 52) return mix(base, [178, 162, 124], 0.28);
  return mix(base, base, 0);
}

function polyligne(path: Path2D, points: readonly number[], closed: boolean): void {
  if (points.length < 4) return;
  path.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
  if (closed) path.closePath();
}

export function preparerCarte(view: MapView): CartePreparee {
  const vx = (v: number) => u(view.vertices[2 * v]);
  const vy = (v: number) => u(view.vertices[2 * v + 1]);
  const cx = (c: number) => u(view.cells.center[2 * c]);
  const cy = (c: number) => u(view.cells.center[2 * c + 1]);

  // Le terrain : un tracé par couleur.
  const parCouleur = new Map<string, Path2D>();
  const cadre = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  view.cells.vertices.forEach((loop, c) => {
    const water = view.cells.water[c];
    const couleur = water === CELL_WATER.lake ? COULEURS_CARTE.lac : water === CELL_WATER.sea ? COULEURS_CARTE.mer : couleurTerre(view.cells.biome[c], view.cells.height[c]);
    let path = parCouleur.get(couleur);
    if (!path) parCouleur.set(couleur, (path = new Path2D()));
    path.moveTo(vx(loop[0]), vy(loop[0]));
    for (let k = 1; k < loop.length; k++) path.lineTo(vx(loop[k]), vy(loop[k]));
    path.closePath();
    for (const v of loop) {
      cadre.minX = Math.min(cadre.minX, vx(v));
      cadre.maxX = Math.max(cadre.maxX, vx(v));
      cadre.minY = Math.min(cadre.minY, vy(v));
      cadre.maxY = Math.max(cadre.maxY, vy(v));
    }
  });
  if (!Number.isFinite(cadre.minX)) Object.assign(cadre, { minX: 0, minY: 0, maxX: view.width, maxY: view.height });
  // Le connu et son bord : une arête qui n'appartient qu'à une cellule gardée touche l'inconnu (ou le bord de la carte).
  const connu = new Path2D();
  const aretes = new Map<string, [number, number, number]>();
  for (const loop of view.cells.vertices) {
    connu.moveTo(vx(loop[0]), vy(loop[0]));
    for (let k = 1; k < loop.length; k++) connu.lineTo(vx(loop[k]), vy(loop[k]));
    connu.closePath();
    loop.forEach((a, k) => {
      const b = loop[(k + 1) % loop.length];
      const cle = a < b ? `${a}|${b}` : `${b}|${a}`;
      const deja = aretes.get(cle);
      aretes.set(cle, [a, b, (deja?.[2] ?? 0) + 1]);
    });
  }
  const bordConnu = new Path2D();
  for (const [a, b, n] of aretes.values()) {
    if (n !== 1) continue;
    bordConnu.moveTo(vx(a), vy(a));
    bordConnu.lineTo(vx(b), vy(b));
  }

  // Le contour du même ton que le remplissage efface les fines lignes entre cellules.
  const terrain: Calque[] = [...parCouleur].map(([couleur, path]) => ({ path, fill: couleur, stroke: couleur }));

  // Les côtes, lissées deux fois.
  const cotes = new Path2D();
  const toutesFermees = view.coasts.length > 0 && view.coasts.every((c) => c.closed);
  const decoupe = toutesFermees ? new Path2D() : null;
  for (const coast of view.coasts) {
    const pts = smoothPolyline(coast.vertices.flatMap((v) => [vx(v), vy(v)]), coast.closed, 2);
    polyligne(cotes, pts, coast.closed);
    if (decoupe && coast.kind === "land") polyligne(decoupe, pts, true);
  }

  const rivieres = view.rivers.map((r) => {
    const path = new Path2D();
    polyligne(path, smoothPolyline(r.cells.flatMap((c) => [cx(c), cy(c)]), false, 2), false);
    return { path, width: r.width };
  });

  const routes = new Path2D();
  const sentiers = new Path2D();
  const routesMer = new Path2D();
  for (const r of view.routes) {
    const pts = r.points.map(u);
    polyligne(r.kind === "road" ? routes : r.kind === "trail" ? sentiers : routesMer, pts, false);
  }

  const frontieres = new Path2D();
  for (const [x1, y1, x2, y2] of stateBorders(view)) {
    frontieres.moveTo(u(x1), u(y1));
    frontieres.lineTo(u(x2), u(y2));
  }

  // Les icônes : leur place et leur genre ici, leur tracé à chaque palier de zoom (`iconesPour`).
  const icones: Icone[] = [];
  view.cells.height.forEach((h, c) => {
    if (view.cells.water[c] !== CELL_WATER.land) return;
    const [ix, iy] = [view.cells.center[2 * c], view.cells.center[2 * c + 1]];
    const x = cx(c);
    const y = cy(c);
    const b = view.cells.biome[c];
    if (h >= 64) icones.push({ genre: h >= 80 ? "sommet" : "montagne", x: x + (hash(ix, iy, 0) - 0.5) * 2, y, taille: h >= 75 ? 4.5 : 3.4 });
    else if (h >= 51 && hash(ix, iy, 1) < 0.7) icones.push({ genre: "colline", x, y, taille: 2.4 });
    else if (FOREST_BIOMES.has(b)) {
      for (let k = 0; k < 3; k++) icones.push({ genre: "arbre", x: x + (hash(ix, iy, k + 2) - 0.5) * 7, y: y + (hash(ix, iy, k + 5) - 0.5) * 7, taille: 1.2 });
    } else if (b === WETLAND && hash(ix, iy, 9) < 0.6) icones.push({ genre: "marais", x, y, taille: 2 });
  });

  // Le nom d'un État connu, au milieu de ses cellules visibles.
  const sommes = new Map<string, { x: number; y: number; n: number }>();
  view.cells.state.forEach((s, c) => {
    if (s === null) return;
    const acc = sommes.get(s) ?? { x: 0, y: 0, n: 0 };
    acc.x += cx(c);
    acc.y += cy(c);
    acc.n += 1;
    sommes.set(s, acc);
  });
  const etats = view.states.flatMap((s) => {
    const acc = sommes.get(s.id);
    return acc && acc.n >= 8 ? [{ name: s.name, x: acc.x / acc.n, y: acc.y / acc.n }] : [];
  });

  const teintes: CartePreparee["teintes"] = [];
  if (view.teintes) {
    const parEtat = new Map<string, Path2D>();
    view.cells.state.forEach((s, c) => {
      if (s === null) return;
      const loop = view.cells.vertices[c];
      if (!loop || loop.length < 3) return;
      let path = parEtat.get(s);
      if (!path) parEtat.set(s, (path = new Path2D()));
      path.moveTo(vx(loop[0]!), vy(loop[0]!));
      for (let k = 1; k < loop.length; k++) path.lineTo(vx(loop[k]!), vy(loop[k]!));
      path.closePath();
    });
    for (const [id, path] of parEtat) teintes.push({ id, path });
  }

  return { view, terrain, decoupe, cotes, rivieres, routes, sentiers, routesMer, frontieres, connu, bordConnu, icones, paliers: new Map(), cadre, etats, teintes };
}

/**
 * Les icônes au palier de zoom de `scale`. Au-delà du palier 2, elles
 * rapetissent en unités de la carte pour ne grossir à l'écran que doucement :
 * de près, un arbre reste un arbre, pas une tache. Chaque palier se trace une
 * fois, puis se garde.
 */
function iconesPour(carte: CartePreparee, scale: number): TracesIcones {
  const palier = 2 ** Math.round(Math.log2(Math.max(1, scale)));
  const deja = carte.paliers.get(palier);
  if (deja) return deja;
  const f = palier <= 2 ? 1 : (2 / palier) ** 0.75;
  const t: TracesIcones = { montagnes: new Path2D(), neiges: new Path2D(), collines: new Path2D(), arbres: new Path2D(), marais: new Path2D() };
  for (const i of carte.icones) {
    const s = i.taille * f;
    const { x, y } = i;
    if (i.genre === "montagne" || i.genre === "sommet") {
      t.montagnes.moveTo(x - s, y + s * 0.5);
      t.montagnes.lineTo(x, y - s * 0.75);
      t.montagnes.lineTo(x + s, y + s * 0.5);
      t.montagnes.closePath();
      if (i.genre === "sommet") {
        t.neiges.moveTo(x - s * 0.34, y - s * 0.24);
        t.neiges.lineTo(x, y - s * 0.75);
        t.neiges.lineTo(x + s * 0.34, y - s * 0.24);
        t.neiges.closePath();
      }
    } else if (i.genre === "colline") {
      t.collines.moveTo(x - s, y + s * 0.4);
      t.collines.quadraticCurveTo(x, y - s * 0.9, x + s, y + s * 0.4);
    } else if (i.genre === "arbre") {
      t.arbres.moveTo(x + s, y);
      t.arbres.arc(x, y, s, 0, Math.PI * 2);
    } else {
      for (let k = -1; k <= 1; k++) {
        t.marais.moveTo(x - s, y + k * s * 0.65);
        t.marais.lineTo(x + s, y + k * s * 0.65);
      }
    }
  }
  carte.paliers.set(palier, t);
  return t;
}

/** La caméra qui montre tout ce qui est connu, avec une marge. */
export function cameraAjustee(carte: CartePreparee, largeur: number, hauteur: number): Camera {
  const { minX, minY, maxX, maxY } = carte.cadre;
  const w = Math.max(20, maxX - minX);
  const h = Math.max(20, maxY - minY);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, scale: Math.min(largeur / w, hauteur / h) * 0.92 };
}

const RAYON_VILLE: Record<MapViewSite["zone"], number> = { capitale: 5, ville: 3.6, bourg: 2.4 };

/**
 * Dessine la carte à la caméra donnée, sur un canvas de `largeur` × `hauteur`
 * pixels CSS. `sousLesNoms` (V3.2-143) pose les calques entre le pays et les
 * noms : la nuit assombrit le pays, jamais les noms des villes.
 */
export function dessinerCarte(
  ctx: CanvasRenderingContext2D,
  carte: CartePreparee,
  camera: Camera,
  largeur: number,
  hauteur: number,
  dpr: number,
  sousLesNoms?: () => void
): void {
  const { scale } = camera;
  const ox = camera.x - largeur / 2 / scale;
  const oy = camera.y - hauteur / 2 / scale;
  const px = 1 / scale;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = carte.view.whole ? COULEURS_CARTE.hauteMer : COULEURS_CARTE.inconnu;
  ctx.fillRect(0, 0, largeur, hauteur);

  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -ox * scale * dpr, -oy * scale * dpr);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // L'eau d'abord, puis les terres, découpées par les côtes lissées quand on les connaît toutes.
  ctx.lineWidth = 0.6;
  const estEau = (c: Calque) => c.fill === COULEURS_CARTE.mer || c.fill === COULEURS_CARTE.lac;
  for (const c of carte.terrain.filter(estEau)) {
    ctx.fillStyle = c.fill ?? "";
    ctx.strokeStyle = c.stroke ?? "";
    ctx.fill(c.path);
    ctx.stroke(c.path);
  }
  ctx.save();
  if (carte.decoupe) ctx.clip(carte.decoupe, "evenodd");
  for (const c of carte.terrain.filter((t) => !estEau(t))) {
    ctx.fillStyle = c.fill ?? "";
    ctx.strokeStyle = c.stroke ?? "";
    ctx.fill(c.path);
    ctx.stroke(c.path);
  }
  ctx.restore();
  // Les lacs reviennent par-dessus les terres découpées.
  for (const c of carte.terrain.filter((t) => t.fill === COULEURS_CARTE.lac)) {
    ctx.fillStyle = COULEURS_CARTE.lac;
    ctx.fill(c.path);
  }

  ctx.strokeStyle = "rgba(235,245,255,.22)";
  ctx.lineWidth = 4 * px;
  ctx.stroke(carte.cotes);
  ctx.strokeStyle = COULEURS_CARTE.cote;
  ctx.lineWidth = 1.1 * px;
  ctx.stroke(carte.cotes);

  // V3.2-198 : la carte à une date teinte les terres de chaque État, sous les frontières.
  if (carte.teintes.length > 0) {
    ctx.save();
    if (carte.decoupe) ctx.clip(carte.decoupe, "evenodd");
    ctx.globalAlpha = 0.32;
    for (const t of carte.teintes) {
      ctx.fillStyle = couleurDEtat(t.id);
      ctx.fill(t.path);
    }
    ctx.restore();
  }

  ctx.setLineDash([4 * px, 3 * px]);
  ctx.strokeStyle = COULEURS_CARTE.frontiere;
  ctx.lineWidth = 1.3 * px;
  ctx.stroke(carte.frontieres);
  ctx.setLineDash([]);

  ctx.strokeStyle = COULEURS_CARTE.riviere;
  for (const r of carte.rivieres) {
    // Large en unités de la carte, mais jamais plus de 3,5 px : de près, un fleuve reste un trait.
    ctx.lineWidth = Math.max(px, Math.min(r.width, 3.5 * px));
    ctx.stroke(r.path);
  }

  ctx.strokeStyle = COULEURS_CARTE.routeMer;
  ctx.lineWidth = px;
  ctx.setLineDash([1.5 * px, 3 * px]);
  ctx.stroke(carte.routesMer);
  ctx.strokeStyle = COULEURS_CARTE.sentier;
  ctx.lineWidth = 0.9 * px;
  ctx.setLineDash([3 * px, 2.5 * px]);
  ctx.stroke(carte.sentiers);
  ctx.setLineDash([]);
  ctx.strokeStyle = COULEURS_CARTE.route;
  ctx.lineWidth = 1.5 * px;
  ctx.stroke(carte.routes);

  // Les icônes, seulement quand elles se lisent (au moins ~3 px).
  if (scale >= 0.9) {
    const icones = iconesPour(carte, scale);
    ctx.lineWidth = 0.8 * px;
    ctx.fillStyle = "#c9b998";
    ctx.strokeStyle = "#5c4d3b";
    ctx.fill(icones.montagnes);
    ctx.stroke(icones.montagnes);
    ctx.fillStyle = "#f6f6f8";
    ctx.fill(icones.neiges);
    ctx.strokeStyle = "#7d6a4c";
    ctx.lineWidth = 1 * px;
    ctx.stroke(icones.collines);
    ctx.fillStyle = "#2e7a3c";
    ctx.strokeStyle = "rgba(20,40,20,.6)";
    ctx.lineWidth = 0.6 * px;
    ctx.fill(icones.arbres);
    ctx.stroke(icones.arbres);
    ctx.strokeStyle = "rgba(30,90,60,.7)";
    ctx.stroke(icones.marais);
  }

  sousLesNoms?.();

  // Les noms, en pixels d'écran, sans se chevaucher : capitales d'abord.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const pris: { x: number; y: number; w: number; h: number }[] = [];
  const libre = (x: number, y: number, w: number, h: number) => !pris.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 && Math.abs(p.y - y) < (p.h + h) / 2);
  const ecrire = (texte: string, x: number, y: number, taille: number, espace: number, reserve = true) => {
    ctx.font = `${taille}px Georgia, "Times New Roman", serif`;
    if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${espace}px`;
    const w = ctx.measureText(texte).width;
    if (reserve && !libre(x, y, w, taille)) return;
    if (reserve) pris.push({ x, y, w, h: taille });
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COULEURS_CARTE.halo;
    ctx.strokeText(texte, x, y);
    ctx.fillStyle = COULEURS_CARTE.encre;
    ctx.fillText(texte, x, y);
  };

  // De loin, seules les capitales ; puis les villes ; les bourgs en s'approchant. Les points rapetissent avec la vue.
  const visible = (s: MapViewSite) => s.zone === "capitale" || (s.zone === "ville" ? scale >= 0.45 : scale >= 1.2);
  const rayon = (s: MapViewSite) => RAYON_VILLE[s.zone] * Math.min(1, Math.max(0.55, scale / 1.2));
  const ordre = [...carte.view.sites].sort((a, b) => RAYON_VILLE[b.zone] - RAYON_VILLE[a.zone]);
  const ecran = (x: number, y: number) => [(x - ox) * scale, (y - oy) * scale] as const;
  for (const s of ordre) {
    const [sx, sy] = ecran(u(s.x), u(s.y));
    if (sx < -30 || sy < -30 || sx > largeur + 30 || sy > hauteur + 30) continue;
    if (!visible(s)) continue;
    const r = rayon(s);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = COULEURS_CARTE.ville;
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#3a2a20";
    ctx.stroke();
    if (s.zone === "capitale") {
      ctx.beginPath();
      ctx.arc(sx, sy, r + 2.5, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    pris.push({ x: sx, y: sy, w: r * 2, h: r * 2 });
  }
  // V3.2-198 : les villes de la carte en ruine à la date montrée, en croix.
  if (scale >= 0.45) {
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = COULEURS_CARTE.encre;
    for (const r of carte.view.ruines ?? []) {
      const [sx, sy] = ecran(u(r.x), u(r.y));
      if (sx < -30 || sy < -30 || sx > largeur + 30 || sy > hauteur + 30) continue;
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, sy - 3.5);
      ctx.lineTo(sx + 3.5, sy + 3.5);
      ctx.moveTo(sx + 3.5, sy - 3.5);
      ctx.lineTo(sx - 3.5, sy + 3.5);
      ctx.stroke();
      pris.push({ x: sx, y: sy, w: 8, h: 8 });
    }
  }
  // Les États d'abord, pâles et espacés : ils passent sous les noms de villes sans les chasser.
  ctx.globalAlpha = 0.75;
  for (const e of carte.etats) {
    const [sx, sy] = ecran(e.x, e.y);
    ecrire(e.name.toUpperCase(), sx, sy, 18, 3, false);
  }
  ctx.globalAlpha = 1;
  for (const s of ordre) {
    if (!visible(s)) continue;
    const [sx, sy] = ecran(u(s.x), u(s.y));
    if (sx < -60 || sy < -30 || sx > largeur + 60 || sy > hauteur + 30) continue;
    const taille = s.zone === "capitale" ? 15 : s.zone === "ville" ? 13 : 11;
    ecrire(s.name, sx, sy - rayon(s) - taille * 0.75, taille, 0);
  }
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
}
