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
import { enterScene, type SceneState } from "@/src/core/rules/scene";
import { statblockFromMonsterBlocks } from "@/src/core/rules/srdMapping";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { TextBlockData } from "@/src/core/schemas/blocks/text";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import type { RoadDanger } from "@/src/core/voyage/imprevus";
import type { BandeEnRoute } from "@/src/core/voyage/bandes";
import { phraseDuSigne } from "@/src/core/nature/betesAlterees";
import type { NiveauDEmpreinte } from "@/src/core/nature/teintes";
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
import { choisirLUnique, donnerSaPage, type UniqueSurLeChemin } from "@/src/server/services/uniquesEnJeu";
import { faireNaitre, type Naissance } from "@/src/server/services/naissanceDesCreatures";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/** Au-delà de cette distance (en mètres), les créatures sont loin ; en deçà, à portée de course. */
const LOIN_M = 18;
/** V4-359 : dans une salle, tout le monde est à portée de course. */
const PRES_M = 6;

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
    /** V4-78 : les bêtes de la contrée (genre `bete`) ; leur mort pèsera sur sa réserve. */
    pays?: { betes: readonly Creature[]; /** V4-100 : combien la magie a marqué la contrée. */ terre?: NiveauDEmpreinte; contree: string; joursParAn: number };
    /** V4-240 : la menace dont les créatures surgissent (genre `menace`) ; la scène la garde jusqu'à la fin du combat. */
    menace?: { blockId: string; aLaSource: boolean; creatures: readonly Creature[] };
    /** V4-216 : la bande qui tient cette route ; la scène la garde jusqu'à la fin du combat. */
    bande?: BandeEnRoute;
    /** V4-43 : les créatures qui occupent un lieu d'aventure (genre `menace`, sans menace à faire reculer). */
    lieu?: readonly Creature[];
    /** V4-359 : les créatures sont déjà choisies (un groupe d'un niveau de donjon) : aucun tirage ici. */
    composees?: readonly CreatureTiree[];
    /** V5-45 : une créature unique prend la place de cette rencontre, si son danger tient dans son budget. `seule` : sans elle, personne n'est là. */
    unique?: UniqueSurLeChemin & { seule?: boolean };
    /** V5-46 : la terre où elles naissent ; un ruleset qui a des gabarits y assemble parfois celle qui mène. */
    naissance?: Naissance;
  }
): Promise<RencontreSurgie> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return RIEN;
  const campaign = await getCampaign(supabase, p.campaignId);
  if (!campaign) return RIEN;
  const budget = p.composees ? null : await getEncounterBudgetTableForRuleset(supabase, campaign.rulesetId);
  const ordinaire = p.composees ?? compositionDeRencontre({ genre: p.genre, ...(p.pays ? { betes: p.pays.betes, ...(p.pays.terre ? { terre: p.pays.terre } : {}) } : {}), levels: [p.pcLevel], danger: p.danger, seed: p.seed, table: budget?.rows ?? null, ...(p.menace ? { menace: p.menace.creatures } : p.lieu ? { menace: p.lieu } : {}) });
  // V5-45 : elle est seule de son espèce, et vient seule.
  const unique = p.unique && ordinaire.length > 0 ? choisirLUnique(await getSceneState(supabase, p.campaignId), p.unique, ordinaire.reduce((s, c) => s + c.xp, 0)) : null;
  if (p.unique?.seule && !unique) return RIEN;
  // V5-46 : des brigands sont des gens ; leurs forces sont dans leur métier, pas dans un gabarit.
  const nee = !unique && p.naissance && p.genre !== "brigands" && ordinaire.length > 0 ? await faireNaitre(supabase, { worldId: p.worldId, rulesetId: campaign.rulesetId, tirage: ordinaire, graine: p.seed, naissance: { parmi: p.pays?.betes ?? p.menace?.creatures ?? p.lieu, ...p.naissance } }) : null;
  const tirage = unique ? [unique.creature] : (nee?.tirage ?? ordinaire);
  // V4-78 : aucune bête du pays n'est à la mesure du groupe : celle qu'on a vue passe son chemin.
  if (tirage.length === 0) return p.genre === "bete" ? { ...RIEN, faits: ["La bête observe un moment, puis s'éloigne."] } : RIEN;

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
  // V5-45 : sa page est faite, ou se complète, avant qu'elle entre en scène.
  const prete = unique && p.unique ? await donnerSaPage(supabase, { ...p, chemin: p.unique, ...unique, fiche: fiches.get(unique.creature.key)! }) : null;
  if (unique && !prete) return RIEN;
  // Dans une salle, on se voit de près.
  const metres = p.composees ? PRES_M : distanceDeRencontre(p.terrain, p.seed);
  // V5-46 : ce qu'on voit de celle qui mène, dit au récit et gardé sur sa page.
  const vue = prete ? prete.vue : nee && presentes[0]?.key === tirage[0]!.key ? nee.pieces.flatMap((x) => x.vue ?? []).slice(0, 2).join(" ") : "";
  const pages = await prendreCorps(supabase, {
    ...p,
    creatures: presentes,
    fiches,
    ...(vue && !prete ? { vues: new Map([[tirage[0]!.key, vue]]) } : {}),
    ...(prete ? { connus: new Map([[0, prete.connue.entityId]]) } : chefConnu ? { connus: new Map([[rangDuChef, chefConnu]]) } : {}),
    zone: metres > LOIN_M ? "far" : "near",
    changer: (scene, ids) => ({
      ...scene,
      ...(p.bande ? laBandeEnScene(p.bande, scene, ids, ids[rangDuChef]) : {}),
      ...(prete && p.unique ? { uniques: { ...scene.uniques, [p.unique.unique.id]: prete.connue } } : {}),
      ...(p.menace ? { menace: { blockId: p.menace.blockId, aLaSource: p.menace.aLaSource, creatures: ids } } : {}),
      // V5-45 : elle n'est d'aucune espèce du pays : sa mort ne pèse sur aucune réserve.
      ...(p.genre === "bete" && p.pays && !prete ? { betes: { contree: p.pays.contree, joursParAn: p.pays.joursParAn, creatures: ids.map((entityId, k) => ({ entityId, espece: presentes[k]!.espece ?? presentes[k]!.key })) } } : {}),
    }),
  });
  if (!pages) return RIEN;

  const noms = presentes.map((c) => c.label);
  const alteree = presentes.find((c) => c.alteree)?.alteree;
  const faits = [`Surgissent, à ${metres} m : ${noms.join(", ")}.${alteree ? ` ${phraseDuSigne(alteree, presentes.length)}` : ""}${vue ? ` ${presentes[0]!.label} : ${vue}` : ""}`];
  if (!p.attaque) return { faits, creatures: pages, noms, combat: false };

  // La surprise : la meilleure Discrétion du groupe contre la Perception passive du personnage.
  const discretion = Math.max(
    ...presentes.map((c) => {
      const f = fiches.get(c.key)!;
      const mod = Object.entries(f.skills ?? {}).find(([cle]) => /^(stealth|discr[eé]tion)$/i.test(cle))?.[1] ?? abilityModifier(f.abilities.dex);
      return serverRng.nextInt(20) + 1 + mod;
    })
  );
  const surpris = discretion > p.perceptionPassive;

  const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: pages, noms, but: p.genre === "brigands" ? "piller" : "vaincre", surpris });
  return { faits: [...faits, ...ouvert.faits], creatures: pages, noms, combat: ouvert.combat };
}

