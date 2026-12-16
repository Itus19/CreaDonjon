import type { PanDeMurTouche } from "@/lib/ui/planCombat";
import { idDuPan } from "@/lib/ui/initiative";
import type { CibleDeJet } from "@/lib/ui/outilDes";

/**
 * V4-179 (esquisse A) — le pan de mur que la table a visé sur le plan
 * (« Viser ce pan ») : l'outil de dés le met en tête de ses cibles. Un seul à
 * la fois, en mémoire de l'onglet (rien n'est lu ni écrit au serveur).
 */
let vise: (PanDeMurTouche & { combatId: string }) | null = null;
const abonnes = new Set<() => void>();

export function viserUnPan(pan: (PanDeMurTouche & { combatId: string }) | null): void {
  vise = pan;
  for (const f of abonnes) f();
}

export function panVise(): (PanDeMurTouche & { combatId: string }) | null {
  return vise;
}

export function abonnerAuPanVise(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** La cible que l'outil de dés propose pour le pan visé de ce combat ; aucune sinon. */
export function cibleDuPanVise(combatId: string, info: (pan: PanDeMurTouche) => string): CibleDeJet[] {
  const p = vise;
  if (!p || p.combatId !== combatId) return [];
  return [{ id: idDuPan(p.objetId, p.rang), label: p.label, info: info(p), ...(p.ca !== null ? { pv: { current: p.restants, max: p.pv } } : {}) }];
}
