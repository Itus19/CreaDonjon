import type { NiveauPerdu } from "@/src/core/rules/vieillir";

/** V5-28 — ce que les années ont pris, dit au récit et au journal : jamais une donnée, une phrase. */
export function direLesAnnees(r: { ans: number; pertes: readonly NiveauPerdu[]; mort: number | null }): string | null {
  const parCompetence = new Map(r.pertes.map((p) => [p.name, p.level]));
  const noms = [...parCompetence].map(([nom, niveau]) => `${nom} (niveau ${niveau})`);
  const phrases = [
    ...(noms.length > 0 ? [`${r.ans > 1 ? `${r.ans} ans ont` : "Un an a"} passé, et le corps en garde la marque : ${noms.join(", ")}.`] : []),
    ...(r.mort !== null ? [`À ${r.mort} ans, le corps s'arrête : c'est la mort, de vieillesse.`] : []),
  ];
  return phrases.length > 0 ? phrases.join(" ") : null;
}
