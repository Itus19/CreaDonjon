import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { CLE_DEMANDE_VIGILANT, CLE_OFFRE_VIGILANT, fenetreVigilantOuverte, offreAMontrer, partenairesVigilant, type LigneVigilant } from "@/src/core/rules/vigilant";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { VueVigilant } from "@/src/server/services/vigilantTable";

/** La ligne telle que le noyau la lit (même lecture que le serveur : `ligneVigilant`). */
function enLigneVigilant(l: CombatParticipantRow): LigneVigilant {
  return { id: l.id, label: l.label, initiative: l.initiative, isAlly: l.is_ally, conditions: Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : [], hidden: l.hidden_from_players };
}

/**
 * V4-191 (esquisse 4), sorti de l'écran par V4-203 — ce que Vigilant attend du MJ tant que la fenêtre de l'échange est
 * ouverte : l'offre d'une ligne (il a demandé à voix haute : le serveur échange sans demande d'accord) et la
 * demande reçue par un PNJ allié. Même forme que la vue de la joueuse. Pur : tout vient des lignes déjà lues.
 */
export function vigilantDesLignes(lignes: readonly CombatParticipantRow[], combat: Pick<CombatRow, "status" | "round" | "turn_index">): { ligne: CombatParticipantRow; vue: VueVigilant }[] {
  if (!fenetreVigilantOuverte(combat)) return [];
  return lignes.flatMap((ligne) => {
    const once = turnUsageOf(ligne.turn_usage).once;
    const demandeur = once[CLE_DEMANDE_VIGILANT] ? lignes.find((l) => l.id === once[CLE_DEMANDE_VIGILANT]) : undefined;
    const vues: VueVigilant[] = [];
    if (demandeur) vues.push({ demande: { allieId: ligne.id, de: { id: demandeur.id, label: demandeur.label, initiative: demandeur.initiative }, monInitiative: ligne.initiative } });
    // V4-166 : sans personne avec qui échanger, l'offre ne se montre pas.
    const lues = lignes.map(enLigneVigilant);
    if (once[CLE_OFFRE_VIGILANT] && offreAMontrer(lues, ligne.id)) {
      const partenaires = partenairesVigilant(lues, ligne.id).map((p) => ({ ...p, pnj: false }));
      vues.push({ offre: { ligneId: ligne.id, monInitiative: ligne.initiative, attente: null, partenaires } });
    }
    return vues.map((vue) => ({ ligne, vue }));
  });
}
