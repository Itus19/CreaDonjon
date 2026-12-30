import type { CorpsDuFait, Issue, Ref } from "@/src/core/plume/fait";

/** Les morceaux communs aux phrases par défaut (V4-303). */
export type F = CorpsDuFait;
export type Phrases = Readonly<Record<string, (f: F) => string>>;

export const nom = (r: Ref | undefined) => r?.nom ?? "";
export const qui = (f: F) => f.acteur?.nom ?? "Le personnage";
export const quoi = (f: F) => f.moyen?.nom ?? "";
export const reussi = (i: Issue | undefined) => i === "reussite" || i === "critique";
export const contre = (f: F) => `${f.mesures?.total} contre DD ${f.mesures?.dd}`;
/** « JS de Constitution 12 contre DD 10 ». */
export const js = (f: F) => `JS de ${f.sauvegarde ?? quoi(f)} ${contre(f)}`;
export const s = (n: number | undefined) => ((n ?? 0) > 1 ? "s" : "");
/** « (a, b) », ou rien. */
export const parmi = (...morceaux: (string | undefined)[]) => {
  const dits = morceaux.filter((m) => m);
  return dits.length > 0 ? ` (${dits.join(", ")})` : "";
};
/** « : suite », ou rien. */
export const puis = (suite: string | undefined) => (suite ? ` : ${suite}` : "");
