import "server-only";
import { ref } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import { tablesDesUsages } from "@/src/core/rules/activation";
import { tiragesDesTables } from "@/src/core/rules/triggers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { abilityModifier } from "@/src/core/rules/combat";
import { formatFormulaNode } from "@/src/core/formula";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/core/rules/npcRolls";
import { chargeDuSort, eclatsDuSort, sansEclats } from "@/src/core/rules/chargeDuSort";
import { runEffectList } from "@/src/core/rules/effectList";
import type { EffectNode, ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { ORDRE_FR } from "@/src/core/rules/conduite";
import { cleDeFicheDuSort, cleDUsage, incantationDuPnj, moyenneFormule, sortAReconnaitre, type IncantationPnj, type SortJouable, type ZoneDeSort } from "@/src/core/rules/npcSpells";
import { resolveScaledFormulaText } from "@/src/core/rules/scaling";
import { issueSiCombattue, spellSummary, type SpellGenre } from "@/src/core/rules/spellCast";
import type { SpellMaterial } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { SPELL_MOD_REF } from "@/src/core/rules/srdMapping";
import { zEffectsBlockData, zScalingBlockData, zSpellCastingBlockData, type EffectsBlockData, type ScalingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zStatblockBlockData, type StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { serverRng } from "@/src/server/services/rng";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** La caractéristique de sauvegarde d'un sort, telle que l'import l'écrit (`dex`), comme `soloSpells.ts`. */
function caracteristiqueDe(brut: string): Ability | null {
  const key = brut.trim().toLowerCase();
  return key in ABILITY_LABELS ? (key as Ability) : null;
}

/** La mécanique d'un sort, lue une fois dans sa fiche de règle. */
export interface MecaniqueSort {
  key: string;
  /** Son nom dans la langue de la partie (`resolveRuleNames`). */
  nom: string;
  niveau: number;
  genre: SpellGenre;
  sauvegarde: { caracteristique: Ability; surReussite: string | undefined } | null;
  typeDegats: string | undefined;
  impose: boolean;
  effets: EffectsBlockData | undefined;
  scaling: ScalingBlockData | undefined;
  /** V3.2-162 — sa zone ; V4-55 : la zone typée de la fiche, qui dit d'où elle part. */
  zone: ZoneDeSort | null;
  /** V3.2-164 — son école (« evocation »), pour Sculpter les sorts. */
  ecole?: string;
  /** V3.2-222 — ses composantes (V, S, M) et la composante matérielle (V4-55 : typée). */
  composantes?: ("V" | "S" | "M")[];
  material?: SpellMaterial;
  /** V4-65 — un sort de concentration : le lanceur se concentre, et un coup peut la rompre. */
  concentration?: boolean;
}

/** La formule de dégâts du sort au niveau où il est lancé ; `null` sans dégâts. */
export function formuleAuNiveau(m: MecaniqueSort, niveau: number): string | null {
  const base = spellSummary(m.effets).formula;
  if (!base || !m.typeDegats) return null;
  return m.scaling ? resolveScaledFormulaText(m.scaling, niveau, m.effets, base) : formatFormulaNode(base);
}

/**
 * V4-151 — la formule de dégâts d'un mot de pouvoir au-dessus de son seuil (Mortel : 12d12) ; `null` sans dégâts
 * (Étourdissant). Le PNJ ne connaît pas les PV de sa cible : c'est ce qu'il est sûr d'obtenir.
 */
export function formuleAuDessusDuSeuil(m: MecaniqueSort): string | null {
  const seuil = m.effets?.effects.find((e): e is Extract<EffectNode, { action: "hp_threshold" }> => e.action === "hp_threshold");
  const degats = seuil?.on_over?.find((e): e is Extract<EffectNode, { action: "deal_damage" }> => e.action === "deal_damage");
  return degats ? formatFormulaNode(degats.amount) : null;
}

/**
 * V4-140 — les soins d'un sort de soin (Soins, Mot de guérison) lancé par un PNJ au niveau dit : sa formule
 * (« 2d8 + MOD »), le modificateur de sa caractéristique d'incantation, dé du serveur (règle 8). `null` : pas un soin.
 */
export function lancerUnSoin(m: MecaniqueSort, niveau: number, modIncantation: number): number | null {
  if (m.genre !== "heal" || !m.effets) return null;
  // V4-120 : par l'exécuteur unique, comme tout sort ; la cible n'a pas besoin de nombres pour un soin.
  const charge = chargeDuSort({ effects: m.effets, scaling: m.scaling, level: niveau });
  const joue = runEffectList({
    parUnSort: true,
    effects: charge.effects,
    durableEffects: charge.durable_effects,
    actorId: "pnj:lanceur",
    targetIds: ["pnj:cible"],
    ctx: { actors: { "pnj:lanceur": { conditions: [], features: [], numbers: { "slot.level": niveau, [SPELL_MOD_REF]: modIncantation, spell_ability_mod: modIncantation } }, "pnj:cible": { conditions: [], features: [], numbers: {} } } },
    originId: `npc-spell:${m.key}`,
    currentTurn: null,
    round: null,
    rng: serverRng,
  });
  if (!joue.ok) {
    console.error("Soin de PNJ injouable par l'exécuteur", m.key, joue.reason, joue.detail);
    return null;
  }
  const soin = joue.effects.find((e) => e.action === "heal");
  return soin && soin.action === "heal" ? Math.max(0, soin.amount) : null;
}

/**
 * V4-151 — Mot de pouvoir guérisseur lancé par un PNJ : tous les PV de sa cible (`pv` lus sur sa ligne), et les états
 * qu'il lève (Charmé, Effrayé, Paralysé, Empoisonné, Étourdi ; À terre marqué `reaction`, tranché par l'appelant).
 * `null` : pas un soin total, ou l'exécuteur le refuse.
 */
export function lancerUnSoinTotal(m: MecaniqueSort, niveau: number, cible: { id: string; pv: { current: number; max: number; temp: number } }): { soin: number; leves: Extract<ResolvedEffect, { action: "remove_condition" }>[] } | null {
  if (m.genre !== "heal" || !m.effets || !spellSummary(m.effets).healFull) return null;
  const charge = chargeDuSort({ effects: m.effets, scaling: m.scaling, level: niveau });
  const joue = runEffectList({
    parUnSort: true,
    effects: charge.effects,
    durableEffects: charge.durable_effects,
    actorId: "pnj:lanceur",
    targetIds: [cible.id],
    ctx: { actors: { "pnj:lanceur": { conditions: [], features: [], numbers: { "slot.level": niveau } }, [cible.id]: { conditions: [], features: [], numbers: { "hp.current": cible.pv.current, "hp.max": cible.pv.max, "hp.temp": cible.pv.temp } } } },
    originId: `npc-spell:${m.key}`,
    currentTurn: null,
    round: null,
    rng: serverRng,
  });
  if (!joue.ok) {
    console.error("Soin total de PNJ injouable par l'exécuteur", m.key, joue.reason, joue.detail);
    return null;
  }
  const soin = joue.effects.find((e): e is Extract<ResolvedEffect, { action: "heal" }> => e.action === "heal");
  return { soin: soin ? Math.max(0, soin.amount) : 0, leves: joue.effects.filter((e): e is Extract<ResolvedEffect, { action: "remove_condition" }> => e.action === "remove_condition") };
}

/**
 * V4-97 — Un sort payé : le PNJ le lance sur le personnage, hors combat, par
 * l'exécuteur unique (comme ses soins). Les dés au serveur (règle 8). Rend
 * les effets qui touchent le personnage, que la boucle du tour applique.
 */
export function lancerUnSortPaye(p: { m: MecaniqueSort; niveau: number; modIncantation: number; incantation: IncantationPnj; pjId: string }): ResolvedEffect[] {
  if (!p.m.effets) return [];
  const charge = chargeDuSort({ effects: p.m.effets, scaling: p.m.scaling, level: p.niveau });
  const numbers: Record<string, number> = { "slot.level": p.niveau, [SPELL_MOD_REF]: p.modIncantation, spell_ability_mod: p.modIncantation };
  if (p.incantation.dd !== null) numbers.spell_save_dc = p.incantation.dd;
  if (p.incantation.bonusAttaque !== null) numbers.spell_attack_bonus = p.incantation.bonusAttaque;
  const joue = runEffectList({
    parUnSort: true,
    effects: charge.effects,
    durableEffects: charge.durable_effects,
    actorId: "pnj:lanceur",
    targetIds: [p.pjId],
    ctx: { actors: { "pnj:lanceur": { conditions: [], features: [], numbers }, [p.pjId]: { conditions: [], features: [], numbers: {} } } },
    originId: `npc-spell:${p.m.key}`,
    currentTurn: null,
    round: null,
    rng: serverRng,
  });
  if (!joue.ok) {
    console.error("Sort payé injouable par l'exécuteur", p.m.key, joue.reason, joue.detail);
    return [];
  }
  return joue.effects.filter((e) => !("who" in e) || e.who === p.pjId);
}

/**
 * V3.2-161 — La mécanique des sorts que les PNJ du combat savent lancer, en
 * une lecture groupée de leurs fiches de règle (et de leurs noms). Rien n'est
 * lu sans PNJ lanceur de sorts.
 * Coût : la partie et le ruleset du monde, les fiches des sorts, leurs noms.
 */
export async function chargerSortsDesPnj(
  supabase: TypedClient,
  params: { campaignId: string; incantations: readonly IncantationPnj[]; locale: Locale }
): Promise<Map<string, MecaniqueSort>> {
  const out = new Map<string, MecaniqueSort>();
  const keys = [...new Set(params.incantations.flatMap((i) => i.sorts.map((s) => s.key)))];
  const fiches = keys.map(cleDeFicheDuSort);
  if (keys.length === 0) return out;
  const campaign = await getCampaignById(supabase, params.campaignId);
  const rulesetId = campaign ? await getWorldDefaultRulesetId(supabase, campaign.world_id) : null;
  if (!rulesetId) return out;
  const [resolus, noms] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, rulesetId, fiches), resolveRuleNames(supabase, rulesetId, params.locale, fiches)]);
  for (const key of keys) {
    const blocs = resolus.get(cleDeFicheDuSort(key));
    const casting = zSpellCastingBlockData.safeParse(blocs?.blocksByType.get("spell_casting"));
    if (!casting.success) continue;
    const effets = zEffectsBlockData.safeParse(blocs?.blocksByType.get("effects"));
    const scaling = zScalingBlockData.safeParse(blocs?.blocksByType.get("scaling"));
    const resume = spellSummary(effets.success ? effets.data : undefined);
    const caracteristique = resume.save ? caracteristiqueDe(resume.save.ability) : null;
    out.set(key, {
      key,
      nom: noms.get(cleDeFicheDuSort(key)) ?? blocs?.name ?? key,
      niveau: casting.data.level,
      genre: resume.genre,
      sauvegarde: caracteristique ? { caracteristique, surReussite: resume.save?.half ? "half" : "none" } : null,
      typeDegats: resume.damageType,
      impose: resume.conditions.length > 0,
      effets: effets.success ? effets.data : undefined,
      scaling: scaling.success ? scaling.data : undefined,
      zone: casting.data.area ?? null,
      ecole: casting.data.school.toLowerCase(),
      composantes: casting.data.components,
      ...(casting.data.material ? { material: casting.data.material } : {}),
      ...(casting.data.concentration ? { concentration: true } : {}),
    });
  }
  return out;
}

