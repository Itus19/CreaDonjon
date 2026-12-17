import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { apresLeDeclenchement, connuDuPiege, declenche, facetteDuPiege, palierDuPiege, paliersPossibles, piegesConnus, roulEncore } from "@/src/core/rules/pieges";
import { obstaclesAvecLePiege } from "@/src/core/rules/piegesDuPlan";
import { PIEGES_SRD, piegeSrd } from "@/src/core/rules/piegesSrd";
import { DEFAULT_TRAPS_BLOCK_DATA, zCaseDePiege, zTrapsBlockData, MAX_CASES_DE_PIEGE, type CaseDePiege, type TrapInstance, type TrapsBlockData } from "@/src/core/schemas/blocks/traps";
import { getActiveCombatForCampaign, getCombatById, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { lireObstacles, ecrireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { apprendreDuPiege, ecrireLePiege, frapperAvecLePiege, lireLeBlocDesPieges, type VictimeDuPiege } from "@/src/server/services/pieges";
import type { PiegeSrd } from "@/src/core/rules/piegesSrd";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-96 — ce que le MJ fait des pièges à la table : poser un piège sur un
 * lieu (sa pièce, l'objet qui le porte), le dire repéré par une personne ou
 * toute la table, le marquer neutralisé ou le réarmer, le retirer, et le
 * déclencher sur des personnages (le serveur lance leurs sauvegardes, règle 8).
 * L'auteur a choisi l'esquisse C (17 décembre 2026) : le bloc « Pièges » du
 * lieu est la source ; en combat, un piège du bloc se pose aussi sur les cases
 * du plan, et un jeton qui y entre le déclenche (`passage`).
 *
 * Réservé au MJ de la campagne ou à l'administration du monde. Le bloc
 * « Pièges » est réservé au MJ (`GM_ONLY_BLOCK_TYPES`) : il n'atteint jamais
 * une joueuse ; ce qu'elle a repéré lui revient par ses facettes.
 */

const zId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const zGesteDePiege = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("poser"),
      cle: z.string().regex(/^[a-z0-9-]{1,40}$/),
      palier: z.number().int().min(1).max(20),
      piece: z.string().trim().min(1).max(80).nullable(),
      objet: z.string().trim().min(1).max(60).nullable(),
    })
    .strict(),
  z.object({ kind: z.literal("retirer"), trapId: zId }).strict(),
  z.object({ kind: z.literal("etat"), trapId: zId, etat: z.enum(["arme", "neutralise", "inerte"]) }).strict(),
  /** Repéré par ces personnages (leurs personnes), ou par toute la table (`table`). */
  z.object({ kind: z.literal("repere"), trapId: zId, pour: z.union([z.literal("table"), z.array(z.string().uuid()).min(1).max(12)]) }).strict(),
  /** Déclenché sur ces cibles : des personnages joueurs (leur fiche) ou des lignes du combat en cours (une créature du MJ). */
  z.object({ kind: z.literal("declencher"), trapId: zId, cibles: z.array(z.string().uuid()).min(1).max(12) }).strict(),
  /** La pierre qui roule, au round suivant : elle frappe ces cibles sur son chemin, sans se redéclencher. */
  z.object({ kind: z.literal("rouler"), trapId: zId, cibles: z.array(z.string().uuid()).min(1).max(12) }).strict(),
  /** La pierre qui roule s'arrête (un mur, un test réussi qui la freine jusqu'au bout). */
  z.object({ kind: z.literal("arreter"), trapId: zId }).strict(),
  /** Esquisse C : le piège posé sur le plan de ce combat (sans case encore), ou retiré du plan (`null`). */
  z.object({ kind: z.literal("plan"), trapId: zId, combatId: z.string().uuid().nullable() }).strict(),
  /** Esquisse C : les cases du piège sur le plan, peintes par le MJ. */
  z.object({ kind: z.literal("cases"), trapId: zId, cases: z.array(zCaseDePiege).max(MAX_CASES_DE_PIEGE) }).strict(),
  /**
   * Esquisse C : le jeton de cette ligne du combat entre sur une case du piège ; il joue s'il est armé et, pour un
   * personnage joueur, que la personne qui le joue ne l'a pas repéré. Une créature du MJ le déclenche aussi.
   */
  z.object({ kind: z.literal("passage"), trapId: zId, participantId: z.string().uuid() }).strict(),
]);
export type GesteDePiege = z.infer<typeof zGesteDePiege>;
export const zCorpsDePiege = z.object({ locationId: z.string().uuid(), geste: zGesteDePiege }).strict();

