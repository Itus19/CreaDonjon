import type { AnswerSaveRequestInput } from "@/lib/saveRequests/schemas";
import type { RollWindowAction } from "@/lib/rollWindows/schemas";
import { CUNNING_STRIKES } from "@/src/core/schemas/cunningStrikes";
import type { EnvoiInitiative } from "./combatJoueur";
import type { DeSaisiUi } from "./deDeLaTable";
import { REPONSE, danseChoisie, type ReponseChoisie } from "./demande";
import type { ChoixDeDanse } from "./reactionTableApi";
import type { GesteVigilantTable } from "./vigilantApi";

/**
 * V4-203 — ce que la carte commune rend (`ReponseChoisie`) vers le corps que la route de chaque genre attend déjà.
 * Pur : aucune route ne change, aucun dé n'est lancé ici (règle 8).
 */

const desNus = (r: ReponseChoisie): readonly DeSaisiUi[] | undefined => (r.vraiDe?.genre === "nu" ? r.vraiDe.des : undefined);

export function corpsDeSauvegarde(r: ReponseChoisie): AnswerSaveRequestInput {
  return r.vraiDe?.genre === "d20" ? { mode: "die", natural: r.vraiDe.natural, modifierIncluded: r.vraiDe.modificateurInclus } : { mode: "roll" };
}

export function corpsDInitiative(r: ReponseChoisie): EnvoiInitiative {
  const choisies = r.choix.options ?? [];
  const de = r.vraiDe?.genre === "d20" ? ({ mode: "die", natural: r.vraiDe.natural, modifierIncluded: r.vraiDe.modificateurInclus } as const) : ({ mode: "roll" } as const);
  return choisies.length > 0 ? { ...de, choisies } : de;
}

/** `ligne` : ma ligne de la fenêtre, `null` quand le MJ n'en a aucune (il ne peut que continuer). */
export function gesteDeFenetre(r: ReponseChoisie, ligne: number | null): RollWindowAction {
  if (r.cle === REPONSE.continuer || ligne === null) return { action: "continue" };
  if (r.cle !== REPONSE.agir) return { action: "answer", index: ligne, use: false };
  const strikes = CUNNING_STRIKES.filter((f) => r.choix.frappes?.includes(f));
  // La seconde cible du Croc-en-jambe, ou l'autre créature que la suite vise.
  const seconde = r.choix.seconde?.[0] ?? r.choix.cible?.[0];
  const apres = r.choix.apres?.[0];
  return { action: "answer", index: ligne, use: true, ...(strikes.length > 0 ? { strikes } : {}), ...(seconde ? { second_target: seconde } : {}), ...(apres ? { after: apres } : {}) };
}

export function corpsDOpportunite(r: ReponseChoisie): { frapper: boolean; tableDice?: readonly DeSaisiUi[] } {
  const des = desNus(r);
  return { frapper: r.cle === REPONSE.agir, ...(des ? { tableDice: des } : {}) };
}

export function corpsDeReaction(r: ReponseChoisie): { reagir: boolean; tableDice?: readonly DeSaisiUi[]; danse?: ChoixDeDanse; soigne?: string } {
  // Refuser une danse se dit au serveur comme une danse où personne ne bouge.
  if (r.cle !== REPONSE.agir) return { reagir: false, ...(r.choix.barde ? { danse: { barde: "rester", allie: null } } : {}) };
  const des = desNus(r);
  const soigne = r.choix.soigne?.[0];
  return { reagir: true, ...(des ? { tableDice: des } : {}), ...(r.choix.barde ? { danse: danseChoisie(r.choix) } : {}), ...(soigne ? { soigne } : {}) };
}

export function corpsDeChute(r: ReponseChoisie): { resolution: "rouler" | "poser" } | { resolution: "saisir"; total: number } {
  if (r.cle === REPONSE.poser) return { resolution: "poser" };
  return r.vraiDe?.genre === "total" ? { resolution: "saisir", total: r.vraiDe.total } : { resolution: "rouler" };
}

/** Une demande reçue se répond ; une offre se propose à l'allié choisi, s'annule ou se garde. */
export function gesteDeVigilant(v: { demande?: { allieId: string }; offre?: { ligneId: string } }, r: ReponseChoisie): GesteVigilantTable | null {
  if (v.demande) return { kind: "repondre", allieId: v.demande.allieId, accepte: r.cle === REPONSE.accepter };
  if (!v.offre) return null;
  const { ligneId } = v.offre;
  if (r.cle === REPONSE.annuler) return { kind: "annuler", ligneId };
  return r.cle === REPONSE.passer ? { kind: "garder", ligneId } : { kind: "demander", ligneId, allieId: r.cle };
}
