import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { etatDObjet, jouerSurLaMagieDuLieu, lesRoundsDuCombat, PAS_DE_TEMPS, resteEnMots, SORTS_D_ILLUSION, SORTS_SUR_OBJET, tempsDuLieu, type GesteDeMagieDuLieu, type SortDIllusion, type SortSurObjet } from "@/src/core/rules/magieDuLieu";
import { cleDObjet, FERMETURES } from "@/src/core/rules/objetDuMonde";
import { FAMILIARITES, familiariteDuLieu, objetLie, phraseDeTeleportation, resoudreTeleportation, villeACercle, type Familiarite } from "@/src/core/rules/voyageLointain";
import { consequenceVide } from "@/src/core/rules/afflictions";
import { LAMES_DU_TAROT, TAROT } from "@/src/core/rules/objetsDIllusion";
import { DEFAULT_WORLD_MAGIC_BLOCK_DATA, zWorldMagicBlockData, type WorldMagicBlockData } from "@/src/core/schemas/blocks/worldMagic";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { getCampaign } from "@/src/server/services/campaigns";
import { changeConditions, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { activateFeature } from "@/src/server/services/featureActivation";
import { readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { jouerLaConsequence } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { setScene } from "@/src/server/services/soloScene";
import { pageDeLaVille } from "@/src/server/services/voyage";
import { serverRng } from "@/src/server/services/rng";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-196 (esquisse 1 A, choisie par l'auteur le 18 décembre 2026) — ce que le
 * MJ fait du bloc « Magie du lieu » à la table : poser et régler les objets du
 * monde (porte déverrouillée, Verrou magique, bris), jouer dessus Déblocage,
 * Verrou magique ou Réparation au nom d'un personnage, poser les illusions
 * d'un personnage (le DD des sorts de sa fiche), les faire étudier (le
 * serveur lance l'Investigation, règle 8) ou toucher, et choisir la
 * destination d'une Téléportation (familiarité proposée par le moteur, d100
 * lancé par le serveur, dégâts d'incident appliqués aux voyageurs).
 *
 * Réservé au MJ de la campagne ou à l'administration du monde. Le bloc est
 * réservé au MJ (`GM_ONLY_BLOCK_TYPES`).
 * Coût (docs/QUOTAS.md) : à l'ouverture, la campagne, le lieu, le bloc, les
 * personnages (quatre à cinq lectures) ; un geste, les mêmes plus une
 * écriture, et la fiche du personnage concerné ; une Téléportation, la carte
 * (deux lectures) et les sacs des voyageurs. Jamais de sondage.
 */

const zUuid = z.string().uuid();
export const zGesteDeMagieDuLieu = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("objet_poser"), nom: z.string().trim().min(1).max(40), piece: z.string().trim().min(1).max(80).nullable(), fermetures: z.array(z.enum(FERMETURES)).max(3) }).strict(),
  z.object({ kind: z.literal("objet_sort"), cle: z.string().min(1).max(200), sort: z.enum(Object.keys(SORTS_SUR_OBJET) as [SortSurObjet, ...SortSurObjet[]]), lanceurId: zUuid }).strict(),
  z.object({ kind: z.literal("objet_etat"), cle: z.string().min(1).max(200), etat: z.enum(["ouvrir", "fermer", "briser", "retablir", "retirer"]) }).strict(),
  z
    .object({
      kind: z.literal("illusion_poser"),
      sort: z.enum(Object.keys(SORTS_D_ILLUSION) as [SortDIllusion, ...SortDIllusion[]]),
      lanceurId: zUuid,
      apparence: z.string().trim().min(1).max(200),
      piece: z.string().trim().min(1).max(80).nullable(),
      son: z.boolean(),
      /** Absent : le DD de sauvegarde des sorts de la fiche du lanceur. */
      dd: z.number().int().min(1).max(40).optional(),
    })
    .strict(),
  z.object({ kind: z.literal("illusion_etude"), illusionId: z.string().min(1).max(80), parId: zUuid }).strict(),
  z.object({ kind: z.literal("illusion_touchee"), illusionId: z.string().min(1).max(80), parId: zUuid }).strict(),
  z.object({ kind: z.literal("illusion_percee"), illusionId: z.string().min(1).max(80), parId: zUuid, percee: z.boolean() }).strict(),
  z.object({ kind: z.literal("illusion_retirer"), illusionId: z.string().min(1).max(80) }).strict(),
  /** V4-196 : une lame du Tarot fantasmagorique tirée par ce personnage (le d100 du serveur). */
  z.object({ kind: z.literal("illusion_tarot"), lanceurId: zUuid, piece: z.string().trim().min(1).max(80).nullable() }).strict(),
  /** V4-196 : une mimique sous sa forme d'objet. */
  z.object({ kind: z.literal("mimique_poser"), apparence: z.string().trim().min(1).max(200), piece: z.string().trim().min(1).max(80).nullable() }).strict(),
  /** V4-196 : le temps passe dans ce lieu (1 minute à 7 jours). */
  z.object({ kind: z.literal("temps"), minutes: z.number().int().min(1).max(7 * 24 * 60) }).strict(),
  z
    .object({
      kind: z.literal("teleport"),
      lanceurId: zUuid,
      siteId: z.string().min(1).max(64),
      /** Absent : la familiarité que propose le moteur (`familiariteProposee`). */
      familiarite: z.enum(FAMILIARITES).optional(),
      voyageurs: z.array(zUuid).max(9),
    })
    .strict(),
]);
export type GesteDeMagieDuLieuEntrant = z.infer<typeof zGesteDeMagieDuLieu>;
export const zCorpsDeMagieDuLieu = z.object({ locationId: zUuid, geste: zGesteDeMagieDuLieu }).strict();