async function estMj(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<{ worldId: string } | "forbidden" | "not_found"> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [mj, admin] = await Promise.all([isCampaignGm(supabase, p), isWorldAdmin(supabase, { worldId: campagne.worldId, userId: p.userId })]);
  return mj || admin ? { worldId: campagne.worldId } : "forbidden";
}

/** Le lieu doit être une fiche du monde de la campagne. */
async function lieuDuMonde(supabase: TypedClient, locationId: string, worldId: string): Promise<boolean> {
  const [lieu] = await listEntitiesByIds(supabase, [locationId]);
  return lieu?.world_id === worldId;
}

/** Les pièges d'un lieu pour le MJ : chaque instance, avec sa fiche, son palier et ce que la table en a repéré. */
export async function vueDesPiegesDuMj(supabase: TypedClient, p: { campaignId: string; userId: string; locationId: string }) {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  if (!(await lieuDuMonde(supabase, p.locationId, mj.worldId))) return "not_found" as const;
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);
  const data = bloc?.data ?? DEFAULT_TRAPS_BLOCK_DATA;
  const [lues, combat, personnages] = await Promise.all([
    listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.locationId], userId: null }),
    getActiveCombatForCampaign(supabase, p.campaignId),
    personnagesJoueurs(supabase, p.campaignId),
  ]);
  const facettes = lues.get(p.locationId) ?? new Set<string>();
  return {
    modeles: PIEGES_SRD.map((x) => ({ cle: x.cle, nom: x.nom, paliers: paliersPossibles(x), declencheur: x.declencheurTexte, sur: x.sur })),
    pieges: data.traps.map((t) => {
      const fiche = piegeSrd(t.cle);
      return {
        ...t,
        nom: fiche?.nom ?? t.cle,
        palierDeLaFiche: fiche ? palierDuPiege(fiche, t.palier) : null,
        detection: fiche?.detection ?? [],
        neutralisation: fiche?.neutralisation ?? [],
        course: fiche?.course ?? null,
        roule: fiche ? roulEncore(fiche, t) : false,
      };
    }),
    /** Ce que toute la table sait (facettes sans personne), pour l'étiquette « repéré ». */
    reperesParLaTable: piegesConnus(data, facettes).map((x) => x.id),
    /** Esquisse C : le combat en cours de la campagne, pour « Placer sur le plan ». */
    combatEnCours: combat ? { id: combat.id, nom: combat.name } : null,
    /** Les personnages joueurs, pour « Repéré par… » et « Déclencher sur… ». */
    personnages,
    /** Les créatures du MJ dans le combat en cours (lignes), pour « Déclencher sur… ». */
    creatures: combat ? (await listCombatParticipants(supabase, combat.id)).filter((l) => !personnages.some((c) => c.id === l.entity_id)).map((l) => ({ id: l.id, nom: l.label })) : [],
    bloc: bloc ? { id: bloc.row.id, version: bloc.row.version } : null,
  };
}

async function personnagesJoueurs(supabase: TypedClient, campaignId: string): Promise<{ id: string; nom: string }[]> {
  const pcs = (await listCampaignCharacters(supabase, campaignId)).filter((c) => c.is_pc);
  const fiches = await listEntitiesByIds(supabase, pcs.map((c) => c.entity_id));
  return fiches.map((f) => ({ id: f.id, nom: f.name }));
}

/**
 * Les cibles d'un geste : un identifiant de personnage joueur de la campagne (sa fiche), ou d'une ligne du
 * combat en cours (une créature du MJ, ou un personnage joueur posé dans le combat). Les autres sont ignorés.
 */
async function victimesDe(supabase: TypedClient, p: { campaignId: string; worldId: string; ids: readonly string[] }): Promise<VictimeDuPiege[]> {
  const [personnages, combat] = await Promise.all([listCampaignCharacters(supabase, p.campaignId), getActiveCombatForCampaign(supabase, p.campaignId)]);
  const lignes: CombatParticipantRow[] = combat ? await listCombatParticipants(supabase, combat.id) : [];
  const victimes: VictimeDuPiege[] = [];
  for (const id of new Set(p.ids)) {
    const ligne = lignes.find((l) => l.id === id);
    const entite = ligne?.entity_id ?? id;
    if (personnages.some((c) => c.is_pc && c.entity_id === entite)) {
      const ctx = await resolveCharacterActionContext(supabase, entite, p.campaignId, "fr");
      if (ctx) victimes.push({ kind: "pj", ctx });
    } else if (ligne) victimes.push({ kind: "ligne", ligne, worldId: p.worldId });
  }
  return victimes;
}

