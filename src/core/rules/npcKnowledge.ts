import { z } from "zod";
import { normalizeForMatching } from "../linker/normalize";

/**
 * V3.2-80 (ADR 0122) — Ce que les PNJ savent du personnage joué.
 *
 * Le miroir des indices (ADR 0118) : un PNJ apprend une facette du
 * personnage (`item:<id>`, `ability:str`…) en le voyant ou par un jet, ou on
 * la lui dit ; il peut aussi croire une rumeur, vraie ou fausse. `claim` est
 * ce qu'il en retient en mots, figé au moment où il l'apprend : un PNJ peut
 * savoir quelque chose qui n'est plus vrai.
 *
 * Tout ceci est un secret du MJ : la personne qui joue ne le lit jamais.
 */

export type KnowledgeSource = "observation" | "told" | "rumour";

export interface KnowledgeFact {
  knowerId: string;
  facet: string | null;
  claim: string | null;
  isTrue: boolean;
  source: KnowledgeSource;
  toldById: string | null;
}

/** Ce qui se voit d'un coup d'œil : les objets portés et non cachés, comme dans l'autre sens (ADR 0118). */
export function visibleFacetsAtSight(gear: { items: readonly { id: string; equipped?: boolean; concealed?: boolean }[] } | null): string[] {
  return (gear?.items ?? []).filter((i) => i.equipped === true && i.concealed !== true).map((i) => `item:${i.id}`);
}

const memeFait = (a: KnowledgeFact, b: KnowledgeFact) => (a.facet !== null ? a.facet === b.facet : b.facet === null && a.claim === b.claim);

/**
 * Un PNJ raconte à un autre ce qu'il sait : l'autre le tient de lui, vrai ou
 * faux, sauf ce qu'il savait déjà. La source d'origine se perd, comme dans la
 * vie : on retient qui nous l'a dit.
 */
export function factsToShare(from: readonly KnowledgeFact[], toKnown: readonly KnowledgeFact[], toId: string): KnowledgeFact[] {
  const out: KnowledgeFact[] = [];
  for (const fait of from) {
    if ([...toKnown, ...out].some((k) => memeFait(k, fait))) continue;
    out.push({ ...fait, knowerId: toId, source: "told", toldById: fait.knowerId });
  }
  return out;
}

/** Une rumeur proposée par le récit : une phrase de 1 à 300 caractères, espaces resserrés ; sinon refusée. */
export function rumourClaim(text: string): string | null {
  const net = text.replace(/\s+/g, " ").trim();
  return net.length >= 1 && net.length <= 300 ? net : null;
}

// --- oublier (V5-40) ----------------------------------------------------------

/** Une chose que ce PNJ ne sait plus du personnage : sa facette, ou son affirmation. */
export const zOubli = z.object({ knowerId: z.string().min(1).max(80), cle: z.string().min(1).max(320) });
export type Oubli = z.infer<typeof zOubli>;
export const OUBLIS_MAX = 60;
const cleDuFait = (f: Pick<KnowledgeFact, "facet" | "claim">): string => f.facet ?? `claim:${f.claim ?? ""}`;

/**
 * Ce qui reste en tête. La ligne n'est pas effacée en base : qui écrit ce qu'un
 * PNJ apprend la trouve toujours, et le temps qui passe ne la lui rend pas.
 */
export const sansLesOublis = (faits: readonly KnowledgeFact[], oublis: readonly Oubli[] | undefined): KnowledgeFact[] =>
  oublis?.length ? faits.filter((f) => !oublis.some((o) => o.knowerId === f.knowerId && o.cle === cleDuFait(f))) : [...faits];

const PETITS_MOTS = new Set(["avec", "dans", "pour", "mais", "plus", "souvenir", "memoire", "efface", "effacer", "oublie", "oublier", "porte", "sait"]);
const motsForts = (texte: string): string[] => normalizeForMatching(texte).split(/[^a-z0-9]+/).filter((m) => m.length > 3 && !PETITS_MOTS.has(m));

/** Le souvenir que la phrase nomme, sinon le dernier appris (avant ce qu'il voit porter, qu'il a sous les yeux) ; `null` : il ne sait plus rien du personnage. `faits` : du plus ancien au plus récent. */
export function souvenirVise(faits: readonly KnowledgeFact[], texte: string): KnowledgeFact | null {
  const dits = new Set(motsForts(texte));
  return faits.findLast((f) => motsForts(f.claim ?? "").some((m) => dits.has(m))) ?? faits.findLast((f) => !f.facet?.startsWith("item:")) ?? faits.at(-1) ?? null;
}

/** La liste gardée, les plus anciens oublis partant les premiers. */
export const oublier = (oublis: readonly Oubli[] | undefined, fait: KnowledgeFact): Oubli[] => [...(oublis ?? []), { knowerId: fait.knowerId, cle: cleDuFait(fait).slice(0, 320) }].slice(-OUBLIS_MAX);
