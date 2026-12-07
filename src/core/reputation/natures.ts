import type { RelationshipAxisKey, WorldviewPoleKey } from "../psyche/keys";

/**
 * V3.2-166 (ADR 0136, specs/reputation.md §2.1) — Les natures d'un haut fait.
 *
 * Une liste fermée : la narration en choisit une, le moteur ne devine jamais
 * une nature d'après un texte. Chaque nature porte, en données :
 * - sa gravité par défaut et le plafond qu'une proposition de l'IA peut
 *   demander (jamais `legendaire`, qui ne naît que du moteur) ;
 * - ses `valeurs` : le sens dans lequel l'acte tire chaque pôle de
 *   `worldview` (+1 : vers le premier pôle du nom, `order` dans
 *   `order_freedom`). Un PNJ qui tient au pôle opposé le juge mal (V3.2-168) ;
 * - ses `axes` : la réaction d'un auditeur neutre (signe et poids relatif),
 *   que le jugement module ;
 * - sa phrase, d'après laquelle le moteur écrit le résumé (jamais le texte de l'IA).
 *
 * Module PUR.
 */

export const DEED_KINDS = [
  "meurtre",
  "agression",
  "vol",
  "escroquerie",
  "menace",
  "trahison",
  "profanation",
  "sauvetage",
  "guerison",
  "charite",
  "protection",
  "service_rendu",
  "complot_dejoue",
  "clemence",
  "liberation",
  "monstre_vaincu",
  "victoire",
  "prodige",
  "humiliation",
] as const;
export type DeedKind = (typeof DEED_KINDS)[number];

export const DEED_GRAVITIES = ["mineur", "notable", "marquant", "legendaire"] as const;
export type DeedGravity = (typeof DEED_GRAVITIES)[number];

/** Le rang d'une gravité, pour comparer (0 : mineur). */
export const rangDeGravite = (g: DeedGravity): number => DEED_GRAVITIES.indexOf(g);

export interface NatureDuHautFait {
  gravite: DeedGravity;
  plafondIa: Exclude<DeedGravity, "legendaire">;
  valeurs: Partial<Record<WorldviewPoleKey, number>>;
  axes: Partial<Record<RelationshipAxisKey, number>>;
  /** Le verbe, sans sujet : « a tué Bram ». */
  phrase: (victime: string | null) => string;
}

const qui = (v: string | null, defaut: string) => v ?? defaut;

