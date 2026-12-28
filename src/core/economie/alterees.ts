import { SeededRng } from "../dice/rng";
import { alteration } from "../nature/tableDesAlterations";
import { sourcesFortes, type MondeMarque } from "../nature/sourcesMagiques";
import type { Teinte } from "../nature/teintes";
import { deriveSeed } from "../worldgen/seed";
import type { AbstractWorld } from "../worldgen/world";
import { DENREES_ALTEREES, NATURES_ALTEREES, type DenreeAlteree } from "./denreesAlterees";
import { lieuDe, productionDe } from "./production";

/**
 * V4-103 (specs/economie-des-denrees.md §3.2) — où un monde produit ses
 * denrées altérées : les villes dont la terre porte une forte empreinte
 * magique, une denrée au plus chacune, d'après ce qu'elles produisent déjà.
 * Pur, à graine fixe, rien de stocké (règle 16). Seules comptent les sources
 * naturelles, là depuis toujours : l'histoire et le présent lisent la même
 * liste.
 */
export interface VilleAlteree {
  siteId: string;
  cle: string;
}

export type MondeDesAlterees = MondeMarque & Pick<AbstractWorld, "goodsByBiome">;

/** Sur cent villes en terre forte, celles dont une denrée a changé. */
const PART_DES_VILLES = 80;
/** Ce qu'une ville doit produire d'une famille (0 à 4) pour que la magie s'y mette. */
const PRODUCTION_MIN = 3;

const vaAvec = (d: DenreeAlteree, teinte: Teinte): boolean => {
  const teintes = alteration(d.propriete).tints;
  // Une matière garde son usage en mieux quelle que soit la teinte.
  return d.portions === null || teintes.length === 0 || teintes.includes(teinte);
};

export function denreesAlterees(monde: MondeDesAlterees): VilleAlteree[] {
  const sites = new Map(monde.sites.map((s) => [s.id, s]));
  const prises = new Set<string>();
  return sourcesFortes(monde).flatMap((source) => {
    const site = sites.get(source.siteId);
    if (!site) return [];
    const rng = new SeededRng(deriveSeed(monde.seed, "denree-alteree", site.id));
    if (rng.nextInt(100) >= PART_DES_VILLES) return [];
    const production = productionDe(lieuDe(site), monde.goodsByBiome);
    const possibles = NATURES_ALTEREES.map((nature) => DENREES_ALTEREES.filter((d) => d.nature === nature && production[d.famille] >= PRODUCTION_MIN && vaAvec(d, source.teinte))).filter((l) => l.length > 0);
    if (possibles.length === 0) return [];
    // La nature d'abord, puis sa propriété : le vin et le blé n'écrasent pas le fer par leur nombre.
    // Une nature que le monde n'a pas encore passe avant : le bois, commun, serait sinon presque toujours tiré.
    const neuves = possibles.filter((l) => !prises.has(l[0]!.nature));
    const choix = neuves.length > 0 ? neuves : possibles;
    const parmi = choix[rng.nextInt(choix.length)]!;
    prises.add(parmi[0]!.nature);
    return [{ siteId: site.id, cle: parmi[rng.nextInt(parmi.length)]!.cle }];
  });
}
