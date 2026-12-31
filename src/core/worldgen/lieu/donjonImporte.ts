import { z } from "zod";
import { idDePiece, trouverPiece } from "../../rules/rooms";
import { PIECES_MAX, PORTES_D_UNE_PIECE, VOISINES_MAX, type Room, type RoomsBlockData } from "../../schemas/blocks/rooms";
import { MAX_SPACE_METRES, type Side } from "../spacePlan";
import { MAIN_SPACE_KEY } from "../spacePlanEdits";

/**
 * V5-63 (specs/generation-du-monde.md §12.8) — un donjon dessiné dans One Page
 * Dungeon (watabou), exporté en JSON, devient des pièces d'un lieu. Pur.
 *
 * Le format, lu sur neuf fichiers exportés le 31 décembre 2026 (version 1.2.7) :
 * des rectangles sur une trame de cases, jamais superposés ; chaque passage est
 * une case à lui (`doors`), avec l'axe qu'il traverse et son genre ; une note
 * porte un texte et un point. Deux rectangles qui se touchent sans porte ne
 * communiquent pas. Rien de l'outil n'est repris, seul son fichier est lu.
 *
 * Le fichier n'est pas sûr : borné, validé, et son texte reste du texte.
 */
export const OCTETS_D_UN_DONJON = 200_000;
/** Une case vaut cinq pieds. */
const METRES_D_UNE_CASE = 1.5;
const PASSAGE_SECRET = 6;

const zCase = z.number().int().min(-1_000).max(1_000);
const zCote = z.number().int().min(1).max(200);
const zPas = z.number().int().min(-1).max(1);
const zDonjonExporte = z.object({
  title: z.string().max(300).default(""),
  story: z.string().max(4_000).default(""),
  rects: z.array(z.object({ x: zCase, y: zCase, w: zCote, h: zCote })).min(1).max(1_000),
  doors: z.array(z.object({ x: zCase, y: zCase, dir: z.object({ x: zPas, y: zPas }), type: z.number().int() })).max(1_000),
  notes: z.array(z.object({ text: z.string().max(2_000), pos: z.object({ x: z.number(), y: z.number() }) })).max(200).default([]),
});

export interface SalleImportee {
  /** En mètres. */
  readonly size: { readonly w: number; readonly d: number };
  readonly description: string;
  /** `vers` : le rang d'une salle, ou `null` pour l'entrée du donjon. */
  readonly portes: readonly { readonly vers: number | null; readonly side: Side; readonly at: number }[];
  /** Les salles que relient une porte ou un couloir, la plus proche d'abord. */
  readonly voisines: readonly number[];
}

export interface DonjonImporte {
  readonly titre: string;
  readonly histoire: string;
  /** L'entrée d'abord, puis de proche en proche. */
  readonly salles: readonly SalleImportee[];
  /** Les salles que relie un passage secret : à dire au MJ, jamais écrit dans une pièce que la table peut lire. */
  readonly secrets: readonly (readonly [number, number])[];
}

export type RefusDeDonjon = "trop_gros" | "illisible" | "pas_un_donjon" | "sans_salle" | "trop_de_salles" | "plus_de_place";

const cle = (x: number, y: number) => `${x}:${y}`;

