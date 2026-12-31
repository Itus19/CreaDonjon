import { familleDeLObjet } from "../economie/objets";
import type { FamilleDeDenree } from "../economie/familles";
import type { ArmorData, WeaponData } from "../rules/srdMapping";
import { FABRICATION_SRD } from "../rules/fabricationSrd";
import { resolveDeclaredModifiers } from "../rules/modificateursDeclares";
import { NIVEAU_DE_LA_FACTURE } from "../rules/prerequisPratiques";
import type { EquippedItem, FeatureSpell, Modifier } from "../rules/sheet";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { lireDefaut, lirePropriete, type EffetsLus } from "./proprietes";
import { liensDe, rareteDe } from "./rarete";
import { FACTURES, MECANIQUE_SURE, proprietesDe, type Facture, type Gemme, type ObjetFait, type TailleDeGemme } from "./recette";
import { famillesDeBase, matiereCourante, TABLES_DU_BUTIN, type Matiere, type TablesDuButin, type TraitDeFacture } from "./tables";

/**
 * V4-401 (specs/butin-procedural.md §2 à §4, ADR 0218) — un objet assemblé, lu d'après sa recette. Fonctions PURES : ce
 * que la matière et la facture changent aux chiffres, à la valeur, au poids et à la casse se recalcule à chaque lecture
 * (règle 16). Une clé que les tables ne connaissent plus ne casse rien : la matière courante de la base, un trait muet.
 */

/** Ce que donne chaque cran de facture (spec §4.1). `strength` : ce qui s'ôte au prérequis de port d'une armure. */
const EFFETS: Record<Facture, { seuil: number; attaque: number; degats: number; ca: number; force: number; traits: number; capacite: number; valeur: number }> = {
  crude: { seuil: 10, attaque: -1, degats: 0, ca: -1, force: 0, traits: 0, capacite: -1, valeur: 0.5 },
  common: { seuil: 15, attaque: 0, degats: 0, ca: 0, force: 0, traits: 0, capacite: 0, valeur: 1 },
  careful: { seuil: 20, attaque: 0, degats: 0, ca: 0, force: 0, traits: 1, capacite: 1, valeur: 2 },
  fine: { seuil: 25, attaque: 1, degats: 0, ca: 0, force: 1, traits: 1, capacite: 2, valeur: 5 },
  master: { seuil: 30, attaque: 1, degats: 1, ca: 1, force: 1, traits: 2, capacite: 4, valeur: 15 },
  masterpiece: { seuil: 35, attaque: 2, degats: 1, ca: 1, force: 1, traits: 3, capacite: 6, valeur: 50 },
};

/** Le jet de fabrication (d20 + compétence), face aux crans ; `null` : l'ouvrage est raté. */
export function factureDuJet(total: number): Facture | null {
  return [...FACTURES].reverse().find((f) => total >= EFFETS[f].seuil) ?? null;
}

/** Combien de traits de facture porte un ouvrage de ce cran. */
export const traitsDeLaFacture = (f: Facture): number => EFFETS[f].traits;

/** La clé de la base d'une ligne : sa fiche de règle, sinon celle que dit sa recette (une couronne) ; `null` : une entité ou un objet libre. */
export const baseDe = (item: InventoryItem): string | null => ("ref" in item ? (item.ref.kind === "rule" ? item.ref.key : null) : (item.made?.base ?? null));

const matiereDe = (made: ObjetFait, base: string, tables: TablesDuButin): Matiere =>
  tables.matieres.get(made.material) ?? tables.matieres.get(matiereCourante(base))!;

/** V4-409 — la denrée dont le cours fait le prix de cet objet : celle de sa matière, sinon celle de sa base. */
export const denreeDeLObjet = (made: Pick<ObjetFait, "material">, base: string, tables: TablesDuButin = TABLES_DU_BUTIN): FamilleDeDenree | null =>
  tables.matieres.get(made.material)?.goods ?? familleDeLObjet(base);