/** Le piège joue : son état d'après s'écrit une fois, la table voit qu'il a joué (facette et cases du plan), puis chaque cible le subit. */
async function declencherSur(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; locationId: string; bloc: NonNullable<Awaited<ReturnType<typeof lireLeBlocDesPieges>>>; instance: TrapInstance; fiche: PiegeSrd; victimes: readonly VictimeDuPiege[] },
): Promise<string[]> {
  await ecrireLePiege(supabase, { bloc: p.bloc, instance: apresLeDeclenchement(p.fiche, p.instance), callerId: p.userId });
  await revealFacets(supabase, { campaignId: p.campaignId, entityId: p.locationId, facets: [facetteDuPiege(p.instance.id, "declenche")], userId: null });
  await montrerSurLePlan(supabase, p.campaignId, p.instance);
  const faits: string[] = [];
  for (const victime of p.victimes) faits.push(...(await frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.userId, instance: p.instance, piege: p.fiche, victime })));
  if (p.fiche.course) faits.push(`${p.fiche.nom} roule ${String(p.fiche.course.metresParTour).replace(".", ",")} m par round jusqu'à un mur : désigne à chaque round les créatures sur son chemin.`);
  return faits;
}

/** Les cases du piège rejoignent le plan de toute la table (sorte `trap`) : il est repéré, ou il a joué. Une lecture, une écriture. */
async function montrerSurLePlan(supabase: TypedClient, campaignId: string, instance: TrapInstance, retirer = false): Promise<void> {
  if (!instance.plan || instance.plan.cases.length === 0) return;
  const avant = await lireObstacles(supabase, instance.plan.combatId);
  const apres = obstaclesAvecLePiege(avant, instance.plan.cases, retirer);
  if (apres.length === avant.length && !retirer) return;
  const r = await ecrireObstacles(supabase, { campaignId, combatId: instance.plan.combatId, obstacles: apres });
  if (!r.ok) console.error("Cases du piège non montrées sur le plan", instance.id, r.reason);
}

/**
 * Esquisse C — les pièges posés sur le plan de ce combat, pour l'écran de bataille du MJ :
 * tous les blocs « Pièges » du monde en une requête (lue à l'ouverture et après un geste, jamais par pas).
 */
export async function piegesDuCombat(supabase: TypedClient, p: { campaignId: string; userId: string; combatId: string }) {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return "not_found" as const;
  const blocs = await listBlocksOfTypeForWorld(supabase, mj.worldId, "traps");
  const lus = blocs.flatMap((b) => {
    const d = zTrapsBlockData.safeParse(b.data);
    return d.success ? [{ locationId: b.entity_id, lieu: b.entity_name, data: d.data }] : [];
  });
  const facettes = await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: lus.map((l) => l.locationId), userId: null });
  return {
    pieges: lus.flatMap((l) =>
      l.data.traps
        .filter((t) => t.plan?.combatId === p.combatId)
        .map((t) => ({
          id: t.id,
          locationId: l.locationId,
          lieu: l.lieu,
          nom: piegeSrd(t.cle)?.nom ?? t.cle,
          etat: t.etat,
          cases: t.plan?.cases ?? [],
          repere: connuDuPiege(t.id, facettes.get(l.locationId) ?? new Set()).size > 0,
        })),
    ),
  };
}

function nouvelId(data: TrapsBlockData, cle: string): string {
  for (let n = 1; ; n++) {
    const id = `${cle}-${n}`.slice(0, 40);
    if (!data.traps.some((t) => t.id === id)) return id;
  }
}

/** Joue un geste du MJ sur les pièges d'un lieu. Rend les faits, ou une erreur en mots. */
export async function jouerUnGesteDePiege(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; locationId: string; geste: GesteDePiege },
): Promise<{ faits: string[]; bloc?: { id: string; data: TrapsBlockData; version: number } } | { erreur: string } | "forbidden" | "not_found"> {
  const r = await jouerLeGeste(supabase, p);
  if (typeof r === "string" || "erreur" in r) return r;
  // L'écran du bloc reprend la donnée et la version écrites ici (sans quoi son prochain enregistrement serait refusé).
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);
  return bloc ? { ...r, bloc: { id: bloc.row.id, data: bloc.data, version: bloc.row.version } } : r;
}

