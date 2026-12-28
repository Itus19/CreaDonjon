import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sceneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { abilityModifier, rollInitiative } from "@/src/core/rules/combat";
import { jouerALInitiative } from "@/src/server/services/aLInitiative";
import { combineAdvantage } from "@/src/core/rules/action";
import type { EspritDeCombat } from "@/src/core/rules/combatMinds";
import type { Point } from "@/src/core/rules/geometry";
import { enterScene } from "@/src/core/rules/scene";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import type { RoadDanger } from "@/src/core/voyage/imprevus";
import type { BandeEnRoute } from "@/src/core/voyage/bandes";
import { compositionDeRencontre, distanceDeRencontre, type Creature, type CreatureTiree, type GenreDeRencontre } from "@/src/core/voyage/rencontre";
import type { TravelTerrain } from "@/src/core/voyage/terrain";
import { insertCombat, listCombatsForCampaign, updateCombatParticipant } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { getCampaign } from "@/src/server/services/campaigns";
import { addEntityParticipant, initiativeForParticipant, setCombatStatus } from "@/src/server/services/combats";
import { discoverEntity } from "@/src/server/services/discoveries";
import { getEncounterBudgetTableForRuleset } from "@/src/server/services/encounters";
import { createImportedEntities } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/** Au-delà de cette distance (en mètres), les créatures sont loin ; en deçà, à portée de course. */
const LOIN_M = 18;

export interface RencontreSurgie {
  faits: string[];
  /** Les créatures entrées dans la scène, et leurs noms. */
  creatures: string[];
  noms: string[];
  /** Un combat s'est ouvert : seuls ceux plus rapides que le personnage jouent avant lui. */
  combat: boolean;
}

/** V4-216 — la créature du SRD qui mène une bande (`BRIGANDS`). */
const CHEF_DE_BANDE = "bandit-captain";
/** Les chefs de bande dont la scène retient la page : les derniers croisés. */
const CHEFS_GARDES = 12;
const chefsGardes = <T>(chefs: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(chefs).slice(-CHEFS_GARDES));

const RIEN: RencontreSurgie = { faits: [], creatures: [], noms: [], combat: false };

/**
 * V3.2-227 (ADR 0139) — Une rencontre hostile de la route prend corps : des
 * créatures du SRD de ce terrain (ou des brigands), en nombre choisi par le
 * budget de rencontre, deviennent des pages du wiki avec leur fiche (bloc
 * `statblock` réservé au MJ), entrent dans la scène à la distance du SRD,
 * puis, si `attaque`, ouvrent le combat contre le personnage : surprise
 * quand leur Discrétion bat sa Perception passive (règle 2024 : désavantage
 * à l'initiative), initiatives lancées par le serveur, but de combat fixé
 * (une bête veut vaincre, un brigand piller ; ADR 0122).
 *
 * Coût (docs/QUOTAS.md), seulement quand une rencontre hostile tombe : la
 * partie, la table de budget, une fiche de règle par espèce, une création
 * groupée de pages et de fiches, la scène ; si le combat s'ouvre, une
 * écriture par participant. Rien à un tour ordinaire.
 */