/** Le trait va-t-il à cette base ? `arme` : ses données d'arme, `null` pour ce qui n'en est pas une. */
export function traitConvient(t: TraitDeFacture, base: string, arme: Pick<WeaponData, "damageType" | "properties" | "isRanged"> | null, armure: boolean): boolean {
  if (t.only && !t.only.includes(base)) return false;
  if (t.families && !famillesDeBase(base).some((f) => t.families!.includes(f))) return false;
  if (t.armor && !armure) return false;
  if (t.melee && (!arme || arme.isRanged)) return false;
  if (t.damage_types && !(arme?.damageType && (t.damage_types as readonly string[]).includes(arme.damageType.toLowerCase()))) return false;
  return !t.needs || arme?.properties.includes(t.needs) === true;
}

/** Les traits d'une recette, sans leur repère (`ornate:<événement>`). */
function traitsDe(made: ObjetFait, tables: TablesDuButin): TraitDeFacture[] {
  return (made.traits ?? []).flatMap((c) => tables.traits.get(c.split(":")[0]!) ?? []);
}

/** Le plafond des poids de propriétés que l'objet peut porter. `danger` (0 à 4) : celui de la bête d'où vient la matière. */
export function capaciteDe(made: ObjetFait, base: string, tables: TablesDuButin = TABLES_DU_BUTIN, danger = 0): number {
  const m = matiereDe(made, base, tables);
  return Math.max(0, Math.min(m.capacity_max ?? m.capacity, m.capacity + danger) + EFFETS[made.craft].capacite);
}

/** Ce que l'objet vaut face au prix de sa base : matière (contre la matière courante), facture, traits. */
export function facteurDeValeur(item: InventoryItem, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  const base = baseDe(item);
  if (!item.made || base === null) return 1;
  const courante = tables.matieres.get(matiereCourante(base))!;
  const traits = traitsDe(item.made, tables).reduce((n, t) => n * (t.value_mult ?? 1), 1);
  return (matiereDe(item.made, base, tables).value_mult / courante.value_mult) * EFFETS[item.made.craft].valeur * traits;
}

/** V4-430 — ce que la taille fait à la valeur de la pierre taillée (SRD). */
export const VALEUR_DE_LA_TAILLE: Readonly<Record<TailleDeGemme, number>> = { cracked: 0.1, rough: 0.5, cut: 1, fine: 1.5, perfect: 2.5 };
/** Ce que vaut la pierre seule, en pièces de cuivre, sans sa magie. */
export const valeurDeLaPierre = (g: Gemme | undefined, tables: TablesDuButin = TABLES_DU_BUTIN): number => (g ? Math.round((tables.gemmes.get(g.kind)?.value_cp ?? 0) * VALEUR_DE_LA_TAILLE[g.cut]) : 0);

const valeurDeLaMagie = (made: Pick<ObjetFait, "props" | "flaws" | "gem">, tables: TablesDuButin): number => {
  const rarete = rareteDe(made, tables);
  return rarete ? FABRICATION_SRD.magique.parRarete[rarete].valeurCp : 0;
};
/** Ce que vaut une gemme, en pièces de cuivre : la pierre, et sa magie comme celle de tout objet. */
export const valeurDeGemme = (g: Gemme, tables: TablesDuButin = TABLES_DU_BUTIN): number => Math.max(1, valeurDeLaPierre(g, tables)) + valeurDeLaMagie({ gem: g }, tables);

/** Ce que vaut l'ouvrage seul, sans sa magie : la base, sa matière, sa facture. La gemme de son chaton n'y est pas : elle a son propre cours. Un objet qu'on n'a pas reconnu ne se paie que cela. */
export const valeurDeLOuvrage = (item: InventoryItem, prixDeBaseCp: number, tables: TablesDuButin = TABLES_DU_BUTIN): number =>
  item.made ? Math.max(1, Math.round(prixDeBaseCp * facteurDeValeur(item, tables))) : prixDeBaseCp;

/**
 * La valeur neuve d'une ligne, en pièces de cuivre, d'après le prix de sa base. Un objet magique vaut en plus ce que le
 * SRD donne à sa rareté. Une gemme sertie ajoute sa valeur entière, magie comprise : la sertir ou la retirer ne crée pas d'or.
 */
