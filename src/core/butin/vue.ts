import type { Rarete } from "../rules/fabricationSrd";
import { leMeilleurSeul } from "../rules/sheet";
import { aReconnaitre } from "../rules/identification";
import type { ArmorData, WeaponData } from "../rules/srdMapping";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { Element, Intention } from "./elements";
import { nomDeGemme } from "./gemmes";
import { armeDeLaLigne, armureDeLaLigne, baseDe, facteurDePoids, objetAssemble, valeurDe } from "./objetAssemble";
import { lireDefaut, lirePropriete } from "./proprietes";
import { capaciteEmployee, liensDe, rareteDe } from "./rarete";
import { proprietesDe, type Facture } from "./recette";
import { TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-406 (specs/butin-procedural.md §2 à §6, esquisses A et B) — ce que l'écran montre d'un objet assemblé, lu d'après la
 * ligne que le serveur a envoyée. Module PUR : la carte de butin et la fiche en strates lisent la même vue. Ce qui n'est
 * pas reconnu n'est pas dans la ligne (règle 5) ; la vue dit seulement qu'il en reste.
 */

/** Une magie de l'objet. `gemme` : celle de la pierre sertie ; `eveil` : née d'un haut fait ; `defaut` : ce que l'objet coûte. */
export interface LigneDeMagie {
  genre: "magie" | "gemme" | "eveil" | "defaut";
  nom: string;
  texte: string;
  element: Element | null;
  intention: Intention | null;
  /** Son poids en points de magie ; un défaut dit ce qu'il rend, en négatif. */
  poids: number;
}

export interface VueDObjet {
  matiere: { nom: string; affinites: readonly Element[]; faits: ("fragile" | "unbreakable" | "light" | "rusts")[] };
  facture: Facture;
  /** Ce que la facture seule donne : la fiche en strates le dit à son étage, même quand la magie de l'objet l'emporte. */
  bonusDeFacture: { attaque: number; degats: number; ca: number };
  arme: {
    des: string;
    type: string | null;
    desADeuxMains: string | null;
    proprietes: readonly string[];
    porteeFt: { normalFt: number; longFt: number | null } | null;
    /** Le bonus propre à l'arme : la facture ou sa magie, la plus forte des deux. */
    attaque: number;
    degats: number;
    enPlus: { des: string; type: string | null }[];
  } | null;
  armure: { base: number; bonus: number; dexterite: boolean; bouclier: boolean; forceMinimale: number | null; discretionGenee: boolean } | null;
  traits: { nom: string; texte: string; repere: string | null }[];
  magie: LigneDeMagie[];
  /** V4-430 : son chaton, et la pierre qui y est ; `null` : il n'en a pas. */
  chaton: { gemme: string | null } | null;
  /** Il reste quelque chose à reconnaître : la rareté et la capacité employée sont un minimum. */
  inconnu: boolean;
  /** V4-407 : il porte une inscription qu'on n'a pas lue ; son nom et sa provenance sont dedans. */
  inscription: boolean;
  /** `null` : ordinaire. */
  rarete: Rarete | null;
  liens: number;
  lie: boolean;
  capacite: number;
  employee: number;
  valeurCp: number | null;
  poidsLb: number | null;
  /** D'où il vient ; absent tant qu'on n'a pas lu son inscription. */
  origine: { ville: string | null; annee: number | null } | null;
  /** V4-410 : ses hauts faits, du plus ancien au plus récent ; seulement ceux qu'on a vécus ou lus. */
  histoire: { annee: number; genre: string; de: string | null }[];
  /** Sa page dans le wiki. */
  page: string | null;
  /** V4-411 : un artefact de l'histoire, unique : il a sa couleur, et sa magie passe outre la capacité. */
  artefact: boolean;
}

export interface DonneesDeLaBase {
  arme: WeaponData | null;
  armure: ArmorData | null;
  prixCp: number | null;
  poidsLb: number | null;
}

/** `town:<id>@<année>` : la ville et l'année ; `null` pour une figure ou une provenance illisible. */
export function lireLOrigine(origin: string | undefined): VueDObjet["origine"] {
  const lue = /^town:([^@]+)(?:@(-?\d+))?$/.exec(origin ?? "");
  return lue ? { ville: lue[1]!, annee: lue[2] === undefined ? null : Number(lue[2]) } : null;
}

/** La vue d'une ligne assemblée ; `null` : une ligne d'avant, qui garde son affichage. */
export function vueDeLObjet(item: InventoryItem, base: DonneesDeLaBase, tables: TablesDuButin = TABLES_DU_BUTIN): VueDObjet | null {
  const { made } = item;
  const corps = base.armure !== null && base.armure.category !== "Shield";
  const lu = objetAssemble(item, { source: "", label: "", arme: base.arme, armure: corps }, tables);
  const cle = baseDe(item);
  if (!made || !lu || cle === null) return null;
  const m = lu.matiere;

  // Seulement ce qui vaut toujours : une condition (« contre les dragons », « de nuit ») se lit sur la ligne de sa propriété.
  const mods = leMeilleurSeul(lu.modifiers, () => true).filter((x) => !x.if && x.op === "add");
  const somme = (cible: string) => mods.reduce((n, x) => n + (x.target === cible && !x.damageType ? (x.value ?? 0) : 0), 0);
  const nu = objetAssemble({ ...item, made: { ...made, traits: [], props: [], flaws: [], gem: undefined } }, { source: "", label: "", arme: base.arme, armure: corps }, tables)!.modifiers;
  const deFacture = (cible: string) => nu.reduce((n, x) => n + (x.target === cible && x.op === "add" ? (x.value ?? 0) : 0), 0);
  const arme = base.arme ? armeDeLaLigne(base.arme, item, tables) : null;
  const armure = base.armure ? armureDeLaLigne(base.armure, item, tables) : null;

  return {
    matiere: { nom: m.name, affinites: m.affinity, faits: (["fragile", "unbreakable", "light", "rusts"] as const).filter((f) => m[f] === true) },
    facture: lu.facture,
    bonusDeFacture: { attaque: deFacture("attack.weapon"), degats: deFacture("damage.weapon"), ca: deFacture("ac") },
    arme: arme && {
      des: arme.damageDice,
      type: arme.damageType,
      desADeuxMains: arme.versatileDamageDice,
      proprietes: arme.properties,
      porteeFt: arme.range ?? null,
      attaque: somme("attack.weapon"),
      degats: somme("damage.weapon"),
      enPlus: mods.flatMap((x) => (x.target === "damage.weapon" && x.formula?.op === "dice" ? [{ des: `${x.formula.count}d${x.formula.faces}`, type: x.damageType ?? null }] : [])),
    },
    armure: armure && {
      base: armure.base,
      bonus: somme("ac"),
      dexterite: armure.dexBonus,
      bouclier: armure.category === "Shield",
      forceMinimale: armure.strengthMinimum ?? null,
      discretionGenee: armure.stealthDisadvantage === true,
    },
    traits: lu.traits.map((t) => ({ nom: t.name, texte: t.text, repere: made.traits?.find((c) => c.startsWith(`${t.key}:`))?.slice(t.key.length + 1) ?? null })),
    magie: [
      ...proprietesDe(made).flatMap((p): LigneDeMagie[] => {
        const fiche = tables.proprietes.get(p.key);
        if (!fiche) return [];
        const lue = lirePropriete(fiche, p.set);
        return [{ genre: p.awakened ? "eveil" : p === made.gem?.prop ? "gemme" : "magie", nom: fiche.name, texte: lue.texte, element: lue.element, intention: lue.intention, poids: lue.poids }];
      }),
      ...(made.flaws ?? []).flatMap((d): LigneDeMagie[] => {
        const fiche = tables.defauts.get(d.key);
        return fiche ? [{ genre: "defaut", nom: fiche.name, texte: lireDefaut(fiche, d.set).texte, element: null, intention: null, poids: -fiche.gives }] : [];
      }),
    ],
    chaton: lu.chatons > 0 ? { gemme: made.gem ? nomDeGemme(made.gem, tables) : null } : null,
    // Le MJ reçoit la recette entière : rien ne lui reste à reconnaître.
    inconnu: item.identified === false && !aReconnaitre(made),
    inscription: made.read === false,
    rarete: rareteDe(made, tables),
    liens: liensDe(made, tables),
    lie: item.attuned === true,
    capacite: lu.capacite,
    employee: capaciteEmployee(made, cle, tables),
    valeurCp: base.prixCp === null ? null : valeurDe(item, base.prixCp, tables),
    poidsLb: base.poidsLb === null ? null : base.poidsLb * facteurDePoids(item, tables),
    origine: lireLOrigine(made.origin),
    histoire: (made.deeds ?? []).map((d) => ({ annee: d.year, genre: d.kind, de: d.ref ?? null })),
    page: made.page ?? null,
    artefact: item.artefact !== undefined,
  };
}

type Emploi = "arme" | "armure" | "bouclier";
const emploiDe = (b: Pick<DonneesDeLaBase, "arme" | "armure"> | null): Emploi | null => (b?.arme ? "arme" : b?.armure ? (b.armure.category === "Shield" ? "bouclier" : "armure") : null);

/** À quoi se compare cette ligne : la première, équipée, qui sert à la même chose. `null` : rien, ou c'est elle qu'on porte. */
export function lignePorteeAComparer<L extends Pick<InventoryItem, "id" | "equipped">>(item: L, sac: readonly L[], donnees: (l: L) => Pick<DonneesDeLaBase, "arme" | "armure"> | null): L | null {
  const emploi = emploiDe(donnees(item));
  if (item.equipped || emploi === null) return null;
  return sac.find((l) => l.id !== item.id && l.equipped === true && emploiDe(donnees(l)) === emploi) ?? null;
}
