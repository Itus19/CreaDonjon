import { z } from "zod";
import donnees from "../../../data/srd/fabrication-2024.json";
import { SKILL_ABILITIES, type Skill } from "./abilities";

/**
 * V4-89 — Les chiffres de la fabrication (SRD 5.2.1, « Équipement » et
 * « Objets magiques »), lus dans `data/srd/fabrication-2024.json` et jamais
 * écrits ici. Le fichier est validé au chargement : un chiffre mal saisi casse
 * les tests, pas une partie. Module PUR : un import de données.
 */

export const RARETES = ["common", "uncommon", "rare", "very_rare", "legendary"] as const;
export type Rarete = (typeof RARETES)[number];

export const CATEGORIES_MAGIQUES = ["armor", "potion", "ring", "rod", "scroll", "staff", "wand", "weapon", "wondrous"] as const;
export type CategorieMagique = (typeof CATEGORIES_MAGIQUES)[number];

export const CATEGORIES_HORS_LISTE = ["weapon_melee", "weapon_ranged", "armor_light", "armor_medium", "armor_heavy", "armor_shield", "instrument", "jeu", "outil", "autre"] as const;
export type CategorieHorsListe = (typeof CATEGORIES_HORS_LISTE)[number];

const zSkill = z.enum(Object.keys(SKILL_ABILITIES) as [Skill, ...Skill[]]);
const zCle = z.string().min(1);
const zJours = z.number().int().positive();

const zDonnees = z.object({
  heuresParJour: z.number().int().positive().max(24),
  aidesParDefaut: z.number().int().min(0),
  nonMagique: z.object({ diviseurDesMatieres: z.number().int().positive(), poParJour: z.number().int().positive() }),
  potionDeGuerison: z.object({ cle: zCle, outils: z.array(zCle).min(1), matieresPo: z.number().int().nonnegative(), jours: zJours }),
  parchemin: z.object({
    cle: zCle,
    competence: zSkill,
    outil: zCle,
    table: z.array(z.object({ niveau: z.number().int().min(0).max(9), jours: zJours, po: z.number().int().nonnegative() })).length(10),
  }),
  objetMagique: z.object({
    competence: zSkill,
    diviseurConsommable: z.number().int().positive(),
    table: z.array(z.object({ rarete: z.enum(RARETES), jours: zJours, po: z.number().int().nonnegative(), valeurPo: z.number().int().positive() })).length(RARETES.length),
    outils: z.record(z.enum(CATEGORIES_MAGIQUES), z.object({ outils: z.array(zCle).min(1), selonLaBase: z.boolean().optional(), ouCeluiDeLaBase: z.boolean().optional() })),
  }),
  disponibiliteDesMatieres: z.object({ villePourcent: z.number().int().min(0).max(100), autrePourcent: z.number().int().min(0).max(100), joursAvantNouvelEssai: zJours }),
  outilHorsListe: z.object({
    parCle: z.record(zCle, zCle),
    parCategorie: z.record(z.enum(CATEGORIES_HORS_LISTE), zCle),
    nonFabricables: z.array(zCle),
  }),
});

/** Les tables, prêtes à lire : les prix en pièces de cuivre. */
export interface TablesDeFabrication {
  minutesParJour: number;
  aidesParDefaut: number;
  diviseurDesMatieres: number;
  /** Le prix en cuivre qui fait un jour de travail (10 po). */
  cpParJour: number;
  potion: { cle: string; outils: string[]; matieresCp: number; jours: number };
  parchemin: { cle: string; competence: Skill; outil: string; parNiveau: { jours: number; cp: number }[] };
  magique: {
    competence: Skill;
    diviseurConsommable: number;
    /** `valeurCp` : ce que vaut l'objet fini (V4-102). */
    parRarete: Record<Rarete, { jours: number; cp: number; valeurCp: number }>;
    outils: Record<CategorieMagique, { outils: string[]; selonLaBase: boolean; ouCeluiDeLaBase: boolean }>;
  };
  disponibilite: { villePourcent: number; autrePourcent: number; joursAvantNouvelEssai: number };
  horsListe: { parCle: Record<string, string>; parCategorie: Record<CategorieHorsListe, string>; nonFabricables: ReadonlySet<string> };
}

const CP_PAR_PO = 100;

export function lireTablesDeFabrication(brut: unknown): TablesDeFabrication {
  const d = zDonnees.parse(brut);
  const parNiveau = [...d.parchemin.table].sort((a, b) => a.niveau - b.niveau);
  parNiveau.forEach((l, i) => {
    if (l.niveau !== i) throw new Error(`Coût des parchemins : niveau ${i} absent`);
  });
  const parRarete = Object.fromEntries(d.objetMagique.table.map((l) => [l.rarete, { jours: l.jours, cp: l.po * CP_PAR_PO, valeurCp: l.valeurPo * CP_PAR_PO }])) as TablesDeFabrication["magique"]["parRarete"];
  for (const r of RARETES) if (!parRarete[r]) throw new Error(`Fabrication d'objet magique : rareté sans ligne : ${r}`);
  const outils = {} as TablesDeFabrication["magique"]["outils"];
  for (const c of CATEGORIES_MAGIQUES) {
    const l = d.objetMagique.outils[c];
    if (!l) throw new Error(`Outils pour objets magiques : catégorie sans outil : ${c}`);
    outils[c] = { outils: l.outils, selonLaBase: l.selonLaBase === true, ouCeluiDeLaBase: l.ouCeluiDeLaBase === true };
  }
  for (const c of CATEGORIES_HORS_LISTE) if (!d.outilHorsListe.parCategorie[c]) throw new Error(`Outil hors liste : catégorie sans outil : ${c}`);
  return {
    minutesParJour: d.heuresParJour * 60,
    aidesParDefaut: d.aidesParDefaut,
    diviseurDesMatieres: d.nonMagique.diviseurDesMatieres,
    cpParJour: d.nonMagique.poParJour * CP_PAR_PO,
    potion: { cle: d.potionDeGuerison.cle, outils: d.potionDeGuerison.outils, matieresCp: d.potionDeGuerison.matieresPo * CP_PAR_PO, jours: d.potionDeGuerison.jours },
    parchemin: { cle: d.parchemin.cle, competence: d.parchemin.competence, outil: d.parchemin.outil, parNiveau: parNiveau.map((l) => ({ jours: l.jours, cp: l.po * CP_PAR_PO })) },
    magique: { competence: d.objetMagique.competence, diviseurConsommable: d.objetMagique.diviseurConsommable, parRarete, outils },
    disponibilite: d.disponibiliteDesMatieres,
    horsListe: { parCle: d.outilHorsListe.parCle, parCategorie: d.outilHorsListe.parCategorie as Record<CategorieHorsListe, string>, nonFabricables: new Set(d.outilHorsListe.nonFabricables) },
  };
}

export const FABRICATION_SRD: TablesDeFabrication = lireTablesDeFabrication(donnees);