/** Les sorts de ce PNJ que le moteur sait jouer, avec ce qu'il en a déjà lancé (`resources_used`, clé `spell:<clé>`). */
export function sortsJouables(
  incantation: IncantationPnj,
  mecaniques: ReadonlyMap<string, MecaniqueSort>,
  utilises: Readonly<Record<string, number>>,
  /** V3.2-162 — combien d'ennemis du lanceur ce sort toucherait ce tour ; V3.2-164 : et combien de ses alliés. */
  touchesPour: (m: MecaniqueSort, niveauLance: number) => { ennemis: number; allies: number } = () => ({ ennemis: 1, allies: 0 })
): SortJouable[] {
  return incantation.sorts.flatMap((s) => {
    const m = mecaniques.get(s.key);
    if (!m) return [];
    // V3.2-221 : un sort de dégâts sans jet (Projectile magique) se joue aussi : il touche d'office.
    // V4-151 : un mot de pouvoir aussi (ni jet ni sauvegarde) ; le PNJ ignore les PV de sa cible, il vaut ce qu'il fait au-dessus du seuil.
    const jouable = (m.genre === "save" && m.sauvegarde !== null && incantation.dd !== null) || (m.genre === "attack" && incantation.bonusAttaque !== null) || m.genre === "damage" || m.genre === "threshold";
    const formule = !jouable ? null : m.genre === "threshold" ? formuleAuDessusDuSeuil(m) : formuleAuNiveau(m, s.niveauLance ?? m.niveau);
    const { ennemis: touches, allies } = m.zone ? touchesPour(m, s.niveauLance ?? m.niveau) : { ennemis: 1, allies: 0 };
    return [
      {
        key: s.key,
        usages: s.usages,
        utilises: utilises[cleDUsage(s)] ?? 0,
        moyenne: formule ? moyenneFormule(formule) : 0,
        impose: m.impose,
        // V4-154 : les états qu'il impose ; `sortDuTour` le fait passer d'abord tant que la cible ne les porte pas.
        ...(m.impose ? { etats: spellSummary(m.effets).conditions } : {}),
        ...(touches !== 1 ? { touches } : {}),
        ...(allies > 0 ? { allies } : {}),
        // V4-114 (C18) : il impose une conduite (Injonction, Suggestion, Confusion) ; `sortDuTour` le fait passer d'abord.
        ...(m.effets?.durable_effects?.some((d) => d.conduct) ? { conduite: true as const } : {}),
      },
    ];
  });
}

