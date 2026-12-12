import { formatCastingTime, formatComponents, formatDuration, formatRange } from "@/src/core/rules/spellText";
import { readUnversionedSpellBlock } from "@/src/core/rules/spellForm";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";

/**
 * V4-164 — la fiche courte d'une règle : tout ce que l'écran en tire, sans
 * réseau ni React. Les blocs viennent de la fiche de règle du ruleset de la
 * table (route `…/regles/<clé>/window`) : rien n'est recopié ici.
 */

/** Le doigt doit rester posé aussi longtemps avant que la fiche s'ouvre (l'appui court garde son effet). */
export const SEUIL_APPUI_LONG_MS = 500;
/** Au-delà de cette distance (px), le geste est un défilement, pas un appui. */
export const TOLERANCE_APPUI_PX = 10;

export function appuiLongAtteint(dureeMs: number): boolean {
  return dureeMs >= SEUIL_APPUI_LONG_MS;
}

export function deplacementAnnuleAppui(dx: number, dy: number): boolean {
  return Math.abs(dx) > TOLERANCE_APPUI_PX || Math.abs(dy) > TOLERANCE_APPUI_PX;
}

interface BlocLu {
  blockType: string;
  data: unknown;
}

export type ClePastille = "cout" | "portee" | "duree" | "composantes" | "concentration" | "rituel";
/** `valeur` : le texte français du formateur du noyau ; `null` pour une pastille qui se dit d'elle-même (le libellé vient de `messages/`). */
export interface PastilleFiche {
  cle: ClePastille;
  valeur: string | null;
}

/** Coût, portée, durée, composantes, concentration et rituel d'un sort ; liste vide pour une fiche sans bloc d'incantation lisible. */
export function pastillesFiche(blocs: readonly BlocLu[] | undefined): PastilleFiche[] {
  const brut = blocs?.find((b) => b.blockType === "spell_casting")?.data;
  if (brut === undefined) return [];
  const lu = zSpellCastingBlockData.safeParse(readUnversionedSpellBlock("spell_casting", brut));
  if (!lu.success) return [];
  const c = lu.data;
  return [
    { cle: "cout", valeur: formatCastingTime(c.casting_time) },
    { cle: "portee", valeur: formatRange(c.range) },
    { cle: "duree", valeur: formatDuration(c.duration) },
    ...(c.components.length > 0 ? [{ cle: "composantes" as const, valeur: formatComponents(c.components, c.material) }] : []),
    ...(c.concentration ? [{ cle: "concentration" as const, valeur: null }] : []),
    ...(c.ritual ? [{ cle: "rituel" as const, valeur: null }] : []),
  ];
}

/** Le texte du bloc `description`, un paragraphe par segment non vide, sans le gras du SRD. */
export function paragraphesFiche(blocs: readonly BlocLu[] | undefined): string[] {
  const segments = (blocs?.find((b) => b.blockType === "description")?.data as { segments?: unknown } | null | undefined)?.segments;
  if (!Array.isArray(segments)) return [];
  return segments
    .map((s) => (s && typeof s === "object" && typeof (s as { text?: unknown }).text === "string" ? (s as { text: string }).text : ""))
    .map((t) => t.replace(/\*\*/g, "").trim())
    .filter((t) => t !== "");
}

export type AxeMontee = "slot_level" | "character_level" | "uses" | "custom";

/** La montée en niveau du bloc `scaling` : ses paliers triés. `null` quand la fiche n'en a pas. */
export function lignesMonteeEnNiveau(blocs: readonly BlocLu[] | undefined): { axe: AxeMontee; lignes: { niveau: number; valeur: string }[] } | null {
  const data = blocs?.find((b) => b.blockType === "scaling")?.data as { axis?: AxeMontee; table?: Record<string, string> | null } | null | undefined;
  if (!data?.axis || !data.table) return null;
  const lignes = Object.entries(data.table)
    .map(([niveau, valeur]) => ({ niveau: Number(niveau), valeur }))
    .filter((l) => Number.isFinite(l.niveau))
    .sort((a, b) => a.niveau - b.niveau);
  return lignes.length > 0 ? { axe: data.axis, lignes } : null;
}
