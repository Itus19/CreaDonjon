import "server-only";
import type { FaitNarrable, Ref } from "@/src/core/plume/fait";
import { dire, recevoir } from "@/src/server/services/recueilDesFaits";
import type { WorldCapabilities } from "@/src/core/rules/capacitesDeMonde";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estUnPiedDuSac } from "@/src/core/nature/sac";
import type { Database, Json } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import type { PalierDeVie } from "@/src/core/rules/servicesSrd";
import type { SceneState } from "@/src/core/rules/scene";
import type { PriceListGroup } from "@/src/core/schemas/blocks/priceList";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import {
  NOURRITURE_QUOTA_KG,
  PORTIONS,
  apportDeLAchat,
  apportDuRepos,
  apportsDuTexte,
  consommer,
  finirLesJournees,
  sorteDeVivre,
  survieDuJour,
  type Apport,
  type SurvieEtat,
} from "@/src/core/rules/survival";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { serverRng } from "@/src/server/services/rng";
import { mangerDuSac } from "@/src/server/services/plantes";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/** La source du journal : les repas et les fins de journée de la survie. */
export const SURVIVAL_SOURCE = "survival";

/**
 * V3.2-106 — La faim et la soif, côté serveur : ce qui lit le réglage, le
 * sac et la fiche, lance la sauvegarde (règle 8) et écrit. Les règles
 * elles-mêmes vivent dans `src/core/rules/survival.ts`.
 *
 * Coût (docs/QUOTAS.md) : une lecture des réglages par tour solo hors
 * combat ; quand la survie est allumée, une lecture du sac au repos long
 * (et une écriture s'il porte une ration), une lecture et une écriture de
 * l'état de la fiche les jours où l'Épuisement monte, un événement de
 * journal les tours où l'on mange, boit ou passe minuit.
 */
export async function survieActive(supabase: TypedClient, campaignId: string): Promise<boolean> {
  return parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId)).solo_hunger_thirst;
}

/** V4-97 — les réglages de la vie quotidienne du tour, en une lecture : la faim et la soif, et le train de vie. */
export async function reglagesDeVie(supabase: TypedClient, campaignId: string): Promise<{ survie: boolean; trainDeVie: PalierDeVie | null }> {
  const reglages = parseTableSettings(await getCampaignTableSettingsRaw(supabase, campaignId));
  return { survie: reglages.solo_hunger_thirst, trainDeVie: reglages.solo_lifestyle };
}

/** La sauvegarde de Constitution de la malnutrition : le dé du serveur, le modificateur de la fiche. */
export function jetDeConstitution(mod: number): () => number {
  return () => serverRng.nextInt(20) + 1 + mod;
}

/** `cueilli` (V4-76) : à défaut de ration, ce qu'on a cueilli ou pris et qu'on sait bon à manger, en portions d'un repas. */
function vivresPortes(sac: InventoryBlockData | null): { ration: string | null; cueilli: { id: string; nom: string; portions: number } | null; outre: boolean } {
  let ration: string | null = null;
  let cueilli: { id: string; nom: string; portions: number } | null = null;
  let outre = false;
  for (const item of sac?.items ?? []) {
    if (item.qty <= 0) continue;
    if (item.wild?.known && item.wild.edible && !estUnPiedDuSac(item) && "label" in item && item.qty >= 1 && (!cueilli || item.qty > cueilli.portions)) cueilli = { id: item.id, nom: item.label, portions: Math.floor(item.qty) };
    const nom = "label" in item ? item.label : item.ref.kind === "rule" ? item.ref.key : "";
    const sorte = sorteDeVivre(nom);
    if (sorte === "ration" && ration === null) ration = item.id;
    if (sorte === "outre") outre = true;
  }
  return { ration, cueilli, outre };
}

/**
 * Avant que l'horloge avance : les journées que d'autres chemins ont fait
 * passer (le bouton « Repos long », la fin d'un combat), puis ce que le tour
 * fait manger et boire — le texte du joueur, un plat acheté, et au repos
 * long une ration et l'outre si le personnage en porte. Une ration mangée
 * sort du sac (« Annuler ce tour » le remet, comme tout le sac).
 */