/** Le bonus de sauvegarde d'une cible : sa fiche de personnage, ou sa fiche allégée. */
export type BonusDeSauvegarde = (caracteristique: Ability) => number;

export function bonusDeFicheAllegee(fiche: StatblockBlockData): BonusDeSauvegarde {
  return (c) => fiche.saving_throws?.[c] ?? abilityModifier(fiche.abilities[c]);
}

export interface SortLance {
  /** Les phrases du tour ; le nom du sort seulement s'il est reconnu (V3.2-147). */
  faits: string[];
  /** Les dégâts de chaque cible touchée (identifiant de participant). */
  degats: Map<string, number>;
  niveau: number;
  /** V4-127 : les cibles qui ont raté leur sauvegarde (ou que l'attaque a touchées) : les états du sort les visent. */
  ratees: string[];
  /** V4-154 : la sauvegarde de chaque cible (d20 gardé, total), pour la fenêtre de réaction du personnage. */
  jets?: Record<string, { roll: number; total: number; automatic?: true }>;
  /**
   * V4-154 (table) : les dégâts qu'une cible `demandee` subirait en ratant, figés pour sa demande de sauvegarde
   * (ADR 0044) ; ni dans `degats`, ni dans `ratees` : sa réponse les tranche.
   */
  figes?: Record<string, number>;
  /**
   * V4-151 — un mot de pouvoir : les dégâts résolus de chaque cible (`lethal` : morte sur le coup, sans type), et
   * les effets qui durent qu'il pose (Étourdi avec sa sauvegarde répétée, Vitesse 0), porteur = l'identifiant de la cible.
   */
  motDePouvoir?: { degats: Extract<ResolvedEffect, { action: "deal_damage" }>[]; tenus: ActiveDurableEffect[]; /** V4-195 : les cibles stabilisées (Stabilisation lancée par le MJ). */ stables?: Extract<ResolvedEffect, { action: "stabilize" }>[] };
  /**
   * V4-114 (C18) — les effets qui portent une conduite imposée (l'ordre d'Injonction, la table de Confusion), posés
   * sur ceux qui ont raté, porteur = l'identifiant de la cible ; le tour des PNJ les range sur leur ligne.
   */
  conduites?: ActiveDurableEffect[];
  /** V4-118 (H13) : les tirages des tables sans remise du sort, à ajouter aux usages de la ligne du lanceur. */
  tirages?: Record<string, number>;
  /**
   * V4-195 (Couteau de glace) — touché ou raté, le sort explose : la sauvegarde de la cible et des autres `cibles`
   * (ses voisines, que l'appelant lit sur le plan), et leurs dégâts, d'un autre type que ceux de l'attaque.
   */
  eclats?: { degats: Map<string, number>; type: string | null; /** À la table : les dégâts qu'une cible `demandee` subirait en ratant, figés pour sa demande. */ figes: Record<string, number>; caracteristique: Ability };
}

