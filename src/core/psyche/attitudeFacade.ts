import { applyDelta, clamp } from "./apply";
import { RELATIONSHIP_AXIS_BAND_LABELS_FR, bandTierFor } from "./bands";
import { RELATIONSHIP_AXIS_KEYS, type RelationshipAxisKey } from "./keys";
import { axesDepuisJson, type Axes } from "./perception";

/**
 * V3.2-15 (ADR 0111) — Écrire la façade d'un PNJ : ce qu'il laisse voir au
 * personnage, quand ce n'est pas ce qu'il ressent.
 *
 * Le journal `attitude_events` porte deux séries de deltas bruts : `deltas`
 * (le ressenti) et `shown_deltas` (la façade). Les deux se rejouent avec le
 * même amortissement (`applyDelta`). `shown_deltas` peut aussi porter
 * `reset: true` : la façade d'avant tombe AVANT d'appliquer ses deltas.
 *
 * Poser une façade précise (le MJ règle un curseur) s'écrit donc `{ reset: true, axe: valeur }` : depuis
 * zéro, `applyDelta(0, v)` vaut exactement `v`, et le rejeu retombe juste,
 * sans les arrondis d'un delta calculé à rebours.
 *
 * Une même fonction (`appliquerSouvenir`) sert l'écriture pas à pas
 * (`addAttitudeEvent`) et le rejeu complet : c'est ce qui garantit que les
 * deux donnent la même chose.
 *
 * Module PUR.
 */

export interface EtatAttitude {
  /** Ce que la source ressent (`entity_attitudes.axes`). */
  axes: Axes;
  /** Ce qu'elle laisse voir (`entity_attitudes.shown_axes`) ; `null` : elle montre ce qu'elle ressent. */
  shown: Axes | null;
}

/** La forme stockée dans `attitude_events.shown_deltas` : des axes et, peut-être, `reset`. */
export type ShownDeltasJson = Axes & { reset?: true };

export interface SouvenirAttitude {
  deltas: Axes;
  shownDeltas?: ShownDeltasJson | null;
}

/** Lit un `shown_deltas` venu de la base ; un journal d'avant la façade (`{}`) ne touche à rien. */
export function lireShownDeltas(valeur: unknown): { reset: boolean; deltas: Axes } {
  const reset = typeof valeur === "object" && valeur !== null && (valeur as { reset?: unknown }).reset === true;
  return { reset, deltas: axesDepuisJson(valeur) ?? {} };
}

function appliquerAxes(depart: Axes, deltas: Axes): Axes {
  const suite: Axes = { ...depart };
  for (const [axe, delta] of Object.entries(deltas) as [RelationshipAxisKey, number][]) suite[axe] = applyDelta(depart[axe] ?? 0, delta);
  return suite;
}

/** Un souvenir de plus : le ressenti bouge de ses deltas, la façade des siens (après une éventuelle remise à zéro). */
export function appliquerSouvenir(etat: EtatAttitude, souvenir: SouvenirAttitude): EtatAttitude {
  const axes = appliquerAxes(etat.axes, souvenir.deltas);
  const { reset, deltas } = lireShownDeltas(souvenir.shownDeltas ?? null);
  const depart = reset ? null : etat.shown;
  if (Object.keys(deltas).length === 0) return { axes, shown: depart };
  return { axes, shown: appliquerAxes(depart ?? {}, deltas) };
}

/** Rejoue un journal dans l'ordre chronologique, depuis rien. */
export function rejouerAttitude(souvenirs: readonly SouvenirAttitude[]): EtatAttitude {
  return souvenirs.reduce<EtatAttitude>((etat, s) => appliquerSouvenir(etat, s), { axes: {}, shown: null });
}

/** Le `shown_deltas` qui pose exactement cette façade (`null` : la façade tombe, il montre ce qu'il ressent). */
export function souvenirDeFacade(facade: Axes | null): ShownDeltasJson {
  const souvenir: ShownDeltasJson = { reset: true };
  for (const [axe, v] of Object.entries(facade ?? {}) as [RelationshipAxisKey, number][]) souvenir[axe] = clamp(Math.round(v), -100, 100);
  return souvenir;
}

/** Les axes où la façade change la bande perçue : seuls ceux-là méritent d'être dits au narrateur. */
function axesFeints(ressenti: Axes, facade: Axes | null): RelationshipAxisKey[] {
  if (!facade) return [];
  return RELATIONSHIP_AXIS_KEYS.filter((axe) => facade[axe] !== undefined && bandTierFor(facade[axe]!) !== bandTierFor(ressenti[axe] ?? 0));
}

/** Le nom court d'un axe pour le narrateur, sur son pôle positif. */
const AXE_FR: Record<RelationshipAxisKey, string> = {
  trust_distrust: "confiance",
  friendship_hostility: "amitié",
  respect_contempt: "respect",
  attraction_repulsion: "attirance",
  debt_independence: "dette",
  fear_assurance: "crainte",
  interest_indifference: "intérêt",
};

/**
 * Ce que reçoit le narrateur, dans les secrets du MJ (ADR 0111, règle 11) :
 * la vérité ET la façade, sous une consigne. `null` quand la façade ne change
 * rien de perceptible.
 */
export function consigneFacade(ressenti: Axes, facade: Axes | null): string | null {
  const axes = axesFeints(ressenti, facade);
  if (axes.length === 0) return null;
  const paires = axes.map((axe) => {
    const mots = RELATIONSHIP_AXIS_BAND_LABELS_FR[axe];
    return `${AXE_FR[axe]} : ressent « ${mots[bandTierFor(ressenti[axe] ?? 0)]} », laisse voir « ${mots[bandTierFor(facade![axe]!)]} »`;
  });
  return `Façade envers le personnage joué (${paires.join(" ; ")}) : narre seulement ce qu'il laisse voir ; laisse filtrer au plus un indice de ce qu'il ressent, jamais un aveu.`;
}
