/**
 * V4-173 (esquisse 4A) — l'écran de la joueuse ne lit le Savoir du chasseur que pour un Chasseur de niveau 3 ou
 * plus. Pur : le serveur revérifie. Ses gestes d'attaque viennent de ses règles (V4-211, `lib/ui/optionsAuJet.ts`).
 */
export function aLeSavoirDuChasseur(classes: readonly { class: { kind: string; key?: string }; level: number; subclass?: { kind: string; key?: string } | null }[]): boolean {
  return classes.some((c) => c.class.kind === "rule" && c.class.key === "ranger" && c.subclass?.kind === "rule" && c.subclass.key === "hunter" && c.level >= 3);
}
