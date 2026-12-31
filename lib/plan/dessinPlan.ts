import type { VueDuDonjon } from "@/src/i18n/vueDuDonjonFr";
import type { PlanView, PlanViewExit, PlanViewFurniture, PlanViewGround, PlanViewPerson } from "@/src/core/rules/planView";
import type { EffetsMeteo } from "@/lib/carte/calques";

/**
 * V3.2-140 (ADR 0133) — le dessin d'un plan de pièce en canvas 2D, depuis une
 * vue déjà filtrée par le serveur (`planViewOf`).
 *
 * - Le souvenir (`retenir`) : les cases et les meubles déjà vus dans cette
 *   pièce restent dessinés, voilés, sans personne dessus. Il ne contient que
 *   ce que le serveur a déjà envoyé : rien de neuf ne se devine.
 * - Chaque genre de meuble connu a son petit dessin (`DESSINS`) ; un genre
 *   sans dessin se montre par son caractère et ses deux couleurs, jamais en
 *   blanc (ADR 0133 §3).
 * - La lumière : une image d'un pixel par case, agrandie avec lissage, posée
 *   par-dessus. Les bords des zones éclairées s'adoucissent tout seuls.
 *
 * Les couleurs sont celles d'une image peinte, pas des jetons d'interface
 * (docs/CHARTE-UI.md §2 vise les contrôles, pas le contenu dessiné). Celles
 * des meubles viennent de leur repli (encre, fond), donné par le catalogue.
 */

export const COULEURS_PLAN = {
  fond: "#0d0e11",
  sol: "#2a2520",
  solJointure: "rgba(0,0,0,.18)",
  mur: "#8d8576",
  murOmbre: "#1a1714",
  porte: "#a0703c",
  seuilDehors: "#5d6b48",
  flamme: "#ffb347",
  lueur: "rgba(255,170,70,.22)",
  pj: "#e8c06a",
  present: "#c9c2b4",
  esquisse: "#9aa3ad",
  jetonEncre: "#16130f",
  souvenir: "18,20,28",
  nuit: "8,9,12",
  pluie: "rgba(170,190,215,.55)",
  neige: "rgba(240,244,250,.9)",
  brume: "rgba(190,195,200,.18)",
  auSol: "#e3b35c",
} as const;

export type VueDuPlanRecue = PlanView & { cle: string; piece: string | null; donjon?: VueDuDonjon };

export interface SouvenirPlan {
  cle: string;
  /** Les cases déjà vues dans cette pièce, celles de maintenant comprises. */
  cells: Set<number>;
  furniture: Map<string, PlanViewFurniture>;
  exits: PlanViewExit[];
}

/** Ajoute la vue reçue au souvenir de la même pièce ; une autre pièce repart de zéro. Pure. */
export function retenir(souvenir: SouvenirPlan | null, vue: VueDuPlanRecue): SouvenirPlan {
  const base: SouvenirPlan = souvenir && souvenir.cle === vue.cle ? souvenir : { cle: vue.cle, cells: new Set(), furniture: new Map(), exits: [] };
  const cells = new Set(base.cells);
  for (const c of vue.cells) cells.add(c);
  const furniture = new Map(base.furniture);
  for (const f of vue.furniture) furniture.set(f.id, f);
  const exits = [...base.exits];
  for (const e of vue.exits) if (!exits.some((x) => x.side === e.side && x.at === e.at)) exits.push(e);
  return { cle: vue.cle, cells, furniture, exits };
}

/** Le genre d'un meuble, d'après son repère : « une table de travail » → « table de travail ». */
export function genreDe(landmark: string): string {
  return landmark
    .trim()
    .toLowerCase()
    .replace(/^(le |la |les |l'|l’|un |une |des |du |de la |de l')/, "")
    .trim();
}

type Dessin = (ctx: CanvasRenderingContext2D, f: PlanViewFurniture) => void;

function rect(ctx: CanvasRenderingContext2D, f: PlanViewFurniture, inset: number, fill: string, stroke?: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(f.x + inset, f.y + inset, f.w - inset * 2, f.d - inset * 2);
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.05;
    ctx.strokeRect(f.x + inset, f.y + inset, f.w - inset * 2, f.d - inset * 2);
  }
}

