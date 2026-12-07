import { ABILITIES, type Ability } from "./abilities";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { givenName, houseName } from "../worldgen/history/lineages";
import { isStandardCoin, type CoinType } from "./currency";
import type { BackgroundEquipmentOption, ClassEquipmentBlockData } from "../schemas/rule-blocks/blocks";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { CharacterBlockData } from "../schemas/blocks/character";

/**
 * V3.2-206 — Les personnages tirés au sort de l'écran « Choisis ton
 * personnage » : un personnage de niveau 1 par classe du ruleset, prêt à
 * jouer. Fonctions pures. Tout part d'une graine (celle de la partie), de la
 * classe et d'un compteur (« Retirer au sort » l'augmente) : la même partie
 * revoit les mêmes personnages, et le serveur refait le tirage à la
 * validation plutôt que de croire ce que le navigateur lui renvoie.
 *
 * Les chiffres viennent des règles (règle 8) : tableau standard réparti dans
 * l'ordre que la classe suggère, bonus d'historique +2/+1 de 2024, équipement
 * de départ de la classe et de l'historique. Rien n'est stocké de dérivé
 * (règle 16) : PV et CA se recalculent sur la fiche.
 */

/** Le tableau standard (SRD 5.2), du plus haut au plus bas. */
export const TABLEAU_STANDARD = [15, 14, 13, 12, 10, 8] as const;

/** L'ordre de repli quand la classe ne suggère pas ses six caractéristiques : Constitution et Dextérité d'abord, utiles à toute classe. */
const ORDRE_DE_REPLI: readonly Ability[] = ["con", "dex", "wis", "str", "cha", "int"];

export interface ClasseTirable {
  key: string;
  label: string;
  /** `class_basics.suggested_abilities` : l'ordre du tableau standard de la classe (SRD 2024), parfois incomplet. */
  suggested: readonly Ability[];
  equipement: ClassEquipmentBlockData | null;
}

export interface EspeceTirable {
  key: string;
  label: string;
}

export interface HistoriqueTirable {
  key: string;
  label: string;
  /** Les trois caractéristiques de l'historique (bonus +2/+1). */
  abilities: readonly Ability[];
  equipement: readonly BackgroundEquipmentOption[];
}

export interface CatalogueTirage {
  classes: readonly ClasseTirable[];
  especes: readonly EspeceTirable[];
  historiques: readonly HistoriqueTirable[];
}

export type GenreTire = "feminine" | "masculine" | "neutral";

export interface PersonnageTire {
  classKey: string;
  compteur: number;
  speciesKey: string | null;
  backgroundKey: string | null;
  givenName: string;
  familyName: string;
  gender: GenreTire;
  /** Le tableau standard, réparti (avant le bonus d'historique). */
  base: Record<Ability, number>;
  /** Le bonus d'historique : +2 sur une caractéristique, +1 sur une autre. Vide sans historique. */
  bonus: Partial<Record<Ability, number>>;
  /** Une ou deux phrases, qui deviennent la description de la fiche (lue par la narration). */
  description: string;
}

/** La graine du tirage d'une classe : la même pour la même partie, la même classe, le même compteur. */
export function graineDuTirage(graine: number, classKey: string, compteur: number): number {
  return deriveSeed(graine >>> 0, "personnage-tire", classKey, compteur);
}

/** Les six caractéristiques dans l'ordre où la classe veut le tableau standard : ses suggestions, puis le repli. */
export function ordreDesCaracteristiques(suggested: readonly Ability[]): Ability[] {
  const ordre: Ability[] = [];
  for (const a of [...suggested, ...ORDRE_DE_REPLI]) {
    if (ABILITIES.includes(a) && !ordre.includes(a)) ordre.push(a);
  }
  return ordre;
}

/** Le tableau standard posé dans cet ordre : 15 sur la première, 8 sur la dernière. */
export function repartirTableauStandard(ordre: readonly Ability[]): Record<Ability, number> {
  const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } as Record<Ability, number>;
  ordre.slice(0, TABLEAU_STANDARD.length).forEach((a, i) => {
    base[a] = TABLEAU_STANDARD[i]!;
  });
  return base;
}

/**
 * Le bonus d'historique qui sert le mieux la classe : +2 sur celle des trois
 * caractéristiques de l'historique que la classe place le plus haut, +1 sur
 * la suivante. Vide si l'historique n'en porte pas trois (historique 2014).
 */
export function bonusDHistorique(abilities: readonly Ability[], ordre: readonly Ability[]): Partial<Record<Ability, number>> {
  if (abilities.length < 2) return {};
  const triees = [...abilities].sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));
  return { [triees[0]!]: 2, [triees[1]!]: 1 };
}

const pick = <T>(rng: SeededRng, items: readonly T[]): T => items[rng.nextInt(items.length)]!;

