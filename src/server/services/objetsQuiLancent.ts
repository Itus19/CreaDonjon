import "server-only";
import { epreuveDActivation, poidsDuSort, pratiqueLaMagie, type EpreuveDActivation } from "@/src/core/rules/prerequisPratiques";
import { estNonIdentifie } from "@/src/core/rules/identification";
import { jetDUtilisationDObjet, phraseDUtilisation } from "@/src/core/rules/utilisationDObjetsMagiques";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import { resolveCheckRoll } from "@/src/core/rules/action";
import { typesDeDegatsDuSort } from "@/src/core/rules/forcedSaveFailure";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { cleChargesObjet } from "@/src/core/rules/objetEquipable";
import {
  chargesDuLancer,
  coutLisible,
  ddDuTestTropHaut,
  lancersDeLObjet,
  niveauDuLancer,
  nombresFixes,
  quantiteBornee,
  refusDuLancerDObjet,
  type LancerDObjet,
  type RefusDuLancerDObjet,
} from "@/src/core/rules/objetQuiLance";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { NiveauLu } from "@/src/core/rules/competences";
import { ddDuCout, recetteDuSort, type SortDuRuleset } from "@/src/core/rules/recettes";
import type { RuleResource } from "@/src/core/schemas/rule-blocks/playable";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { changeResourceUsage, recordRoll, reussirLActivation, type CharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-59 (ADR 0157) — lancer un sort depuis un objet du sac, en solo comme à
 * la table. Le calcul est dans `src/core/rules/objetQuiLance.ts` ; ici, les
 * lectures (fiche du sort, compteurs), le test de niveau trop haut lancé par
 * le serveur (règle 8) et les écritures (charges, objet consommé).
 *
 * Deux temps, comme les sorts : `preparerLancerDObjet` refuse avant tout dé
 * et ne dépense rien ; `payerLancerDObjet` paie et lance le test. Le sort se
 * joue ensuite par le chemin ordinaire, sans emplacement (`free`), avec les
 * nombres de l'objet s'il en a.
 *
 * Coût (docs/QUOTAS.md) : la fiche du sort (une résolution), l'état de jeu ;
 * au paiement, une écriture de compteur ou de l'inventaire.
 */

/** Un sort qu'un objet du sac peut lancer, tel que le livre de sorts le montre. Identifiant : `objet:<ligne>:<activation>`. */
export interface SortDObjet {
  id: string;
  inventoryId: string;
  itemKey: string;
  itemLabel: string;
  spellKey: string;
  lancer: LancerDObjet;
  /** Le coût lisible : « 3 charges », « usage unique », « 1 par aube ». */
  cout: string;
}

const itemRef = (item: InventoryItem) => ("ref" in item ? item.ref : null);

/** La clé de la fiche qui dit ce que fait l'objet : la fiche magique posée sur sa base, sinon la sienne. */
function cleMagique(item: InventoryItem): string | null {
  if (item.magic?.kind === "rule") return item.magic.key;
  const ref = itemRef(item);
  return ref?.kind === "rule" ? ref.key : null;
}

/** V4-59 (ADR 0157) : les refus d'un sort lancé depuis un objet du sac. */
export type ItemCastRefusal = "item_attunement_required" | "item_attunement_not_allowed" | "item_spell_missing" | "spell_not_on_class_list" | "item_no_charges";

export function refusDObjet(r: RefusDuLancerDObjet | "unknown_item_spell" | "no_spell_sheet"): ItemCastRefusal {
  switch (r) {
    case "attunement_required":
      return "item_attunement_required";
    case "attunement_not_allowed":
      return "item_attunement_not_allowed";
    case "not_on_class_list":
      return "spell_not_on_class_list";
    case "no_charges":
      return "item_no_charges";
    default:
      return "item_spell_missing";
  }
}

export const ID_SORT_D_OBJET = /^objet:([^:]+):(.+)$/;

/** Les sorts que les objets du sac lancent ; aucune lecture, tout est dans le contexte. */
export function sortsDesObjets(ctx: Pick<CharacterActionContext, "inventoryData" | "objetsMagiques" | "ruleNameByKey">): SortDObjet[] {
  const out: SortDObjet[] = [];
  for (const item of ctx.inventoryData?.items ?? []) {
    const cle = cleMagique(item);
    const magie = cle ? ctx.objetsMagiques[cle] : null;
    if (!cle || !magie?.activation) continue;
    // V4-95 : un objet non identifié ne se lance pas — on ne sait pas encore s'en servir (mot de commande, charges).
    if (estNonIdentifie(item)) continue;
    const inscrit = item.spell?.kind === "rule" ? item.spell.key : undefined;
    const label = (item as { label?: string }).label ?? ctx.ruleNameByKey[cle] ?? cle;
    for (const lancer of lancersDeLObjet(magie.activation, { itemKey: cle, ...(inscrit ? { inscrit } : {}) })) {
      out.push({
        id: `objet:${item.id}:${lancer.activationId}`,
        inventoryId: item.id,
        itemKey: cle,
        itemLabel: inscrit ? `${label} (${ctx.ruleNameByKey[inscrit] ?? inscrit})` : label,
        spellKey: lancer.spell,
        lancer,
        cout: coutLisible(lancer, ressourcesDe(ctx, item.id)),
      });
    }
  }
  return out;
}

/** Les ressources de l'objet, sous leur clé de fiche (`charges`), lues dans la fiche calculée du personnage. */
function ressourcesDe(ctx: Pick<CharacterActionContext, "objetsMagiques"> & Partial<Pick<CharacterActionContext, "sheet">>, inventoryId: string): Pick<RuleResource, "key" | "max" | "recharge">[] {
  const prefixe = cleChargesObjet(inventoryId, "");
  return (ctx.sheet?.resources ?? [])
    .filter((r) => r.key.startsWith(prefixe))
    .map((r) => ({ key: r.key.slice(prefixe.length), max: { op: "num" as const, value: r.max }, recharge: r.recharge }));
}

export type LancerDObjetPrepare = {
  sort: SortDObjet;
  niveau: number;
  amount: number;
  dc?: number;
  attackBonus?: number;
  /** Le DD du test de niveau trop haut, `null` sans test. */
  testTropHaut: number | null;
  /** V5-32 : la compétence qui porte ce test dans un jeu sans classes ; absente, la caractéristique d'incantation. */
  testPar?: NiveauLu;
  /** V5-51 : sans classes, le jet d'Arcanes ou d'élément qui active une propriété à charges. */
  epreuve?: EpreuveDActivation;
};

/** Le plus haut emplacement que le personnage sait dépenser (pacte compris) ; 0 pour qui n'en a pas. */
function plusHautEmplacement(ctx: CharacterActionContext): number {
  const sc = ctx.sheet.spellcasting;
  if (!sc) return 0;
  const niveaux = Object.entries(sc.slots).filter(([, n]) => n > 0).map(([l]) => Number(l));
  return Math.max(0, ...niveaux, sc.pactSlots?.slotLevel ?? 0);
}

/**
 * V4-89 : un parchemin écrit par un personnage garde le DD et l'attaque de qui l'a écrit ; ils remplacent le
 * tableau de la fiche « Parchemin de sort ». Un parchemin trouvé n'en a pas : le tableau s'applique.
 */
function valeursEcrites(item: { scroll?: { dc?: number; attack_bonus?: number } } | undefined): { dc?: number; attackBonus?: number } {
  const s = item?.scroll;
  if (!s) return {};
  return { ...(s.dc !== undefined ? { dc: s.dc } : {}), ...(s.attack_bonus !== undefined ? { attackBonus: s.attack_bonus } : {}) };
}

/** Un parchemin trop fort demande un jet : au-delà de ses emplacements, ou, sans classes, quand son coût dépasse les Arcanes de qui le lit (§7.5). */
function testDeLecture(ctx: CharacterActionContext, sort: SortDObjet, fiche: SortDuRuleset): Pick<LancerDObjetPrepare, "testTropHaut" | "testPar"> {
  const c = ctx.competences;
  if (!c) return { testTropHaut: ddDuTestTropHaut(sort.lancer, fiche.casting.level, plusHautEmplacement(ctx)) };
  if (!sort.lancer.surLaListe) return { testTropHaut: null };
  const arcanes = c.lecteur.test("arcana");
  const { cost } = recetteDuSort(c.catalogue, fiche);
  return cost > arcanes.level ? { testTropHaut: ddDuCout(cost), testPar: arcanes } : { testTropHaut: null };
}

/** Refuse avant tout dé, sans rien dépenser. `amount` : les charges de plus (une par niveau). */
export async function preparerLancerDObjet(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; id: string; amount?: number; /** Le niveau choisi (Baguette : une charge de plus par niveau) ; il dit la quantité. */ niveauVoulu?: number }
): Promise<{ ok: true; prepare: LancerDObjetPrepare } | { ok: false; reason: RefusDuLancerDObjet | "unknown_item_spell" | "no_spell_sheet" }> {
  const { ctx } = params;
  const sort = sortsDesObjets(ctx).find((s) => s.id === params.id);
  if (!sort) return { ok: false, reason: "unknown_item_spell" };
  const item = ctx.inventoryData?.items.find((i) => i.id === sort.inventoryId);
  const magie = ctx.objetsMagiques[sort.itemKey];
  const fiche = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, sort.spellKey);
  const casting = zSpellCastingBlockData.safeParse(fiche?.blocksByType.get("spell_casting"));
  if (!casting.success) return { ok: false, reason: "no_spell_sheet" };
  const max = quantiteBornee(sort.lancer, 99);
  const parNiveau = params.niveauVoulu !== undefined && sort.lancer.amountMax ? Array.from({ length: max }, (_, i) => i + 1).find((a) => niveauDuLancer(sort.lancer, casting.data.level, a) === params.niveauVoulu) : undefined;
  const amount = quantiteBornee(sort.lancer, parNiveau ?? params.amount);
  const etat = await getEntityRuntimeState(supabase, ctx.entityId, ctx.campaignId);
  const restantes: Record<string, number> = {};
  const prefixe = cleChargesObjet(sort.inventoryId, "");
  for (const r of ctx.sheet.resources.filter((x) => x.key.startsWith(prefixe))) restantes[r.key.slice(prefixe.length)] = r.max - (etat.resources[r.key] ?? 0);
  const classes = ctx.characterData.classes.flatMap((c) => (c.class.kind === "rule" ? [c.class.key] : []));
  const refus = refusDuLancerDObjet({
    lancer: sort.lancer,
    objet: { requiresAttunement: magie?.requiresAttunement === true && ctx.harmonisation.limit !== "none", attuned: item?.attuned === true, ...(magie?.attunementBy ? { attunementBy: magie.attunementBy } : {}) },
    perso: { classes, lanceur: ctx.sheet.spellcasting !== undefined, listes: classes, ...(ctx.competences ? { pratiqueLaMagie: pratiqueLaMagie(ctx.competences.catalogue, ctx.competences.lecteur) } : {}) },
    listesDuSort: casting.data.classes,
    restantes,
    amount,
  });
  if (refus) return { ok: false, reason: refus };
  const niveau = niveauDuLancer(sort.lancer, casting.data.level, amount);
  // V5-51 : une propriété à charges demande des Arcanes ou l'élément du sort ; un sort mineur, rien ; un parchemin a son propre jet (`testDeLecture`).
  const epreuve = ctx.competences && casting.data.level > 0 && !sort.lancer.surLaListe ? epreuveDActivation(ctx.competences.catalogue, ctx.competences.lecteur, { poids: poidsDuSort(niveau), degats: typesDeDegatsDuSort(fiche?.blocksByType.get("effects")) }) : null;
  return {
    ok: true,
    prepare: { sort, niveau, amount, ...nombresFixes(sort.lancer, niveau), ...valeursEcrites(item), ...testDeLecture(ctx, sort, { cle: sort.spellKey, casting: casting.data }), ...(epreuve ? { epreuve } : {}) },
  };
}

