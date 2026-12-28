import { premiereTournure } from "../rules/actionsCommunes";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { SubstanceBlockData } from "../schemas/rule-blocks/substance";
import { PRISES_FR, SUBSTANCES_FR } from "@/src/i18n/substancesFr";
import { normaliser } from "./lexique";
import { SUBSTANCES, type Substance } from "./substances";

/**
 * V4-218 — prendre une substance qu'on porte, par la phrase : « je fume de
 * l'opium », « je mâche la feuille de coca ». Une dose est un objet de règle
 * (`substance-opium`) ; elle se tire aussi d'un lot en gros, que l'on entame,
 * ou d'une plante cueillie qui se prend telle quelle. Module PUR.
 */
const PREFIXE = "substance-";
/** La clé de la fiche de règle d'une substance : l'objet qu'est une dose. */
export const cleDeLaDose = (substance: string): string => `${PREFIXE}${substance.replaceAll("_", "-")}`;
export const CLES_DES_DOSES: readonly string[] = SUBSTANCES.map((s) => cleDeLaDose(s.key));

const termes = (s: Substance): string[] => [s.name, ...(SUBSTANCES_FR[s.key] ?? [])].map(normaliser);
const contient = (phrase: string, mot: string) => new RegExp(`(^|[^a-z0-9])${mot.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}s?(?![a-z0-9])`).test(phrase);

/** La substance que la phrase nomme : le nom le plus long l'emporte (« poudre de coca » avant « coca »). */
export function substanceNommee(texte: string): Substance | null {
  const phrase = normaliser(texte);
  const vues = SUBSTANCES.flatMap((s) => termes(s).filter((t) => contient(phrase, t)).map((t) => ({ s, n: t.length })));
  return vues.sort((a, b) => b.n - a.n)[0]?.s ?? null;
}

export interface SourceDUneDose {
  itemId: string;
  kind: "dose" | "lot" | "plante";
}

/** D'où tirer une dose de cette substance dans ce sac : une dose prête d'abord, puis une plante, puis un lot à entamer. */
export function doseDuSac(items: readonly InventoryItem[], bloc: Pick<SubstanceBlockData, "substance" | "lot">): SourceDUneDose | null {
  const s = SUBSTANCES.find((x) => x.key === bloc.substance);
  if (!s) return null;
  const cle = cleDeLaDose(s.key);
  const la = items.filter((i) => i.qty > 0);
  const dose = la.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === cle);
  if (dose) return { itemId: dose.id, kind: "dose" };
  const plante = s.kind === "plant" && !s.workshop ? la.find((i) => i.wild?.known && !i.wild.altered && !i.wild.sign && i.wild.species !== undefined && s.from!.includes(i.wild.species)) : undefined;
  if (plante) return { itemId: plante.id, kind: "plante" };
  const lot = bloc.lot ? la.find((i) => i.trade_good === bloc.lot!.trade_good) : undefined;
  return lot ? { itemId: lot.id, kind: "lot" } : null;
}

/** Le sac après la prise ; un lot entamé rend ses autres doses. `null` : la dose n'y est plus. */
export function retirerUneDose(inv: InventoryBlockData, source: SourceDUneDose, bloc: Pick<SubstanceBlockData, "substance" | "lot">, nouvelId: () => string): InventoryBlockData | null {
  const ligne = inv.items.find((i) => i.id === source.itemId && i.qty > 0);
  if (!ligne) return null;
  const items = inv.items.flatMap((i) => (i.id !== ligne.id ? [i] : i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : []));
  const restent = source.kind === "lot" ? (bloc.lot?.doses ?? 1) - 1 : 0;
  if (restent <= 0) return { ...inv, items };
  return { ...inv, items: [...items, { id: nouvelId(), ref: { kind: "rule", key: cleDeLaDose(bloc.substance) }, qty: restent } as InventoryItem] };
}

/** Ce qui ne se dit que d'une drogue : sans rien dans le sac, on répond qu'il n'y en a pas. */
const FRANCHES: ReadonlySet<string> = new Set(["smoked", "chewed", "snorted", "dose"]);

/**
 * Ce que la phrase fait prendre. `cle` : la substance ; `null` avec un geste
 * franc : elle ne la nomme pas, l'appelant prend la seule du sac qui se prend
 * ainsi. Rien si la phrase ne prend rien.
 */
export function priseDansLaPhrase(texte: string): { substance: string | null; geste: keyof typeof PRISES_FR; franche: boolean } | null {
  const lue = premiereTournure(texte, PRISES_FR, ["smoked", "chewed", "snorted", "applied", "drunk", "eaten", "dose"]);
  if (!lue) return null;
  const s = substanceNommee(lue.reste);
  const franche = FRANCHES.has(lue.cle);
  return s || franche ? { substance: s?.key ?? null, geste: lue.cle, franche } : null;
}

/** Les substances du sac qui se prennent ainsi, quand la phrase n'en nomme aucune. */
export function sePrendAinsi(cle: string, geste: keyof typeof PRISES_FR): boolean {
  const s = SUBSTANCES.find((x) => x.key === cle);
  return s !== undefined && (geste === "dose" || (s.taken as readonly string[]).includes(geste));
}