export interface CibleDeSort {
  id: string;
  label: string;
  ac: number | null;
  bonusSauvegarde: BonusDeSauvegarde;
  /** V4-105 (D9) : ce que ses états font à sa sauvegarde (`sauvegardeSelonEtats`) ; absent : rien. */
  selonEtats?: (caracteristique: Ability) => "fail" | "advantage" | "disadvantage" | null;
  /** V4-125 : Esquive totale, avec les états de la cible (Neutralisée, elle ne joue pas) ; absent : non. */
  /** V4-118 (H1) : `evasion`, les caractéristiques protégées ; absent : la Dextérité. */
  derobade?: { conditions: readonly string[]; evasion?: readonly string[]; /** V4-247 (Cercle de pouvoir) : une réussite pour moitié n'inflige rien. */ reussiteSansDegats?: boolean };
  /**
   * V4-154 (table) : la personne qui joue ce PJ fait elle-même sa sauvegarde (une demande, ADR 0044), où sa réaction
   * et celles des autres PJ s'offrent (Contre-charme). L'exécuteur la joue ratée, sans dé, pour figer ses dégâts.
   */
  demandee?: true;
  /** V4-151 : ses points de vie, lus par un mot de pouvoir (Mortel : 100 ou moins ; Étourdissant : 150 ou moins). */
  pv?: { current: number; max: number; temp: number };
}

/**
 * V3.2-161 — Un PNJ lance un sort de sa fiche : sauvegarde contre le DD de
 * sa fiche, ou jet d'attaque de sort contre la CA ; les dés lancés par le
 * serveur (règle 8). V3.2-162 : une zone touche toutes ses `cibles` ; les
 * dégâts se lancent une fois, chacune fait sa sauvegarde (règles 2024). Un
 * sort d'attaque ne vise que la première. `nomVu` : le nom que le personnage
 * lui connaît (reconnu), sinon `null`, et la phrase dit seulement « un sort ».
 */
