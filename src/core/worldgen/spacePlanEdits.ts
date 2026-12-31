import { z } from "zod";
import { COVER_LEVELS, MAX_SPACE_METRES, defaultGlyph, type PlanFurniture, type SpacePlan } from "./spacePlan";

/**
 * V3.2-124 (ADR 0132 §5) — ce qui change dans un plan.
 *
 * Le plan d'un espace se tire à chaque visite et n'est jamais stocké. Seules
 * les retouches le sont : un meuble déplacé, retiré ou brisé, un objet posé.
 * V4-187 : ou une flamme soufflée. Elles vivent dans le bloc `space_plan` de la page du lieu, réservé au MJ,
 * rangées par espace et appliquées dans l'ordre au plan tiré. Le plan affiché
 * se recalcule ainsi à chaque lecture (règle 16).
 */

/** La clé de l'espace principal du lieu, hors de toute pièce (une pièce a un identifiant `[a-z0-9-]`). */
export const MAIN_SPACE_KEY = "@lieu";
const zSpaceKey = z.string().regex(/^(@lieu|[a-z0-9-]{1,60})$/);

const zMetres = z.number().min(0).max(MAX_SPACE_METRES);
const zSize = z.number().positive().max(MAX_SPACE_METRES);
const zId = z.string().regex(/^[a-z0-9-]{1,80}$/);

export const zPlanEdit = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("move"), id: zId, x: zMetres, y: zMetres }),
  z.object({ kind: z.literal("remove"), id: zId }),
  z.object({ kind: z.literal("break"), id: zId }),
  /** V4-187 : sa flamme soufflée (Bourrasque) : le meuble reste, sans lumière. */
  z.object({ kind: z.literal("snuff"), id: zId }),
  z.object({
    kind: z.literal("add"),
    id: zId,
    landmark: z.string().trim().min(1).max(80),
    x: zMetres,
    y: zMetres,
    w: zSize,
    d: zSize,
    blocksSight: z.boolean().optional(),
    cover: z.enum(COVER_LEVELS).optional(),
  }),
]);
export type PlanEdit = z.infer<typeof zPlanEdit>;

export const zSpacePlanBlockData = z.object({
  __v: z.literal(1),
  /** Par espace (identifiant de pièce, ou `@lieu`), les retouches dans l'ordre où elles ont eu lieu. */
  spaces: z.record(zSpaceKey, z.array(zPlanEdit).max(200)),
  /**
   * V5-13 — le tirage sous lequel ce lieu a été retouché : 2, ses pièces tiennent dans son bâtiment. Absent : 1, et tout
   * le lieu garde ses anciennes dimensions, pour qu'aucune retouche ne bouge.
   */
  tirage: z.literal(2).optional(),
});
export type SpacePlanBlockData = z.infer<typeof zSpacePlanBlockData>;

export const DEFAULT_SPACE_PLAN_BLOCK_DATA: SpacePlanBlockData = { __v: 1, spaces: {} };

export function editsForSpace(block: SpacePlanBlockData, spaceKey: string): PlanEdit[] {
  return block.spaces[spaceKey] ?? [];
}

export const aDesRetouches = (block: SpacePlanBlockData): boolean => Object.values(block.spaces).some((l) => l.length > 0);
/** V5-13 : ce lieu a des retouches posées sur l'ancien tirage : ses pièces gardent leurs dimensions d'alors. */
export const retoucheAvantLeBatiment = (block: SpacePlanBlockData): boolean => block.tirage === undefined && aDesRetouches(block);

/** Le bloc avec une retouche de plus, sans muter l'original. */
export function withEdit(block: SpacePlanBlockData, spaceKey: string, edit: PlanEdit): SpacePlanBlockData {
  return { ...block, spaces: { ...block.spaces, [spaceKey]: [...editsForSpace(block, spaceKey), edit] } };
}

function fits(plan: SpacePlan, r: { x: number; y: number; w: number; d: number }): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= plan.width && r.y + r.d <= plan.depth;
}

/**
 * Le plan tiré, avec ses retouches appliquées dans l'ordre. Une retouche qui
 * vise un meuble absent, ou qui sortirait de la pièce, est ignorée et rendue
 * dans `ignored` : l'appelant la signale, jamais en silence.
 */
export function applyPlanEdits(drawn: SpacePlan, edits: readonly PlanEdit[]): { plan: SpacePlan; ignored: PlanEdit[] } {
  let furniture: PlanFurniture[] = [...drawn.furniture];
  const ignored: PlanEdit[] = [];
  for (const edit of edits) {
    const at = furniture.findIndex((f) => f.id === edit.id);
    switch (edit.kind) {
      case "add": {
        const added: PlanFurniture = {
          id: edit.id,
          landmark: edit.landmark,
          x: edit.x,
          y: edit.y,
          w: edit.w,
          d: edit.d,
          blocksSight: edit.blocksSight ?? false,
          cover: edit.cover ?? "none",
          glyph: defaultGlyph(edit.landmark),
        };
        if (at !== -1 || !fits(drawn, added)) ignored.push(edit);
        else furniture = [...furniture, added];
        break;
      }
      case "move": {
        const f = furniture[at];
        if (!f || !fits(drawn, { ...f, x: edit.x, y: edit.y })) ignored.push(edit);
        else furniture = furniture.map((g, i) => (i === at ? { ...g, x: edit.x, y: edit.y } : g));
        break;
      }
      case "remove":
        if (at === -1) ignored.push(edit);
        else furniture = furniture.filter((_, i) => i !== at);
        break;
      case "break":
        if (at === -1) ignored.push(edit);
        else furniture = furniture.map((g, i) => (i === at ? { ...g, broken: true, cover: "none", blocksSight: false } : g));
        break;
      case "snuff":
        if (at === -1) ignored.push(edit);
        else
          furniture = furniture.map((g, i) => {
            if (i !== at) return g;
            const eteint = { ...g };
            delete eteint.light;
            return eteint;
          });
        break;
    }
  }
  return { plan: { ...drawn, furniture }, ignored };
}
