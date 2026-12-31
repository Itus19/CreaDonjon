import "server-only";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { PalierDeVie } from "@/src/core/rules/servicesSrd";
import { finirLesJoursDeVie, logementPaye, trainDeVieDuJour } from "@/src/core/rules/trainDeVie";
import { gitePaye, payerLeLogis, porteOuverte } from "@/src/core/economie/logement";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { tablesDIci } from "@/src/core/economie/services";
import { payerLesGages } from "@/src/core/rules/gages";
import { nourriSousCeToit, toitDIci } from "@/src/core/rules/maisonDuPersonnage";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { totalValueCp } from "@/src/core/rules/currency";
import { splitCp } from "@/src/core/rules/tradeIntent";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { applyTrade, readInventorySnapshot } from "@/src/server/services/inventoryActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-97 — Les comptes de la vie quotidienne, à chaque tour solo : le train
 * de vie (quand le réglage est allumé) et les gages des personnes engagées.
 * Les règles vivent dans `src/core/rules/trainDeVie.ts` et `gages.ts` ; ici,
 * la lecture de la bourse et le prélèvement, en un seul échange.
 *
 * Appelé APRÈS que l'horloge du tour a avancé. La scène et le sac ont été
 * relevés avant le tour : « Annuler ce tour » rend ce qui a été prélevé.
 *
 * Coût (docs/QUOTAS.md) : rien les tours où aucun minuit ne passe, sauf une
 * nuit d'auberge achetée (la scène seule). Un minuit passé : le sac et le
 * système monétaire lus, les attitudes des personnes à gages s'il y en a, et
 * une révision du sac si quelque chose est payé.
 */
export async function comptesDeLaVie(
  supabase: TypedClient,
  params: {
    scene: SceneState;
    /** Le jour du monde avant que l'horloge du tour avance (celui de la nuit achetée). */
    jourAvant: number;
    palier: PalierDeVie | null;
    /** Le prix d'une nuit à l'auberge payée ce tour, 0 sinon. */
    logementCp: number;
    entityId: string;
    campaignId: string;
    callerId: string;
  }
): Promise<{ scene: SceneState; faits: string[] }> {
  let scene = params.scene;
  const jour = scene.time.day;
  const engages = scene.gages?.[params.entityId] ?? [];
  const logis = scene.logis?.[params.entityId];

  // Coupé, le train de vie ne garde rien : rallumé plus tard, il repart du jour même.
  let etat = params.palier ? (scene.trainDeVie?.[params.entityId] ?? trainDeVieDuJour(params.jourAvant, params.palier)) : null;
  if (!params.palier && scene.trainDeVie?.[params.entityId]) {
    const autres = { ...scene.trainDeVie };
    delete autres[params.entityId];
    scene = { ...scene, trainDeVie: autres };
  }
  if (etat && params.logementCp > 0) etat = logementPaye(etat, params.logementCp);

  const aCompter = (etat !== null && etat.jour < jour) || engages.some((e) => e.payeJusqua < jour) || (logis !== undefined && logis.parMoisCp > 0 && logis.prochaine <= jour);
  if (!aCompter) {
    if (etat && params.palier) scene = { ...scene, trainDeVie: { ...(scene.trainDeVie ?? {}), [params.entityId]: { ...etat, palier: params.palier } } };
    return { scene, faits: [] };
  }

  const [systeme, sac, attitudes] = await Promise.all([
    readCurrencySystemForEntity(supabase, { entityId: params.entityId, campaignId: params.campaignId }),
    readInventorySnapshot(supabase, params.entityId),
    engages.length > 0 ? listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: engages.map((e) => e.entityId), targetEntityId: params.entityId }) : Promise.resolve([]),
  ]);
  const bourseCp = sac ? totalValueCp(sac.currency, systeme) : 0;
  const amities = new Map(
    attitudes.flatMap((a) => {
      const axe = (a.axes as Record<string, unknown> | null)?.friendship_hostility;
      return typeof axe === "number" ? [[a.source_entity_id, axe] as const] : [];
    })
  );

  // Les gages d'abord (chaque jour), puis le loyer (chaque mois), puis le train de vie (chaque semaine), sur ce qui reste.
  const gages = payerLesGages({ engages, jour, bourseCp, amities });
  const cityId = villeDeLaScene(scene);
  const settlement = scene.life?.settlement;
  const loyer = logis ? payerLeLogis(logis, { jour, cityId, bourseCp: bourseCp - gages.payeCp, porte: settlement !== undefined && porteOuverte(settlement) }) : null;
  // V4-351 : la journée de vie se paie au prix de la ville, et du quartier où il a son toit.
  const services = servicesDeLaScene(scene);
  const chezLui = logis && logis.cityId === cityId && logis.toit !== "street" && logis.toit !== "inn" ? logis.quartier : null;
  const tables = tablesDIci(services, chezLui);
  const vie = etat && params.palier ? finirLesJoursDeVie({ etat, jour, palier: params.palier, bourseCp: bourseCp - gages.payeCp - (loyer?.payeCp ?? 0), giteCp: gitePaye(logis, { cityId, ville: services }), nourriCp: nourriSousCeToit(toitDIci(scene.maisons?.[params.entityId], cityId), tables), tables }) : null;
  const totalCp = gages.payeCp + (loyer?.payeCp ?? 0) + (vie?.payeCp ?? 0);

  if (totalCp > 0) {
    const paye = await applyTrade(supabase, {
      entityId: params.entityId,
      trade: { give: splitCp(totalCp).map((p) => ({ kind: "coins" as const, coin: p.coin, amount: p.amount })), receive: [] },
      actorUserId: params.callerId,
      system: systeme,
    });
    if ("error" in paye || "status" in paye) {
      // La bourse a changé entre la lecture et l'écriture : rien n'est compté, le prochain minuit rattrapera.
      console.error("Train de vie et gages non prélevés", params.entityId, paye);
      return { scene, faits: [] };
    }
  }

  scene = {
    ...scene,
    gages: { ...(scene.gages ?? {}), [params.entityId]: gages.engages },
    ...(loyer ? { logis: { ...(scene.logis ?? {}), [params.entityId]: loyer.logis } } : {}),
    ...(vie ? { trainDeVie: { ...(scene.trainDeVie ?? {}), [params.entityId]: vie.etat } } : {}),
  };
  return { scene, faits: [...gages.faits, ...(loyer?.faits ?? []), ...(vie?.faits ?? [])].map(dire) };
}
