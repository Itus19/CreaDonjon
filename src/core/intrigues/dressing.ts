import { z } from "zod";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly } from "../ai/promptSafety";
import { normalizeForMatching } from "../linker/normalize";
import type { IntrigueTemplate } from "./template";
import type { IntrigueState } from "./progress";
import type { RedThreadOrigin, StoredRedThread } from "./redThread";

/**
 * V3.2-111 — L'habillage d'une intrigue par l'IA (specs/intrigues.md §6,
 * ADR 0127 point 6).
 *
 * L'IA reçoit le gabarit distribué (rôles avec les noms de qui les tient,
 * la ville, les étapes et leurs indices) et rend un nom, une phrase et le
 * libellé de chaque indice. Elle ne décide rien : ni que l'intrigue existe,
 * ni qui y joue, ni comment elle avance (règle 8).
 *
 * Le moteur refuse un habillage qui cite une personne ou un lieu hors du
 * casting : un mot à majuscule au milieu d'une phrase doit appartenir au
 * vocabulaire connu (noms des personnes, ville, textes du gabarit). Sans
 * habillage valable, l'intrigue garde les libellés du gabarit.
 *
 * Module PUR : les messages, le schéma de l'outil et la validation.
 */

export const DRESSING_TOOL = "habiller_intrigue";

export const zIntrigueDressing = z.object({
  name: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(300),
  clues: z.record(z.string(), z.string().trim().min(1).max(160)),
});
export type IntrigueDressing = z.infer<typeof zIntrigueDressing>;

export interface DressingInput {
  template: IntrigueTemplate;
  cityName: string;
  /** Les rôles tenus, avec le nom de qui les tient (le vrai nom quand il existe : la sortie est réservée au MJ). */
  cast: readonly { roleKey: string; name: string }[];
  /** V3.2-114 — un chapitre du fil rouge : l'habillage le relie au passé d'où vient le fil. */
  thread?: DressingThread;
}

export interface DressingThread {
  chapter: number;
  chapters: number;
  origin: RedThreadOrigin;
  sourceTitle: string | null;
  prophecy: boolean;
}

const ORIGIN_PHRASE: Record<RedThreadOrigin, string> = {
  ancient_enemy: "un ennemi ancien, revenu d'une guerre d'il y a plus d'un siècle",
  lineage: "une lignée, née d'une fin de règne",
  artifact: "un artefact perdu pendant une guerre",
  unfinished_war: "une guerre mal finie, dont les rancunes vivent encore",
};

/** Ce que l'habillage doit savoir d'un chapitre du fil rouge ; rien pour une intrigue ordinaire. */
export function threadForDressing(state: Pick<IntrigueState, "redThreadChapter">, thread: StoredRedThread | null): DressingThread | undefined {
  if (state.redThreadChapter === undefined || !thread) return undefined;
  return { chapter: state.redThreadChapter, chapters: thread.chapters.length, origin: thread.origin, sourceTitle: thread.sourceTitle ?? null, prophecy: thread.prophecy };
}

const clueKeysOf = (template: IntrigueTemplate) => template.stages.flatMap((s) => s.clues.map((c) => c.key));

export function dressingToolSchema(template: IntrigueTemplate): Record<string, unknown> {
  const keys = clueKeysOf(template);
  return {
    type: "object",
    properties: {
      name: { type: "string", description: "Le nom de l'intrigue, court, en minuscules sauf la première lettre et les noms propres donnés." },
      summary: { type: "string", description: "Une phrase qui dit au MJ ce qui se trame, avec les noms donnés." },
      clues: {
        type: "object",
        properties: Object.fromEntries(keys.map((k) => [k, { type: "string", description: "Le libellé concret de cet indice, une phrase courte." }])),
        required: keys,
        additionalProperties: false,
      },
    },
    required: ["name", "summary", "clues"],
    additionalProperties: false,
  };
}

const SYSTEM_PROMPT = [
  "Tu habilles une intrigue d'un jeu de rôle solo, pour le MJ. Le moteur a déjà tout décidé : qui y joue, ses étapes, ses indices.",
  "Donne-lui un nom court, une phrase qui explique ce qui se trame, et un libellé concret pour chaque indice (un objet, une trace, une rumeur que l'on peut trouver).",
  "N'emploie aucun nom propre en dehors des personnes et de la ville données. N'invente ni personne, ni lieu nommé, ni chiffre. Écris en français.",
  UNTRUSTED_DATA_PREAMBLE,
].join("\n");