export async function faireSurgirLaRencontre(
  supabase: TypedClient,
  p: {
    worldId: string;
    campaignId: string;
    callerId: string;
    pcEntityId: string;
    locale: Locale;
    genre: GenreDeRencontre;
    terrain: TravelTerrain;
    danger: RoadDanger;
    seed: number;
    pcLevel: number;
    perceptionPassive: number;
    /** Faux : elles sont là, menaçantes, mais n'attaquent pas encore (des brigands qui exigent la bourse). */
    attaque: boolean;
    /** V4-240 : la menace dont les créatures surgissent (genre `menace`) ; la scène la garde jusqu'à la fin du combat. */
    menace?: { blockId: string; aLaSource: boolean; creatures: readonly Creature[] };
    /** V4-216 : la bande qui tient cette route ; la scène la garde jusqu'à la fin du combat. */
    bande?: BandeEnRoute;
  }
): Promise<RencontreSurgie> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return RIEN;
  const campaign = await getCampaign(supabase, p.campaignId);
  if (!campaign) return RIEN;
  const budget = await getEncounterBudgetTableForRuleset(supabase, campaign.rulesetId);
  const tirage = compositionDeRencontre({ genre: p.genre, terrain: p.terrain, levels: [p.pcLevel], danger: p.danger, seed: p.seed, table: budget?.rows ?? null, ...(p.menace ? { menace: p.menace.creatures } : {}) });
  if (tirage.length === 0) return RIEN;

  // Une fiche de règle par espèce ; une espèce absente du ruleset ne surgit pas.
  const fiches = new Map<string, StatblockBlockData>();
  for (const key of new Set(tirage.map((c) => c.key))) {
    const fiche = await ficheDuSrd(supabase, p.worldId, key);
    if (fiche) fiches.set(key, fiche);
  }
  // V4-216 : le chef de bande du tirage est celui de la bande, avec son nom.
  const presentes: CreatureTiree[] = tirage.filter((c) => fiches.has(c.key)).map((c, k, tous) => (p.bande && c.key === CHEF_DE_BANDE && tous.findIndex((x) => x.key === CHEF_DE_BANDE) === k ? { ...c, label: p.bande.chef } : c));
  if (presentes.length === 0) {
    console.error("Rencontre de la route : aucune créature du tirage n'est dans le ruleset", p.worldId, tirage.map((c) => c.key));
    return RIEN;
  }

  const rangDuChef = p.bande ? presentes.findIndex((c) => c.label === p.bande!.chef) : -1;
  // V4-216 : un chef déjà croisé, et toujours en vie, garde sa page.
  const dejaVu = p.bande && rangDuChef >= 0 ? (await getSceneState(supabase, p.campaignId))?.chefsDeBande?.[p.bande.id] : undefined;
  const chefConnu = dejaVu && dejaVu.nom === p.bande!.chef ? dejaVu.entityId : null;
  const nouvelles = presentes.filter((_, k) => chefConnu === null || k !== rangDuChef);
  const nees = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: nouvelles.map((c) => ({ entityKind: "character", name: c.label, aliases: [] })), freshWorld: false });
  const pages = presentes.map((c) => (nouvelles.includes(c) ? { id: nees[nouvelles.indexOf(c)]!.id } : { id: chefConnu! }));
  await insertImportedBlocks(
    supabase,
    nouvelles.map((c, k) => ({
      entityId: nees[k]!.id,
      blockType: "statblock",
      display: defaultBlockDisplay("statblock", "Fiche") as unknown as Json,
      data: fiches.get(c.key) as unknown as Json,
      displayOrder: 0,
      visibilityLevel: "gm",
      createdBy: p.callerId,
    }))
  );

  const metres = distanceDeRencontre(p.terrain, p.seed);
  const zone = metres > LOIN_M ? ("far" as const) : ("near" as const);
  let scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return RIEN;
  for (const page of pages) scene = enterScene(scene, { entityId: page.id, zone });
  if (p.menace) scene = { ...scene, menace: { blockId: p.menace.blockId, aLaSource: p.menace.aLaSource, creatures: pages.map((x) => x.id) } };
  if (p.bande) {
    const chefId = rangDuChef >= 0 ? pages[rangDuChef]!.id : undefined;
    scene = {
      ...scene,
      bandeCroisee: { id: p.bande.id, chef: p.bande.chef, effectif: p.bande.effectif, repaire: p.bande.repaire, creatures: pages.map((x) => x.id), ...(chefId ? { chefId } : {}) },
      ...(chefId ? { chefsDeBande: chefsGardes({ ...(scene.chefsDeBande ?? {}), [p.bande.id]: { entityId: chefId, nom: p.bande.chef } }) } : {}),
    };
  }
  await putSceneState(supabase, { campaignId: p.campaignId, state: scene, updatedBy: p.callerId });
  for (const page of pages) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page.id, level: "known" });

  const noms = presentes.map((c) => c.label);
  const faits = [`Surgissent, à ${metres} m : ${noms.join(", ")}.`];
  if (!p.attaque) return { faits, creatures: pages.map((x) => x.id), noms, combat: false };

  // La surprise : la meilleure Discrétion du groupe contre la Perception passive du personnage.
  const discretion = Math.max(
    ...presentes.map((c) => {
      const f = fiches.get(c.key)!;
      const mod = Object.entries(f.skills ?? {}).find(([cle]) => /^(stealth|discr[eé]tion)$/i.test(cle))?.[1] ?? abilityModifier(f.abilities.dex);
      return serverRng.nextInt(20) + 1 + mod;
    })
  );
  const surpris = discretion > p.perceptionPassive;

  const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: pages.map((x) => x.id), noms, but: p.genre === "brigands" ? "piller" : "vaincre", surpris });
  return { faits: [...faits, ...ouvert.faits], creatures: pages.map((x) => x.id), noms, combat: ouvert.combat };
}