export function lireUnDonjon(texte: string): { ok: true; donjon: DonjonImporte } | { ok: false; raison: RefusDeDonjon } {
  if (texte.length > OCTETS_D_UN_DONJON) return { ok: false, raison: "trop_gros" };
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    return { ok: false, raison: "illisible" };
  }
  const lu = zDonjonExporte.safeParse(brut);
  // Une surface absurde ne se parcourt pas case par case.
  if (!lu.success || lu.data.rects.reduce((s, r) => s + r.w * r.h, 0) > 40_000) return { ok: false, raison: "pas_un_donjon" };
  const { rects, doors, notes, title, story } = lu.data;

  const rectDe = new Map<string, number>();
  rects.forEach((r, k) => {
    for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) rectDe.set(cle(x, y), k);
  });
  const textes = new Map<number, string[]>();
  for (const n of notes) {
    const k = rectDe.get(cle(Math.floor(n.pos.x), Math.floor(n.pos.y)));
    if (k !== undefined && n.text.trim() !== "") textes.set(k, [...(textes.get(k) ?? []), n.text.trim()]);
  }
  const portes = doors.flatMap((d) => {
    const rect = rectDe.get(cle(d.x, d.y));
    return rect === undefined ? [] : [{ ...d, rect, bouts: [rectDe.get(cle(d.x - d.dir.x, d.y - d.dir.y)), rectDe.get(cle(d.x + d.dir.x, d.y + d.dir.y))] }];
  });
  const desPortes = new Set(portes.map((p) => p.rect));
  const estSalle = (k: number) => !desPortes.has(k) && (Math.min(rects[k]!.w, rects[k]!.h) > 1 || textes.has(k));

  // On passe d'un rectangle à l'autre par une porte, dans son axe seulement.
  const passages = (secrets: boolean) => {
    const liens = new Map<number, Set<number>>();
    const lier = (a: number, b: number) => liens.set(a, (liens.get(a) ?? new Set()).add(b));
    for (const p of portes) {
      if (p.type === PASSAGE_SECRET && !secrets) continue;
      for (const b of p.bouts) {
        if (b === undefined || b === p.rect) continue;
        lier(p.rect, b);
        lier(b, p.rect);
      }
    }
    return liens;
  };
  const visibles = passages(false);
  const tous = passages(true);
  const DEHORS = -1;
  const entrees = new Set(portes.filter((p) => p.type !== PASSAGE_SECRET && p.bouts.includes(undefined)).map((p) => p.rect));

  /** Les salles (ou le dehors) qu'on atteint d'un rectangle sans traverser une autre salle, la plus proche d'abord. */
  const atteintes = (depuis: number, sauf: number, liens: ReadonlyMap<number, ReadonlySet<number>>): number[] => {
    const vus = new Set([depuis, sauf]);
    const out: number[] = estSalle(depuis) ? [depuis] : [];
    const file = estSalle(depuis) ? [] : [depuis];
    for (let k = file.shift(); k !== undefined; k = file.shift()) {
      if (entrees.has(k)) out.push(DEHORS);
      for (const v of liens.get(k) ?? []) {
        if (vus.has(v)) continue;
        vus.add(v);
        if (estSalle(v)) out.push(v);
        else file.push(v);
      }
    }
    return [...new Set(out)];
  };

  const salles = rects.map((_, k) => k).filter(estSalle);
  if (salles.length === 0) return { ok: false, raison: "sans_salle" };
  if (salles.length > PIECES_MAX) return { ok: false, raison: "trop_de_salles" };

  // L'ordre : de proche en proche depuis l'entrée, les passages secrets compris ; puis ce qu'on n'atteint pas.
  const ordre: number[] = [];
  const debut = [...entrees].flatMap((e) => atteintes(e, DEHORS, visibles)).filter((k) => k !== DEHORS);
  for (const premiere of [...debut.slice(0, 1), ...salles]) {
    if (ordre.includes(premiere)) continue;
    ordre.push(premiere);
    for (let i = ordre.length - 1; i < ordre.length; i++) {
      const k = ordre[i]!;
      const suite = [...(tous.get(k) ?? [])].flatMap((v) => atteintes(v, k, tous));
      for (const v of suite.sort((a, b) => a - b)) if (v !== DEHORS && !ordre.includes(v)) ordre.push(v);
    }
  }
  const rang = new Map(ordre.map((k, i) => [k, i]));
  const rangDe = (k: number) => (k === DEHORS ? null : rang.get(k)!);

  const donjon: DonjonImporte = {
    titre: title.trim(),
    histoire: story.trim(),
    salles: ordre.map((k) => {
      const r = rects[k]!;
      const siennes = portes
        .filter((p) => p.type !== PASSAGE_SECRET && p.bouts.includes(k))
        .map((p) => {
          const side: Side = p.y < r.y ? "north" : p.y >= r.y + r.h ? "south" : p.x < r.x ? "west" : "east";
          const at = (side === "north" || side === "south" ? p.x - r.x : p.y - r.y) * METRES_D_UNE_CASE;
          return { side, at, vers: atteintes(p.rect, k, visibles) };
        })
        // Un couloir sans issue n'est pas une sortie.
        .filter((p) => p.vers.length > 0);
      // Un couloir mène à plusieurs salles : chaque porte prend la plus proche que rien d'autre ne dessert.
      const prises = new Set<number>();
      const choisies = siennes.map((p) => {
        const vers = p.vers.find((v) => !prises.has(v)) ?? p.vers[0]!;
        prises.add(vers);
        return { vers: rangDe(vers), side: p.side, at: p.at };
      });
      const loin = siennes.flatMap((p) => p.vers).filter((v) => !prises.has(v));
      return {
        size: { w: Math.min(MAX_SPACE_METRES, r.w * METRES_D_UNE_CASE), d: Math.min(MAX_SPACE_METRES, r.h * METRES_D_UNE_CASE) },
        description: (textes.get(k) ?? []).join(" ").slice(0, 600).trim(),
        portes: choisies.slice(0, PORTES_D_UNE_PIECE),
        voisines: [...new Set([...prises, ...loin])].filter((v) => v !== DEHORS).map((v) => rang.get(v)!).slice(0, VOISINES_MAX),
      };
    }),
    secrets: portes
      .filter((p) => p.type === PASSAGE_SECRET)
      .flatMap((p) => {
        const [a, b] = p.bouts.map((bout) => (bout === undefined ? undefined : atteintes(bout, p.rect, visibles).find((v) => v !== DEHORS)));
        if (a === undefined || b === undefined || a === b) return [];
        const [i, j] = [rang.get(a)!, rang.get(b)!];
        return [[Math.min(i, j), Math.max(i, j)] as const];
      }),
  };
  return { ok: true, donjon };
}