export function valeurDe(item: InventoryItem, prixDeBaseCp: number, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  if (!item.made) return prixDeBaseCp;
  const { props, flaws, gem } = item.made;
  return valeurDeLOuvrage(item, prixDeBaseCp, tables) + valeurDeLaMagie({ props, flaws }, tables) + (gem ? valeurDeGemme(gem, tables) : 0);
}

/** V4-402 : ce que font les propriétés et les défauts d'une recette ; une clé que le fonds ne connaît plus est muette. */
export function effetsDuFonds(made: ObjetFait, tables: TablesDuButin = TABLES_DU_BUTIN): (EffetsLus & { enclos?: FeatureSpell["enclos"] })[] {
  return [
    ...proprietesDe(made).flatMap((p) => {
      const lue = tables.proprietes.get(p.key);
      if (!lue) return [];
      const { effets, poids, element } = lirePropriete(lue, p.set);
      return [effets.spells.length > 0 ? { ...effets, enclos: { poids, element } } : effets];
    }),
    ...(made.flaws ?? []).flatMap((d) => {
      const lu = tables.defauts.get(d.key);
      return lu ? [lireDefaut(lu, d.set).effets] : [];
    }),
  ];
}

/** Ce que pèse la ligne face à sa base (« de voyage » : moitié moins). */
export function facteurDePoids(item: Pick<InventoryItem, "made">, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  return item.made ? traitsDe(item.made, tables).reduce((n, t) => n * (t.weight_mult ?? 1), 1) : 1;
}

/** L'arme se brise-t-elle sur ce dé ? Une matière fragile ou une facture grossière cède sur un 1 naturel ; l'acier et le renforcé jamais. */
export function seBrise(item: InventoryItem, naturel: number, tables: TablesDuButin = TABLES_DU_BUTIN): boolean {
  const base = baseDe(item);
  if (!item.made || base === null || naturel !== 1) return false;
  const m = matiereDe(item.made, base, tables);
  if (m.unbreakable || traitsDe(item.made, tables).some((t) => t.unbreakable)) return false;
  return m.fragile === true || item.made.craft === "crude";
}

/** L'oxydeur ronge-t-il cette ligne de métal ? Seuls le fer et l'acier rouillent. */
export function rouille(item: InventoryItem, tables: TablesDuButin = TABLES_DU_BUTIN): boolean {
  const base = baseDe(item);
  return !item.made || base === null || matiereDe(item.made, base, tables).rusts === true;
}

/** De combien il est plus dur à trouver à la fouille (« dissimulée »). */
export function bonusDeCachette(item: Pick<InventoryItem, "made">, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  return item.made ? traitsDe(item.made, tables).reduce((n, t) => n + (t.conceal_bonus ?? 0), 0) : 0;
}

/** Le facteur du temps pour l'enfiler ou l'ôter (« vite mise »). */
export function facteurDEnfilage(item: Pick<InventoryItem, "made">, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  return item.made ? traitsDe(item.made, tables).reduce((n, t) => n * (t.don_mult ?? 1), 1) : 1;
}

/** Les données d'arme d'une ligne : celles de sa base, changées par ses traits (Lancer, Lourde, Chargement) et par sa magie (la botte ; muette sans le lien que l'objet demande). */
export function armeDeLaLigne(arme: WeaponData, item: InventoryItem, tables: TablesDuButin = TABLES_DU_BUTIN): WeaponData {
  const base = baseDe(item);
  if (!item.made || base === null) return arme;
  let lue = arme;
  for (const t of traitsDe(item.made, tables)) {
    if (!traitConvient(t, base, arme, false)) continue;
    if (t.drops) lue = { ...lue, properties: lue.properties.filter((p) => !t.drops!.includes(p)) };
    if (t.extra_shot) lue = { ...lue, properties: [...lue.properties, MECANIQUE_SURE] };
    if (t.throwable && !lue.properties.includes("thrown")) lue = { ...lue, properties: [...lue.properties, "thrown"], range: { normalFt: t.throwable.normal, longFt: t.throwable.long } };
  }
  // V4-402 : une propriété donne sa botte à l'arme ; elle se joue sans l'avoir apprise.
  const muette = liensDe(item.made, tables) > 0 && item.attuned !== true;
  const botte = muette ? undefined : effetsDuFonds(item.made, tables).find((e) => e.mastery)?.mastery;
  return botte ? { ...lue, masteryKey: botte, masteryFree: true } : lue;
}