async function estMj(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<{ worldId: string } | "forbidden" | "not_found"> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [mj, admin] = await Promise.all([isCampaignGm(supabase, p), isWorldAdmin(supabase, { worldId: campagne.worldId, userId: p.userId })]);
  return mj || admin ? { worldId: campagne.worldId } : "forbidden";
}

/** Le combat de la campagne qui tourne (ses rounds font passer le temps du lieu), ou `null`. */
async function combatQuiTourne(supabase: TypedClient, campaignId: string): Promise<{ id: string; round: number } | null> {
  const c = await getActiveCombatForCampaign(supabase, campaignId);
  return c && c.status === "running" ? { id: c.id, round: c.round } : null;
}

async function lireLeBloc(supabase: TypedClient, locationId: string): Promise<{ row: BlockRow; data: WorldMagicBlockData } | null> {
  const [row] = await listBlocksByTypesForEntities(supabase, [locationId], ["world_magic"]);
  if (!row) return null;
  const lu = zWorldMagicBlockData.safeParse(row.data);
  if (!lu.success) {
    console.error("[V4-196] Bloc « Magie du lieu » illisible", locationId, lu.error.issues);
    return { row, data: DEFAULT_WORLD_MAGIC_BLOCK_DATA };
  }
  return { row, data: lu.data };
}

async function personnagesJoueurs(supabase: TypedClient, campaignId: string): Promise<{ id: string; nom: string }[]> {
  const pcs = (await listCampaignCharacters(supabase, campaignId)).filter((c) => c.is_pc);
  const fiches = await listEntitiesByIds(supabase, pcs.map((c) => c.entity_id));
  return fiches.map((f) => ({ id: f.id, nom: f.name }));
}

