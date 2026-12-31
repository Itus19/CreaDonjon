import type { InventoryItem } from "../schemas/blocks/inventory";
import type { Corps } from "../worldgen/culture/tenue";
import { normalizeForMatching } from "../linker/normalize";

/**
 * V4-271 (`specs/societes.md` §1.12) — comment le personnage se montre : le
 * corps, la tête, les armes. Lu sur son seul équipement, et gardé nulle part
 * ailleurs : se dévêtir marque l'habit ôté dans le sac (`slot`), se couvrir la
 * tête équipe ce qu'il a pour ça. Par défaut il est vêtu, même quand son sac ne
 * parle d'aucun habit. Module PUR.
 */

export const TETES_DU_PERSONNAGE = ["bare", "covered", "veiled"] as const;
export type TeteDuPersonnage = (typeof TETES_DU_PERSONNAGE)[number];
export interface TenueDuPersonnage {
  corps: Extract<Corps, "nude" | "barely" | "covered">;
  tete: TeteDuPersonnage;
  /** Une arme se voit : au côté ou à la main ; une arme cachée (`concealed`) ne se voit pas. */
  armee: boolean;
}

/** Ce que `slot` dit d'un habit : ôté, ou porté si peu que le corps se montre. */
export const HABIT_OTE = "undressed";
export const HABIT_LEGER = "underdressed";

const cleDe = (i: InventoryItem): string | null => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);
const motsDe = (i: InventoryItem, noms: Readonly<Record<string, string>>): string => {
  const cle = cleDe(i);
  return normalizeForMatching([cle ?? "", cle ? (noms[cle] ?? "") : "", "label" in i && typeof i.label === "string" ? i.label : ""].join(" "));
};
const HABIT = /\b(clothes|robe|costume|vetements?|habits?|tunique|manteau|cape|toge|armor|mail|breastplate|armure|cuirasse|chemise de mailles|cotte|broigne|haubert|chain shirt)\b/;
const VOILE = /\b(voile|masque|mask|veil|heaume|foulard)\b/;
const COIFFE = /\b(chapeau|capuche|capuchon|bonnet|coiffe|casque|helm|helmet|hat|hood|turban|couronne|circlet|diademe)\b/;
const ARME = /\b(club|dagger|greatclub|handaxe|javelin|hammer|mace|quarterstaff|sickle|spear|crossbow|bow|shortbow|longbow|sling|battleaxe|flail|glaive|greataxe|greatsword|halberd|lance|longsword|maul|morningstar|pike|rapier|scimitar|shortsword|trident|warhammer|war pick|whip|blowgun|musket|pistol|gourdin|dague|hachette|javelot|marteau|masse|faucille|arbalete|arc|fronde|hache|fleau|epee|hallebarde|rapiere|cimeterre|fouet|sabre|couteau|poignard)\b/;
/** Un bâton de marche ou un arc sans corde passent ; un bâton est l'arme de tout le monde sur la route. */
const PASSE_PARTOUT = new Set(["quarterstaff"]);

const enTete = (i: InventoryItem, noms: Readonly<Record<string, string>>): TeteDuPersonnage | null => {
  const mots = motsDe(i, noms);
  return VOILE.test(mots) ? "veiled" : COIFFE.test(mots) ? "covered" : null;
};
const estUnHabit = (i: InventoryItem, noms: Readonly<Record<string, string>>): boolean => enTete(i, noms) === null && HABIT.test(motsDe(i, noms).replace(/-/g, " "));
const estUneArme = (i: InventoryItem, noms: Readonly<Record<string, string>>): boolean => !PASSE_PARTOUT.has(cleDe(i) ?? "") && !estUnHabit(i, noms) && ARME.test(motsDe(i, noms).replace(/-/g, " "));

/** Sa tenue, d'après ce qu'il porte ; `noms` : le nom français des objets de règle, par clé. */
export function tenueDuPersonnage(items: readonly InventoryItem[], noms: Readonly<Record<string, string>> = {}): TenueDuPersonnage {
  const siens = items.filter((i) => i.qty > 0);
  const habits = siens.filter((i) => estUnHabit(i, noms));
  const portes = habits.filter((i) => i.equipped === true && i.slot !== HABIT_OTE);
  const corps = portes.some((i) => i.slot !== HABIT_LEGER) ? "covered" : portes.length > 0 ? "barely" : habits.some((i) => i.slot === HABIT_OTE) ? "nude" : habits.some((i) => i.slot === HABIT_LEGER) ? "barely" : "covered";
  const tetes = siens.flatMap((i) => (i.equipped === true ? (enTete(i, noms) ?? []) : []));
  return { corps, tete: tetes.includes("veiled") ? "veiled" : tetes.includes("covered") ? "covered" : "bare", armee: siens.some((i) => i.equipped === true && !i.concealed && estUneArme(i, noms)) };
}

export const GESTES_DE_TENUE = ["undress", "lighten", "dress", "cover_head", "veil", "bare_head", "sheathe", "arm"] as const;
export type GesteDeTenue = (typeof GESTES_DE_TENUE)[number];

