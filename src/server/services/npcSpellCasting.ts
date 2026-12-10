import "server-only";
import { degatsAvecDerobade } from "@/src/core/rules/roublard";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { resolveDamageRoll } from "@/src/core/rules/action";
import { abilityModifier } from "@/src/core/rules/combat";
import { formatFormulaNode } from "@/src/core/formula";
import { DAMAGE_TYPE_LABELS_FR, resoudreAttaquePnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { cleDUsage, incantationDuPnj, moyenneFormule, sortAReconnaitre, type IncantationPnj, type SortJouable, type ZoneDeSort } from "@/src/core/rules/npcSpells";
import { resolveScaledFormulaText } from "@/src/core/rules/scaling";
import { spellSummary, type SpellGenre } from "@/src/core/rules/spellCast";
import type { SpellMaterial } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { damageAfterSave } from "@/src/core/rules/targeting";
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
 * V4-140 — les soins d'un sort de soin (Soins, Mot de guérison) lancé par un PNJ au niveau dit : sa formule
 * (« 2d8 + MOD »), le modificateur de sa caractéristique d'incantation, dé du serveur (règle 8). `null` : pas un soin.
 */
export function lancerUnSoin(m: MecaniqueSort, niveau: number, modIncantation: number): number | null {
  const base = m.genre === "heal" ? spellSummary(m.effets).formula : undefined;
  if (!base) return null;
  const texte = m.scaling ? resolveScaledFormulaText(m.scaling, niveau, m.effets, base) : formatFormulaNode(base);
  return Math.max(0, resolveDamageRoll({ formula: texte, critical: false, refs: { [SPELL_MOD_REF]: modIncantation } }, serverRng).total);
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
  if (keys.length === 0) return out;
  const campaign = await getCampaignById(supabase, params.campaignId);
  const rulesetId = campaign ? await getWorldDefaultRulesetId(supabase, campaign.world_id) : null;
  if (!rulesetId) return out;
  const [resolus, noms] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, rulesetId, keys), resolveRuleNames(supabase, rulesetId, params.locale, keys)]);
  for (const key of keys) {
    const blocs = resolus.get(key);
    const casting = zSpellCastingBlockData.safeParse(blocs?.blocksByType.get("spell_casting"));
    if (!casting.success) continue;
    const effets = zEffectsBlockData.safeParse(blocs?.blocksByType.get("effects"));
    const scaling = zScalingBlockData.safeParse(blocs?.blocksByType.get("scaling"));
    const resume = spellSummary(effets.success ? effets.data : undefined);
    const caracteristique = resume.save ? caracteristiqueDe(resume.save.ability) : null;
    out.set(key, {
      key,
      nom: noms.get(key) ?? blocs?.name ?? key,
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
    const jouable = (m.genre === "save" && m.sauvegarde !== null && incantation.dd !== null) || (m.genre === "attack" && incantation.bonusAttaque !== null) || m.genre === "damage";
    const formule = jouable ? formuleAuNiveau(m, s.niveauLance ?? m.niveau) : null;
    const { ennemis: touches, allies } = m.zone ? touchesPour(m, s.niveauLance ?? m.niveau) : { ennemis: 1, allies: 0 };
    return [
      {
        key: s.key,
        usages: s.usages,
        utilises: utilises[cleDUsage(s)] ?? 0,
        moyenne: formule ? moyenneFormule(formule) : 0,
        impose: m.impose,
        ...(touches !== 1 ? { touches } : {}),
        ...(allies > 0 ? { allies } : {}),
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
}

export interface CibleDeSort {
  id: string;
  label: string;
  ac: number | null;
  bonusSauvegarde: BonusDeSauvegarde;
  /** V4-105 (D9) : ce que ses états font à sa sauvegarde (`sauvegardeSelonEtats`) ; absent : rien. */
  selonEtats?: (caracteristique: Ability) => "fail" | "advantage" | "disadvantage" | null;
  /** V4-125 : Esquive totale, avec les états de la cible (Neutralisée, elle ne joue pas) ; absent : non. */
  derobade?: { conditions: readonly string[] };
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
}): SortLance {
  const m = p.mecanique;
  const niveau = p.niveauLance ?? m.niveau;
  const formule = formuleAuNiveau(m, niveau);
  const quoi = p.nomVu ?? "un sort";
  const types = m.typeDegats ? ` ${DAMAGE_TYPE_LABELS_FR[m.typeDegats.toLowerCase()] ?? m.typeDegats}` : "";
  const lancer = (critique: boolean) => (formule ? Math.max(0, resolveDamageRoll({ formula: formule, critical: critique, refs: { [SPELL_MOD_REF]: p.modIncantation } }, serverRng).total) : 0);
  const degats = new Map<string, number>();
  const premiere = p.cibles[0]!;

  if (m.genre === "attack" && p.incantation.bonusAttaque !== null) {
    const jet = resoudreAttaquePnj({ name: quoi, melee: false, ranged: true, attackBonus: p.incantation.bonusAttaque, damage: [] }, premiere.ac, serverRng);
    const total = jet.touche ? lancer(jet.critique) : 0;
    if (total > 0) degats.set(premiere.id, total);
    const verdict = jet.touche === null ? "" : jet.touche ? ` contre CA ${premiere.ac} — touché` : ` contre CA ${premiere.ac} — raté`;
    return {
      faits: [`${p.lanceur} lance ${quoi} sur ${premiere.label} : ${jet.total} (dé : ${jet.naturel})${verdict}${jet.critique ? " — critique" : ""}.${total > 0 ? ` Dégâts : ${total}${types}.` : ""}`],
      degats,
      niveau,
      ratees: jet.touche ? [premiere.id] : [],
    };
  }
  // V3.2-221 : sans jet d'attaque ni sauvegarde, les dégâts portent d'office (Projectile magique).
  if (m.genre === "damage") {
    const total = lancer(false);
    if (total > 0) degats.set(premiere.id, total);
    return { faits: [`${p.lanceur} lance ${quoi} sur ${premiere.label} : le sort touche d'office.${total > 0 ? ` Dégâts : ${total}${types}.` : ""}`], degats, niveau, ratees: [premiere.id] };
  }
  const sauvegarde = m.sauvegarde!;
  const dd = p.incantation.dd!;
  const jetDeDegats = lancer(false);
  const ratees: string[] = [];
  const issue = (c: CibleDeSort) => {
    const jet = resoudreJetPnj(c.bonusSauvegarde(sauvegarde.caracteristique), dd, serverRng, c.selonEtats?.(sauvegarde.caracteristique) ?? null);
    if (!jet.reussi) ratees.push(c.id);
    const subis = c.derobade
      ? degatsAvecDerobade({ degats: jetDeDegats, reussie: jet.reussi, moitieSurReussite: sauvegarde.surReussite === "half", dex: sauvegarde.caracteristique === "dex", evasion: true, conditions: c.derobade.conditions })
      : damageAfterSave(jetDeDegats, jet.reussi, sauvegarde.surReussite);
    if (subis > 0) degats.set(c.id, subis);
    return `${jet.automatique ? "ratée d'office (ses états)" : `${jet.reussi ? "réussie" : "ratée"} (${jet.total}, dé : ${jet.naturel})`}${subis > 0 ? `, ${subis} dégâts${types}` : ", aucun dégât"}`;
  };
  const entete = `${p.lanceur} lance ${quoi} sur ${p.cibles.map((c) => c.label).join(", ").replace(/, ([^,]*)$/, " et $1")} : sauvegarde de ${ABILITY_LABELS[sauvegarde.caracteristique]} DD ${dd}`;
  if (p.cibles.length === 1) return { faits: [`${entete} — ${issue(premiere)}.`], degats, niveau, ratees };
  return { faits: [`${entete}.`, ...p.cibles.map((c) => `${c.label} : sauvegarde ${issue(c)}.`)], degats, niveau, ratees };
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