/**
 * Paie le lancer : les charges (la dernière peut détruire l'objet, V4-111), ou l'objet consommé. Puis, s'il le
 * faut, le test de niveau trop haut, lancé par le serveur : raté, le sort s'efface sans effet (le coût reste payé).
 * Rend les faits, en clair, et si le sort part.
 */
export async function payerLancerDObjet(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; prepare: LancerDObjetPrepare; actorUserId: string; locale: Locale }
): Promise<{ part: boolean; faits: string[] }> {
  const { ctx, prepare } = params;
  const { sort } = prepare;
  const faits: string[] = [];
  const charges = chargesDuLancer(sort.lancer, prepare.amount).map((c) => ({ key: cleChargesObjet(sort.inventoryId, c.key), amount: c.amount }));
  // V4-191 : Utilisation d'objets magiques (Voleur 13) — un d6 du serveur ; sur un 6, le sort part sans dépenser de charge.
  const jet = jetDUtilisationDObjet({ featureKeys: ctx.sheet.features.map((f) => f.key), depenses: charges, ressources: ctx.sheet.resources, rng: serverRng });
  if (jet) faits.push(phraseDUtilisation(jet));
  for (const c of jet?.epargnee ? [] : charges) {
    if (c.amount <= 0) continue;
    await changeResourceUsage(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, trackerId: c.key, delta: c.amount, actorUserId: params.actorUserId, locale: params.locale });
    faits.push(`${sort.itemLabel} : ${c.amount} charge${c.amount > 1 ? "s" : ""} dépensée${c.amount > 1 ? "s" : ""}.`);
  }
  if (sort.lancer.consomme) faits.push(...(await consommerLaLigne(supabase, ctx, sort.inventoryId, sort.itemLabel)));

  if (prepare.epreuve && !(await reussirLActivation(supabase, { ctx, epreuve: prepare.epreuve, objet: sort.itemLabel }))) {
    faits.push(`${sort.itemLabel} ne répond pas : jet raté (${prepare.epreuve.competence}, DD ${prepare.epreuve.dc}).`);
    return { part: false, faits };
  }
  if (prepare.testTropHaut !== null) {
    const ability = ctx.sheet.spellcasting?.ability;
    const mod = prepare.testPar?.level ?? (ability ? ctx.sheet.abilityChecks[ability].mod : 0);
    const jet = resolveCheckRoll({ modifier: mod, advantage: "normal" }, serverRng);
    const reussi = jet.total >= prepare.testTropHaut;
    await recordRoll(supabase, ctx.campaignId, {
      expression: jet.expression,
      ast: jet.ast,
      context: { mod },
      result: jet.total,
      attribution: { entityId: ctx.entityId, kind: "check", naturalD20: naturalD20FromTrace(jet.trace) },
      detail: { who: ctx.entityName, what: `Test pour lancer depuis ${sort.itemLabel} (DD ${prepare.testTropHaut})`, trace: jet.trace },
    });
    const car = prepare.testPar ? prepare.testPar.name : ability ? ABILITY_LABELS[ability] : "caractéristique";
    faits.push(`Sort au-delà de son niveau : test de ${car} ${jet.total} contre DD ${prepare.testTropHaut}, ${reussi ? "réussi" : "raté, le sort s'efface sans effet"}.`);
    if (!reussi) return { part: false, faits };
  }
  return { part: true, faits };
}