/** Ce que voit le MJ : objets (avec leur état en mots), illusions (et qui les a percées), personnages, villes de la carte. */
export async function vueDeLaMagieDuLieu(supabase: TypedClient, p: { campaignId: string; userId: string; locationId: string }) {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  const [lieu] = await listEntitiesByIds(supabase, [p.locationId]);
  if (lieu?.world_id !== mj.worldId) return "not_found" as const;
  const [bloc, personnages, carte, combat] = await Promise.all([lireLeBloc(supabase, p.locationId), personnagesJoueurs(supabase, p.campaignId), lireLaCarte(supabase, mj.worldId), combatQuiTourne(supabase, p.campaignId)]);
  // V4-196 (compléments) : le temps que les rounds du combat ont fait passer, montré sans rien écrire (le prochain geste l'écrit).
  const data = bloc ? lesRoundsDuCombat(bloc.data, p.locationId, combat).data : DEFAULT_WORLD_MAGIC_BLOCK_DATA;
  return {
    objets: data.objets.map((o) => ({ cle: cleDObjet(o), nom: o.nom, piece: o.piece, etat: etatDObjet(o), lanceurVerrou: o.verrouMagique?.lanceurId ?? null, reste: o.verrouMagique?.leveJusquA !== undefined ? resteEnMots(o.verrouMagique.leveJusquA, tempsDuLieu(data)) : null })),
    illusions: data.illusions.map((i) => ({ ...i, reste: resteEnMots(i.jusquA, tempsDuLieu(data)) })),
    minutes: tempsDuLieu(data),
    pasDeTemps: PAS_DE_TEMPS,
    personnages,
    sortsSurObjet: Object.entries(SORTS_SUR_OBJET).map(([cle, s]) => ({ cle, nom: s.nom })),
    sortsDIllusion: Object.entries(SORTS_D_ILLUSION).map(([cle, s]) => ({ cle, nom: s.nom, auChoix: s.sens === "image_or_sound" })),
    villes: (carte?.map.world.sites ?? []).map((s) => ({ id: s.id, nom: s.name, cercle: villeACercle(s.settlement) })).sort((a, b) => a.nom.localeCompare(b.nom)),
    bloc: bloc ? { id: bloc.row.id, version: bloc.row.version } : null,
  };
}