/** Ce que l'historique fait de la personne (clés du SRD 2024 ; un historique maison prend la phrase générique). */
const PASSES: Record<string, readonly string[]> = {
  acolyte: [
    "{p} a grandi entre les murs d'un temple, à tenir les registres et à veiller les malades.",
    "{p} a servi un sanctuaire de campagne jusqu'au jour où l'on y a fermé les portes.",
    "{p} a porté l'encens et les prières d'un ordre qui n'existe presque plus.",
  ],
  criminal: [
    "{p} a appris les rues avant les lettres, et les serrures avant les gens.",
    "{p} a travaillé pour une bande de receleurs, puis a filé avec une part de trop.",
    "{p} a passé deux hivers en geôle pour un vol qui n'était pas le sien.",
  ],
  sage: [
    "{p} a recopié des manuscrits dans une bibliothèque où personne ne lisait plus.",
    "{p} a quitté une académie avec un carnet plein de questions et aucune réponse.",
    "{p} a servi de précepteur dans une maison noble, et en sait trop sur elle.",
  ],
  soldier: [
    "{p} a servi dans une compagnie de piquiers, revenue de la guerre à moitié moins nombreuse.",
    "{p} a tenu la garde d'une route de frontière pendant des années sans gloire.",
    "{p} a quitté l'armée sans solde, avec une cicatrice et une rancune.",
  ],
};
const PASSE_GENERIQUE: readonly string[] = [
  "{p} a quitté son pays natal sans regarder en arrière.",
  "{p} a vécu de petits métiers avant de prendre la route.",
];

/** Ce qui pousse la personne vers l'aventure (clés de classe du SRD 2024). */
const ELANS: Record<string, readonly string[]> = {
  barbarian: ["Une colère ancienne lui sert de boussole.", "Les villes l'étouffent ; le danger lui rend le souffle."],
  bard: ["Une chanson manque à son répertoire : la sienne.", "Chaque taverne lui doit une histoire, ou l'inverse."],
  cleric: ["Sa foi l'envoie là où personne ne veut aller.", "Un signe reçu en rêve lui a désigné la route."],
  druid: ["Quelque chose ronge la terre, et cela doit cesser.", "Les bêtes lui parlent d'un mal qui approche."],
  fighter: ["Une dette de sang reste à régler.", "Ses armes sont tout ce qui lui reste, et cela suffit."],
  monk: ["La discipline de l'ordre ne répond plus à ses questions.", "Son maître lui a confié une dernière tâche."],
  paladin: ["Un serment l'oblige, même quand personne ne regarde.", "Les faibles n'ont personne d'autre ; alors ce sera cette lame."],
  ranger: ["Une piste ancienne l'appelle loin des routes.", "Les frontières sauvages sont les seules qu'on lui connaisse."],
  rogue: ["Un dernier coup, dit-on toujours.", "Quelqu'un a payé pour son silence ; il est temps d'en reparler."],
  sorcerer: ["Le pouvoir dans ses veines ne demande pas la permission.", "Une magie qu'on ne lui a jamais apprise cherche à sortir."],
  warlock: ["Le pacte a un prix, et l'échéance approche.", "Une voix lui murmure des noms, la nuit, et elle n'a jamais menti."],
  wizard: ["Un grimoire inachevé réclame ses pages manquantes.", "Le savoir ne s'apprend pas derrière des murs."],
};
const ELAN_GENERIQUE: readonly string[] = ["La route lui promet ce que le foyer n'a jamais donné."];

/** Tire le personnage d'une classe. Une classe absente du catalogue rend `null`. */
export function tirerPersonnage(catalogue: CatalogueTirage, graine: number, classKey: string, compteur: number): PersonnageTire | null {
  const classe = catalogue.classes.find((c) => c.key === classKey);
  if (!classe) return null;
  const rng = new SeededRng(graineDuTirage(graine, classKey, compteur));

  const espece = catalogue.especes.length > 0 ? pick(rng, catalogue.especes) : null;
  const ordre = ordreDesCaracteristiques(classe.suggested);
  // Un historique qui sert la classe d'abord : celui dont les trois caractéristiques comptent la principale, s'il en existe.
  const principale = ordre[0]!;
  const servants = catalogue.historiques.filter((h) => h.abilities.includes(principale));
  const historiques = servants.length > 0 ? servants : catalogue.historiques;
  const historique = historiques.length > 0 ? pick(rng, historiques) : null;
  const gender = pick(rng, ["feminine", "masculine", "neutral"] as const);
  const prenom = givenName(rng);
  const nom = houseName(rng);

  const passe = pick(rng, (historique && PASSES[historique.key]) || PASSE_GENERIQUE).replace("{p}", prenom);
  const elan = pick(rng, ELANS[classe.key] ?? ELAN_GENERIQUE);

  return {
    classKey,
    compteur,
    speciesKey: espece?.key ?? null,
    backgroundKey: historique?.key ?? null,
    givenName: prenom,
    familyName: nom,
    gender,
    base: repartirTableauStandard(ordre),
    bonus: historique ? bonusDHistorique(historique.abilities, ordre) : {},
    description: `${passe} ${elan}`,
  };
}

