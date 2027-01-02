import { SeededRng } from "../dice/rng";
import type { EtalEntame } from "../economie/memoire";
import { moisDuJour } from "../economie/connaisseurs";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "../worldgen/seed";
import { languePublique, parlersDIci } from "../worldgen/parlers";
import type { CatalogueDeCompetences, CompetenceDuJeu } from "./competences";
import { niveauDeLaVille, NIVEAU_D_UN_TRAITE } from "./entrainement";
import type { LangueEcrite } from "./etudesEtat";
import type { Manuel } from "./manuel";

/**
 * V5-29 (`specs/regles-sans-classes.md` §3.1) — les livres qui enseignent une
 * compétence : ceux du marché, retirés à la même graine chaque mois comme les
 * pièces d'un étal, et celui qu'un trésor garde. Un livre n'en sait jamais plus
 * que sa compétence ne se laisse écrire (`book_max`), ni que la ville qui le
 * vend. Module PUR.
 */

/** Ce que coûte un livre du SRD, par niveau qu'il enseigne *(chiffre maison)*. */
const PRIX_PAR_NIVEAU_CP = 2_500;
/** Après les pièces et les gemmes d'un étal (`gemmes.ts`) : le même registre retient ce qui est parti. */
const PREMIER_RANG = 80;
const LIVRES: readonly (readonly [number, number])[] = [[20_000, 3], [4_000, 2], [800, 1], [0, 0]];
/** Un trésor sur huit garde un livre *(chiffre maison)*. */
const UN_TRESOR_SUR = 8;
const NIVEAU_DU_TRESOR = 9;

export interface LivreAVendre {
  rang: number;
  manual: Manuel;
  nom: string;
  priceCp: number;
}

/** La magie ne se vend pas au marché : elle s'apprend d'une personne, d'un grimoire ou d'une école (V5-39). */
const ecrites = (catalogue: CatalogueDeCompetences): CompetenceDuJeu[] => catalogue.filter((c) => !c.magic && !c.core && c.book_max !== 0);
const auPlus = (c: CompetenceDuJeu, niveau: number): number => Math.min(niveau, c.book_max ?? niveau);
const tirer = <T,>(rng: SeededRng, xs: readonly T[]): T => xs[rng.nextInt(xs.length)]!;

/** Les livres du mois au marché d'une ville : rien dans un hameau, ni là où l'on ne sait pas quelle langue s'écrit. */
export function livresDuMois(p: { catalogue: CatalogueDeCompetences; ville: SettlementBlockData; lieu: string; jour: number; entames?: readonly EtalEntame[] }): LivreAVendre[] {
  const page = p.ville.history_present?.languages;
  const choix = ecrites(p.catalogue);
  const sommet = niveauDeLaVille(p.ville.population);
  if (!page || choix.length === 0 || sommet < 1) return [];
  const mois = moisDuJour(p.jour);
  const pris = new Set(p.entames?.find((e) => e.lieu === p.lieu && e.mois === mois)?.pris ?? []);
  const publique = languePublique(page);
  const autres = parlersDIci(page);
  const vus = new Set<string>();
  return Array.from({ length: LIVRES.find(([seuil]) => p.ville.population >= seuil)![1] }, (_, i) => i).flatMap((i): LivreAVendre[] => {
    const rng = new SeededRng(deriveSeed(p.ville.seed >>> 0, "livres-du-marche", p.lieu, mois, i));
    const c = tirer(rng, choix);
    const level = Math.max(1, auPlus(c, 1 + rng.nextInt(sommet)));
    // Deux livres sur trois sont dans la langue qu'on écrit ici.
    const l = rng.nextInt(3) > 0 ? publique : tirer(rng, autres);
    const rang = PREMIER_RANG + i;
    if (vus.has(c.key)) return [];
    vus.add(c.key);
    return pris.has(rang) ? [] : [{ rang, nom: c.name, manual: { skill: c.key, level, language: { key: l.key, name: l.name } }, priceCp: PRIX_PAR_NIVEAU_CP * level }];
  });
}

/** Le livre que garde ce trésor, dans la langue du lieu ; `null` : il n'en garde pas. */
export function livreDuTresor(catalogue: CatalogueDeCompetences, langue: LangueEcrite | null, graine: number): { nom: string; manual: Manuel } | null {
  const choix = ecrites(catalogue);
  const rng = new SeededRng(graine);
  if (!langue || choix.length === 0 || rng.nextInt(UN_TRESOR_SUR) !== 0) return null;
  const c = tirer(rng, choix);
  return { nom: c.name, manual: { skill: c.key, level: Math.max(1, auPlus(c, 2 + rng.nextInt(NIVEAU_DU_TRESOR - 1))), language: langue } };
}

export const estUnTraite = (m: Pick<Manuel, "level">): boolean => m.level >= NIVEAU_D_UN_TRAITE;