export async function repasDuTour(
  supabase: TypedClient,
  params: {
    etat: SurvieEtat | undefined;
    jour: number;
    texte: string;
    achat: PriceListGroup | null;
    dort: boolean;
    entityId: string;
    campaignId: string;
    callerId: string;
    jetCon: () => number;
    /** V4-172 (Autosubsistance) : les capacités de monde du personnage (`sustenance.none`). */
    capacites?: WorldCapabilities;
    /** V4-303 : le personnage, pour les faits typés. */
    acteur?: Ref;
    /** V4-77 : où et quand, pour la plante prise pour une autre qu'on avale ; son monde apprend son vrai nom. */
    plantes: { worldId: string; scene: Pick<SceneState, "time" | "locationId"> };
  }
): Promise<{ etat: SurvieEtat; epuisement: number; faits: string[]; repas: Apport }> {
  const journees: FaitNarrable[] = [];
  const rattrapage = finirLesJournees(params.etat ?? survieDuJour(params.jour), params.jour, params.jetCon, params.capacites, journees);
  const acteur = params.acteur;
  recevoir(journees.map((f) => ({ ...f, ...(acteur ? { acteur } : {}) })));
  let etat = rattrapage.etat;
  const faits = [...rattrapage.faits];
  const repas: Apport = repasEcrit(params.texte, params.achat) ?? { eauL: 0, nourritureKg: 0 };
  etat = consommer(etat, repas);
  if (params.dort) {
    const sac = await readInventorySnapshot(supabase, params.entityId);
    const porte = vivresPortes(sac);
    const apport = apportDuRepos(etat, { ration: porte.ration !== null || porte.cueilli !== null, outre: porte.outre });
    if (apport.nourritureKg > 0 && porte.ration) {
      const systeme = await readCurrencySystemForEntity(supabase, { entityId: params.entityId, campaignId: params.campaignId });
      const mange = await applyTrade(supabase, { entityId: params.entityId, trade: { give: [{ kind: "item", itemId: porte.ration, qty: 1 }], receive: [] }, actorUserId: params.callerId, system: systeme });
      if ("error" in mange || "status" in mange) {
        console.error("Ration du repos long non retirée du sac", params.entityId, mange);
      } else {
        etat = consommer(etat, { nourritureKg: PORTIONS.ration });
        repas.nourritureKg += PORTIONS.ration;
        faits.push(dire({ sorte: "repas_du_soir", ...(acteur ? { acteur } : {}), moyen: { cle: "ration", nom: "une ration est mangée" } }));
      }
    } else if (apport.nourritureKg > 0 && porte.cueilli) {
      // V4-76 : seulement ce qui manque à la journée, dans ce que le personnage a cueilli.
      const qty = Math.min(porte.cueilli.portions, Math.ceil((NOURRITURE_QUOTA_KG - etat.nourritureKg) / PORTIONS.repas));
      const suites = await mangerDuSac(supabase, { ...params.plantes, campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, itemId: porte.cueilli.id, portions: qty });
      if (suites !== null) {
        etat = consommer(etat, { nourritureKg: qty * PORTIONS.repas });
        repas.nourritureKg += qty * PORTIONS.repas;
        faits.push(dire({ sorte: "cueillette_mangee", ...(acteur ? { acteur } : {}), moyen: { cle: porte.cueilli.id, nom: porte.cueilli.nom }, mesures: { quantite: qty } }), ...suites);
      }
    }
    if (apport.eauL > 0) {
      etat = consommer(etat, { eauL: apport.eauL });
      repas.eauL += apport.eauL;
      faits.push(dire({ sorte: "repas_du_soir", ...(acteur ? { acteur } : {}), moyen: { cle: "outre", nom: "l'outre est bue" } }));
    }
  }
  return { etat, epuisement: rattrapage.epuisement, faits, repas };
}

/** Ce que le tour fait manger et boire d'après le texte du joueur et un plat acheté ; `null` s'il n'y a ni l'un ni l'autre. */
export function repasEcrit(texte: string, achat: PriceListGroup | null): Apport | null {
  const apports = [apportsDuTexte(texte), apportDeLAchat(achat)].filter((a): a is Apport => a !== null);
  if (apports.length === 0) return null;
  return { eauL: apports.reduce((t, a) => t + a.eauL, 0), nourritureKg: apports.reduce((t, a) => t + a.nourritureKg, 0) };
}

/**
 * Après l'écriture de la scène : l'Épuisement que les journées ont coûté,
 * et le journal de ce que la survie a compté. Le repas lui-même s'écrit même
 * quand la survie est coupée (sans rien compter) : les chiffres de fin de
 * partie (V3.2-98) comptent les repas du journal.
 */
export async function ecrireSurvie(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; repas: Apport | null; bilan: { etat: SurvieEtat; epuisement: number; faits: string[] } | null }
): Promise<void> {
  const bilan = params.bilan;
  if (bilan && bilan.epuisement > 0) {
    const avant = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { exhaustion: Math.min(6, avant.exhaustion + bilan.epuisement) },
      note: "Faim et soif",
      actor: "system",
      actorUserId: params.callerId,
    });
  }
  const aRepas = params.repas !== null && (params.repas.eauL > 0 || params.repas.nourritureKg > 0);
  if (!aRepas && (bilan?.faits.length ?? 0) === 0) return;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await insertSessionEvent(supabase, {
    sessionId,
    seq: await nextEventSeq(supabase, sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    payload: {
      __v: 1,
      source: SURVIVAL_SOURCE,
      entity_id: params.entityId,
      ...(aRepas ? { meal: params.repas } : {}),
      ...(bilan ? { survival: bilan.etat } : {}),
      changes_text: bilan?.faits ?? [],
      hints_text: [],
      ignored_text: [],
    } as unknown as Json,
  });
}