export function resoudreSortDePnj(p: {
  lanceur: string;
  cibles: readonly CibleDeSort[];
  incantation: IncantationPnj;
  mecanique: MecaniqueSort;
  niveauLance: number | null;
  nomVu: string | null;
  /** Le modificateur de sa caractéristique d'incantation (le « MOD » d'une formule du SRD). */
  modIncantation: number;
  /** V4-114 : la variante choisie (l'ordre d'Injonction, `ordreDuPnj`) ; absente : la charge de base. */
  variante?: string | null;
  /** V4-118 (H13) : les usages du lanceur (`resources_used` de sa ligne), où ses tables sans remise gardent leurs tirages. */
  usages?: Readonly<Record<string, number>>;
}): SortLance {
  const m = p.mecanique;
  const niveau = p.niveauLance ?? m.niveau;
  const quoi = p.nomVu ?? "un sort";
  const types = m.typeDegats ? ` ${DAMAGE_TYPE_LABELS_FR[m.typeDegats.toLowerCase()] ?? m.typeDegats}` : "";
  const cleDuType = m.typeDegats?.toLowerCase() ?? "";
  const degats = new Map<string, number>();
  const premiere = p.cibles[0]!;
  // V4-120 : la charge de la fiche, montée au niveau du lancer, jouée par l'exécuteur unique. Un sort d'attaque ne vise que la première.
  const chargeEntiere = m.effets ? chargeDuSort({ effects: m.effets, scaling: m.scaling, level: niveau, damageType: p.variante ?? null }) : null;
  // V4-195 (Couteau de glace) : l'explosion d'un sort d'attaque se joue à part, sur la cible et ses voisines (`cibles`).
  const eclats = m.genre === "attack" && chargeEntiere ? eclatsDuSort(chargeEntiere) : null;
  const charge = eclats && chargeEntiere ? sansEclats(chargeEntiere) : chargeEntiere;
  const sauvegarde = m.genre === "save" ? m.sauvegarde : null;
  // V4-114 : l'ordre se prononce à voix haute ; il s'entend, qu'il prenne ou non.
  const ordre = m.effets ? spellSummary(m.effets).orders.find((o) => o.variant === (p.variante ?? null)) : undefined;
  const ordreDit = ordre ? ` — « ${ORDRE_FR[ordre.order]} »` : "";
  const visees = m.genre === "save" ? p.cibles : [premiere];
  const resumeDeSauvegarde = m.effets ? spellSummary(m.effets).save : null;
  const avantageSiCombattue = resumeDeSauvegarde?.advantageIfFighting === true || resumeDeSauvegarde?.successIfFighting === true;
  // V4-195 (Discours captivant) : la cible qu'il combat réussit d'office.
  const siCombattue = resumeDeSauvegarde?.successIfFighting === true ? ("success" as const) : ("advantage" as const);
  const lanceurId = "pnj:lanceur";
  const numbers: Record<string, number> = { "slot.level": niveau, [SPELL_MOD_REF]: p.modIncantation, spell_ability_mod: p.modIncantation };
  if (p.incantation.dd !== null) numbers.spell_save_dc = p.incantation.dd;
  if (p.incantation.bonusAttaque !== null) numbers.spell_attack_bonus = p.incantation.bonusAttaque;
  const actors: Record<string, TriggerActorState> = { [lanceurId]: { conditions: [], features: [], numbers } };
  for (const c of visees) {
    const issueLue = sauvegarde ? (c.demandee ? "fail" : (c.selonEtats?.(sauvegarde.caracteristique) ?? null)) : null;
    // V4-180 (Domination) : le PNJ lance en combat ; la cible qu'il combat fait son jet avec l'Avantage.
    const issue = sauvegarde && !c.demandee && avantageSiCombattue ? issueSiCombattue(issueLue, siCombattue) : issueLue;
    actors[c.id] = {
      conditions: c.derobade?.conditions ?? [],
      features: [],
      numbers: {
        ...(c.ac !== null ? { ac: c.ac } : {}),
        ...(sauvegarde ? { [`save.${sauvegarde.caracteristique}`]: c.bonusSauvegarde(sauvegarde.caracteristique) } : {}),
        // V4-151 : les PV, que lit un mot de pouvoir.
        ...(c.pv ? { "hp.current": c.pv.current, "hp.max": c.pv.max, "hp.temp": c.pv.temp } : {}),
      },
      ...(sauvegarde && issue ? { saveOutcomes: { [sauvegarde.caracteristique]: issue } } : {}),
      ...(c.derobade && !c.demandee ? { evasion: c.derobade.evasion ?? true } : {}),
      ...(c.derobade?.reussiteSansDegats && !c.demandee ? { reussiteSansDegats: true } : {}),
    };
  }
  const joue = charge
    ? runEffectList({
      parUnSort: true,
        effects: charge.effects,
        durableEffects: charge.durable_effects,
        actorId: lanceurId,
        targetIds: visees.map((c) => c.id),
        ctx: { actors, ...(p.usages ? { tablesDrawn: tablesDesUsages(p.usages) } : {}) },
        originId: `npc-spell:${m.key}`,
        currentTurn: null,
        round: null,
        rng: serverRng,
        // Règle 2024 : les dégâts d'un sort se lancent une fois pour toutes les cibles.
        sharedDice: true,
      })
    : null;
  if (joue && !joue.ok) console.error("Sort de PNJ injouable par l'exécuteur", m.key, joue.reason, joue.detail);
  const resolus = joue?.ok ? joue.effects : [];
  // V4-118 (H13) : ce que ses tables sans remise ont tiré ; l'appelant l'ajoute aux usages de la ligne du lanceur.
  const tirages = tiragesDesTables(resolus);
  const avecTirages = Object.keys(tirages).length > 0 ? { tirages } : {};
  const conduites = (joue?.ok ? joue.applied : []).filter((a) => a.conduct).map((a) => ({ ...a, label: p.nomVu ?? a.label }));
  for (const e of resolus) if (e.action === "deal_damage" && e.amount > 0) degats.set(e.who, (degats.get(e.who) ?? 0) + Math.max(0, e.amount));

  // V4-151 : un mot de pouvoir — la branche de chaque cible selon ses PV (mort, 12d12, Étourdi, Vitesse 0).
  if (m.genre === "threshold") {
    const dits = visees.map((c) => {
      const seuil = resolus.find((e): e is Extract<ResolvedEffect, { action: "hp_threshold" }> => e.action === "hp_threshold" && e.who === c.id);
      const coup = resolus.find((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === c.id);
      const pose = (joue?.ok ? joue.applied : []).filter((a) => a.bearer === c.id);
      if (!seuil || seuil.under === null) return `${c.label} : points de vie inconnus, le mot n'est pas tranché`;
      if (coup?.lethal) return `${c.label} meurt`;
      if (resolus.some((e) => e.action === "stabilize" && e.who === c.id)) return `${c.label} devient stable`;
      if (coup) return `${c.label} subit ${coup.amount}${coup.damage_type ? ` dégâts ${DAMAGE_TYPE_LABELS_FR[coup.damage_type] ?? coup.damage_type}` : " dégâts"}`;
      if (pose.some((a) => a.conditions.includes("stunned"))) return `${c.label} est étourdi·e (sauvegarde de Constitution DD ${pose.find((a) => a.repeatSave)?.repeatSave?.dc ?? "?"} à la fin de chacun de ses tours)`;
      if (pose.some((a) => a.modifiers.length > 0)) return `${c.label} : Vitesse 0 jusqu'au début du prochain tour de ${p.lanceur}`;
      return `${c.label} : sans effet`;
    });
    const tenus = (joue?.ok ? joue.applied : []).map((a) => ({ ...a, label: p.nomVu ?? a.label }));
    return {
      faits: [`${p.lanceur} prononce ${quoi} sur ${visees.map((c) => c.label).join(", ")} : ${dits.join(" ; ")}.`],
      degats,
      niveau,
      // Les états posés (Étourdi) suivent le chemin des sorts qui imposent : `ratees` les nomme.
      ratees: tenus.filter((a) => a.conditions.length > 0).map((a) => a.bearer),
      motDePouvoir: {
        degats: resolus.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage"),
        tenus,
        ...(resolus.some((e) => e.action === "stabilize") ? { stables: resolus.filter((e): e is Extract<ResolvedEffect, { action: "stabilize" }> => e.action === "stabilize") } : {}),
      },
      ...avecTirages,
    };
  }
  if (m.genre === "attack") {
    const jet = resolus.find((e): e is Extract<ResolvedEffect, { action: "attack" }> => e.action === "attack");
    const total = degats.get(premiere.id) ?? 0;
    const verdict = !jet || jet.hit === null ? "" : jet.hit ? ` contre CA ${premiere.ac} — touché` : ` contre CA ${premiere.ac} — raté`;
    const explosion = eclats ? eclatsDuSortDePnj({ eclats: eclats.effet, cibles: p.cibles, numbers, lanceurId, quoi, cle: m.key }) : null;
    const ligne = `${p.lanceur} lance ${quoi} sur ${premiere.label} : ${jet?.total ?? 0} (dé : ${jet?.natural ?? 0})${verdict}${jet?.critical ? " — critique" : ""}.${total > 0 ? ` Dégâts : ${total}${types}.` : ""}`;
    return {
      faits: [!jet || jet.hit === null ? ligne : dire({ sorte: "coup", texte: ligne, acteur: ref(lanceurId, p.lanceur), cible: ref(premiere.id, premiere.label), moyen: { cle: cleDuType, nom: quoi }, issue: jet.critical ? "critique" : jet.hit ? "reussite" : "echec", mesures: { total: jet.total, de: jet.natural, ...(premiere.ac !== null ? { dd: premiere.ac } : {}), ...(total > 0 ? { degats: total } : {}) }, circonstances: ["sort"] }), ...(explosion?.faits ?? [])],
      degats,
      niveau,
      ratees: jet?.hit ? [premiere.id] : [],
      ...(explosion && eclats ? { eclats: { degats: explosion.degats, type: explosion.type, figes: explosion.figes, caracteristique: eclats.effet.ability as Ability } } : {}),
      ...avecTirages,
    };
  }
  // V3.2-221 : sans jet d'attaque ni sauvegarde, les dégâts portent d'office (Projectile magique).
  if (m.genre === "damage" || !sauvegarde) {
    const total = degats.get(premiere.id) ?? 0;
    return { faits: [`${p.lanceur} lance ${quoi} sur ${premiere.label} : le sort touche d'office.${total > 0 ? ` Dégâts : ${total}${types}.` : ""}`], degats, niveau, ratees: [premiere.id], ...avecTirages };
  }
  const dd = p.incantation.dd!;
  const figes: Record<string, number> = {};
  for (const c of p.cibles.filter((x) => x.demandee)) {
    figes[c.id] = degats.get(c.id) ?? 0;
    degats.delete(c.id);
  }
  const ratees: string[] = [];
  const jets: Record<string, { roll: number; total: number; automatic?: true }> = {};
  const issue = (c: CibleDeSort) => {
    if (c.demandee) return "demandée";
    const jet = resolus.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === c.id);
    const reussi = jet?.passed ?? false;
    if (!reussi) ratees.push(c.id);
    if (jet) jets[c.id] = { roll: jet.roll, total: jet.total, ...(jet.automatic ? { automatic: true as const } : {}) };
    const subis = degats.get(c.id) ?? 0;
    return `${jet?.automatic ? "ratée d'office (ses états)" : `${reussi ? "réussie" : "ratée"} (${jet?.total ?? 0}, dé : ${jet?.roll ?? 0})`}${subis > 0 ? `, ${subis} dégâts${types}` : ", aucun dégât"}`;
  };
  /** V4-313 : la ligne d'une cible, avec son issue pour la plume ; une sauvegarde encore demandée n'en a pas. */
  const enFait = (c: CibleDeSort, ligne: string) =>
    c.demandee
      ? ligne
      : dire({ sorte: "sauvegarde_au_sort", texte: ligne, acteur: ref(lanceurId, p.lanceur), cible: ref(c.id, c.label), moyen: { cle: cleDuType, nom: quoi }, issue: ratees.includes(c.id) ? "echec" : "reussite", mesures: { dd, ...((degats.get(c.id) ?? 0) > 0 ? { degats: degats.get(c.id)! } : {}) } });
  const entete = `${p.lanceur} lance ${quoi}${ordreDit} sur ${p.cibles.map((c) => c.label).join(", ").replace(/, ([^,]*)$/, " et $1")} : sauvegarde de ${ABILITY_LABELS[sauvegarde.caracteristique]} DD ${dd}`;
  const avecConduites = conduites.length > 0 ? { conduites } : {};
  if (p.cibles.length === 1) {
    return { faits: [enFait(premiere, `${entete} — ${issue(premiere)}.`)], degats, niveau, ratees, jets, figes, ...avecConduites, ...avecTirages };
  }
  const faits = [`${entete}.`, ...p.cibles.map((c) => enFait(c, `${c.label} : sauvegarde ${issue(c)}.`))];
  return { faits, degats, niveau, ratees, jets, figes, ...avecConduites, ...avecTirages };
}