/** Le bloc « Pièces » avec les salles du donjon après les siennes ; aucune pièce écrite ne bouge. */
export function ajouterLesSalles(data: RoomsBlockData, donjon: DonjonImporte): { ok: true; data: RoomsBlockData; noms: string[] } | { ok: false; raison: RefusDeDonjon } {
  if (data.rooms.length + donjon.salles.length > PIECES_MAX) return { ok: false, raison: "plus_de_place" };
  const ids = data.rooms.map((r) => r.id);
  const nommees: { id: string; name: string }[] = [];
  for (let n = 1; nommees.length < donjon.salles.length; n++) {
    const name = `Salle ${n}`;
    if (trouverPiece(name, data.rooms)) continue;
    const id = idDePiece(name, [...ids, ...nommees.map((x) => x.id)]);
    nommees.push({ id, name });
  }
  const rooms = donjon.salles.map((s, k): Room => ({
    ...nommees[k]!,
    description: s.description,
    kind: "salle-ruinee",
    size: s.size,
    ...(s.portes.length > 0 ? { doors: s.portes.map((p) => ({ to: p.vers === null ? MAIN_SPACE_KEY : nommees[p.vers]!.id, side: p.side, at: p.at })) } : {}),
    ...(s.voisines.length > 0 ? { next_to: s.voisines.map((v) => nommees[v]!.id) } : {}),
  }));
  // Sur une page vide, l'espace principal est ce qu'il y a devant l'entrée, comme au premier niveau d'un donjon (V4-359).
  const dehors = data.rooms.length === 0 && data.main_exposure === undefined ? { main_exposure: "outdoor" as const } : {};
  return { ok: true, data: { ...data, ...dehors, rooms: [...data.rooms, ...rooms] }, noms: nommees.map((x) => x.name) };
}
