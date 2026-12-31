import { lignePorteeAComparer, vueDeLObjet, type DonneesDeLaBase, type VueDObjet } from "@/src/core/butin/vue";
import { panoplieDeLaLigne, type PanopliePortee } from "@/src/core/butin/panoplies";
import { BASES } from "@/src/core/butin/bases";
import { matiereCourante } from "@/src/core/butin/tables";
import type { Rarete } from "@/src/core/rules/fabricationSrd";
import { coinValueCp } from "@/src/core/rules/currency";
import { lbToKg } from "@/src/core/rules/encumbrance";
import type { ArmorData, ItemCost, WeaponData } from "@/src/core/rules/srdMapping";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { WEAPON_PROPERTY_LABELS_FR } from "@/src/i18n/fr";

/** V4-406 — ce que la carte de butin et la fiche en strates écrivent (`components/blocks/CarteDeButin.tsx`). Fonctions pures. */

/** La couleur du nom ; le mot de la rareté est toujours écrit à côté. */
export const COULEUR_DE_RARETE: Readonly<Record<Rarete | "ordinary" | "artifact", string>> = {
  ordinary: "var(--ink-soft)",
  common: "var(--ink)",
  uncommon: "var(--rarity-uncommon)",
  rare: "var(--rarity-rare)",
  very_rare: "var(--rarity-very-rare)",
  legendary: "var(--rarity-legendary)",
  artifact: "var(--rarity-artifact)",
};

const DEGATS: Readonly<Record<string, string>> = {
  acid: "acide", bludgeoning: "contondant", cold: "froid", fire: "feu", force: "force", lightning: "foudre", necrotic: "nécrotique",
  piercing: "perforant", poison: "poison", psychic: "psychique", radiant: "radiant", slashing: "tranchant", thunder: "tonnerre",
};
const nomDesDegats = (type: string | null): string => (type ? (DEGATS[type.toLowerCase()] ?? type) : "");
const signe = (n: number): string => (n < 0 ? `− ${-n}` : `+ ${n}`);
const serre = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
/** Les portées du SRD français : 6 m pour 20 pieds. */
const metres = (ft: number): string => String(Math.round(ft * 3) / 10).replace(".", ",");

/** « 1d8 + 1 tranchant », puis ce que la magie ajoute (« + 1d6 radiant »). */
export function chiffresDeLArme(a: NonNullable<VueDObjet["arme"]>): { principal: string; enPlus: string[] } {
  return {
    principal: [a.des, a.degats !== 0 ? signe(a.degats) : "", nomDesDegats(a.type)].filter(Boolean).join(" "),
    enPlus: a.enPlus.map((d) => `+ ${d.des} ${nomDesDegats(d.type)}`.trim()),
  };
}

/** « +1 à l'attaque · polyvalente 1d10 · lancer 6/18 m ». */
export function detailDeLArme(a: NonNullable<VueDObjet["arme"]>): string {
  const portee = a.porteeFt ? ` ${metres(a.porteeFt.normalFt)}${a.porteeFt.longFt && a.porteeFt.longFt !== a.porteeFt.normalFt ? `/${metres(a.porteeFt.longFt)}` : ""} m` : "";
  const portent = ["thrown", "ammunition"];
  const proprietes = a.proprietes
    .filter((p) => p !== "monk" && p !== "special" && p !== "range")
    .map((p) => (WEAPON_PROPERTY_LABELS_FR[p] ?? p).toLocaleLowerCase("fr") + (p === "versatile" && a.desADeuxMains ? ` ${a.desADeuxMains}` : portent.includes(p) ? portee : ""));
  return [...(a.attaque !== 0 ? [`${serre(a.attaque)} à l'attaque`] : []), ...proprietes].join(" · ");
}

/** « CA 18 + 1 », « +2 à la CA » pour un bouclier. */
export function chiffresDeLArmure(a: NonNullable<VueDObjet["armure"]>): string {
  if (a.bouclier) return `${serre(a.base + a.bonus)} à la CA`;
  return [`CA ${a.base}`, a.bonus !== 0 ? signe(a.bonus) : "", a.dexterite ? "+ Dextérité" : ""].filter(Boolean).join(" ");
}

/** Ce que la facture donne : « +1 à l'attaque et aux dégâts », « −1 à la CA » ; vide quand elle ne change rien. */
export function direLeBonus(b: VueDObjet["bonusDeFacture"]): string {
  if (b.attaque !== 0 && b.attaque === b.degats) return `${serre(b.attaque)} à l'attaque et aux dégâts`;
  const dire = (n: number, quoi: string) => (n === 0 ? [] : [`${serre(n)} ${quoi}`]);
  return [...dire(b.attaque, "à l'attaque"), ...dire(b.degats, "aux dégâts"), ...dire(b.ca, "à la CA")].join(", ");
}

/** Une carte prête à montrer : son nom, celui de sa base, sa vue. */
export interface CarteDuSac {
  id: string;
  nom: string;
  base: string;
  vue: VueDObjet;
  /** V4-411 : la panoplie dont il est une pièce, et où l'on en est ; `null` : aucune, ou on ne le sait pas. */
  panoplie: PanopliePortee | null;
}

/** Ce que la fiche a déjà chargé du ruleset, par clé de règle. */
export interface DonneesDuSac {
  armes: Readonly<Record<string, WeaponData | null>>;
  armures: Readonly<Record<string, ArmorData | null>>;
  prix: Readonly<Record<string, ItemCost | null>>;
  poids: Readonly<Record<string, number | null>>;
}

const cleDe = (i: InventoryItem): string | null => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);

/** La carte d'une ligne assemblée du sac, et celle de l'objet porté à lui comparer ; `null` : une ligne d'avant. */
export function carteDeLaLigne(item: InventoryItem, sac: readonly InventoryItem[], d: DonneesDuSac, noms: (i: InventoryItem) => { nom: string; base: string }): { carte: CarteDuSac; portee: CarteDuSac | null } | null {
  const base = (i: InventoryItem): DonneesDeLaBase => {
    const cle = cleDe(i) ?? "";
    const prix = d.prix[cle];
    return { arme: d.armes[cle] ?? null, armure: d.armures[cle] ?? null, prixCp: prix ? Math.round(prix.quantity * coinValueCp(prix.unit)) : null, poidsLb: d.poids[cle] ?? null };
  };
  const carte = (i: InventoryItem): CarteDuSac | null => {
    const vue = vueDeLObjet(i, base(i));
    return vue && { id: i.id, ...noms(i), vue, panoplie: panoplieDeLaLigne(i, sac) };
  };
  const c = carte(item);
  if (!c) return null;
  const portee = lignePorteeAComparer(item, sac, base);
  // L'objet porté sans recette, s'il est ordinaire, se lit comme fait de la matière courante ; une fiche magique ne s'y réduit pas.
  const cle = portee ? cleDe(portee) : null;
  const lisible = portee && !portee.made && !portee.magic && cle && BASES.has(cle) ? { ...portee, made: { material: matiereCourante(cle), craft: "common" as const, seed: 0 } } : portee;
  return { carte: c, portee: lisible && carte(lisible) };
}

/** Le poids à l'écran, en kilos. */
export const kilos = (lb: number): string => `${String(lbToKg(lb)).replace(".", ",")} kg`;