/**
 * V4-195 (Couteau de glace) — l'explosion d'un sort d'attaque de PNJ : la sauvegarde `splash_m` jouée par l'exécuteur
 * sur chaque cible donnée (la visée d'abord, puis ses voisines), un seul jet de dégâts pour toutes. Une cible
 * `demandee` (un PJ joué à la table) fait son jet elle-même : ses dégâts en cas d'échec sont figés (`figes`).
 */
function eclatsDuSortDePnj(p: {
  eclats: NonNullable<ReturnType<typeof eclatsDuSort>>["effet"];
  cibles: readonly CibleDeSort[];
  numbers: Record<string, number>;
  lanceurId: string;
  quoi: string;
  cle: string;
}): { faits: string[]; degats: Map<string, number>; type: string | null; figes: Record<string, number> } {
  const carac = p.eclats.ability as Ability;
  const actors: Record<string, TriggerActorState> = { [p.lanceurId]: { conditions: [], features: [], numbers: p.numbers } };
  // Une cible `demandee` est jouée comme ratée : ses dégâts en cas d'échec, figés pour sa demande (même jet que les autres).
  for (const c of p.cibles) {
    const issue = c.demandee ? "fail" : (c.selonEtats?.(carac) ?? null);
    actors[c.id] = { conditions: [], features: [], numbers: { [`save.${carac}`]: c.bonusSauvegarde(carac) }, ...(issue ? { saveOutcomes: { [carac]: issue } } : {}) };
  }
  const joue = runEffectList({
    parUnSort: true,
    effects: [{ ...p.eclats, who: "target" }],
    durableEffects: [],
    actorId: p.lanceurId,
    targetIds: p.cibles.map((c) => c.id),
    ctx: { actors },
    originId: `npc-spell:${p.cle}:eclats`,
    currentTurn: null,
    round: null,
    rng: serverRng,
    sharedDice: true,
  });
  const degats = new Map<string, number>();
  if (!joue.ok) {
    console.error("Éclats d'un sort de PNJ injouables par l'exécuteur", p.cle, joue.reason, joue.detail);
    return { faits: [], degats, type: null, figes: {} };
  }
  let type: string | null = null;
  const figes: Record<string, number> = {};
  for (const c of p.cibles.filter((x) => x.demandee)) {
    figes[c.id] = joue.effects.reduce((n, e) => (e.action === "deal_damage" && e.who === c.id ? n + Math.max(0, e.amount) : n), 0);
    type ??= joue.effects.find((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === c.id)?.damage_type ?? null;
  }
  const dits = p.cibles.filter((c) => !c.demandee).map((c) => {
    const jet = joue.effects.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === c.id);
    const coups = joue.effects.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === c.id);
    const total = coups.reduce((n, e) => n + Math.max(0, e.amount), 0);
    if (total > 0) degats.set(c.id, total);
    type ??= coups[0]?.damage_type ?? null;
    return `${c.label} ${jet?.automatic ? "rate d'office (ses états)" : jet?.passed ? "réussit" : "rate"}${total > 0 ? `, ${total} dégâts${coups[0]?.damage_type ? ` ${DAMAGE_TYPE_LABELS_FR[coups[0].damage_type] ?? coups[0].damage_type}` : ""}` : ", aucun dégât"}`;
  });
  const aLaMain = p.cibles.filter((c) => c.demandee).map((c) => `${c.label} fait sa sauvegarde`);
  const tous = [...dits, ...aLaMain];
  return { faits: tous.length > 0 ? [`${p.quoi.charAt(0).toUpperCase()}${p.quoi.slice(1)} explose : sauvegarde de ${ABILITY_LABELS[carac]} — ${tous.join(" ; ")}.`] : [], degats, type, figes };
}