export const NATURES: Record<DeedKind, NatureDuHautFait> = {
  meurtre: { gravite: "marquant", plafondIa: "marquant", valeurs: { peace_force: -1, order_freedom: -0.5 }, axes: { fear_assurance: 1, trust_distrust: -1, friendship_hostility: -0.5 }, phrase: (v) => `a tué ${qui(v, "quelqu'un")}` },
  agression: { gravite: "notable", plafondIa: "marquant", valeurs: { peace_force: -1 }, axes: { fear_assurance: 1, trust_distrust: -0.5 }, phrase: (v) => `a frappé ${qui(v, "quelqu'un")}` },
  vol: { gravite: "notable", plafondIa: "marquant", valeurs: { order_freedom: -1, wealth_honor: 0.5 }, axes: { trust_distrust: -1, respect_contempt: -0.5 }, phrase: (v) => (v ? `a volé ${v}` : "a commis un vol") },
  escroquerie: { gravite: "notable", plafondIa: "marquant", valeurs: { wealth_honor: 1, order_freedom: -0.5 }, axes: { trust_distrust: -1 }, phrase: (v) => `a escroqué ${qui(v, "quelqu'un")}` },
  menace: { gravite: "mineur", plafondIa: "notable", valeurs: { peace_force: -0.5 }, axes: { fear_assurance: 1, friendship_hostility: -0.5 }, phrase: (v) => `a menacé ${qui(v, "quelqu'un")}` },
  trahison: { gravite: "marquant", plafondIa: "marquant", valeurs: { wealth_honor: 1, individual_collective: 1 }, axes: { trust_distrust: -1, respect_contempt: -1 }, phrase: (v) => `a trahi ${qui(v, "les siens")}` },
  profanation: { gravite: "marquant", plafondIa: "marquant", valeurs: { sacred_profane: -1 }, axes: { respect_contempt: -1, friendship_hostility: -0.5 }, phrase: () => "a profané un lieu sacré" },
  sauvetage: { gravite: "marquant", plafondIa: "marquant", valeurs: { mercy_justice: 1, individual_collective: -0.5 }, axes: { trust_distrust: 1, friendship_hostility: 1, respect_contempt: 0.5 }, phrase: (v) => `a sauvé ${qui(v, "une vie")}` },
  guerison: { gravite: "notable", plafondIa: "notable", valeurs: { mercy_justice: 1 }, axes: { friendship_hostility: 1, trust_distrust: 0.5 }, phrase: (v) => `a soigné ${qui(v, "un blessé")}` },
  charite: { gravite: "notable", plafondIa: "notable", valeurs: { individual_collective: -1, wealth_honor: -0.5 }, axes: { friendship_hostility: 1, respect_contempt: 0.5 }, phrase: (v) => (v ? `a fait la charité à ${v}` : "a fait la charité") },
  protection: { gravite: "notable", plafondIa: "marquant", valeurs: { mercy_justice: 0.5, peace_force: -0.5 }, axes: { trust_distrust: 1, respect_contempt: 0.5 }, phrase: (v) => `a protégé ${qui(v, "quelqu'un")}` },
  service_rendu: { gravite: "notable", plafondIa: "notable", valeurs: { individual_collective: -0.5 }, axes: { trust_distrust: 1, respect_contempt: 0.5 }, phrase: (v) => (v ? `a rendu service à ${v}` : "a rendu un service") },
  complot_dejoue: { gravite: "marquant", plafondIa: "marquant", valeurs: { order_freedom: 1 }, axes: { respect_contempt: 1, trust_distrust: 0.5 }, phrase: () => "a déjoué un complot" },
  clemence: { gravite: "notable", plafondIa: "notable", valeurs: { mercy_justice: 1, peace_force: 0.5 }, axes: { friendship_hostility: 0.5, respect_contempt: 0.5 }, phrase: (v) => `a épargné ${qui(v, "un vaincu")}` },
  liberation: { gravite: "marquant", plafondIa: "marquant", valeurs: { order_freedom: -1, mercy_justice: 0.5 }, axes: { friendship_hostility: 1, respect_contempt: 0.5 }, phrase: (v) => (v ? `a libéré ${v}` : "a libéré des captifs") },
  monstre_vaincu: { gravite: "notable", plafondIa: "marquant", valeurs: { peace_force: -0.5, individual_collective: -0.5 }, axes: { respect_contempt: 1, fear_assurance: 0.5 }, phrase: (v) => `a abattu ${qui(v, "une bête")}` },
  victoire: { gravite: "notable", plafondIa: "marquant", valeurs: { peace_force: -1 }, axes: { respect_contempt: 1, fear_assurance: 0.5 }, phrase: (v) => `a abattu ${qui(v, "un agresseur")}, qui l'attaquait` },
  prodige: { gravite: "mineur", plafondIa: "notable", valeurs: { tradition_progress: -0.5 }, axes: { fear_assurance: 0.5, interest_indifference: 1 }, phrase: () => "a lancé un sort en public" },
  humiliation: { gravite: "mineur", plafondIa: "notable", valeurs: { peace_force: -0.5, wealth_honor: -0.5 }, axes: { respect_contempt: 0.5, fear_assurance: 0.5 }, phrase: (v) => `a humilié ${qui(v, "quelqu'un")} en public` },
};

export function phraseDuHautFait(kind: DeedKind, victime: string | null): string {
  return NATURES[kind].phrase(victime);
}
