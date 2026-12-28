import type { DemandeDePose } from "@/lib/ui/planCombat";

/**
 * V4-209 — le plan déjà à l'écran prend la pose qu'une rangée d'action demande (un sort de zone, une
 * téléportation), au lieu d'en ouvrir un second dans la fiche. En mémoire de l'onglet : rien n'est lu ni écrit
 * au serveur. Un plan s'inscrit pour son combat ; la rangée en choisit un visible et lui confie sa demande.
 */
interface Hote {
  id: string;
  combatId: string;
  /** Affiché en ce moment (une fenêtre repliée ne prend rien). */
  visible: () => boolean;
  /** Amener le plan sous les yeux. */
  montrer: () => void;
}

let hotes: readonly Hote[] = [];
let confiees: ReadonlyMap<string, DemandeDePose> = new Map();
const abonnes = new Set<() => void>();
const prevenir = () => {
  for (const f of abonnes) f();
};

export function abonnerAuxHotes(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Un plan s'inscrit ; rend de quoi se retirer (la demande retourne alors à la rangée, qui ouvre son propre plan). */
export function inscrireUnPlan(hote: Hote): () => void {
  hotes = [...hotes, hote];
  prevenir();
  return () => {
    hotes = hotes.filter((h) => h !== hote);
    prevenir();
  };
}

/** Le plan visible de ce combat, le dernier ouvert d'abord ; `null` : la rangée ouvre le sien. */
export function planPour(combatId: string | null): string | null {
  return combatId === null ? null : (hotes.findLast((h) => h.combatId === combatId && h.visible())?.id ?? null);
}

export function confierLaPose(hoteId: string, demande: DemandeDePose): void {
  const nouvelle = confiees.get(hoteId)?.cle !== demande.cle;
  confiees = new Map(confiees).set(hoteId, demande);
  if (nouvelle) hotes.find((h) => h.id === hoteId)?.montrer();
  prevenir();
}

export function reprendreLaPose(hoteId: string, cle: string): void {
  if (confiees.get(hoteId)?.cle !== cle) return;
  confiees = new Map([...confiees].filter(([id]) => id !== hoteId));
  prevenir();
}

export function poseConfiee(hoteId: string): DemandeDePose | null {
  return confiees.get(hoteId) ?? null;
}
