import type { ActionCommune, ReponseActionCommune } from "@/lib/ui/initiativeApi";

/**
 * V4-66 — les actions communes à la table : l'ordre des boutons et des
 * entrées du menu, et la phrase qui dit ce que le serveur a joué. Pures : la
 * traduction se fait dans le composant (`messages/*.json`).
 */
export const ACTIONS_SANS_CIBLE = ["dodge", "disengage", "dash"] as const satisfies readonly ActionCommune[];

export const CLE_ACTION: Record<ActionCommune, "actionEsquiver" | "actionDesengager" | "actionFoncer" | "actionAider"> = {
  dodge: "actionEsquiver",
  disengage: "actionDesengager",
  dash: "actionFoncer",
  help: "actionAider",
};

/** La clé du résultat et sa valeur d'état : impossible, hors budget, en action bonus, ou joué. */
export function resultatActionCommune(r: Pick<ReponseActionCommune, "enBonus" | "over" | "interdit">): { cle: "actionInterdite" | "actionHorsBudget" | "actionJoueeBonus" | "actionJouee"; etat?: string } {
  if (r.interdit) return { cle: "actionInterdite", etat: r.interdit };
  if (r.over) return { cle: "actionHorsBudget" };
  return { cle: r.enBonus ? "actionJoueeBonus" : "actionJouee" };
}

/** Les entrées du menu d'une ligne (le MJ) : les trois actions, puis « Aider : X » pour chaque allié du même camp. Valeur : `action` ou `help:<id>`. */
export function entreesDuMenu(moi: { id: string; is_ally: boolean }, lignes: readonly { id: string; label: string; is_ally: boolean }[]): { value: string; action: ActionCommune; allie?: { id: string; label: string } }[] {
  return [
    ...ACTIONS_SANS_CIBLE.map((a) => ({ value: a, action: a })),
    ...lignes.filter((l) => l.id !== moi.id && l.is_ally === moi.is_ally).map((l) => ({ value: `help:${l.id}`, action: "help" as const, allie: { id: l.id, label: l.label } })),
  ];
}