export function buildDressingMessages(input: DressingInput, previousErrors: readonly string[] = []): { system: string; user: string } {
  const { template } = input;
  const roles = template.roles
    .map((r) => {
      const who = input.cast.find((c) => c.roleKey === r.key)?.name;
      return who ? `- ${r.label} : ${who}` : null;
    })
    .filter((l): l is string => l !== null)
    .join("\n");
  const stages = template.stages
    .map((s, i) => [`${i + 1}. ${s.label}`, ...s.clues.map((c) => `   indice « ${c.key} » : ${c.label}`)].join("\n"))
    .join("\n");
  const data = [
    fenceDataOnly("gabarit", `${template.label}\n${template.summary}`),
    fenceDataOnly("ville", input.cityName),
    fenceDataOnly("personnes", roles),
    fenceDataOnly("etapes", stages),
    ...(input.thread ? [fenceDataOnly("fil_rouge", threadText(input.thread))] : []),
  ].join("\n");
  const link = input.thread ? "\nCette intrigue est un chapitre du fil rouge du personnage : relie son nom et sa phrase à ce passé." : "";
  const retry = previousErrors.length > 0 ? `\nTa réponse précédente a été refusée : ${previousErrors.join(" ; ")}. Corrige-la.` : "";
  return { system: SYSTEM_PROMPT, user: `${data}${link}\nRéponds avec l'outil ${DRESSING_TOOL}.${retry}` };
}

function threadText(t: DressingThread): string {
  return [
    `Chapitre ${t.chapter + 1} sur ${t.chapters}.`,
    `Origine : ${ORIGIN_PHRASE[t.origin]}.`,
    ...(t.sourceTitle ? [`Le fait de la chronique : ${t.sourceTitle}.`] : []),
    ...(t.prophecy ? ["Une prophétie entoure le personnage ; certains la connaissent."] : []),
  ].join("\n");
}

/** Les mots qui comptent pour reconnaître un nom : minuscules, sans accents. */
const words = (text: string): string[] => normalizeForMatching(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 0);

/**
 * Les mots à majuscule qui ne commencent pas une phrase : des noms propres,
 * presque toujours. Le premier mot d'un texte, ou après « . ! ? : « — », est
 * écarté.
 */
export function properNouns(text: string): string[] {
  const out: string[] = [];
  const re = /\p{Lu}[\p{L}'’-]*/gu;
  for (const m of text.matchAll(re)) {
    const before = text.slice(0, m.index).trimEnd();
    if (before.length === 0 || /[.!?:«"—–(]$/.test(before)) continue;
    out.push(m[0]);
  }
  return out;
}

export type DressingCheck = { ok: true; dressing: IntrigueDressing } | { ok: false; errors: string[] };

export function validateDressing(raw: unknown, input: DressingInput): DressingCheck {
  const parsed = zIntrigueDressing.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: ["la réponse ne suit pas le format demandé"] };
  const d = parsed.data;
  const errors: string[] = [];

  const expected = clueKeysOf(input.template);
  const missing = expected.filter((k) => !(k in d.clues));
  const extra = Object.keys(d.clues).filter((k) => !expected.includes(k));
  if (missing.length > 0) errors.push(`indices sans libellé : ${missing.join(", ")}`);
  if (extra.length > 0) errors.push(`indices inconnus : ${extra.join(", ")}`);

  const t = input.template;
  const known = new Set(
    words(
      [
        input.cityName,
        ...input.cast.map((c) => c.name),
        input.thread?.sourceTitle ?? "",
        t.label,
        t.summary,
        ...t.roles.map((r) => r.label),
        ...t.stages.flatMap((s) => [s.label, ...s.clues.map((c) => c.label)]),
      ].join(" "),
    ),
  );
  const texts = [d.name, d.summary, ...Object.values(d.clues)];
  const unknown = [...new Set(texts.flatMap(properNouns).filter((noun) => words(noun).some((w) => !known.has(w))))];
  if (unknown.length > 0) errors.push(`noms hors du casting : ${unknown.join(", ")}`);

  return errors.length > 0 ? { ok: false, errors } : { ok: true, dressing: { ...d, clues: Object.fromEntries(expected.map((k) => [k, d.clues[k]!])) } };
}
