import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { chroniqueDuJournal, type MomentDeVie } from "@/src/core/rules/chronique";
import { undoneEventIds, type JournalEvent } from "@/src/core/rules/turnUndo";
import { vieEnChiffres, type VieEnChiffres } from "@/src/core/rules/vieEnChiffres";
import { d20Average, d20Histogram, playerTitles, type PlayerTitle } from "@/src/core/stats/playerStats";
import { getCampaignById, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getEntityById, listEntitiesByIds } from "@/src/server/repos/entities";
import { getOpenSessionForCampaign, insertSessionEvent, listSessionEvents, nextEventSeq, type SessionEventRow } from "@/src/server/repos/sessions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listEntityCombatLines } from "@/src/server/repos/combats";
import { countFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { listPlayerTitleTiers } from "@/src/server/repos/playerTitleTiers";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getPlayerEconomy, listPlayerRolls } from "@/src/server/services/playerStats";
import { resolveProviderForCampaign } from "@/src/server/ai/resolveProvider";
import { ecrireEpilogue } from "@/src/server/ai/soloEpilogue";
import { listerCompagnons } from "@/src/server/services/soloCompagnons";
import { listerHeritiers } from "@/src/server/services/soloHeritage";
import type { LienDHeritage } from "@/src/core/rules/heritage";

type TypedClient = SupabaseClient<Database>;

export type MomentAffiche = { jour: number | null; texte: string };

/** Ce que l'écran de fin reçoit : des faits et des chiffres déjà calculés, rien de caché (règle 5). */
export type FinDePartie =
  | { status: "vivant" }
  | {
      status: "mort";
      nom: string;
      cause: string | null;
      jours: number | null;
      jourDeLaMort: number | null;
      /** Les noms des lieux, dans l'ordre où le personnage les a vus (le trajet de la colonne « Voyage »). */
      lieux: string[];
      personnes: number;
      epilogue: string | null;
      /** V3.2-91 : faux quand la mort est définitive dans cette partie (`solo_permadeath`) ; l'écran éteint « Revenir ». */
      revenirPermis: boolean;
      /** ADR 0130 (2b) : les présents qui peuvent reprendre la route ; vide, « Reprendre un compagnon » s'éteint. */
      compagnons: { id: string; nom: string }[];
      /** ADR 0130 (2c) : les parents du wiki qui peuvent hériter. */
      heritiers: { id: string; nom: string; lien: LienDHeritage }[];
      /** V3.2-78 (point 8) : le monde d'où cette partie a été copiée (ADR 0126), que « Recommencer à neuf » propose de recopier ; `null` pour une partie sans source. */
      sourceWorldId: string | null;
      chiffres: {
        histogramme: { counts: number[]; total: number; tooFew: boolean };
        moyenne: number | null;
        jets: number;
        gagneCp: number;
        depenseCp: number;
        combatsLivres: number;
        combatsGagnes: number;
        decouvertes: number;
        /** La bourse à sa mort, `null` sans inventaire. */
        fortuneCp: number | null;
        titres: PlayerTitle[];
        vie: VieEnChiffres;
      };
    };

type Refus = { refus: "introuvable" | "interdit" };

/** Le personnage de la personne qui appelle, résolu ici, jamais d'un identifiant envoyé par le client. */
export async function personnageDuJoueur(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<{ entityId: string; worldId: string; mortDefinitive: boolean; sourceWorldId: string | null } | Refus> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne || campagne.mode !== "solo") return { refus: "introuvable" };
  const entityId = await getClaimedCharacterEntityId(supabase, params);
  if (!entityId) return { refus: "interdit" };
  const reglages = parseTableSettings(campagne.table_settings);
  return { entityId, worldId: campagne.world_id, mortDefinitive: reglages.solo_permadeath, sourceWorldId: reglages.source_world_id };
}

const versJournal = (e: SessionEventRow): JournalEvent => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} });

