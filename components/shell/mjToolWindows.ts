import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { NaissanceProposee } from "@/src/server/services/naissanceChoisie";
import type { CampaignSummaryView } from "./CampaignsPanel";
import type { PartyMemberProbabilities } from "@/src/server/services/partyProbabilities";
import type { EncounterBudgetRow } from "@/src/core/rules/encounter";
import type { EncounterMonsterSummary, MonstreInitiative } from "@/src/server/services/encounters";
import type { CampaignEncounterRow } from "@/src/server/repos/encounters";
import type { EncounterPartyMember } from "@/src/server/services/encounterWorkshop";
import type { CombatDetail } from "@/src/server/services/combats";
import type { CombatRow } from "@/src/server/repos/combats";
import type { CalendarConfigInput } from "@/src/core/schemas/calendar";
import type { ReglesActivesData } from "@/src/server/services/reglesActives";
import type { PublicationData } from "@/src/server/services/publication";
import type { GeneratorToolWindowData } from "@/src/server/services/generators";
import type { NotebookWorkspaceData } from "@/src/server/services/sharedNotes";
import type { TablePc } from "@/src/server/services/tableParty";
import type { VueDesAfflictions } from "@/src/server/services/afflictionsDuMj";
import type { VueDuMilieu } from "@/src/server/services/milieuALaTable";

/**
 * Forme JSON d'une fenetre d'outil MJ (retour utilisateur, V2-M7 suite) —
 * meme profil que `EntityWindowData`/`RuleEntryDetail` : recuperee par
 * `GET /api/worlds/[worldSlug]/mj/[tool]/window` (`DesktopWindowsProvider`),
 * rendue par `MjToolWindowContent.tsx`. Un seul champ `tool` discrimine
 * l'union plutot qu'une route/un composant par outil — les neuf outils
 * partagent la meme plomberie de fenetre.
 *
 * "Un monde = une campagne" (V2-G1, `CampaignsPanel.tsx`) : au plus une
 * campagne par monde desormais — les outils qui en dependent (probabilites/
 * rencontres/initiative) ne portent donc jamais de selecteur de campagne
 * ici, contrairement aux anciennes pages qui geraient encore un `?campagne=`
 * pour d'anciens mondes multi-campagnes (cas hors perimetre de ce ticket,
 * jamais cree par l'application depuis V2-G1).
 */
export type MjToolWindowData =
  | { tool: "chat"; campaignId: string | null }
  | {
      tool: "gestion-campagne";
      defaultRulesetId: string | null;
      campaigns: CampaignSummaryView[];
      worldEntities: { id: string; name: string }[];
      grantableEntities: { id: string; name: string }[];
      canUseSoloMode: boolean;
      canManage: boolean;
    }
  | { tool: "journal-historique"; isGm: boolean }
  | { tool: "probabilites"; hasCampaign: boolean; party: PartyMemberProbabilities[] }
  | {
      tool: "rencontres";
      hasCampaign: boolean;
      campaignId: string | null;
      budgetTable: EncounterBudgetRow[] | null;
      budgetIsFallback: boolean;
      monsters: EncounterMonsterSummary[];
      savedEncounters: CampaignEncounterRow[];
      /** V3.1-44 : les PJ de la campagne, leur niveau et leur part du budget. */
      party: EncounterPartyMember[];
    }
  | {
      tool: "initiative";
      hasCampaign: boolean;
      campaignId: string | null;
      initialCombat: CombatDetail | null;
      savedCombats: CombatRow[];
      pcOptions: { id: string; name: string }[];
      monsters: MonstreInitiative[];
      conditions: string[];
      /** V4-124 : les états qui demandent leur source, d'après leur fiche. */
      etatsASource: string[];
    }
  | { tool: "creation-personnage"; worldId: string; fois: FoiProposee[]; naissance: NaissanceProposee | null }
  | { tool: "calendrier"; calendar: CalendarConfigInput }
  | { tool: "personnalisation"; mode: string; contrast: string; backgroundRef: string; backgroundAvailableModes: string[]; bgBlur: number }
  | ({ tool: "regles-actives" } & ReglesActivesData)
  | ({ tool: "publication" } & PublicationData)
  | { tool: "generateurs"; entityId: string; tools: GeneratorToolWindowData[] }
  | ({ tool: "notes" } & NotebookWorkspaceData)
  | { tool: "calendrier-reel"; campaignId: string | null }
  | { tool: "livre-de-sessions"; campaignId: string | null; calendar: CalendarConfigInput; currentUserId: string }
  /** V3.1-34 : l'outil Table — les PJ de la campagne, et les noms d'états du ruleset pour « + état ». */
  | { tool: "table"; campaignId: string | null; party: TablePc[]; conditions: string[] }
  /** V4-94 : les afflictions de la table, lues pour le MJ (null : pas de campagne ou pas MJ). */
  | { tool: "afflictions"; campaignId: string | null; vue: VueDesAfflictions | null }
  /** V4-92 : les dangers du milieu de la scène, lus pour le MJ (null : pas de campagne ou pas MJ). */
  | { tool: "milieu"; campaignId: string | null; vue: VueDuMilieu | null };

export function isMjToolWindowData(data: unknown): data is MjToolWindowData {
  return !!data && typeof data === "object" && "tool" in data;
}
