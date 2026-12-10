import { coutLisible, chargesDuLancer, lancersDeLObjet, niveauDuLancer, quantiteBornee, SORT_INSCRIT } from "@/src/core/rules/objetQuiLance";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { zActivationBlockData, zRuleResourcesBlockData, type RuleResource } from "@/src/core/schemas/rule-blocks/playable";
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
