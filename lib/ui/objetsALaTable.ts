import { coutLisible, chargesDuLancer, lancersDeLObjet, niveauDuLancer, quantiteBornee, SORT_INSCRIT } from "@/src/core/rules/objetQuiLance";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { zActivationBlockData, zRuleResourcesBlockData, type Activation, type ActivationBlockData, type RuleResource } from "@/src/core/schemas/rule-blocks/playable";
import { armesAEnduire, estObjetJete } from "@/src/core/rules/objetsJetes";
import { poisonsDuSac } from "@/src/core/rules/afflictions";
import { zWeaponBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { formatFormulaNode } from "@/src/core/formula";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { classerSort, type BlocDeRegle, type GenreSort } from "./initiative";

/**
 * V4-59 (ADR 0157), esquisse B choisie par l'auteur (10 décembre) : à la table, les objets qui lancent un sort
 * forment un groupe « Objets » à part. Une rangée par objet ; un objet qui lance un seul sort, à un seul niveau,
 * garde le bouton direct (« Sauvegarde ▸ ») ; plusieurs sorts ou plusieurs niveaux ouvrent un menu « Lancer… ».
 * Calcul pur, lu dans les fiches déjà chargées par l'écran (`useRuleEntryBlocks`) ; le serveur rejuge tout
 * (`preparerLancerDObjet`).
 */

/** Un choix du menu : tel sort, à tel niveau, pour tel coût. */
export interface ChoixDeLancer {
  /** `objet:<ligne>:<activation>`, l'identifiant que le serveur attend (`itemSpell`). */
  itemSpell: string;
  spellKey: string;
  niveau: number;
  genre: GenreSort;
  /** « 3 charges », « usage unique », « 1 par aube ». */
  cout: string;
}

export interface ObjetALaTable {
  inventoryId: string;
  /** La fiche qui dit ce que fait l'objet (la fiche magique, sinon la sienne). */
  cle: string;
  /** La référence à nommer pour le titre de la rangée, et le sort inscrit à nommer entre parenthèses. */
  ref: BlockReference;
  inscrit?: string;
  /** Le maximum de charges de l'objet, s'il en a (« 7 charges »). */
  chargesMax?: number;
  choix: ChoixDeLancer[];
}

const refDe = (item: InventoryItem): BlockReference | null => ("ref" in item ? item.ref : null);

/** La clé de la fiche qui dit ce que fait l'objet : la fiche magique posée sur sa base, sinon la sienne. */
export function cleMagiqueDe(item: InventoryItem): string | null {
  if (item.magic?.kind === "rule") return item.magic.key;
  const ref = refDe(item);
  return ref?.kind === "rule" ? ref.key : null;
}

function ressourcesDe(blocs: readonly BlocDeRegle[] | undefined): RuleResource[] {
  const lu = zRuleResourcesBlockData.safeParse(blocs?.find((b) => b.blockType === "resources")?.data);
  return lu.success ? lu.data.resources : [];
}

/** Les clés de sort que les objets du sac lancent, pour charger leurs fiches (niveau, genre du jet). */
export function sortsDesObjetsDuSac(items: readonly InventoryItem[], blocsDeRegle: Readonly<Record<string, readonly BlocDeRegle[]>>): string[] {
  const cles = new Set<string>();
  for (const item of items) {
    const cle = cleMagiqueDe(item);
    const act = zActivationBlockData.safeParse(cle ? blocsDeRegle[cle]?.find((b) => b.blockType === "activation")?.data : undefined);
    if (!cle || !act.success) continue;
    const inscrit = item.spell?.kind === "rule" ? item.spell.key : undefined;
    for (const l of lancersDeLObjet(act.data, { itemKey: cle, ...(inscrit ? { inscrit } : {}) })) if (l.spell !== SORT_INSCRIT) cles.add(l.spell);
  }
  return [...cles];
}

/** Les objets du sac qui lancent au moins un sort jouable ici (attaque, sauvegarde ou soin). */
export function objetsALaTable(items: readonly InventoryItem[], blocsDeRegle: Readonly<Record<string, readonly BlocDeRegle[]>>): ObjetALaTable[] {
  const out: ObjetALaTable[] = [];
  for (const item of items) {
    const cle = cleMagiqueDe(item);
    const ref = refDe(item);
    if (!cle || !ref) continue;
    const blocs = blocsDeRegle[cle];
    const act = zActivationBlockData.safeParse(blocs?.find((b) => b.blockType === "activation")?.data);
    if (!act.success) continue;
    const ressources = ressourcesDe(blocs);
    const inscrit = item.spell?.kind === "rule" ? item.spell.key : undefined;
    const choix: ChoixDeLancer[] = [];
    for (const l of lancersDeLObjet(act.data, { itemKey: cle, ...(inscrit ? { inscrit } : {}) })) {
      if (l.spell === SORT_INSCRIT) continue;
      const { genre, niveau: niveauDuSort } = classerSort(blocsDeRegle[l.spell]);
      if (!genre) continue;
      const itemSpell = `objet:${item.id}:${l.activationId}`;
      const max = quantiteBornee(l, Number.MAX_SAFE_INTEGER);
      for (let amount = 1; amount <= max; amount++) {
        const charges = chargesDuLancer(l, amount).reduce((s, c) => s + c.amount, 0);
        const cout = l.amountMax ? `${charges} charge${charges > 1 ? "s" : ""}` : coutLisible(l, ressources);
        choix.push({ itemSpell, spellKey: l.spell, niveau: niveauDuLancer(l, niveauDuSort, amount), genre, cout });
      }
    }
    if (choix.length === 0) continue;
    const charges = ressources.find((r) => r.key === "charges");
    out.push({
      inventoryId: item.id,
      cle,
      ref,
      ...(inscrit ? { inscrit } : {}),
      ...(charges && charges.max.op === "num" ? { chargesMax: charges.max.value } : {}),
      choix,
    });
  }
  return out;
}

/**
 * V4-132 (ADR 0174), esquisse A choisie par l'auteur (14 décembre) : les objets jetés ou posés (fiole d'acide,
 * poison, chausse-trappes) ont leur rangée dans le groupe « Objets », avec un bouton direct : « Lancer ▸ » (une
 * cible à choisir), « Enduire ▸ », « Poser ▸ ». Le résumé se lit dans l'activation déjà chargée ; le serveur
 * rejuge tout (`activateFeature`) et lance les dés.
 */
export interface ObjetJeteALaTable {
  inventoryId: string;
  cle: string;
  ref: BlockReference;
  qty: number;
  activationId: string;
  /** `coat` : une dose de poison (V4-94), enduite par sa route, pas par une activation (`activationId` vide). */
  geste: "throw" | "coat" | "place";
  /** « JS Dex · 2d6 acide », « JS Dex DD 15 », « action Bonus ». */
  resume: string;
}

const CARAC_COURTE: Record<string, string> = { str: "For", dex: "Dex", con: "Con", int: "Int", wis: "Sag", cha: "Cha" };

function resumeDuGeste(a: Activation, bloc: ActivationBlockData): { geste: ObjetJeteALaTable["geste"]; resume: string } {
  const js = a.effects.find((e) => e.action === "saving_throw");
  if (js && js.action === "saving_throw") {
    const degats = (js.on_fail ?? []).find((e) => e.action === "deal_damage");
    const quoi = degats && degats.action === "deal_damage" ? ` · ${formatFormulaNode(degats.amount)}${degats.damage_type ? ` ${(DAMAGE_TYPE_LABELS_FR[degats.damage_type] ?? degats.damage_type).toLowerCase()}` : ""}` : "";
    return { geste: "throw", resume: `JS ${CARAC_COURTE[js.ability] ?? js.ability}${quoi}` };
  }
  if (a.effects.some((e) => e.action === "summon")) {
    const coup = bloc.durable_effects.find((d) => d.zone)?.zone?.hits?.[0];
    const dd = coup?.save?.dc.op === "num" ? ` DD ${coup.save.dc.value}` : "";
    return { geste: "place", resume: coup?.save ? `JS ${CARAC_COURTE[coup.save.ability] ?? coup.save.ability}${dd}` : "" };
  }
  return { geste: "place", resume: "" };
}

/** Les objets du sac qui se jettent ou se posent : une rangée chacun (la première activation qui les consomme). */
export function objetsJetesALaTable(items: readonly InventoryItem[], blocsDeRegle: Readonly<Record<string, readonly BlocDeRegle[]>>): ObjetJeteALaTable[] {
  const out: ObjetJeteALaTable[] = [];
  for (const item of items) {
    const ref = refDe(item);
    if (!ref || ref.kind !== "rule" || item.magic) continue;
    const act = zActivationBlockData.safeParse(blocsDeRegle[ref.key]?.find((b) => b.blockType === "activation")?.data);
    if (!act.success || !estObjetJete(act.data, ref.key)) continue;
    const a = act.data.activations.find((x) => !x.trigger && x.cost.consume_item?.key === ref.key);
    if (!a) continue;
    out.push({ inventoryId: item.id, cle: ref.key, ref, qty: item.qty ?? 1, activationId: a.id, ...resumeDuGeste(a, act.data) });
  }
  return out;
}

/**
 * V4-132 (ADR 0174) sur le modèle de V4-94 — les doses de poison du sac qui
 * s'enduisent sur une arme (`voie` blessure) : une rangée « Enduire ▸ » chacune,
 * dans le même groupe « Objets ». Le serveur (`POST …/actions/coat`) rejoue tout.
 */
export function poisonsALaTable(items: readonly InventoryItem[]): ObjetJeteALaTable[] {
  return poisonsDuSac(items)
    .filter((d) => d.poison.voie === "blessure")
    .flatMap((d) => {
      const ref = refDe(d.item);
      return ref ? [{ inventoryId: d.item.id, cle: d.poison.cle, ref, qty: d.item.qty ?? 1, activationId: "", geste: "coat" as const, resume: "action Bonus" }] : [];
    });
}

/**
 * V4-132 — les armes tenues qu'un poison peut enduire (perforantes ou
 * tranchantes), d'après les fiches d'arme déjà chargées : les pastilles de
 * « Enduire ▸ ». Le serveur revérifie l'arme choisie.
 */
export function armesAEnduireALaTable(
  objets: readonly { itemId: string; ref: BlockReference }[],
  blocsDeRegle: Readonly<Record<string, readonly BlocDeRegle[]>>,
): { itemId: string; ref: BlockReference }[] {
  const sac = objets.map((o) => {
    const bloc = o.ref.kind === "rule" ? blocsDeRegle[o.ref.key]?.find((b) => b.blockType === "weapon") : undefined;
    const lu = bloc ? zWeaponBlockData.safeParse(bloc.data) : null;
    return { id: o.itemId, equipped: true, arme: lu?.success ? { damageType: lu.data.damage.type?.toLowerCase() ?? null } : null };
  });
  const ids = new Set(armesAEnduire(sac).map((a) => a.id));
  return objets.filter((o) => ids.has(o.itemId));
}
