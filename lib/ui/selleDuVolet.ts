import { lireSelle, montureDressee } from "@/src/core/rules/combatsParticuliers";

/**
 * V4-188 (esquisse 1A) — ce que la ligne « Monter… » du volet montre pour la
 * créature affichée : à pied, les montures possibles (dressées d'abord ; le
 * serveur vérifie la taille et la distance) ; en selle, sa monture et si elle
 * est contrôlée (les pastilles Foncer / Se désengager / Esquiver) ; monture,
 * son cavalier (la bascule Contrôlée / Libre du MJ).
 */
export type SelleDuVolet =
  | { kind: "a_pied"; montures: { id: string; label: string }[] }
  | { kind: "cavalier"; monture: { id: string; label: string }; controlee: boolean }
  | { kind: "monture"; cavalier: { id: string; label: string }; controlee: boolean };

type LigneLue = { id: string; label: string; conditions: unknown; hpCurrent?: number | null; objetDeSort?: boolean };

const etatsDe = (c: unknown): string[] => (Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : []);

export function selleDuVolet(lignes: readonly LigneLue[], participantId: string): SelleDuVolet | null {
  const moi = lignes.find((l) => l.id === participantId);
  if (!moi) return null;
  const selle = lireSelle(etatsDe(moi.conditions));
  if (selle) {
    const autre = lignes.find((l) => l.id === selle.autreId);
    if (!autre) return null;
    if (selle.role === "cavalier") {
      const sienne = lireSelle(etatsDe(autre.conditions));
      return { kind: "cavalier", monture: { id: autre.id, label: autre.label }, controlee: sienne?.role === "monture" && sienne.controlee };
    }
    return { kind: "monture", cavalier: { id: autre.id, label: autre.label }, controlee: selle.controlee };
  }
  const montures = lignes
    .filter((l) => l.id !== moi.id && !l.objetDeSort && (l.hpCurrent ?? 1) > 0 && !lireSelle(etatsDe(l.conditions)))
    .sort((a, b) => Number(montureDressee(b.label)) - Number(montureDressee(a.label)))
    .map((l) => ({ id: l.id, label: l.label }));
  return { kind: "a_pied", montures };
}

/**
 * V4-188 (esquisse 1A) — l'ordre du tour affiché : une monture contrôlée passe
 * sous la ligne de son cavalier, en retrait (elle n'a plus de tour à elle ; le
 * serveur la saute). Les drapeaux `actif` déjà calculés ne bougent pas.
 */
export function montureSousSonCavalier<E extends { participant: { id: string; conditions: unknown }; second: boolean }>(entrees: readonly E[]): (E & { enRetrait: boolean })[] {
  const monturesDe = new Map<string, E>();
  for (const e of entrees) {
    const s = e.second ? null : lireSelle(etatsDe(e.participant.conditions));
    if (s?.role === "monture" && s.controlee && entrees.some((x) => !x.second && x.participant.id === s.autreId)) monturesDe.set(s.autreId, e);
  }
  const placees = new Set([...monturesDe.values()]);
  return entrees.flatMap((e) => {
    if (placees.has(e)) return [];
    const monture = e.second ? undefined : monturesDe.get(e.participant.id);
    return [{ ...e, enRetrait: false }, ...(monture ? [{ ...monture, enRetrait: true }] : [])];
  });
}
