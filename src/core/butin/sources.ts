import { RANGS, type Rang } from "../rules/rangs";
import { NPC_SHEET_BY_ARCHETYPE, type NpcSheetKey } from "../rules/npcSheet";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { Tresor } from "../worldgen/history/donjons/tresors";
import { deriveSeed } from "../worldgen/seed";
import { BASES, estDeCombat } from "./bases";
import type { Rarete } from "../rules/fabricationSrd";
import { provenanceDeLaVille, type Provenance } from "./provenance";
import { tirerUneGemme } from "./gemmes";
import { valeurDeGemme } from "./objetAssemble";
import { rareteDe } from "./rarete";
import type { Gemme } from "./recette";
import { matiereConvient, TABLES_DU_BUTIN } from "./tables";
import { estEnchante, tirerSousLaValeur, tirerUnObjet, type ObjetTire } from "./tirage";

/**
 * V4-404 (specs/butin-procedural.md §8) — d'où vient un objet dans une partie : sur une personne, dans une salle, en
 * récompense. Une bête ne porte rien : ses restes viennent de V4-100. Fonctions PURES ; aucune ne connaît le niveau du
 * personnage.
 */

/** Le niveau d'une personne d'après sa fiche de départ : une fois et demie son facteur de puissance (SRD), comme à la guilde. */
const NIVEAU_DE_LA_FICHE: Readonly<Partial<Record<NpcSheetKey, number>>> = { tough: 1, scout: 1, spy: 2, berserker: 3, "bandit-captain": 3, priest: 3, "cult-fanatic": 3, druid: 3, knight: 5, veteran: 5, gladiator: 8, mage: 9, assassin: 12, archmage: 18 };
export const niveauDeLArchetype = (archetype: string | undefined): number => NIVEAU_DE_LA_FICHE[NPC_SHEET_BY_ARCHETYPE[archetype ?? ""] ?? "commoner"] ?? 1;

/** Ce que chacun peut mettre dans une arme ; absent : la bourse de tout le monde. */
const FORTUNES: Readonly<Record<string, number>> = { noble: 3, marchand_etabli: 1, figure_general: 2, figure_chef: 1, figure_fondateur: 3, figure_heros: 2, journalier: -1, pelerin: -1, refugie: -2, enfant: -2 };
export const fortuneDeLArchetype = (archetype: string | undefined): number => FORTUNES[archetype ?? ""] ?? 0;

const cleDe = (i: InventoryItem): string | null => ("ref" in i && i.ref.kind === "rule" ? i.ref.key : null);

/** Une ligne de sac faite d'un objet tiré : ce qu'il a de magique n'y est dit que s'il est connu. */
export const ligneDe = (ligne: InventoryItem, o: Pick<ObjetTire, "made">, connu = false): InventoryItem => ({ ...ligne, made: o.made, ...(estEnchante(o.made) && !connu ? { identified: false } : {}) });

/** L'arme, l'armure et le bouclier de quelqu'un, assemblés à sa mesure ; le reste de son sac ne bouge pas. */
export function assemblerLeSac(sac: InventoryBlockData, p: { provenance: Provenance; archetype?: string; graine: number; origine?: string }): InventoryBlockData {
  return {
    ...sac,
    items: sac.items.map((ligne) => {
      const cle = cleDe(ligne);
      const base = cle ? BASES.get(cle) : undefined;
      if (!base || !estDeCombat(base) || ligne.made || ligne.magic) return ligne;
      const o = tirerUnObjet(
        { bases: [base.key], provenance: p.provenance, niveau: niveauDeLArchetype(p.archetype), fortune: fortuneDeLArchetype(p.archetype), ...(p.origine ? { origine: p.origine } : {}) },
        deriveSeed(p.graine, "assemble", ligne.id),
      );
      return o ? ligneDe(ligne, o) : ligne;
    }),
  };
}

/** Ce sac a-t-il de quoi être assemblé ? */
export const sacAAssembler = (sac: InventoryBlockData): boolean => sac.items.some((i) => { const b = BASES.get(cleDe(i) ?? ""); return b !== undefined && estDeCombat(b); });

const DE_COMBAT = [...BASES.values()].filter(estDeCombat).map((b) => b.key);
const PRECIEUSES = ["amulet", "robe", "clothes-fine", "orb", "rod", "staff", "wand"];
const EN_BEAU_METAL = DE_COMBAT.filter((k) => matiereConvient(TABLES_DU_BUTIN.matieres.get("star_iron")!, k));

/**
 * Un atelier où tout se fait : l'outil du MJ ne part d'aucune ville. Par rareté : le niveau de qui l'a fait, et la magie à y
 * mettre. Un objet légendaire demande la plus belle matière du monde et la main d'un maître.
 */
const POUR_LA_RARETE: Readonly<Record<Rarete, { niveau: number; points: readonly [number, number] }>> = {
  common: { niveau: 5, points: [1, 2] },
  uncommon: { niveau: 9, points: [3, 5] },
  rare: { niveau: 14, points: [6, 9] },
  very_rare: { niveau: 20, points: [10, 14] },
  legendary: { niveau: 20, points: [15, 17] },
};
const BELLES_MATIERES: ReadonlyMap<string, number> = new Map([["mithral", 2], ["adamantine", 1], ["star_iron", 3]]);
const ESSAIS_PAR_RARETE = 60;