/** L'arme d'une ligne du sac, traits compris ; `null` : ce n'est pas une arme du ruleset. Le seul chemin pour la lire. */
export function armeDuSac(weaponByKey: Readonly<Record<string, WeaponData | null>> | undefined, item: InventoryItem | null | undefined): WeaponData | null {
  const base = item ? baseDe(item) : null;
  const arme = base !== null ? weaponByKey?.[base] : null;
  return arme && item ? armeDeLaLigne(arme, item) : null;
}

/** V4-189 — les armes du sac que le personnage tient en main (équipées, dont la fiche résout). */
export function armesEnMain(p: { inventoryData?: InventoryBlockData | null; weaponByKey?: Readonly<Record<string, WeaponData | null>> }): WeaponData[] {
  return (p.inventoryData?.items ?? []).flatMap((i) => {
    const w = i.equipped ? armeDuSac(p.weaponByKey, i) : null;
    return w ? [w] : [];
  });
}

/** L'armure d'une ligne : la Force minimale et le désavantage en Discrétion changés par la matière, la facture et les traits. */
export function armureDeLaLigne<A extends Pick<ArmorData, "strengthMinimum" | "stealthDisadvantage">>(armure: A, item: InventoryItem, tables: TablesDuButin = TABLES_DU_BUTIN): A {
  const base = baseDe(item);
  if (!item.made || base === null) return armure;
  const legere = matiereDe(item.made, base, tables).light === true;
  const lue = { ...armure };
  if (legere) delete lue.strengthMinimum;
  else if (lue.strengthMinimum !== undefined) lue.strengthMinimum -= EFFETS[item.made.craft].force;
  if (legere || traitsDe(item.made, tables).some((t) => t.quiet)) delete lue.stealthDisadvantage;
  return lue;
}

/** Ce que l'objet assemblé est, lu en entier ; `null` : une ligne d'avant, qui se lit comme avant. */
export interface ObjetAssemble {
  matiere: Matiere;
  facture: Facture;
  traits: TraitDeFacture[];
  modifiers: Modifier[];
  capacite: number;
  /** Combien de gemmes il reçoit (V4-430). */
  chatons: number;
  /** V4-402 : ce que ses propriétés donnent de plus à l'objet équipé (le lien, les sorts enclos, les déclencheurs). */
  equipement: Pick<EquippedItem, "requiresAttunement" | "spells" | "triggers" | "allegement">;
}

/**
 * Les modificateurs d'une ligne assemblée, dans le vocabulaire commun. Ceux d'une arme ne valent que pour un jet fait
 * avec elle (`this_item`) ; ceux de la matière et de la facture portent `craft` : le bonus de la magie du même objet ne
 * s'y ajoute pas. Ceux des propriétés et des défauts sont de la magie.
 */
