import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { resolveDamageRoll } from "@/src/core/rules/action";
import { abilityModifier } from "@/src/core/rules/combat";
import { formatFormulaNode } from "@/src/core/formula";
import { DAMAGE_TYPE_LABELS_FR, resoudreAttaquePnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { incantationDuPnj, moyenneFormule, sortAReconnaitre, type IncantationPnj, type SortJouable } from "@/src/core/rules/npcSpells";
import { resolveScaledFormulaText } from "@/src/core/rules/scaling";
import { spellGenre, type SpellGenre } from "@/src/core/rules/spellCast";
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
}

/** La formule de dégâts du sort au niveau où il est lancé ; `null` sans dégâts. */
export function formuleAuNiveau(m: MecaniqueSort, niveau: number): string | null {
  const base = m.effets?.effects[0]?.formula;
  if (!base || !m.typeDegats) return null;
  return m.scaling ? resolveScaledFormulaText(m.scaling, niveau, m.effets, base) : formatFormulaNode(base);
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
    const premier = effets.success ? effets.data.effects[0] : undefined;
    const caracteristique = premier?.save ? caracteristiqueDe(premier.save.ability) : null;
    out.set(key, {
      key,
      nom: noms.get(key) ?? blocs?.name ?? key,
      niveau: casting.data.level,
      genre: spellGenre(effets.success ? effets.data : undefined),
      sauvegarde: caracteristique ? { caracteristique, surReussite: premier?.save?.effect_on_success } : null,
      typeDegats: premier?.damage_type,
      impose: (premier?.target?.immune_conditions_block?.length ?? 0) > 0,
      effets: effets.success ? effets.data : undefined,
      scaling: scaling.success ? scaling.data : undefined,
    });
  }
  return out;
}

/** Les sorts de ce PNJ que le moteur sait jouer, avec ce qu'il en a déjà lancé (`resources_used`, clé `spell:<clé>`). */
export function sortsJouables(incantation: IncantationPnj, mecaniques: ReadonlyMap<string, MecaniqueSort>, utilises: Readonly<Record<string, number>>): SortJouable[] {
  return incantation.sorts.flatMap((s) => {
    const m = mecaniques.get(s.key);
    if (!m) return [];
    const jouable = (m.genre === "save" && m.sauvegarde !== null && incantation.dd !== null) || (m.genre === "attack" && incantation.bonusAttaque !== null);
    const formule = jouable ? formuleAuNiveau(m, s.niveauLance ?? m.niveau) : null;
    return [{ key: s.key, usages: s.usages, utilises: utilises[`spell:${s.key}`] ?? 0, moyenne: formule ? moyenneFormule(formule) : 0, impose: m.impose }];
  });
}

/** Le bonus de sauvegarde d'une cible : sa fiche de personnage, ou sa fiche allégée. */
export type BonusDeSauvegarde = (caracteristique: Ability) => number;

export function bonusDeFicheAllegee(fiche: StatblockBlockData): BonusDeSauvegarde {
  return (c) => fiche.saving_throws?.[c] ?? abilityModifier(fiche.abilities[c]);
}

export interface SortLance {
  /** La phrase du tour ; le nom du sort seulement s'il est reconnu (V3.2-147). */
  fait: string;
  degats: number;
  niveau: number;
}

/**
 * V3.2-161 — Un PNJ lance un sort de sa fiche sur une cible : sauvegarde
 * contre le DD de sa fiche, ou jet d'attaque de sort contre la CA ; les dés
 * lancés par le serveur (règle 8). Une cible, même pour un sort de zone.
 * `nomVu` : le nom que le personnage lui connaît (reconnu), sinon `null`, et
 * la phrase dit seulement « un sort ».
 */
export function resoudreSortDePnj(p: {
  lanceur: string;
  cible: { label: string; ac: number | null; bonusSauvegarde: BonusDeSauvegarde };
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
  const lancer = (critique: boolean) => (formule ? resolveDamageRoll({ formula: formule, critical: critique, refs: { [SPELL_MOD_REF]: p.modIncantation } }, serverRng).total : 0);

  if (m.genre === "attack" && p.incantation.bonusAttaque !== null) {
    const jet = resoudreAttaquePnj({ name: quoi, melee: false, ranged: true, attackBonus: p.incantation.bonusAttaque, damage: [] }, p.cible.ac, serverRng);
    const degats = jet.touche ? Math.max(0, lancer(jet.critique)) : 0;
    const verdict = jet.touche === null ? "" : jet.touche ? ` contre CA ${p.cible.ac} — touché` : ` contre CA ${p.cible.ac} — raté`;
    return {
      fait: `${p.lanceur} lance ${quoi} sur ${p.cible.label} : ${jet.total} (dé : ${jet.naturel})${verdict}${jet.critique ? " — critique" : ""}.${degats > 0 ? ` Dégâts : ${degats}${types}.` : ""}`,
      degats,
      niveau,
    };
  }
  const sauvegarde = m.sauvegarde!;
  const dd = p.incantation.dd!;
  const jet = resoudreJetPnj(p.cible.bonusSauvegarde(sauvegarde.caracteristique), dd, serverRng);
  const degats = damageAfterSave(Math.max(0, lancer(false)), jet.reussi, sauvegarde.surReussite);
  return {
    fait:
      `${p.lanceur} lance ${quoi} sur ${p.cible.label} : sauvegarde de ${ABILITY_LABELS[sauvegarde.caracteristique]} DD ${dd} — ` +
      `${jet.reussi ? "réussie" : "ratée"} (${jet.total}, dé : ${jet.naturel})${degats > 0 ? `, ${degats} dégâts${types}` : ", aucun dégât"}.`,
    degats,
    niveau,
  };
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