/** Un objet de cette rareté, tout reconnu, pour qui mène la partie ; `null` : aucun essai n'y est tombé. */
export function tirerDeRarete(rarete: Rarete, graine: number): ObjetTire | null {
  const { niveau, points } = POUR_LA_RARETE[rarete];
  const ordinaire = provenanceDeLaVille(null);
  const provenance: Provenance = { ...ordinaire, matieres: rarete === "legendary" ? BELLES_MATIERES : ordinaire.matieres, niveau, maitres: 50, enchantes: 1000, niveauEnchanteur: niveau };
  const bases = rarete === "legendary" ? EN_BEAU_METAL : [...DE_COMBAT, ...PRECIEUSES];
  for (let i = 0; i < ESSAIS_PAR_RARETE; i++) {
    const o = tirerUnObjet({ bases, provenance, connu: true, points: points[0] + (i % (points[1] - points[0] + 1)) }, deriveSeed(graine, "de-rarete", rarete, i));
    if (o && rareteDe(o.made) === rarete) return o;
  }
  return null;
}

/** Ce que chaque sorte de trésor garde : la solde d'une garnison a des armes, un tombeau des bijoux. */
const BASES_DU_TRESOR: Readonly<Record<Tresor["source"], readonly string[]>> = {
  garrison_pay: DE_COMBAT,
  gang_cache: DE_COMBAT,
  lost_company: DE_COMBAT,
  power_hoard: [...DE_COMBAT, ...PRECIEUSES],
  tomb_goods: [...DE_COMBAT, ...PRECIEUSES],
  temple_treasure: [...PRECIEUSES, "reliquary", "emblem"],
  buried_in_flight: [...PRECIEUSES, "dagger", "shortsword"],
  unpaid_wages: ["war-pick", "light-hammer", "handaxe"],
};
const OBJETS_PAR_TRESOR = 4;
/** V4-430 : une fortune légère se garde là où l'on a mis de la valeur à l'abri. Combien de pierres au plus. */
const GEMMES_DU_TRESOR: Readonly<Partial<Record<Tresor["source"], number>>> = { power_hoard: 3, tomb_goods: 2, temple_treasure: 2, buried_in_flight: 3, gang_cache: 1 };
/** Combien de pierres sur mille ont été enchantées, en plus de ce que faisait la ville. */
const MAGIE_DES_PIERRES = 60;

const enPieces = (cp: number) => ({ gp: Math.floor(cp / 100), sp: Math.floor((cp % 100) / 10), cp: cp % 10 });

/**
 * V4-357, au réglage `assembled` : la moitié au plus d'un trésor en objets assemblés, le reste en pièces ; le compte est
 * exact. `provenance` : la ville de ceux qui l'ont laissé (la victime, quand un monstre amasse), à leur époque. Plus on
 * descend, plus ce qu'on y a mis à l'abri était précieux.
 */
export function assemblerLeTresor(t: Pick<Tresor, "id" | "source" | "valeurCp" | "rang">, p: { provenance: Provenance; graine: number; origine?: string }): { objets: ObjetTire[]; gemmes: Gemme[]; pieces: { gp: number; sp: number; cp: number } } {
  const objets: ObjetTire[] = [];
  let enObjets = Math.floor(t.valeurCp / 2);
  // Les pierres d'abord, sur la moitié de cette part : le reste va aux objets.
  const gemmes: Gemme[] = [];
  let enPierres = Math.floor(enObjets / 2);
  for (let i = 0; i < (GEMMES_DU_TRESOR[t.source] ?? 0); i++) {
    const g = tirerUneGemme({ niveau: Math.max(p.provenance.niveau, t.rang * 2), magie: Math.min(300, MAGIE_DES_PIERRES + p.provenance.enchantes), plafondCp: enPierres }, deriveSeed(p.graine, "gemme-du-tresor", t.id, i));
    if (!g) break;
    gemmes.push(g);
    enPierres -= valeurDeGemme(g);
    enObjets -= valeurDeGemme(g);
  }
  for (let i = 0; i < OBJETS_PAR_TRESOR; i++) {
    const o = tirerSousLaValeur({ bases: BASES_DU_TRESOR[t.source], provenance: p.provenance, niveau: t.rang * 2, ...(p.origine ? { origine: p.origine } : {}) }, enObjets, deriveSeed(p.graine, "tresor-assemble", t.id, i));
    if (!o) break;
    objets.push(o);
    enObjets -= o.valeurCp;
  }
  return { objets, gemmes, pieces: enPieces(t.valeurCp - objets.reduce((s, o) => s + o.valeurCp, 0) - gemmes.reduce((s, g) => s + valeurDeGemme(g), 0)) };
}

/** La part de la prime que la guilde peut donner en objet. */
const PART_EN_OBJET = 1 / 2;

/**
 * La récompense d'une affiche : un objet pris sur la prime, jamais en plus (le plafond de V4-351 tient), et le reste en
 * pièces. Le rang de la quête monte la somme et le niveau de l'artisan. Qui la donne sait ce que c'est. `null` : une
 * prime trop maigre, elle reste en pièces.
 */
export function recompenseEnObjet(p: { rang: Rang; primePo: number; provenance: Provenance; graine: number; origine?: string }): { objet: ObjetTire; restePo: number } | null {
  const objet = tirerSousLaValeur(
    { bases: DE_COMBAT, provenance: p.provenance, niveau: RANGS[p.rang]!.niveau + 2, connu: true, ...(p.origine ? { origine: p.origine } : {}) },
    Math.floor(p.primePo * 100 * PART_EN_OBJET),
    deriveSeed(p.graine, "recompense"),
  );
  return objet ? { objet, restePo: p.primePo - Math.ceil(objet.valeurCp / 100) } : null;
}
