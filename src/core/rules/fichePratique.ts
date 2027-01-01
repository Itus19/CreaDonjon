import { ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import { FOND_DE_LA_CARACTERISTIQUE, type CatalogueDeCompetences, type CompetenceDeLaFiche, type CompetenceDuJeu, type LecteurDeCompetences } from "./competences";
import type { DonsPortes } from "./dons";
import { cleDeLangue, FAMILLE_DES_LANGUES, HEURES_PAR_JOUR, heuresDesLangues, heuresPour, niveauDe, type PratiqueGardee } from "./pratique";

/**
 * V5-27 (`specs/regles-sans-classes.md` §10) — ce que montre la fiche sans
 * classe : par famille, les compétences pratiquées, leurs heures jusqu'au
 * niveau suivant, d'où sont venues les dernières, et leurs techniques. Celles
 * qu'on n'a jamais pratiquées restent à part. Module PUR.
 */

/** Le jet qu'une compétence fait seule ; une arme, une armure ou un élément n'en fait pas : ils servent dans un geste. */
export type JetDeCompetence = { kind: "ability"; ability: Ability } | { kind: "skill"; skill: Skill } | { kind: "competence"; key: string };

const PREMIERE_DU_FOND = { power: "str", reflexes: "dex", vigor: "con", will: "wis" } as const;
/** Les caractéristiques que porte la même compétence de fond : un jet demandé sur l'une se fait par elle. */
export const MEME_FOND = Object.fromEntries(ABILITIES.map((a) => [a, ABILITIES.filter((b) => FOND_DE_LA_CARACTERISTIQUE[b] === FOND_DE_LA_CARACTERISTIQUE[a])])) as Record<Ability, Ability[]>;
/** La caractéristique dont les états et les avantages pèsent sur ce jet : celle de son fond. Une compétence sans fond est affaire de tête : la Volonté. */
export const caracteristiqueDeLaCompetence = (c: Pick<CompetenceDuJeu, "core" | "trains">): Ability => PREMIERE_DU_FOND[c.core ?? c.trains ?? "will"];

export function jetDeLaCompetence(c: CompetenceDuJeu, lecteur: Pick<LecteurDeCompetences, "test">): JetDeCompetence | null {
  if (c.weapons?.length || c.roles?.length || c.magic) return null;
  if (c.core) return { kind: "ability", ability: PREMIERE_DU_FOND[c.core] };
  // Le test du SRD qu'elle porte vraiment garde ses bonus et ses cibles ; sinon, son niveau seul.
  const skill = c.checks?.find((s): s is Skill => SKILLS.some((x) => x === s) && lecteur.test(s as Skill).key === c.key);
  return skill ? { kind: "skill", skill } : { kind: "competence", key: c.key };
}

export interface TechniqueVue {
  key: string;
  /** Le niveau de la compétence qui la donne, ou qui la rend plus forte. */
  level: number;
}
export interface CompetenceVue {
  key: string;
  name: string;
  family: string;
  level: number;
  hours: number;
  /** Les heures faites depuis ce niveau, et celles qui mènent au suivant. */
  faites: number;
  aFaire: number;
  jet: JetDeCompetence | null;
  /** Elle a sa fiche de règle ; une langue du monde n'en a pas. */
  fiche: boolean;
  techniques: TechniqueVue[];
  /** Le prochain palier d'une technique. */
  prochaine: TechniqueVue | null;
  /** D'où sont venues ses dernières heures, de la plus récente à la plus ancienne. */
  dernieres: { hours: number; from: NonNullable<PratiqueGardee["last"]>[number]["from"] }[];
}
/** La somme des niveaux, langues à part : pour l'affichage seulement, elle ne décide de rien (§2.2). */
export const sommeDesNiveaux = (fiches: readonly Pick<CompetenceDeLaFiche, "level">[]): number => fiches.reduce((s, c) => s + c.level, 0);

export interface PratiqueVue {
  familles: { key: string; competences: CompetenceVue[] }[];
  /** Jamais pratiquées ; `roll` : ce que leur prête une voisine. */
  dormantes: { key: string; name: string; family: string; roll: number; voisine: string | null; jet: JetDeCompetence | null }[];
  /** Les heures comptées dans la dernière journée de pratique, et ce qu'une journée en contient. */
  journee: { hours: number; max: number };
  dons: { key: string; name: string; flaw: boolean }[];
}

/** Du niveau atteint au suivant, en heures. */
export function versLeSuivant(hours: number): { level: number; faites: number; aFaire: number } {
  const level = niveauDe(hours);
  const base = level > 0 ? heuresPour(level) : 0;
  return { level, faites: Math.round((hours - base) * 10) / 10, aFaire: Math.round((heuresPour(level + 1) - base) * 10) / 10 };
}

export function pratiqueVue(p: {
  catalogue: CatalogueDeCompetences;
  lecteur: LecteurDeCompetences;
  fiches: readonly CompetenceDeLaFiche[];
  pratique: PratiqueGardee | undefined;
  /** Les heures qui comptent : celles de la fiche et de la partie. */
  heures: Readonly<Record<string, number>>;
  dons: DonsPortes;
  /** Le nom d'une langue du monde, par sa clé. */
  nomDeLaLangue: (cle: string) => string;
}): PratiqueVue {
  const { catalogue, lecteur } = p;
  const dernieres = (key: string) => (p.pratique?.last ?? []).filter((x) => x.key === key).slice(0, 3).map(({ hours, from }) => ({ hours, from }));
  const vues = catalogue.flatMap((c): CompetenceVue[] => {
    const hours = p.heures[c.key] ?? 0;
    if (hours <= 0) return [];
    const { faites, aFaire } = versLeSuivant(hours);
    const level = lecteur.propres[c.key] ?? 0;
    const paliers = (c.techniques ?? []).map((t) => ({ key: t.feature, niveaux: t.tiers.map((x) => x.level).sort((a, b) => a - b) }));
    const prochaine = paliers.flatMap((t) => t.niveaux.filter((n) => n > level).slice(0, 1).map((n) => ({ key: t.key, level: n }))).sort((a, b) => a.level - b.level)[0] ?? null;
    return [{
      key: c.key, name: c.name, family: c.family, level, hours, faites, aFaire, fiche: true,
      jet: jetDeLaCompetence(c, lecteur),
      techniques: paliers.flatMap((t) => t.niveaux.filter((n) => n <= level).slice(-1).map((n) => ({ key: t.key, level: n }))),
      prochaine,
      dernieres: dernieres(c.key),
    }];
  });
  const langues = Object.entries(heuresDesLangues(p.heures)).filter(([, h]) => h > 0).map(([cle, hours]): CompetenceVue => ({
    key: cle, name: p.nomDeLaLangue(cle), family: FAMILLE_DES_LANGUES, hours, ...versLeSuivant(hours), jet: null, fiche: false, techniques: [], prochaine: null, dernieres: dernieres(cleDeLangue(cle)),
  }));
  const toutes = [...vues, ...langues];
  const familles = [...new Set([...catalogue.map((c) => c.family), FAMILLE_DES_LANGUES])];
  return {
    familles: familles.flatMap((key) => {
      const competences = toutes.filter((c) => c.family === key).sort((a, b) => b.level - a.level || b.hours - a.hours);
      return competences.length > 0 ? [{ key, competences }] : [];
    }),
    dormantes: catalogue.filter((c) => !((p.heures[c.key] ?? 0) > 0)).map((c) => {
      const f = p.fiches.find((x) => x.key === c.key);
      return { key: c.key, name: c.name, family: c.family, roll: f?.roll ?? 0, voisine: f?.borrowedFrom ?? null, jet: jetDeLaCompetence(c, lecteur) };
    }),
    journee: { hours: p.pratique?.day?.hours ?? 0, max: HEURES_PAR_JOUR },
    dons: p.dons.map(({ don }) => ({ key: don.key, name: don.name, flaw: don.kind === "flaw" })),
  };
}