async function jouerLeGeste(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; locationId: string; geste: GesteDePiege },
): Promise<{ faits: string[] } | { erreur: string } | "forbidden" | "not_found"> {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  if (!(await lieuDuMonde(supabase, p.locationId, mj.worldId))) return "not_found";
  const g = p.geste;
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);

  if (g.kind === "poser") {
    const fiche = piegeSrd(g.cle);
    if (!fiche) return { erreur: "Ce piège n'existe pas dans les fiches." };
    if (!palierDuPiege(fiche, g.palier)) return { erreur: `${fiche.nom} n'est pas prévu pour ce niveau.` };
    if (fiche.sur === "objet" && !g.objet) return { erreur: `${fiche.nom} se pose sur un objet (un coffre, une porte) : dis lequel.` };
    const data = bloc?.data ?? DEFAULT_TRAPS_BLOCK_DATA;
    const instance: TrapInstance = { id: nouvelId(data, g.cle), cle: g.cle, palier: palierDuPiege(fiche, g.palier)!.niveaux[0], piece: g.piece, objet: g.objet, etat: "arme", declenchements: 0 };
    const suivant: TrapsBlockData = { ...data, traps: [...data.traps, instance] };
    const ok = bloc
      ? (await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: suivant, visibilityLevel: "gm", visibilityScopeId: null, changedBy: p.userId })).ok
      : (await createBlockWithData(supabase, { entityId: p.locationId, blockType: "traps", label: "Pièges", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId, data: suivant })).ok;
    return ok ? { faits: [`${fiche.nom} posé${g.piece ? ` (${g.piece})` : ""}${g.objet ? `, sur ${g.objet}` : ""}.`] } : { erreur: "Le lieu a changé entre-temps : relis-le." };
  }

  const instance = bloc?.data.traps.find((t) => t.id === g.trapId);
  const fiche = instance ? piegeSrd(instance.cle) : null;
  if (!bloc || !instance || !fiche) return "not_found";
  const remplacer = async (traps: TrapInstance[]) =>
    (await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: { ...bloc.data, traps }, visibilityLevel: "gm", visibilityScopeId: null, changedBy: p.userId })).ok;

  const change = (modif: Partial<TrapInstance>) => bloc.data.traps.map((t) => (t.id === g.trapId ? { ...t, ...modif } : t));
  const perime = { erreur: "Le lieu a changé entre-temps : relis-le." };

  switch (g.kind) {
    case "retirer":
      if (!(await remplacer(bloc.data.traps.filter((t) => t.id !== g.trapId)))) return perime;
      await montrerSurLePlan(supabase, p.campaignId, instance, true);
      return { faits: [`${fiche.nom} retiré.`] };
    case "plan": {
      if (g.combatId === null) {
        const { plan: _plan, ...sans } = instance;
        void _plan;
        if (!(await remplacer(bloc.data.traps.map((t) => (t.id === g.trapId ? sans : t))))) return perime;
        await montrerSurLePlan(supabase, p.campaignId, instance, true);
        return { faits: [`${fiche.nom} retiré du plan.`] };
      }
      const combat = await getCombatById(supabase, g.combatId);
      if (!combat || combat.campaign_id !== p.campaignId || combat.status === "ended") return { erreur: "Ce combat n'est plus en cours." };
      if (instance.plan?.combatId === g.combatId) return { faits: [`${fiche.nom} est déjà sur ce plan.`] };
      return (await remplacer(change({ plan: { combatId: g.combatId, cases: [] } })))
        ? { faits: [`${fiche.nom} attend ses cases : peins-les dans l'écran de bataille, outil « Pièges ».`] }
        : perime;
    }
    case "cases": {
      if (!instance.plan) return { erreur: `${fiche.nom} n'est pas sur un plan de combat.` };
      const cases: CaseDePiege[] = g.cases;
      if (new Set(cases.map((x) => `${x.c}:${x.r}`)).size !== cases.length) return { erreur: "Une case en double." };
      if (!(await remplacer(change({ plan: { combatId: instance.plan.combatId, cases } })))) return perime;
      // Déjà repéré par la table, ou déjà joué : ses nouvelles cases se voient ; les anciennes s'effacent.
      const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.locationId], userId: null })).get(p.locationId) ?? new Set<string>();
      if (connuDuPiege(instance.id, facettes).size > 0) {
        await montrerSurLePlan(supabase, p.campaignId, instance, true);
        await montrerSurLePlan(supabase, p.campaignId, { ...instance, plan: { combatId: instance.plan.combatId, cases } });
      }
      return { faits: [`${fiche.nom} : ${cases.length} case${cases.length > 1 ? "s" : ""} sur le plan.`] };
    }
    case "passage": {
      if (instance.etat !== "arme") return { faits: [] };
      const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
      const ligne = combat ? (await listCombatParticipants(supabase, combat.id)).find((l) => l.id === g.participantId) : undefined;
      if (!ligne) return "not_found";
      const pc = ligne.entity_id ? (await listCampaignCharacters(supabase, p.campaignId)).find((c) => c.is_pc && c.entity_id === ligne.entity_id) : undefined;
      if (pc) {
        // La personne qui joue ce personnage a-t-elle repéré le piège (elle, ou toute la table) ?
        const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.locationId], userId: pc.user_id })).get(p.locationId) ?? new Set<string>();
        if (!declenche(fiche, instance, { kind: "passer", connu: connuDuPiege(instance.id, facettes) })) return { faits: [`${fiche.nom} : repéré, ${ligne.label} l'évite.`] };
      }
      const victimes = await victimesDe(supabase, { campaignId: p.campaignId, worldId: mj.worldId, ids: [ligne.id] });
      return { faits: await declencherSur(supabase, { ...p, bloc, instance, fiche, victimes }) };
    }
    case "etat": {
      const mot = { arme: "armé", neutralise: "neutralisé", inerte: "inerte" }[g.etat];
      const traps = bloc.data.traps.map((t) => (t.id === g.trapId ? { ...t, etat: g.etat, ...(g.etat === "arme" ? { declenchements: 0 } : {}) } : t));
      return (await remplacer(traps)) ? { faits: [`${fiche.nom} : ${mot}.`] } : { erreur: "Le lieu a changé entre-temps : relis-le." };
    }
    case "repere": {
      const quoi = fiche.detection.map((d) => d.id);
      if (g.pour === "table") {
        // Toute la table : la facette n'a pas de personne.
        await revealFacets(supabase, { campaignId: p.campaignId, entityId: p.locationId, facets: quoi.map((q) => facetteDuPiege(instance.id, q)), userId: null });
        await montrerSurLePlan(supabase, p.campaignId, instance);
        return { faits: [`${fiche.nom} : repéré par toute la table.`] };
      }
      const personnages = await listCampaignCharacters(supabase, p.campaignId);
      const personnes = [...new Set(personnages.filter((c) => c.is_pc && g.pour.includes(c.entity_id) && c.user_id).map((c) => c.user_id as string))];
      if (personnes.length === 0) return { erreur: "Aucun de ces personnages n'est joué par quelqu'un de la table." };
      for (const userId of personnes) await apprendreDuPiege(supabase, { campaignId: p.campaignId, locationId: p.locationId, trapId: instance.id, quoi, callerId: userId, eventId: null });
      return { faits: [`${fiche.nom} : repéré.`] };
    }
    case "declencher": {
      const victimes = await victimesDe(supabase, { campaignId: p.campaignId, worldId: mj.worldId, ids: g.cibles });
      if (victimes.length === 0) return { erreur: "Ni personnage joueur de la campagne, ni créature du combat en cours." };
      return { faits: await declencherSur(supabase, { ...p, bloc, instance, fiche, victimes }) };
    }
    case "rouler": {
      if (!roulEncore(fiche, instance)) return { erreur: `${fiche.nom} ne roule pas (pas déclenché, ou déjà arrêté).` };
      const victimes = await victimesDe(supabase, { campaignId: p.campaignId, worldId: mj.worldId, ids: g.cibles });
      if (victimes.length === 0) return { erreur: "Ni personnage joueur de la campagne, ni créature du combat en cours." };
      const faits: string[] = [];
      for (const victime of victimes) faits.push(...(await frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.userId, instance, piege: fiche, victime })));
      return { faits };
    }
    case "arreter":
      return (await remplacer(change({ arrete: true }))) ? { faits: [`${fiche.nom} s'arrête.`] } : perime;
  }
}
