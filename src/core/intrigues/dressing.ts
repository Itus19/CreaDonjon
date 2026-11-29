import { z } from "zod";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly } from "../ai/promptSafety";
import { normalizeForMatching } from "../linker/normalize";
import type { IntrigueTemplate } from "./template";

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
  ].join("\n");
  const retry = previousErrors.length > 0 ? `\nTa réponse précédente a été refusée : ${previousErrors.join(" ; ")}. Corrige-la.` : "";
  return { system: SYSTEM_PROMPT, user: `${data}\nRéponds avec l'outil ${DRESSING_TOOL}.${retry}` };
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