export function objetAssemble(
  item: InventoryItem,
  lu: { source: string; label: string; arme: WeaponData | null; armure: boolean },
  tables: TablesDuButin = TABLES_DU_BUTIN,
): ObjetAssemble | null {
  const base = baseDe(item);
  if (!item.made || base === null) return null;
  const matiere = matiereDe(item.made, base, tables);
  const traits = traitsDe(item.made, tables).filter((t) => traitConvient(t, base, lu.arme, lu.armure));
  const pose = (m: Omit<Modifier, "layer" | "source" | "label">): Modifier => ({ ...m, layer: 6, source: lu.source, label: lu.label, craft: true });
  const ajoute = (target: string, value: number, cetteArme: boolean): Modifier[] => (value === 0 ? [] : [pose({ target, op: "add", value, ...(cetteArme ? { when: { this_item: true as const } } : {}) })]);

  const cran = FACTURES.indexOf(item.made.craft);
  // Le bronze : la facture d'un tranchant compte un cran de moins.
  const factureDuTranchant = FACTURES[Math.max(0, cran - (matiere.craft_shift ?? 0))]!;
  const auTranchant = EFFETS[factureDuTranchant];
  // V5-51 : sans classes, ce bonus demande un niveau dans la compétence de l'arme.
  const demande = factureDuTranchant in NIVEAU_DE_LA_FACTURE ? { demande: NIVEAU_DE_LA_FACTURE[factureDuTranchant as keyof typeof NIVEAU_DE_LA_FACTURE] } : {};
  const chiffres = [
    ...(lu.arme ? [...ajoute("attack.weapon", auTranchant.attaque, true), ...ajoute("damage.weapon", auTranchant.degats, true)].map((m) => ({ ...m, ...demande })) : []),
    ...(lu.armure ? ajoute("ac", EFFETS[item.made.craft].ca, false) : []),
  ];
  const famille = famillesDeBase(base).find((f) => matiere.modifiers?.[f]);
  const declares = [...(famille ? matiere.modifiers![famille]! : []), ...traits.flatMap((t) => t.modifiers ?? [])];
  // V4-407 : le sort qu'un objet enferme ne se lance pas (et ne se voit pas) tant qu'on ne l'a pas reconnu ; le reste joue.
  const muets = (cle: string) => tables.proprietes.get(cle)?.bind === "charges";
  const sue = item.identified === false && item.made.props ? { ...item.made, props: item.made.props.filter((p) => p.known || !muets(p.key)) } : item.made;
  const fonds = effetsDuFonds(sue, tables);
  const sorts: FeatureSpell[] = fonds.flatMap((e) =>
    e.spells.map((s) => ({ key: s.key, atLevel: 0, alwaysPrepared: true, mentalAbility: true as const, freeCast: { uses: s.uses, refresh: "long_rest" as const }, ...(e.enclos ? { enclos: e.enclos } : {}) })),
  );
  const declencheurs = fonds.flatMap((e) => e.triggers.map((t) => ({ ...t, id: `${lu.source}:${t.id}` })));
  return {
    matiere,
    facture: item.made.craft,
    traits,
    // La matière et les traits n'écrivent que des nombres (test) : aucune formule à résoudre ici.
    modifiers: [...resolveDeclaredModifiers(fonds.flatMap((e) => e.modifiers), lu.source, lu.label, 6), ...chiffres, ...declares.map((m) => pose({ target: m.target, op: m.op, ...(typeof m.value === "number" ? { value: m.value } : {}), ...(m.when ? { when: m.when } : {}) }))],
    capacite: capaciteDe(item.made, base, tables),
    chatons: traits.reduce((n, t) => n + (t.sockets ?? 0), 0),
    equipement: {
      ...(liensDe(item.made, tables) > 0 ? { requiresAttunement: true } : {}),
      ...(sorts.length > 0 ? { spells: sorts } : {}),
      ...(declencheurs.length > 0 ? { triggers: declencheurs } : {}),
      ...(lu.armure && EFFETS[item.made.craft].force > 0 ? { allegement: EFFETS[item.made.craft].force } : {}),
    },
  };
}

/** L'arme brisée quitte le sac (un exemplaire d'une pile), et son contenant avec elle. */
export function briserUnExemplaire(inv: InventoryBlockData, ligne: string): InventoryBlockData {
  const l = inv.items.find((i) => i.id === ligne);
  if (!l) return inv;
  if (l.qty > 1) return { ...inv, items: inv.items.map((i) => (i.id === ligne ? { ...i, qty: i.qty - 1 } : i)) };
  return { ...inv, items: inv.items.filter((i) => i.id !== ligne), containers: inv.containers.map((c) => ({ ...c, contains: c.contains.filter((id) => id !== ligne) })) };
}
