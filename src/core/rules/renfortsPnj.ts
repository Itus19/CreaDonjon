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
import { parseFormula } from "../formula/parser";
import type { Modifier } from "../schemas/rule-blocks/primitives";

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

/**
 * V4-184 — la Bénédiction d'un PNJ allié sur le personnage : pas de marque (sa fiche ne la lit pas), mais les
 * modificateurs que `characterSheet()` lit comme ceux du sort lancé par un personnage (+1d4 aux attaques et sauvegardes).
 */
export function modificateursDeBenediction(): Modifier[] {
  return [
    { target: "attack", op: "add", value: parseFormula("1d4") },
    { target: "save", op: "add", value: parseFormula("1d4") },
  ];
}

/** Le d4 qu'ajoute la Bénédiction à un jet (une fois, quel que soit le nombre de marques). */
export function desDeBenediction(conditions: readonly string[]): { count: number; faces: number; label: string }[] {
  return conditions.some((c) => c.startsWith(PREFIXE_BENEDICTION)) ? [{ count: 1, faces: 4, label: "Bénédiction" }] : [];
}

/** V4-184 : avec le round de pose, la marque dure une minute (10 rounds, `sanctuairesEchus`). */
export function marqueDeSanctuaire(lanceurId: string, dd: number, round?: number): string {
  return `${PREFIXE_SANCTUAIRE}${lanceurId}:${dd}${round !== undefined ? `:${round}` : ""}`;
}

/** Les rounds d'une minute. */
const UNE_MINUTE = 10;

/** V4-184 : les marques de Sanctuaire dont la minute est passée à ce round (une marque sans round tient). */
export function sanctuairesEchus(conditions: readonly string[], round: number): string[] {
  return conditions.filter((c) => {
    if (!c.startsWith(PREFIXE_SANCTUAIRE)) return false;
    const pose = c.slice(PREFIXE_SANCTUAIRE.length).split(":")[2];
    return pose !== undefined && Number.isInteger(Number(pose)) && round - Number(pose) >= UNE_MINUTE;
  });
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

// ---------------------------------------------------------------------------
// V4-184 : Arme spirituelle (fanatique de secte)
// ---------------------------------------------------------------------------

const PREFIXE_ARME_SPIRITUELLE = "arme_spirituelle:";

/** La portée où l'arme paraît (18 m) ; elle se déplace ensuite de 6 m par tour du lanceur. */
export const PORTEE_ARME_SPIRITUELLE = 18;

/** La marque, sur la ligne du lanceur, de son Arme spirituelle : tenue par sa concentration, elle tombe avec elle. */
export function marqueDArmeSpirituelle(lanceurId: string): string {
  return `${PREFIXE_ARME_SPIRITUELLE}${lanceurId}`;
}

/** Son Arme spirituelle flotte-t-elle encore (sa marque, à son nom) ? */
export function aSonArmeSpirituelle(conditions: readonly string[], lanceurId: string): boolean {
  return conditions.includes(marqueDArmeSpirituelle(lanceurId));
}

/**
 * La frappe de l'arme : une attaque de sort au corps à corps (le bonus de son incantation), 1d8 + le modificateur
 * de sa caractéristique d'incantation en dégâts de force, 1d8 de plus par niveau au-dessus du 2e.
 */
export function attaqueDArmeSpirituelle(p: { bonusAttaque: number; modIncantation: number; niveau?: number | null }): {
  name: string;
  melee: true;
  ranged: false;
  attackBonus: number;
  damage: { count: number; faces: number; bonus: number; type: string }[];
} {
  const niveau = Math.max(2, p.niveau ?? 2);
  return { name: "Arme spirituelle", melee: true, ranged: false, attackBonus: p.bonusAttaque, damage: [{ count: 1 + (niveau - 2), faces: 8, bonus: p.modIncantation, type: "force" }] };
}

/**
 * La cible de l'arme : l'ennemi debout le plus proche du lanceur à 18 m au plus (`distance` en mètres ; `null` :
 * sans plan, à portée), sa cible du tour d'abord. L'arme n'a pas de jeton : elle frappe là où elle paraît.
 */
export function cibleDArmeSpirituelle<T extends { id: string; pv: number; distance: number | null }>(ennemis: readonly T[], prefereeId: string | null): T | null {
  const aPortee = ennemis.filter((e) => e.pv > 0 && (e.distance === null || e.distance <= PORTEE_ARME_SPIRITUELLE + 0.01));
  return aPortee.find((e) => e.id === prefereeId) ?? [...aPortee].sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))[0] ?? null;
}

// ---------------------------------------------------------------------------
// V4-184 : Restauration partielle et Dissipation de la magie (Aide divine du prêtre, du couatl, de la licorne)
// ---------------------------------------------------------------------------

/** Les états que Restauration partielle fait cesser (SRD 5.2.1), du plus grave au moins grave. */
export const ETATS_DE_RESTAURATION = ["paralyzed", "blinded", "poisoned", "deafened"] as const;

/** La portée d'un sort de contact, en mètres. */
const CONTACT = 1.5;

/**
 * L'allié (ou lui-même) qu'il touche pour faire cesser l'état le plus grave ; `distance` `null` : pas de plan, le
 * moteur le tient au contact. `null` : personne à soigner ainsi.
 */
export function cibleDeRestauration(candidats: readonly { id: string; etats: readonly string[]; distance: number | null }[]): { id: string; etat: string } | null {
  for (const etat of ETATS_DE_RESTAURATION) {
    const c = candidats.find((x) => x.etats.includes(etat) && (x.distance === null || x.distance <= CONTACT + 0.01));
    if (c) return { id: c.id, etat };
  }
  return null;
}

/** La portée de Dissipation de la magie, en mètres (120 pieds). */
export const PORTEE_DISSIPATION = 36;

/**
 * L'allié (ou lui-même) sous les effets de sorts du camp adverse qui imposent le plus d'états, à 36 m : les effets à
 * dissiper. `null` : rien qui gêne un allié.
 */
export function cibleDeDissipation(candidats: readonly { id: string; distance: number | null; effets: readonly { instanceId: string; label: string; conditions: readonly string[] }[] }[]): { id: string; effets: { instanceId: string; label: string }[] } | null {
  const genants = candidats
    .filter((c) => c.distance === null || c.distance <= PORTEE_DISSIPATION + 0.01)
    .map((c) => ({ id: c.id, effets: c.effets.filter((e) => e.conditions.length > 0) }))
    .filter((c) => c.effets.length > 0)
    .sort((a, b) => b.effets.reduce((s, e) => s + e.conditions.length, 0) - a.effets.reduce((s, e) => s + e.conditions.length, 0));
  const c = genants[0];
  return c ? { id: c.id, effets: c.effets.map((e) => ({ instanceId: e.instanceId, label: e.label })) } : null;
}