/** V4-216 — Ce que la scène retient d'une bande croisée : ses membres, et la page de son chef (s'il est là) pour la prochaine fois. */
function laBandeEnScene(bande: BandeEnRoute, scene: SceneState, creatures: string[], chefId: string | undefined): Pick<SceneState, "bandeCroisee" | "chefsDeBande"> {
  return {
    bandeCroisee: { id: bande.id, chef: bande.chef, effectif: bande.effectif, repaire: bande.repaire, creatures, ...(chefId ? { chefId } : {}) },
    ...(chefId ? { chefsDeBande: chefsGardes({ ...(scene.chefsDeBande ?? {}), [bande.id]: { entityId: chefId, nom: bande.chef } }) } : {}),
  };
}

/** V5-46 — la première impression, en texte que chacun peut lire. */
const ceQuOnEnVoit = (entityId: string, vue: string, createdBy: string) => ({
  entityId,
  blockType: "text",
  display: defaultBlockDisplay("text", "Ce qu'on en voit") as unknown as Json,
  data: { __v: 1, dropCap: false, segments: [{ id: "vue-1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: vue }] }] } satisfies TextBlockData as unknown as Json,
  displayOrder: 1,
  visibilityLevel: "public" as const,
  createdBy,
});

/**
 * Des créatures deviennent des pages du wiki avec leur fiche (réservée au MJ),
 * entrent dans la scène et sont connues du personnage. `changer` : ce que la
 * scène retient de plus. `connus` : celles qui ont déjà leur page, par rang (V4-216). Rend leurs pages, ou `null` sans scène.
 */
export async function prendreCorps(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; creatures: readonly CreatureTiree[]; fiches: ReadonlyMap<string, StatblockBlockData>; connus?: ReadonlyMap<number, string>; /** V5-46 : ce qu'on voit d'une espèce, écrit sur sa page. */ vues?: ReadonlyMap<string, string>; zone: "near" | "far"; changer: (scene: SceneState, ids: string[]) => SceneState }
): Promise<string[] | null> {
  const nouvelles = p.creatures.filter((_, k) => !p.connus?.has(k));
  const pages = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: nouvelles.map((c) => ({ entityKind: "character", name: c.label, aliases: [] })), freshWorld: false });
  await insertImportedBlocks(
    supabase,
    [...nouvelles.map((c, k) => ({
      entityId: pages[k]!.id,
      blockType: "statblock",
      display: defaultBlockDisplay("statblock", "Fiche") as unknown as Json,
      data: p.fiches.get(c.key) as unknown as Json,
      displayOrder: 0,
      visibilityLevel: "gm",
      createdBy: p.callerId,
    })), ...nouvelles.flatMap((c, k) => (p.vues?.get(c.key) ? [ceQuOnEnVoit(pages[k]!.id, p.vues.get(c.key)!, p.callerId)] : []))]
  );
  let rang = 0;
  const ids = p.creatures.map((_, k) => p.connus?.get(k) ?? pages[rang++]!.id);
  const avant = await getSceneState(supabase, p.campaignId);
  if (!avant) return null;
  const scene = p.changer(ids.reduce((s, entityId) => enterScene(s, { entityId, zone: p.zone }), avant), ids);
  await putSceneState(supabase, { campaignId: p.campaignId, state: scene, updatedBy: p.callerId });
  for (const id of ids) await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: id, level: "known" });
  return ids;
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
    /** V4-78 : un gibier levé au bout d'une traque : il détale dès son tour. */
    proies?: boolean;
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
  const esprits: Record<string, EspritDeCombat> = Object.fromEntries(p.creatures.map((x) => [x, { but: p.but, protege: null, mod: 0, etat: "combat", testes: [], ...(p.proies ? { proie: true } : {}) } satisfies EspritDeCombat]));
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