/** Le dernier épilogue encore valable : une annulation qui défait la mort l'emporte avec elle. */
function epilogueDuJournal(journal: JournalEvent[]): string | null {
  const defaits = undoneEventIds(journal);
  const e = [...journal].reverse().find((x) => !defaits.has(x.id) && x.kind === "system" && typeof x.payload.epilogue === "string");
  return e ? (e.payload.epilogue as string) : null;
}

/**
 * ADR 0124 — L'écran de fin d'une partie solo : la chronique (tirée du
 * journal, sans IA), les chiffres de la vie du personnage, et l'épilogue
 * s'il a déjà été écrit. « vivant » tant qu'il n'a pas trois échecs.
 *
 * Coût (docs/QUOTAS.md) : seulement quand l'écran de fin s'ouvre, une fois.
 * La campagne, le personnage, son état, la scène, le journal de la séance,
 * ses jets, ses révisions d'inventaire, les paliers de titres, ses lignes
 * de combat, un comptage de découvertes et les noms des lieux.
 */
export async function lireFinDePartie(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<FinDePartie | Refus> {
  const lu = await lireFinEtMoments(supabase, params);
  return "refus" in lu || lu.status === "vivant" ? lu : lu.fin;
}

/** La fin, et les moments marquants que seul l'épilogue lit (l'écran ne montre que des chiffres, choix de l'auteur). */
async function lireFinEtMoments(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<Refus | { status: "vivant" } | { status: "mort"; fin: Extract<FinDePartie, { status: "mort" }>; moments: MomentAffiche[]; personnes: string[] }> {
  const qui = await personnageDuJoueur(supabase, params);
  if ("refus" in qui) return qui;
  const etat = await getEntityRuntimeState(supabase, qui.entityId, params.campaignId);
  if (etat.death_saves.fail < 3) return { status: "vivant" };

  const [entite, scene, session] = await Promise.all([
    getEntityById(supabase, qui.entityId),
    getSceneState(supabase, params.campaignId),
    getOpenSessionForCampaign(supabase, params.campaignId),
  ]);
  const journal = session ? (await listSessionEvents(supabase, session.id)).map(versJournal) : [];
  const chronique = chroniqueDuJournal(journal, { pjId: qui.entityId, maintenant: scene });

  const [rolls, economie, tiers, lignes, decouvertes, nommes, compagnons, heritiers] = await Promise.all([
    listPlayerRolls(supabase, { campaignId: params.campaignId, entityId: qui.entityId }),
    getPlayerEconomy(supabase, { entityId: qui.entityId }),
    listPlayerTitleTiers(supabase),
    listEntityCombatLines(supabase, { entityId: qui.entityId, combatIds: chronique.combats }),
    countFacetDiscoveries(supabase, { campaignId: params.campaignId, userId: params.userId }),
    listEntitiesByIds(supabase, [...chronique.lieux, ...chronique.personnes]),
    listerCompagnons(supabase, { campaignId: params.campaignId, pjId: qui.entityId, scene }),
    listerHeritiers(supabase, { campaignId: params.campaignId, defuntId: qui.entityId }),
  ]);

  const nomDe = new Map(nommes.map((e) => [e.id, e.name]));
  const moments = chronique.moments.flatMap((m: MomentDeVie): MomentAffiche[] => {
    if (m.sorte === "fait") return [{ jour: m.jour, texte: m.texte }];
    if (m.sorte === "combat") return [{ jour: m.jour, texte: "Un combat éclate." }];
    const nom = nomDe.get(m.lieuId);
    return nom ? [{ jour: m.jour, texte: `Arrive : ${nom}.` }] : [];
  });
  const histogramme = d20Histogram(rolls);
  const soi = { average20: histogramme.counts[19] ?? 0, average1: histogramme.counts[0] ?? 0 };

  const fin: Extract<FinDePartie, { status: "mort" }> = {
    status: "mort",
    nom: entite?.name ?? "",
    cause: [...chronique.moments].reverse().find((m) => m.sorte === "fait")?.texte ?? null,
    jours: chronique.jourDebut !== null && chronique.jourFin !== null ? chronique.jourFin - chronique.jourDebut + 1 : null,
    jourDeLaMort: chronique.jourFin,
    lieux: chronique.lieux.flatMap((id) => (nomDe.has(id) ? [nomDe.get(id) as string] : [])),
    personnes: chronique.personnes.length,
    epilogue: epilogueDuJournal(journal),
    revenirPermis: !qui.mortDefinitive,
    compagnons,
    heritiers,
    sourceWorldId: qui.sourceWorldId,
    chiffres: {
      histogramme,
      moyenne: d20Average(rolls),
      jets: rolls.length,
      gagneCp: economie.earnedCp,
      depenseCp: economie.spentCp,
      combatsLivres: chronique.combats.length,
      // Gagné : le combat est clos et le personnage tenait encore debout.
      combatsGagnes: lignes.filter((l) => l.status === "ended" && (l.hpCurrent ?? 0) > 0).length,
      decouvertes,
      fortuneCp: economie.currentCp,
      vie: vieEnChiffres(journal, { pjId: qui.entityId }),
      titres: playerTitles({ rolls, table: soi, economy: { spentGp: economie.spentCp / 100, earnedGp: economie.earnedCp / 100 }, tiers }),
    },
  };
  // Les personnes croisées, par leur nom : seul l'épilogue les lit (elles étaient dans ses scènes, donc vues, règle 11).
  const personnes = chronique.personnes.flatMap((id) => (nomDe.has(id) ? [nomDe.get(id) as string] : []));
  return { status: "mort", fin, moments, personnes };
}

/**
 * ADR 0124 — Écrit l'épilogue s'il n'existe pas encore, et le garde au
 * journal (`system`, `epilogue`) : on ne le redemande jamais à l'IA. Rend
 * le texte, ou la raison de son absence.
 *
 * Coût : un appel d'IA par mort, et la lecture de la fin (ci-dessus).
 */
export async function obtenirEpilogue(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<{ epilogue: string } | Refus | { refus: "vivant" | "sans_ia" | "vide" }> {
  const lu = await lireFinEtMoments(supabase, params);
  if ("refus" in lu) return lu;
  if (lu.status === "vivant") return { refus: "vivant" };
  const { fin, moments, personnes } = lu;
  const v = fin.chiffres.vie;
  if (fin.epilogue) return { epilogue: fin.epilogue };
  const provider = await resolveProviderForCampaign(supabase, params);
  if (!provider) return { refus: "sans_ia" };

  const faits = [
    `Le personnage : ${fin.nom}.`,
    ...(fin.cause ? [`Sa fin : ${fin.cause}`] : []),
    ...(fin.jours !== null ? [`Il a vécu ${fin.jours} jour${fin.jours > 1 ? "s" : ""} d'aventure.`] : []),
    ...(fin.lieux.length > 0 ? [`Les lieux qu'il a vus, dans l'ordre : ${fin.lieux.join(", ")}.`] : []),
    ...(personnes.length > 0 ? [`Les personnes qu'il a croisées : ${personnes.join(", ")}.`] : []),
    `Combats livrés : ${fin.chiffres.combatsLivres}, dont ${fin.chiffres.combatsGagnes} gagnés.`,
    ...(v.armeFavorite ? [`Son arme : ${v.armeFavorite.nom} (${v.attaques} attaques, ${v.touches} au but).`] : []),
    ...(v.competenceFavorite ? [`Ce qu'il faisait le plus souvent : ${v.competenceFavorite.nom}.`] : []),
    ...moments.slice(-16).map((m) => (m.jour !== null ? `Jour ${m.jour} : ${m.texte}` : m.texte)),
  ];
  const texte = await ecrireEpilogue(supabase, provider, { userId: params.userId, campaignId: params.campaignId, faits });
  if (!texte) return { refus: "vide" };
  const session = await getOpenSessionForCampaign(supabase, params.campaignId);
  if (session) {
    await insertSessionEvent(supabase, {
      sessionId: session.id,
      seq: await nextEventSeq(supabase, session.id),
      kind: "system",
      actor: "ai",
      actorUserId: params.userId,
      payload: { __v: 1, epilogue: texte } as unknown as Json,
    });
  }
  return { epilogue: texte };
}
