import { refusDeSource, sourcesDeLaPartie, SOURCES, SOURCES_DES_REGLAGES, type ContenuDuRuleset, type Domaine, type Source, type Sources } from "../rules/profil";
import { REGLAGES_PAR_DEFAUT, type ReglagesDuMonde } from "../worldgen/reglagesDuMonde";
import type { CampaignTableSettings } from "./tableSettings";

/**
 * V4-417 (ADR 0219, `specs/debut-de-partie.md` §4 et §5) — le registre des
 * réglages d'une partie et de son monde : où chacun vit, s'il est fixé à la
 * création, à quelle étape il se choisit, de quel domaine il parle. Les schémas
 * Zod restent la validation (règle 4) : ce module décrit, il ne valide rien.
 * Un réglage nouveau s'ajoute ici en une entrée ; sans elle, la compilation
 * échoue. Module PUR.
 */

export const ETAPES = ["jeu", "regles", "monde", "histoire", "partie"] as const;
export type Etape = (typeof ETAPES)[number];

/** `table` : les réglages de table de la campagne ; `carte` : le bloc de la carte du monde ; `calendrier` : la ligne du monde ; `naissance` : ne sert qu'à faire naître le monde, qui en garde le résultat. */
export type Rangement = "table" | "carte" | "calendrier" | "naissance";

export interface EntreeDuRegistre {
  rangement: Rangement;
  /** `null` : il n'est pas proposé à la création (un état de jeu, ou une trace que le serveur pose). */
  etape: Etape | null;
  fixe: boolean;
  domaine?: Domaine;
}

const table = (etape: Etape | null, plus: Partial<EntreeDuRegistre> = {}): EntreeDuRegistre => ({ rangement: "table", etape, fixe: false, ...plus });
const carte = (plus: Partial<EntreeDuRegistre> = {}): EntreeDuRegistre => ({ rangement: "carte", etape: "histoire", fixe: false, ...plus });
const naissance = (etape: Etape, plus: Partial<EntreeDuRegistre> = {}): EntreeDuRegistre => ({ rangement: "naissance", etape, fixe: true, ...plus });

const DE_TABLE: Readonly<Record<keyof CampaignTableSettings, EntreeDuRegistre>> = {
  play_style: table("jeu"),
  sources: table("regles", { fixe: true }),
  birth: table("regles", { fixe: true, domaine: "progression" }),
  world_seed: table("monde", { fixe: true }),
  source_world_id: table("monde", { fixe: true }),
  inspiration_max: table("partie"),
  players_level: table("partie"),
  player_can_edit: table("partie"),
  player_can_end_turn: table("partie"),
  remote_plan_shown: table("partie"),
  recit: table("partie"),
  solo_show_outcome: table("partie"),
  solo_permadeath: table("partie"),
  solo_hunger_thirst: table("partie"),
  solo_costly_components: table("partie"),
  solo_lifestyle: table("partie"),
  solo_intrigue_density: table("partie"),
  solo_destiny: table("partie"),
  solo_road_danger: table("partie"),
  solo_nature_names: table("partie"),
  harmonisation: table("partie", { domaine: "objets" }),
  aging: table("partie", { domaine: "progression" }),
  gods: table("partie", { domaine: "fois" }),
  reserve: table(null),
  monstres_devoiles: table(null),
  save_base: table(null, { fixe: true }),
  descendue: table(null, { fixe: true }),
};

const DU_MONDE: Readonly<Record<keyof ReglagesDuMonde, EntreeDuRegistre>> = {
  politique: carte(),
  diplomatie: carte(),
  parente: carte(),
  rites: carte(),
  guilde: carte(),
  rangs: carte(),
  ombre: carte(),
  travail: carte(),
  finances: carte(),
  savoirs: carte(),
  coutumes: carte(),
  parole: carte(),
  fois: carte({ domaine: "fois" }),
  personnes: carte(),
  vies: carte(),
  profondeur: carte(),
  lieuxProfonds: carte(),
  letalite: carte(),
  repeuplement: carte(),
  enigmes: carte(),
  grandDonjon: carte(),
  langues: carte({ domaine: "langues" }),
  services: carte({ domaine: "prix" }),
  denrees: carte({ domaine: "prix" }),
  butin: carte({ domaine: "objets" }),
  eveils: carte(),
  canalisation: carte({ domaine: "magie", fixe: true }),
};

