import type { ActivationsPanelProps } from "./ActivationsPanel";
import type { SheetApiResponse } from "./ficheCalculee";
import { nombresDeLaFiche } from "@/lib/ui/activationFiche";
import { sortsJouables } from "@/lib/ui/lancerSort";

/**
 * Le panneau des activations (aptitudes, sorts qui convoquent, posent une zone,
 * téléportent…) d'après la fiche calculée par le serveur. Partagé par la fiche
 * de la table (`PlayableCharacterSheet`) et, V4-166, le volet de l'écran de
 * bataille (`FicheJouableSolo` avec `jetsALaTable`) : sans lui, le volet ne
 * pouvait ni convoquer, ni poser une zone, ni se téléporter.
 * Rien n'est lu ici : tout vient de ce que la fiche a déjà chargé. `null` tant
 * que la fiche calculée n'est pas arrivée.
 */
export function activationsDeLaFiche(p: {
  /** La réponse de `/api/entities/:id/sheet` (la fiche de la table et celle du solo la typent chacune ; seuls ces champs comptent). */
  remote: Pick<SheetApiResponse, "sheet" | "runtimeState" | "effects" | "spellActivations"> | null;
  entityId: string;
  campaignId: string | null;
  estMj: boolean;
  niveauTotal: number;
  nomDuSort: (cle: string) => string;
  apresActivation: () => void;
  busy: boolean;
}): ActivationsPanelProps | null {
  const fiche = p.remote?.sheet;
  if (!fiche || !p.remote) return null;
  const runtimeState = p.remote.runtimeState.state;
  return {
    entityId: p.entityId,
    campaignId: p.campaignId,
    estMj: p.estMj,
    ressources: fiche.resources ?? [],
    features: fiche.features,
    utilises: runtimeState?.resources ?? {},
    nombres: nombresDeLaFiche({
      niveau: p.niveauTotal,
      bonusMaitrise: fiche.proficiencyBonus,
      modificateurs: {
        str: fiche.abilities.str.mod,
        dex: fiche.abilities.dex.mod,
        con: fiche.abilities.con.mod,
        int: fiche.abilities.int.mod,
        wis: fiche.abilities.wis.mod,
        cha: fiche.abilities.cha.mod,
      },
      ddDeSort: fiche.spellcasting?.saveDc ?? null,
      porteeSortMineur: fiche.cantripRangeBonusM,
    }),
    effets: p.remote.effects ?? [],
    sorts: sortsJouables(p.remote.spellActivations, p.nomDuSort),
    emplacements: {
      totaux: fiche.spellcasting?.slots ?? {},
      depenses: runtimeState?.spell_slots_used ?? {},
      pacte: fiche.spellcasting?.pactSlots ?? null,
      pacteDepense: runtimeState?.pact_slots_used ?? 0,
    },
    actionsBonus: fiche.bonusActionOptions,
    apresActivation: p.apresActivation,
    busy: p.busy,
  };
}