/** Retire un exemplaire de la ligne (un parchemin lu, une potion bue). */
async function consommerLaLigne(supabase: TypedClient, ctx: CharacterActionContext, inventoryId: string, label: string): Promise<string[]> {
  if (!ctx.inventoryBlockRow || !ctx.inventoryData) return [`${label} : aucun inventaire à mettre à jour.`];
  const items = ctx.inventoryData.items;
  const ligne = items.find((i) => i.id === inventoryId);
  if (!ligne) return [`${label} : déjà parti du sac.`];
  const reste = ligne.qty - 1;
  const apres = { ...ctx.inventoryData, items: reste > 0 ? items.map((i) => (i.id === inventoryId ? { ...i, qty: reste } : i)) : items.filter((i) => i.id !== inventoryId) };
  const ecrit = await updateBlockWithVersionCheck(supabase, {
    id: ctx.inventoryBlockRow.id,
    expectedVersion: ctx.inventoryBlockRow.version,
    display: ctx.inventoryBlockRow.display,
    data: apres as unknown as Json,
    visibilityLevel: ctx.inventoryBlockRow.visibility_level,
    visibilityScopeId: ctx.inventoryBlockRow.visibility_scope_id,
  });
  if (!ecrit) {
    console.error("Objet qui lance un sort : l'inventaire a changé entre-temps, l'objet n'a pas été retiré", { entityId: ctx.entityId });
    return [`L'inventaire a changé entre-temps : ${label} est resté dans le sac, à retirer à la main.`];
  }
  return [`${label} part en poussière.`];
}