export const REGISTRE = {
  table: DE_TABLE,
  monde: DU_MONDE,
  /** Les règles, et ce dont naît le monde. */
  depart: {
    ruleset: naissance("regles"),
    etendue: naissance("monde"),
    terres: naissance("monde"),
    etats: naissance("monde"),
    present: naissance("monde"),
    age: naissance("histoire"),
    presences: naissance("histoire", { domaine: "especes" }),
    vies: naissance("histoire", { domaine: "longevite" }),
  },
  temps: {
    calendrier: { rangement: "calendrier", etape: "partie", fixe: true },
    depart: { rangement: "calendrier", etape: "partie", fixe: true },
    annee: { rangement: "calendrier", etape: "partie", fixe: true },
  },
} as const satisfies Record<string, Readonly<Record<string, EntreeDuRegistre>>>;

/** Un réglage de monde dont la valeur dit la source de son domaine. */
type CleDeSource = keyof typeof SOURCES_DES_REGLAGES;
const estUneSource = (cle: keyof ReglagesDuMonde): cle is CleDeSource => cle in SOURCES_DES_REGLAGES;

/** Un réglage qui précise un domaine : ce qu'il vaut quand les règles tiennent ce domaine, et quand le monde le tient. */
const PRECISE = { denrees: { regles: "rules", monde: "scarcity" } } as const satisfies { [C in keyof ReglagesDuMonde]?: Readonly<Record<"regles" | "monde", NonNullable<ReglagesDuMonde[C]>>> };

/**
 * Les réglages de monde d'un départ, d'après les sources du profil
 * (`sourcesParDefaut`). Les réglages qui ne dépendent d'aucun domaine n'y sont
 * pas : ils gardent leur défaut.
 */
export function defautsDuProfil(sources: Sources): ReglagesDuMonde {
  return {
    langues: SOURCES_DES_REGLAGES.langues[sources.langues],
    services: sources.prix === "monde" ? SOURCES_DES_REGLAGES.services.monde : SOURCES_DES_REGLAGES.services.regles,
    denrees: sources.prix === "monde" ? PRECISE.denrees.monde : PRECISE.denrees.regles,
    butin: sources.objets === "monde" ? SOURCES_DES_REGLAGES.butin.monde : SOURCES_DES_REGLAGES.butin.regles,
  };
}

/**
 * Les réglages que l'écran ne montre pas : ils précisent un domaine confié aux
 * règles, et n'y changent rien. Celui qui s'écarte des règles reste montré,
 * sinon un monde d'avant cacherait ce qu'il joue.
 */
export function reglagesMasques(valeurs: ReglagesDuMonde): ReadonlySet<keyof ReglagesDuMonde> {
  const sources = sourcesDeLaPartie(null, valeurs);
  const v = { ...REGLAGES_PAR_DEFAUT, ...valeurs };
  const masques = new Set<keyof ReglagesDuMonde>();
  for (const cle of Object.keys(PRECISE) as (keyof typeof PRECISE)[]) {
    const { domaine } = DU_MONDE[cle];
    if (domaine && sources[domaine] === "regles" && v[cle] === PRECISE[cle].regles) masques.add(cle);
  }
  return masques;
}

/** Ces règles permettent-elles cette valeur ? Seul un réglage qui dit une source peut être refusé. */
export function valeurPermise(contenu: ContenuDuRuleset, cle: keyof ReglagesDuMonde, valeur: string): boolean {
  const { domaine } = DU_MONDE[cle];
  if (!domaine || !estUneSource(cle)) return true;
  const dites: Partial<Record<Source, string>> = SOURCES_DES_REGLAGES[cle];
  const source = SOURCES.find((s) => dites[s] === valeur);
  return source === undefined || refusDeSource(contenu, domaine, source) === null;
}

/** Les réglages de monde qui suivent un domaine : ceux qu'un autre jeu de règles remet à ses défauts. */
export const sansLesDomaines = (r: ReglagesDuMonde): ReglagesDuMonde => Object.fromEntries(Object.entries(r).filter(([cle]) => DU_MONDE[cle as keyof ReglagesDuMonde].domaine === undefined));

/** Les réglages de ce lot que la création a fixés : rien ne les change en cours de partie. */
export const reglagesFixes = (r: ReglagesDuMonde): (keyof ReglagesDuMonde)[] => (Object.keys(r) as (keyof ReglagesDuMonde)[]).filter((cle) => r[cle] !== undefined && DU_MONDE[cle].fixe);