/** La fiche (bloc `statblock`) d'une créature du ruleset du monde, tirée de sa fiche de règle ; `null` si elle n'y est pas. */
export async function ficheDuSrd(supabase: TypedClient, worldId: string, key: string): Promise<StatblockBlockData | null> {
  const entry = await getRuleEntryForWorld(supabase, worldId, key, "fr");
  const statBlock = entry?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;
  if (!entry || !statBlock) return null;
  return statblockFromMonsterBlocks({
    statBlock,
    traits: entry.blocks.find((b) => b.blockType === "traits")?.data as TraitsBlockData | undefined,
    actions: entry.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined,
    legendaryActions: entry.blocks.find((b) => b.blockType === "legendary_actions")?.data as LegendaryActionsBlockData | undefined,
  });
}

/**
 * V3.2-234 — Le combat contre des créatures déjà dans la scène : initiatives
 * lancées par le serveur (désavantage au personnage surpris), but de combat
 * fixé (ADR 0122). Rien si un combat tourne déjà.
 */
export async function ouvrirLeCombat(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    pcEntityId: string;
    locale: Locale;
    creatures: string[];
    noms: string[];
    but: EspritDeCombat["but"];
    surpris: boolean;
    /** V4-198 : les créatures sont prises de court (désavantage à leur Initiative) : le personnage a déjoué leur embuscade. */
    creaturesSurprises?: boolean;
    /** V4-198 : où chacun entre au combat sur le plan de la pièce (par entité) ; sans place, le combat se joue par zones. */
    places?: Record<string, Point>;
  }
): Promise<{ faits: string[]; combat: boolean; combatId?: string; round?: number | null; lignes?: Record<string, string> }> {
  if (p.creatures.length === 0) return { faits: [], combat: false };
  const combats = await listCombatsForCampaign(supabase, p.campaignId);
  if (combats.some((c) => c.status === "running")) return { faits: [], combat: false };
  const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
  const combat = await insertCombat(supabase, { campaignId: p.campaignId, sessionId, name: null });
  const auJet: string[] = [];
  const lignes: Record<string, string> = {};
  // V4-190 : la Sensibilité au soleil pèse sur l'initiative (un test de Dextérité) ; la météo n'est lue qu'une fois, et seulement pour une créature sensible.
  let soleilLu: Promise<boolean> | null = null;
  const auSoleil = () => (soleilLu ??= sceneEnPleinSoleil(supabase, { campaignId: p.campaignId }));
  for (const [id, allie] of [[p.pcEntityId, true] as const, ...p.creatures.map((x) => [x, false] as const)]) {
    const ligne = await addEntityParticipant(supabase, { combatId: combat.id, entityId: id, campaignId: p.campaignId, locale: p.locale, isAlly: allie });
    if (!ligne) continue;
    lignes[id] = ligne.id;
    const init = await initiativeForParticipant(supabase, ligne, p.campaignId, p.locale, auSoleil);
    const avantage = (id === p.pcEntityId ? p.surpris : p.creaturesSurprises === true) ? combineAdvantage("disadvantage", init.advantage) : init.advantage;
    const place = p.places?.[id];
    await updateCombatParticipant(supabase, ligne.id, { initiative: rollInitiative(init.mod, serverRng, avantage), ...(place ? { position: place } : {}) });
    // V4-109 (A13) : le personnage joue l'Initiative : ce qui revient alors (Rage persistante), d'office.
    if (id === p.pcEntityId) auJet.push(...(await jouerALInitiative(supabase, { entityId: id, campaignId: p.campaignId, callerId: p.callerId, callerIsGm: true, locale: p.locale })));
  }
  const esprits: Record<string, EspritDeCombat> = Object.fromEntries(p.creatures.map((x) => [x, { but: p.but, protege: null, mod: 0, etat: "combat", testes: [] } satisfies EspritDeCombat]));
  await setCombatStatus(supabase, { combatId: combat.id, status: "running", actorUserId: p.callerId });
  const avant = await getSceneState(supabase, p.campaignId);
  if (avant) {
    await putSceneState(supabase, {
      campaignId: p.campaignId,
      state: { ...avant, activeCombatId: combat.id, combatMinds: { combatId: combat.id, agresseurId: p.creatures[0]!, cibleId: p.pcEntityId, esprits } },
      updatedBy: p.callerId,
    });
  }
  return { faits: [`Le combat commence : ${p.noms.join(", ")} contre le personnage.${p.surpris ? " Pris par surprise : le personnage." : ""}${p.creaturesSurprises ? ` Pris par surprise : ${p.noms.join(", ")}.` : ""}`, ...auJet], combat: true, combatId: combat.id, round: combat.round, lignes };
}