function planches(ctx: CanvasRenderingContext2D, f: PlanViewFurniture, inset: number) {
  ctx.strokeStyle = "rgba(0,0,0,.35)";
  ctx.lineWidth = 0.03;
  const long = f.w >= f.d;
  const n = Math.max(2, Math.round((long ? f.d : f.w) / 0.25));
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    if (long) {
      const y = f.y + inset + ((f.d - inset * 2) * i) / n;
      ctx.moveTo(f.x + inset, y);
      ctx.lineTo(f.x + f.w - inset, y);
    } else {
      const x = f.x + inset + ((f.w - inset * 2) * i) / n;
      ctx.moveTo(x, f.y + inset);
      ctx.lineTo(x, f.y + f.d - inset);
    }
  }
  ctx.stroke();
}

function rond(ctx: CanvasRenderingContext2D, f: PlanViewFurniture, ratio: number, fill: string, stroke: string) {
  const r = (Math.min(f.w, f.d) / 2) * ratio;
  ctx.beginPath();
  ctx.arc(f.x + f.w / 2, f.y + f.d / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.06;
  ctx.stroke();
}

function flamme(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, COULEURS_PLAN.flamme);
  g.addColorStop(1, "rgba(255,120,40,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

const table: Dessin = (ctx, f) => {
  rect(ctx, f, 0.08, f.glyph.ink, f.glyph.ground);
  planches(ctx, f, 0.08);
};
const meubleHaut: Dessin = (ctx, f) => {
  rect(ctx, f, 0.02, f.glyph.ground, f.glyph.ink);
  ctx.strokeStyle = f.glyph.ink;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  const long = f.w >= f.d;
  const n = Math.max(2, Math.round((long ? f.w : f.d) / 0.5));
  for (let i = 1; i < n; i++) {
    if (long) {
      const x = f.x + (f.w * i) / n;
      ctx.moveTo(x, f.y + 0.05);
      ctx.lineTo(x, f.y + f.d - 0.05);
    } else {
      const y = f.y + (f.d * i) / n;
      ctx.moveTo(f.x + 0.05, y);
      ctx.lineTo(f.x + f.w - 0.05, y);
    }
  }
  ctx.stroke();
};
const foyer: Dessin = (ctx, f) => {
  rect(ctx, f, 0, "#4a4740", "#24221e");
  rect(ctx, f, Math.min(f.w, f.d) * 0.22, "#1b0f08");
  flamme(ctx, f.x + f.w / 2, f.y + f.d / 2, Math.min(f.w, f.d) * 0.4);
};
const petiteLumiere: Dessin = (ctx, f) => {
  flamme(ctx, f.x + f.w / 2, f.y + f.d / 2, Math.max(f.w, f.d) * 0.6);
  ctx.fillStyle = f.glyph.ground;
  ctx.fillRect(f.x + f.w / 2 - 0.08, f.y + f.d / 2 - 0.08, 0.16, 0.16);
};
const tonneau: Dessin = (ctx, f) => {
  rond(ctx, f, 0.85, f.glyph.ink, f.glyph.ground);
  ctx.strokeStyle = "rgba(0,0,0,.4)";
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.arc(f.x + f.w / 2, f.y + f.d / 2, Math.min(f.w, f.d) * 0.25, 0, Math.PI * 2);
  ctx.stroke();
};
const lit: Dessin = (ctx, f) => {
  rect(ctx, f, 0.04, "#5a4630", "#2b1d12");
  rect(ctx, { ...f, x: f.x + 0.1, y: f.y + 0.1, w: f.w - 0.2, d: f.d - 0.2 }, 0, f.glyph.ink);
  const long = f.w >= f.d;
  ctx.fillStyle = "#e8e0cc";
  if (long) ctx.fillRect(f.x + 0.15, f.y + 0.2, 0.45, f.d - 0.4);
  else ctx.fillRect(f.x + 0.2, f.y + 0.15, f.w - 0.4, 0.45);
};
const coffre: Dessin = (ctx, f) => {
  rect(ctx, f, 0.06, f.glyph.ink, f.glyph.ground);
  ctx.fillStyle = "#c9a04a";
  ctx.fillRect(f.x + f.w / 2 - 0.05, f.y + f.d / 2 - 0.05, 0.1, 0.1);
};
const banc: Dessin = (ctx, f) => {
  rect(ctx, f, 0.1, f.glyph.ink, f.glyph.ground);
};
const chaise: Dessin = (ctx, f) => {
  rect(ctx, f, 0.1, f.glyph.ink, f.glyph.ground);
  ctx.fillStyle = f.glyph.ground;
  ctx.fillRect(f.x + 0.1, f.y + 0.1, f.w - 0.2, 0.08);
};
const pilier: Dessin = (ctx, f) => rond(ctx, f, 1, "#6c6a60", "#2e2d28");

/** Les genres qui ont leur dessin. Les autres passent par leur caractère. */
export const DESSINS: Readonly<Record<string, Dessin>> = {
  comptoir: table,
  table: table,
  "table de travail": table,
  établi: table,
  estrade: banc,
  banc,
  chaise,
  tabouret: chaise,
  tonneau,
  cheminée: foyer,
  âtre: foyer,
  forge: foyer,
  lanterne: petiteLumiere,
  chandelle: petiteLumiere,
  chandelier: petiteLumiere,
  lit,
  coffre,
  caisse: coffre,
  armoire: meubleHaut,
  étagère: meubleHaut,
  "casier à bouteilles": meubleHaut,
  "garde-manger": meubleHaut,
  pilier,
};

export function aSonDessin(landmark: string): boolean {
  return genreDe(landmark) in DESSINS;
}

/** Le repli : le fond du meuble, et son caractère à l'encre, centré. */
function dessinerCaractere(ctx: CanvasRenderingContext2D, f: PlanViewFurniture) {
  ctx.fillStyle = f.glyph.ground;
  ctx.fillRect(f.x, f.y, f.w, f.d);
  ctx.fillStyle = f.glyph.ink;
  const taille = Math.max(0.35, Math.min(f.w, f.d, 1.2) * 0.8);
  ctx.font = `${taille}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(f.glyph.char || "?", f.x + f.w / 2, f.y + f.d / 2 + taille * 0.04);
}

export function dessinerMeuble(ctx: CanvasRenderingContext2D, f: PlanViewFurniture) {
  const dessin = DESSINS[genreDe(f.landmark)];
  ctx.save();
  if (f.broken) ctx.globalAlpha = 0.55;
  if (dessin) dessin(ctx, f);
  else dessinerCaractere(ctx, f);
  ctx.restore();
}

export interface CameraPlan {
  /** Le centre de l'écran, en mètres. */
  x: number;
  y: number;
  /** Pixels CSS par mètre. */
  scale: number;
}

/** Sous cette échelle, une pièce entière serait illisible : on cadre le personnage, de près. */
const ECHELLE_LISIBLE = 24;

/** La pièce entière quand elle tient lisiblement, sinon le personnage au centre, à une échelle lisible. */
export function cameraDuPlan(vue: Pick<PlanView, "width" | "depth" | "people">, w: number, h: number): CameraPlan {
  const marge = 1;
  const scale = Math.min((w - 16) / (vue.width + marge * 2), (h - 16) / (vue.depth + marge * 2));
  const pc = vue.people.find((p) => p.kind === "pc");
  if (scale < ECHELLE_LISIBLE && pc) return { x: pc.x, y: pc.y, scale: ECHELLE_LISIBLE };
  return { x: vue.width / 2, y: vue.depth / 2, scale: Math.max(4, scale) };
}

export function ecranVersPlan(cam: CameraPlan, w: number, h: number, sx: number, sy: number): { x: number; y: number } {
  return { x: cam.x + (sx - w / 2) / cam.scale, y: cam.y + (sy - h / 2) / cam.scale };
}

/** Le voile de chaque case : 0 en pleine lumière, 1 pour l'inconnu. */
const VOILE_PAR_NIVEAU = [0.72, 0.38, 0];
const VOILE_SOUVENIR = 0.7;

export interface ScenePlan {
  vue: VueDuPlanRecue;
  souvenir: SouvenirPlan;
  camera: CameraPlan;
  w: number;
  h: number;
  dpr: number;
  /** Le personnage, à sa place animée (le glissé d'une place à l'autre). */
  pj: { x: number; y: number } | null;
  /** Dehors seulement : la pluie, la neige, la brume (V3.2-143). */
  meteo: EffetsMeteo | null;
  /** Le temps, en secondes, pour faire tomber la pluie ; figé quand on réduit les animations. */
  temps: number;
}

function hasard(i: number, k: number): number {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** L'image des voiles, un pixel par case. Réutilisée tant que la vue ne change pas. */
const voiles = new WeakMap<VueDuPlanRecue, { souvenir: number; image: HTMLCanvasElement }>();

function imageDesVoiles(vue: VueDuPlanRecue, souvenir: SouvenirPlan): HTMLCanvasElement {
  const deja = voiles.get(vue);
  if (deja && deja.souvenir === souvenir.cells.size) return deja.image;
  const image = document.createElement("canvas");
  image.width = vue.cols;
  image.height = vue.rows;
  const c = image.getContext("2d");
  if (!c) return image;
  const pixels = c.createImageData(vue.cols, vue.rows);
  const niveau = new Map(vue.cells.map((cell, i) => [cell, vue.light[i]!]));
  const [nr, ng, nb] = COULEURS_PLAN.nuit.split(",").map(Number) as [number, number, number];
  const [sr, sg, sb] = COULEURS_PLAN.souvenir.split(",").map(Number) as [number, number, number];
  for (let i = 0; i < vue.cols * vue.rows; i++) {
    const l = niveau.get(i);
    const vu = l !== undefined;
    const alpha = vu ? VOILE_PAR_NIVEAU[l] ?? 0 : souvenir.cells.has(i) ? VOILE_SOUVENIR : 1;
    const [r, g, b] = vu ? [nr, ng, nb] : [sr, sg, sb];
    pixels.data.set([r, g, b, Math.round(alpha * 255)], i * 4);
  }
  c.putImageData(pixels, 0, 0);
  voiles.set(vue, { souvenir: souvenir.cells.size, image });
  return image;
}

function dessinerSorties(ctx: CanvasRenderingContext2D, vue: PlanView, exits: readonly PlanViewExit[]) {
  for (const e of exits) {
    ctx.fillStyle = e.outside ? COULEURS_PLAN.seuilDehors : COULEURS_PLAN.porte;
    const t = 0.2;
    if (e.side === "north") ctx.fillRect(e.at, -t, e.width, t);
    else if (e.side === "south") ctx.fillRect(e.at, vue.depth, e.width, t);
    else if (e.side === "west") ctx.fillRect(-t, e.at, t, e.width);
    else ctx.fillRect(vue.width, e.at, t, e.width);
    if (e.stairs) dessinerMarches(ctx, vue, e);
  }
}

/** V5-13 : un escalier se lit à ses trois marches, au pied du mur. */
function dessinerMarches(ctx: CanvasRenderingContext2D, vue: PlanView, e: PlanViewExit) {
  const debout = e.side === "north" || e.side === "south";
  const [pas, trait] = [0.25, 0.08];
  ctx.fillStyle = COULEURS_PLAN.porte;
  for (let k = 1; k <= 3; k++) {
    const fond = k * pas;
    const bord = e.side === "north" || e.side === "west" ? fond : (debout ? vue.depth : vue.width) - fond - trait;
    if (debout) ctx.fillRect(e.at, bord, e.width, trait);
    else ctx.fillRect(bord, e.at, trait, e.width);
  }
}

/** Les murs : le bord du plan, le long des cases connues, coupé aux sorties. */
function dessinerMurs(ctx: CanvasRenderingContext2D, vue: PlanView, souvenir: SouvenirPlan) {
  const t = 0.2;
  const connu = (c: number) => souvenir.cells.has(c);
  ctx.fillStyle = COULEURS_PLAN.mur;
  const coupe = (side: PlanViewExit["side"], a: number, b: number): [number, number][] => {
    let morceaux: [number, number][] = [[a, b]];
    for (const e of souvenir.exits) {
      if (e.side !== side) continue;
      morceaux = morceaux.flatMap(([x0, x1]) => {
        const [p0, p1] = [e.at, e.at + e.width];
        if (p1 <= x0 || p0 >= x1) return [[x0, x1] as [number, number]];
        return [[x0, p0], [p1, x1]].filter(([u, v]) => v - u > 0.01) as [number, number][];
      });
    }
    return morceaux;
  };
  for (let col = 0; col < vue.cols; col++) {
    const a = col * vue.cell;
    const b = Math.min(vue.width, a + vue.cell);
    if (connu(col)) for (const [u, v] of coupe("north", a, b)) ctx.fillRect(u - (col === 0 ? t : 0), -t, v - u + (col === 0 ? t : 0) + (col === vue.cols - 1 ? t : 0), t);
    if (connu((vue.rows - 1) * vue.cols + col)) for (const [u, v] of coupe("south", a, b)) ctx.fillRect(u - (col === 0 ? t : 0), vue.depth, v - u + (col === 0 ? t : 0) + (col === vue.cols - 1 ? t : 0), t);
  }
  for (let row = 0; row < vue.rows; row++) {
    const a = row * vue.cell;
    const b = Math.min(vue.depth, a + vue.cell);
    if (connu(row * vue.cols)) for (const [u, v] of coupe("west", a, b)) ctx.fillRect(-t, u, t, v - u);
    if (connu(row * vue.cols + vue.cols - 1)) for (const [u, v] of coupe("east", a, b)) ctx.fillRect(vue.width, u, t, v - u);
  }
}

function initiales(nom: string): string {
  const mots = nom.split(/\s+/).filter((m) => m.length > 0 && !/^(le|la|les|l'|un|une|de|du)$/i.test(m));
  return (mots.slice(0, 2).map((m) => m[0]!.toUpperCase()).join("") || "?").slice(0, 2);
}

function dessinerPersonne(ctx: CanvasRenderingContext2D, p: Pick<PlanViewPerson, "kind" | "name"> & { x: number; y: number }) {
  const r = 0.32;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = p.kind === "pc" ? COULEURS_PLAN.pj : p.kind === "present" ? COULEURS_PLAN.present : COULEURS_PLAN.esquisse;
  ctx.fill();
  ctx.lineWidth = 0.06;
  ctx.strokeStyle = COULEURS_PLAN.jetonEncre;
  ctx.stroke();
  ctx.fillStyle = COULEURS_PLAN.jetonEncre;
  ctx.font = `600 0.3px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(p.kind === "pc" ? "@" : initiales(p.name), p.x, p.y + 0.01);
}

/**
 * V4-180 (esquisse B, choix de l'auteur) — un objet au sol : un cercle pointillé à sa place, et son étiquette
 * « Épée longue · au sol » au-dessus, toujours lisible, sans survol.
 */
function dessinerAuSol(ctx: CanvasRenderingContext2D, o: PlanViewGround) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(o.x, o.y, 0.26, 0, Math.PI * 2);
  ctx.setLineDash([0.08, 0.06]);
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = COULEURS_PLAN.auSol;
  ctx.stroke();
  ctx.setLineDash([]);
  const texte = `${o.label} · au sol`;
  ctx.font = `500 0.22px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = COULEURS_PLAN.jetonEncre;
  ctx.strokeText(texte, o.x, o.y - 0.32);
  ctx.fillStyle = COULEURS_PLAN.auSol;
  ctx.fillText(texte, o.x, o.y - 0.32);
  ctx.restore();
}

function dessinerMeteo(ctx: CanvasRenderingContext2D, vue: PlanView, meteo: EffetsMeteo, temps: number) {
  const surface = vue.width * vue.depth;
  if (meteo.pluie > 0) {
    const n = Math.min(400, Math.round(surface * meteo.pluie * 0.25));
    ctx.strokeStyle = COULEURS_PLAN.pluie;
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = hasard(i, 1) * vue.width;
      const y = (hasard(i, 2) * vue.depth + temps * 9) % vue.depth;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 0.06, y + 0.35);
    }
    ctx.stroke();
  }
  if (meteo.neige > 0) {
    const n = Math.min(300, Math.round(surface * meteo.neige * 0.2));
    ctx.fillStyle = COULEURS_PLAN.neige;
    for (let i = 0; i < n; i++) {
      const x = (hasard(i, 3) * vue.width + Math.sin(temps + i) * 0.2 + vue.width) % vue.width;
      const y = (hasard(i, 4) * vue.depth + temps * 0.8) % vue.depth;
      ctx.fillRect(x, y, 0.07, 0.07);
    }
  }
  if (meteo.brume) {
    ctx.fillStyle = COULEURS_PLAN.brume;
    ctx.fillRect(0, 0, vue.width, vue.depth);
  }
}

export function dessinerPlan(ctx: CanvasRenderingContext2D, s: ScenePlan) {
  const { vue, souvenir, camera, w, h, dpr } = s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COULEURS_PLAN.fond;
  ctx.fillRect(0, 0, w, h);
  // Le plan en mètres.
  ctx.setTransform(dpr * camera.scale, 0, 0, dpr * camera.scale, dpr * (w / 2 - camera.x * camera.scale), dpr * (h / 2 - camera.y * camera.scale));

  // 1. Le sol des cases connues, avec ses jointures.
  ctx.fillStyle = COULEURS_PLAN.sol;
  for (const c of souvenir.cells) {
    const x = (c % vue.cols) * vue.cell;
    const y = Math.floor(c / vue.cols) * vue.cell;
    ctx.fillRect(x, y, Math.min(vue.cell, vue.width - x), Math.min(vue.cell, vue.depth - y));
  }
  ctx.strokeStyle = COULEURS_PLAN.solJointure;
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  for (const c of souvenir.cells) {
    const x = (c % vue.cols) * vue.cell;
    const y = Math.floor(c / vue.cols) * vue.cell;
    ctx.rect(x, y, Math.min(vue.cell, vue.width - x), Math.min(vue.cell, vue.depth - y));
  }
  ctx.stroke();

  // 2. Les meubles vus un jour, les murs et les sorties.
  for (const f of souvenir.furniture.values()) dessinerMeuble(ctx, f);
  dessinerMurs(ctx, vue, souvenir);
  dessinerSorties(ctx, vue, souvenir.exits);

  // 3. Les lueurs des foyers vus maintenant, sous les voiles, sans déborder des murs.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, vue.width, vue.depth);
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  for (const f of vue.furniture) {
    if (!f.lit || f.broken) continue;
    const cx = f.x + f.w / 2;
    const cy = f.y + f.d / 2;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 3);
    g.addColorStop(0, COULEURS_PLAN.lueur);
    g.addColorStop(1, "rgba(255,170,70,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - 3, cy - 3, 6, 6);
  }
  ctx.restore();

  // 3 bis. V4-180 : les objets au sol vus maintenant, sous les jetons.
  for (const o of vue.ground ?? []) dessinerAuSol(ctx, o);

  // 4. Les gens, seulement ceux que le personnage voit maintenant.
  for (const p of vue.people) {
    if (p.kind === "pc") continue;
    dessinerPersonne(ctx, p);
  }
  const pc = vue.people.find((p) => p.kind === "pc");
  if (pc) dessinerPersonne(ctx, { ...pc, ...(s.pj ?? {}) });

  // 5. Dehors, la météo.
  if (s.meteo && vue.exposure === "outdoor") dessinerMeteo(ctx, vue, s.meteo, s.temps);

  // 6. La lumière et le souvenir, agrandis avec lissage. L'image déborde d'une demi-case pour couvrir les murs.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const largeur = vue.cols * vue.cell;
  const profondeur = vue.rows * vue.cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-0.2, -0.2, vue.width + 0.4, vue.depth + 0.4);
  ctx.clip();
  ctx.drawImage(imageDesVoiles(vue, souvenir), 0, 0, largeur, profondeur);
  ctx.restore();
}
