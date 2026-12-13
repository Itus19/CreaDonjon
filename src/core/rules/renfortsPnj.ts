/**
 * V4-176 — les sorts de renfort qu'un PNJ lance en action bonus en solo (Aide
 * divine du prêtre, de l'acolyte, du couatl) : Bénédiction et Sanctuaire,
 * portés en marques sur les lignes de combat (comme `englouti_par:`, ADR 0171).
 *
 * - `benediction:<lanceur>` : +1d4 à ses jets d'attaque et de sauvegarde ;
 *   tenue par un effet de concentration du lanceur, elle tombe avec elle.
 * - `sanctuaire:<lanceur>:<DD>` : qui l'attaque fait d'abord une sauvegarde de
 *   Sagesse contre ce DD, ratée il perd son attaque ; elle tombe quand le
 *   protégé attaque.
 *
 * Module PUR : les dés viennent du serveur (règle 8).
 */

const PREFIXE_BENEDICTION = "benediction:";
const PREFIXE_SANCTUAIRE = "sanctuaire:";

/** La portée de Bénédiction (9 m) et son nombre de cibles. */
export const PORTEE_BENEDICTION = 9;
const CIBLES_BENEDICTION = 3;

export function marqueDeBenediction(lanceurId: string): string {
  return `${PREFIXE_BENEDICTION}${lanceurId}`;
}

/**
 * Les cibles de sa Bénédiction : lui d'abord, puis ses alliés debout à portée (`distance` en mètres ; `null` :
 * sans plan, à portée), les plus proches d'abord, trois en tout.
 */
export function ciblesDeBenediction(lanceurId: string, allies: readonly { id: string; pv: number; distance: number | null }[]): string[] {
  const proches = allies
    .filter((a) => a.id !== lanceurId && a.pv > 0 && (a.distance === null || a.distance <= PORTEE_BENEDICTION + 0.01))
    .sort((a, b) => (a.distance ?? Number.POSITIVE_INFINITY) - (b.distance ?? Number.POSITIVE_INFINITY));
  return [lanceurId, ...proches.map((a) => a.id)].slice(0, CIBLES_BENEDICTION);
}

/** Le d4 qu'ajoute la Bénédiction à un jet (une fois, quel que soit le nombre de marques). */
export function desDeBenediction(conditions: readonly string[]): { count: number; faces: number; label: string }[] {
  return conditions.some((c) => c.startsWith(PREFIXE_BENEDICTION)) ? [{ count: 1, faces: 4, label: "Bénédiction" }] : [];
}

export function marqueDeSanctuaire(lanceurId: string, dd: number): string {
  return `${PREFIXE_SANCTUAIRE}${lanceurId}:${dd}`;
}

/** Le Sanctuaire qui protège cette ligne ; `null` : aucun. */
export function sanctuaireDe(conditions: readonly string[]): { lanceurId: string; dd: number; marque: string } | null {
  for (const c of conditions) {
    if (!c.startsWith(PREFIXE_SANCTUAIRE)) continue;
    const [lanceurId, dd] = c.slice(PREFIXE_SANCTUAIRE.length).split(":");
    if (lanceurId && dd && Number.isInteger(Number(dd))) return { lanceurId, dd: Number(dd), marque: c };
  }
  return null;
}

/** Les marques de Sanctuaire que le protégé perd en attaquant. */
export function sansSanctuaire(conditions: readonly string[]): string[] {
  return conditions.filter((c) => c.startsWith(PREFIXE_SANCTUAIRE));
}