/**
 * V3.2-147 — Le sort qu'un jet d'Arcanes sur ce PNJ cherche à reconnaître
 * (`sortAReconnaitre` : vu, pas encore reconnu, le plus bas), avec son nom et
 * le DD que le moteur fixe (15 + le niveau où le PNJ le lance). `null` : rien
 * à reconnaître, le jet d'Arcanes suit son cours ordinaire.
 *
 * Coût : les facettes du PNJ ; s'il a un sort vu à reconnaître, sa fiche
 * allégée, puis la partie, le ruleset et les fiches de ses sorts.
 */
export async function sortAReconnaitreChez(
  supabase: TypedClient,
  params: { campaignId: string; npcEntityId: string; callerId: string; locale: Locale }
): Promise<{ key: string; nom: string; niveau: number; dd: number } | null> {
  const known = (await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [params.npcEntityId], userId: params.callerId })).get(params.npcEntityId) ?? new Set<string>();
  if (![...known].some((f) => f.startsWith("spell_seen:") && !known.has(`spell:${f.slice("spell_seen:".length)}`))) return null;
  const bloc = (await listBlocksByTypeForEntities(supabase, [params.npcEntityId], "statblock"))[0];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  const incantation = fiche?.success ? incantationDuPnj(fiche.data.actions) : null;
  if (!incantation) return null;
  const mecaniques = await chargerSortsDesPnj(supabase, { campaignId: params.campaignId, incantations: [incantation], locale: params.locale });
  const niveaux = new Map(incantation.sorts.flatMap((s) => {
    const m = mecaniques.get(s.key);
    return m ? [[s.key, s.niveauLance ?? m.niveau] as const] : [];
  }));
  const choisi = sortAReconnaitre({ known, niveaux });
  return choisi ? { ...choisi, nom: mecaniques.get(choisi.key)?.nom ?? choisi.key } : null;
}

