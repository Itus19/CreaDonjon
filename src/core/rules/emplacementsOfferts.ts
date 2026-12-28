/**
 * V3.1-166 (ADR 0076), déplacé en V4-197 pour que le serveur le partage (Égide arcanique, `any_slot`) — pur.
 */

export interface EmplacementOffert {
  niveau: number;
  restants: number;
}

/**
 * Les niveaux d'emplacement qui peuvent payer un sort de niveau de base `base`,
 * encore disponibles : les emplacements ordinaires (total moins dépensés) et la
 * réserve de pacte, qui s'ajoute à son niveau. Un sort mineur (0) n'en demande pas.
 */
export function emplacementsOfferts(p: {
  base: number;
  totaux: Readonly<Record<number, number>>;
  depenses: Readonly<Record<string, number>>;
  pacte: { count: number; slotLevel: number } | null;
  pacteDepense: number;
}): EmplacementOffert[] {
  if (p.base <= 0) return [];
  const parNiveau = new Map<number, number>();
  for (const [niveau, total] of Object.entries(p.totaux)) {
    parNiveau.set(Number(niveau), Math.max(0, total - (p.depenses[niveau] ?? 0)));
  }
  if (p.pacte) {
    parNiveau.set(p.pacte.slotLevel, (parNiveau.get(p.pacte.slotLevel) ?? 0) + Math.max(0, p.pacte.count - p.pacteDepense));
  }
  return [...parNiveau.entries()]
    .filter(([niveau, restants]) => niveau >= p.base && restants > 0)
    .map(([niveau, restants]) => ({ niveau, restants }))
    .sort((a, b) => a.niveau - b.niveau);
}

/**
 * V4-197 (Égide arcanique) — en solo, le niveau d'emplacement que la phrase nomme (« avec un emplacement de niveau 3 »,
 * « un emplacement du 2e niveau », « niveau 4 ») ; `null` si elle n'en dit rien (le moteur prend alors le plus bas).
 */
export function niveauDEmplacementDansLaPhrase(texte: string): number | null {
  const m = /niveau\s+([1-9])\b/i.exec(texte) ?? /\b([1-9])\s*(?:er|re|e|ème|eme)\s+niveau\b/i.exec(texte);
  return m ? Number(m[1]) : null;
}

/**
 * V4-197 (Divination experte) — la clé réservée `spell_slot.below:<plafond>` d'un effet `restore_resource` : rendre le
 * plus haut emplacement dépensé d'un niveau inférieur à `sous` (l'emplacement du sort qui déclenche) et au plus
 * `plafond`. `null` : la clé n'est pas celle-là, ou rien n'est à rendre.
 */
export function emplacementRenduSous(cle: string, sous: number | undefined, depenses: Readonly<Record<string, number>>): number | null {
  const m = /^spell_slot\.below:([1-9])$/.exec(cle);
  if (!m || sous === undefined) return null;
  const plafond = Math.min(Number(m[1]), sous - 1);
  for (let n = plafond; n >= 1; n--) if ((depenses[String(n)] ?? 0) > 0) return n;
  return null;
}