export async function jouerUnGesteDeMagieDuLieu(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; locationId: string; geste: GesteDeMagieDuLieuEntrant },
): Promise<{ fait: string; faits?: string[]; bloc: { id: string; version: number; data: WorldMagicBlockData } | null } | { erreur: string } | "forbidden" | "not_found"> {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  const [lieu] = await listEntitiesByIds(supabase, [p.locationId]);
  if (lieu?.world_id !== mj.worldId) return "not_found";
  const g = p.geste;
  const pcs = await personnagesJoueurs(supabase, p.campaignId);
  const nomDe = (id: string) => pcs.find((x) => x.id === id)?.nom ?? null;

  if (g.kind === "teleport") return teleportALaTable(supabase, { ...p, worldId: mj.worldId, g, nomDe });

  // Le geste du noyau, complété par ce que sait le serveur (noms, DD de la fiche, dé d'Investigation).
  let geste: GesteDeMagieDuLieu;
  /** V4-196 : la lame du Tarot déjà dépensée, rendue au paquet si le bloc ne s'écrit pas. */
  let rendreLaLame: (() => Promise<void>) | null = null;
  switch (g.kind) {
    case "objet_sort": {
      const nom = nomDe(g.lanceurId);
      if (!nom) return { erreur: "Ce personnage n'est pas de la campagne." };
      geste = { ...g, lanceurNom: nom };
      break;
    }
    case "illusion_poser": {
      if (!nomDe(g.lanceurId)) return { erreur: "Ce personnage n'est pas de la campagne." };
      const dd = g.dd ?? (await resolveCharacterActionContext(supabase, g.lanceurId, p.campaignId, "fr"))?.sheet.spellcasting?.saveDc;
      if (dd === undefined) return { erreur: "Ce personnage ne lance pas de sorts : donne le DD à la main." };
      geste = { ...g, dd, id: crypto.randomUUID().slice(0, 12) };
      break;
    }
    case "illusion_etude": {
      const ctx = await resolveCharacterActionContext(supabase, g.parId, p.campaignId, "fr");
      if (!ctx) return { erreur: "Ce personnage n'est pas de la campagne." };
      geste = { ...g, parNom: ctx.entityName, total: serverRng.nextInt(20) + 1 + ctx.sheet.skills.investigation.mod };
      break;
    }
    case "illusion_touchee": {
      const nom = nomDe(g.parId);
      if (!nom) return { erreur: "Ce personnage n'est pas de la campagne." };
      geste = { ...g, parNom: nom };
      break;
    }
    case "illusion_tarot": {
      const nom = nomDe(g.lanceurId);
      if (!nom) return { erreur: "Ce personnage n'est pas de la campagne." };
      // V4-196 (compléments) : la lame se tire du paquet du personnage, par son activation (une carte dépensée, le d100 du serveur).
      const avant = (await getEntityRuntimeState(supabase, g.lanceurId, p.campaignId)).resources ?? {};
      const tire = await activateFeature(supabase, { entityId: g.lanceurId, campaignId: p.campaignId, ruleKey: TAROT.cle, activationId: "draw", variantId: null, targetParticipantIds: [], callerId: p.userId, callerIsGm: true, locale: "fr" });
      if (!tire.ok) return { erreur: tire.reason === "not_enough_resource" ? `Le Tarot fantasmagorique de ${nom} n'a plus de lame.` : tire.reason === "feature_not_owned" || tire.reason === "no_activation_block" ? `${nom} n'a pas de Tarot fantasmagorique.` : `La lame ne se tire pas (${tire.reason}).` };
      const lame = LAMES_DU_TAROT.find((l) => l.apparence === tire.illusions?.[0]?.apparence);
      const rendus = Object.fromEntries(Object.entries(tire.used).filter(([k, n]) => n > (avant[k] ?? 0)).map(([k]) => [k, avant[k] ?? 0]));
      rendreLaLame = async () => {
        if (Object.keys(rendus).length === 0) return;
        await applyRuntimeStateChange(supabase, { entityId: g.lanceurId, campaignId: p.campaignId, patch: { resources: rendus }, note: "Tarot fantasmagorique : lame rendue (bloc non écrit)", actor: "gm", actorUserId: p.userId });
      };
      if (!lame) {
        await rendreLaLame();
        return { erreur: "La lame tirée ne se lit pas dans le Tarot." };
      }
      geste = { ...g, lanceurNom: nom, d100: lame.de, id: crypto.randomUUID().slice(0, 12) };
      break;
    }
    case "mimique_poser":
      geste = { ...g, id: crypto.randomUUID().slice(0, 12) };
      break;
    default:
      geste = g;
  }

  const bloc = await lireLeBloc(supabase, p.locationId);
  // V4-196 (compléments) : les rounds du combat en cours font d'abord passer le temps du lieu.
  const rounds = lesRoundsDuCombat(bloc?.data ?? DEFAULT_WORLD_MAGIC_BLOCK_DATA, p.locationId, await combatQuiTourne(supabase, p.campaignId), { neuf: !bloc });
  const joue = jouerSurLaMagieDuLieu(rounds.data, p.locationId, geste);
  if ("erreur" in joue) {
    await rendreLaLame?.();
    return joue;
  }
  const r = rounds.fait ? { ...joue, fait: `${rounds.fait} ${joue.fait}` } : joue;
  // V4-196 : la mimique touchée adhère au personnage : l'état Agrippé se pose sur sa fiche.
  if (r.agrippe) await changeConditions(supabase, { entityId: r.agrippe.id, campaignId: p.campaignId, add: "Agrippé", actorUserId: p.userId });
  if (!bloc) {
    const cree = await createBlockWithData(supabase, { entityId: p.locationId, blockType: "world_magic", label: "Magie du lieu", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId, data: r.data });
    if (!cree.ok) {
      await rendreLaLame?.();
      return "forbidden";
    }
    const relu = await lireLeBloc(supabase, p.locationId);
    return { fait: r.fait, bloc: relu ? { id: relu.row.id, version: relu.row.version, data: relu.data } : null };
  }
  const ecrit = await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: r.data, visibilityLevel: bloc.row.visibility_level, visibilityScopeId: bloc.row.visibility_scope_id, changedBy: p.userId });
  if (!ecrit.ok) await rendreLaLame?.();
  if (!ecrit.ok) return ecrit.reason === "conflict" ? { erreur: "Le bloc a changé entre-temps. Recharge-le." } : "forbidden";
  return { fait: r.fait, bloc: { id: ecrit.block.id, version: ecrit.block.version, data: r.data } };
}

/**
 * La Téléportation à la table : la ville choisie par le MJ, la familiarité
 * proposée ou choisie, la table du SRD jouée avec les dés du serveur ; les
 * dégâts d'un incident sont appliqués au lanceur et aux voyageurs. La table
 * n'a pas de scène que le moteur déplacerait : le fait dit où l'on arrive, le
 * MJ ouvre la page.
 */