/** Les caractéristiques finales affichées sur la carte : base + bonus d'historique. */
export function caracteristiquesFinales(p: PersonnageTire): Record<Ability, number> {
  const final = { ...p.base };
  for (const [a, n] of Object.entries(p.bonus) as [Ability, number][]) final[a] += n;
  return final;
}

/** Le bloc `character` du personnage tiré : mêmes clés que l'assistant (`background.ability_bonus`, tableau standard, PV fixes). */
export function blocPersonnage(p: PersonnageTire): CharacterBlockData {
  const choices: Record<string, unknown> = {};
  if (Object.keys(p.bonus).length > 0) choices["background.ability_bonus"] = { kind: "background_ability_bonus", increases: p.bonus };
  return {
    __v: 1,
    species: p.speciesKey ? { kind: "rule", key: p.speciesKey } : null,
    background: p.backgroundKey ? { kind: "rule", key: p.backgroundKey } : null,
    classes: [{ class: { kind: "rule", key: p.classKey }, level: 1, subclass: null, hp_rolls: [] }],
    abilities: { method: "standard_array", base: p.base },
    choices,
    hp_method: "fixed",
    portrait_asset_id: null,
    gender: p.gender,
    pronouns: { sets: [] },
    given_name: p.givenName,
    family_name: p.familyName,
  };
}

/**
 * L'équipement de départ : les objets fixes de la classe, la première option
 * de chacun de ses choix (le paquetage, plutôt que l'or) et la première option
 * de l'historique. Un objet « au choix » (Symbole sacré : Amulette, Emblème…)
 * prend un membre tiré de sa catégorie. Les notes reprennent les marques de
 * l'assistant, pour qu'une retouche s'y retrouve.
 */
export function inventaireDeDepart(p: PersonnageTire, catalogue: CatalogueTirage, graine: number): InventoryBlockData {
  const rng = new SeededRng(graineDuTirage(graine, `${p.classKey}:equipement`, p.compteur));
  const classe = catalogue.classes.find((c) => c.key === p.classKey);
  const historique = catalogue.historiques.find((h) => h.key === p.backgroundKey);
  const items: InventoryItem[] = [];
  const currency: Record<CoinType, number> = { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 };

  const ajouter = (option: BackgroundEquipmentOption, id: (i: number) => string, notes: string) => {
    option.items.forEach((it, i) => {
      const membre = !it.ref && it.category_options?.length ? pick(rng, it.category_options) : undefined;
      const ref = it.ref?.kind === "rule" ? it.ref.key : membre?.kind === "rule" ? membre.key : undefined;
      items.push({ id: id(i), qty: it.quantity, notes, ...(ref ? { ref: { kind: "rule" as const, key: ref } } : { label: it.label }) });
    });
    if (option.gold && isStandardCoin(option.gold.unit)) currency[option.gold.unit] += option.gold.value;
  };

  if (classe?.equipement) {
    const fixedTag = `class-equipment:fixed:${classe.key}`;
    classe.equipement.fixed.forEach((it, i) => {
      items.push({
        id: `class-fixed-${classe.key}-${i}`,
        qty: it.quantity,
        notes: fixedTag,
        ...(it.ref?.kind === "rule" ? { ref: { kind: "rule" as const, key: it.ref.key } } : { label: it.label }),
      });
    });
    classe.equipement.choices.forEach((choix, index) => {
      const option = choix.options[0];
      if (option) ajouter(option, (i) => `class-choice-${classe.key}-${index}-${i}`, `class-equipment:choice:${index}`);
    });
  }
  const optionHistorique = historique?.equipement[0];
  if (historique && optionHistorique) {
    ajouter(optionHistorique, (i) => `bg-${historique.key}-${optionHistorique.label}-${i}`, `background:${historique.key}:${optionHistorique.label}`);
  }
  return { __v: 1, items, containers: [], currency };
}

/** Les trois places où l'on porte un objet : l'armure, la main principale, le bouclier. */
export type EmplacementDepart = "armor" | "main" | "shield";

/**
 * Porte l'équipement de départ : la première armure, la première arme et le
 * premier bouclier de l'inventaire. La CA et l'attaque se calculent ensuite
 * sur la fiche (règle 16) ; `emplacement` dit, d'après la fiche de l'objet,
 * où il se porte (`null` : il reste au sac).
 */
export function equiperDepart(inventaire: InventoryBlockData, emplacement: (key: string) => EmplacementDepart | null): InventoryBlockData {
  const pris = new Set<EmplacementDepart>();
  const items = inventaire.items.map((item) => {
    const key = "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
    const ou = key ? emplacement(key) : null;
    if (!ou || pris.has(ou)) return item;
    pris.add(ou);
    return { ...item, equipped: true };
  });
  return { ...inventaire, items };
}