const simple = (t: string): string => normalizeForMatching(t).replace(/[’']/g, " ").replace(/\s+/g, " ");
const LECTURES: readonly [GesteDeTenue, RegExp][] = [
  ["bare_head", /\bje (?:me decouvre|(?:retire|ote|enleve|baisse|rabats|releve) (?:ma|mon|le|la) (?:capuche|capuchon|chapeau|casque|coiffe|bonnet|voile|masque|foulard))\b/],
  ["veil", /\bje (?:me voile|me masque|(?:cache|couvre|dissimule|voile) (?:mon|le) visage|mets (?:mon|un|le) (?:voile|masque|foulard))\b/],
  ["cover_head", /\bje (?:me couvre la tete|couvre ma tete|(?:mets|remets|releve|rabats) (?:ma|mon|la|le|une|un) (?:capuche|capuchon|chapeau|casque|coiffe|bonnet))\b/],
  ["lighten", /\bje (?:me deshabille a moitie|m allege|me decouvre (?:les bras|le torse)|me mets (?:torse nu|en chemise|en tenue legere)|m habille (?:leger|legerement|comme eux|comme les gens d ici legerement))\b/],
  ["undress", /\bje (?:me deshabille|me devets|me mets nue?|(?:retire|ote|enleve|quitte) (?:tous )?(?:mes|ma|mon) (?:vetements|habits|tenue|armure|robe|tunique))\b/],
  ["dress", /\bje (?:me rhabille|me rhabille|m habille|me vets|me revets|me couvre|(?:mets|remets|enfile|passe) (?:mes|ma|mon|des) (?:vetements|habits|tenue|armure|robe|tunique))\b/],
  ["sheathe", /\bje (?:(?:range|remise|depose|pose|laisse|cache) (?:toutes )?(?:mes|mon|ma) (?:armes?|epee|dague|arc|hache)|me desarme)\b/],
  ["arm", /\bje (?:(?:reprends|remets|porte|ceins) (?:mes|mon|ma) (?:armes?|epee|dague|arc|hache)|m arme)\b/],
];
/** Le geste « Changer de tenue » lu dans la phrase ; `null` : elle n'en parle pas, ou elle le refuse. */
export function gesteDeTenue(texte: string): GesteDeTenue | null {
  const t = simple(texte);
  if (/\bje ne\b|\bje n\b/.test(t)) return null;
  return LECTURES.find(([, r]) => r.test(t))?.[0] ?? null;
}

/** Une ligne nouvelle du sac : un habit que personne n'avait noté, ou un pan d'étoffe pour la tête. */
export interface LigneDeTenue { label: string; slot?: string; equipped: boolean }

/** Le sac après ce geste, et l'habit que l'appelant doit y ajouter ; `null` : rien à changer. */
export function changerDeTenue(items: readonly InventoryItem[], geste: GesteDeTenue, noms: Readonly<Record<string, string>> = {}): { items: InventoryItem[]; ajout?: LigneDeTenue } | null {
  const avant = tenueDuPersonnage(items, noms);
  const pour = (quand: (i: InventoryItem) => boolean, mettre: (i: InventoryItem) => InventoryItem) => items.map((i) => (i.qty > 0 && quand(i) ? mettre(i) : i));
  const habit = (i: InventoryItem) => estUnHabit(i, noms);
  const sansSlot = (i: InventoryItem): InventoryItem => {
    const { slot: _ote, ...reste } = i;
    void _ote;
    return reste as InventoryItem;
  };
  if (geste === "undress" || geste === "lighten") {
    if (avant.corps === (geste === "undress" ? "nude" : "barely")) return null;
    const slot = geste === "undress" ? HABIT_OTE : HABIT_LEGER;
    const portes = items.filter((i) => habit(i) && i.equipped === true && i.qty > 0);
    const vises = portes.length > 0 ? portes : items.filter((i) => habit(i) && i.qty > 0).slice(0, 1);
    if (vises.length === 0) return { items: [...items], ajout: { label: "Vêtements", slot, equipped: geste === "lighten" } };
    const ids = new Set(vises.map((i) => i.id));
    return { items: pour((i) => ids.has(i.id), (i) => ({ ...i, slot, equipped: geste === "lighten" })) };
  }
  if (geste === "dress") {
    if (avant.corps === "covered") return null;
    return { items: pour((i) => habit(i) && (i.slot === HABIT_OTE || i.slot === HABIT_LEGER), (i) => ({ ...sansSlot(i), equipped: true })) };
  }
  if (geste === "bare_head") {
    if (avant.tete === "bare") return null;
    return { items: pour((i) => i.equipped === true && enTete(i, noms) !== null, (i) => ({ ...i, equipped: false })) };
  }
  if (geste === "cover_head" || geste === "veil") {
    const voulu = geste === "veil" ? "veiled" : "covered";
    if (avant.tete === voulu) return null;
    const sien = items.find((i) => i.qty > 0 && enTete(i, noms) === voulu);
    const autres = pour((i) => i.equipped === true && enTete(i, noms) !== null, (i) => ({ ...i, equipped: false }));
    if (!sien) return { items: autres, ajout: { label: geste === "veil" ? "Voile" : "Capuche", equipped: true } };
    return { items: autres.map((i) => (i.id === sien.id ? { ...i, equipped: true } : i)) };
  }
  if (geste === "sheathe") return avant.armee ? { items: pour((i) => i.equipped === true && !i.concealed && estUneArme(i, noms), (i) => ({ ...i, equipped: false })) } : null;
  if (avant.armee) return null;
  const arme = items.find((i) => i.qty > 0 && estUneArme(i, noms));
  return arme ? { items: items.map((i) => (i.id === arme.id ? { ...i, equipped: true } : i)) } : null;
}