async function teleportALaTable(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; worldId: string; g: Extract<GesteDeMagieDuLieuEntrant, { kind: "teleport" }>; nomDe: (id: string) => string | null },
): Promise<{ fait: string; faits: string[]; bloc: null } | { erreur: string }> {
  const lanceur = p.nomDe(p.g.lanceurId);
  if (!lanceur) return { erreur: "Ce personnage n'est pas de la campagne." };
  const carte = await lireLaCarte(supabase, p.worldId);
  const sites = carte?.map.world.sites ?? [];
  const cible = sites.find((s) => s.id === p.g.siteId);
  if (!carte || !cible) return { erreur: "Cette ville n'est pas sur la carte du monde." };
  const sac = p.g.familiarite ? null : await readInventorySnapshot(supabase, p.g.lanceurId);
  // La familiarité proposée par le moteur : un objet lié dans le sac du lanceur, sinon « vu une fois ou décrit »
  // (la table ne suit ni le temps passé en ville ni le jour de jeu : un objet pris là-bas compte quel que soit son âge).
  const familiarite = p.g.familiarite ?? familiariteDuLieu({ existe: true, visible: false, visites: 0, tempsEnVille: { minutes: 0, sejours: 1 }, objetLie: sac ? objetLie(sac.items, { siteId: cible.id }, 0) !== null : false });
  const r = resoudreTeleportation(familiarite, serverRng);
  const voisins = carte.map.world.links.filter((l) => l.a === cible.id || l.b === cible.id).map((l) => ({ siteId: l.a === cible.id ? l.b : l.a, km: l.distanceKm }));
  let arrivee = cible.id;
  if (r.issue === "similar_area") {
    const semblables = voisins.filter((v) => sites.find((s) => s.id === v.siteId)?.settlement.biome === cible.settlement.biome);
    arrivee = (semblables.length > 0 ? semblables : voisins).sort((a, b) => a.km - b.km)[0]?.siteId ?? cible.id;
  }
  if (r.issue === "off_target" && r.deviation) {
    const km = r.deviation.km;
    arrivee = voisins.filter((v) => v.km >= km / 2 && v.km <= km * 2).sort((a, b) => Math.abs(a.km - km) - Math.abs(b.km - km))[0]?.siteId ?? cible.id;
  }
  const voyageurs = [...new Set([p.g.lanceurId, ...p.g.voyageurs])].filter((id) => p.nomDe(id) !== null);
  const faits = phraseDeTeleportation(r, { sort: `${lanceur}, Téléportation`, destination: cible.name, arrivee: sites.find((s) => s.id === arrivee)?.name ?? cible.name, voyageurs: voyageurs.length });
  faits.unshift(`Familiarité « ${FAMILIARITE_FR[familiarite]} »${p.g.familiarite ? " (choisie par le MJ)" : " (proposée par le moteur)"}.`);
  if (r.degats > 0) {
    const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
    const porteurs = voyageurs.map((id) => ({ cle: id, nom: p.nomDe(id)!, entityId: id, participant: null, estPj: true }));
    const consequence = { ...consequenceVide(), degats: voyageurs.map((id) => ({ porteur: id, montant: r.degats, type: "force" })) };
    faits.push(...(await jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.userId, combatId: combat?.id ?? null, porteurs, consequence, avant: [], note: "Téléportation", moteur: MOTEUR_DES_AFFLICTIONS })));
  }
  // V4-196 (compléments) : la scène de la table, quand elle en tient une, passe à la ville d'arrivée avec les voyageurs.
  const scene = await getSceneState(supabase, p.campaignId);
  if (scene) {
    if (scene.activeCombatId) faits.push("Un combat tourne : la scène reste où elle est, jusqu'à ce que le MJ le termine.");
    else {
      const page = await pageDeLaVille(supabase, { worldId: p.worldId, userId: p.userId, carte, siteId: arrivee });
      if (page && page !== scene.locationId) {
        await setScene(supabase, { campaignId: p.campaignId, worldId: p.worldId, locationId: page, present: voyageurs, callerId: p.userId });
        faits.push(`La scène passe à ${sites.find((s) => s.id === arrivee)?.name ?? cible.name}.`);
      }
    }
  }
  return { fait: faits.join(" "), faits, bloc: null };
}

const FAMILIARITE_FR: Record<Familiarite, string> = {
  permanent_circle: "cercle permanent",
  linked_object: "objet lié",
  very_familiar: "grande familiarité",
  seen_casually: "vu plusieurs fois",
  viewed_once: "vu une fois ou décrit",
  false_destination: "destination factice",
};
