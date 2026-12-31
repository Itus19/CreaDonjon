import type { Decideur } from "../../sieges";
import type { PersonnesSim } from "./decideurs";
import type { LanguesSim } from "./langues";
import type { RegimesSim } from "./contestations";
import type { EnversSim } from "./silence";
import type { FinancesSim } from "./coffres";
import type { FoyersSim } from "./foyers";
import type { EditsSim } from "./edits";
import type { DiplomatieSim } from "./pactes";
import type { AbstractWorld } from "../../world";
import type { CauseDeBande, GenreDeBande } from "../../bandes";
import { gauss, rngOf } from "./couches";
import type { MondeSim } from "./monde";
import { LENT_ECART_TYPE } from "./climat";
import type { FacteurDInstabilite } from "./journal";
import type { PlanPolitique } from "./politique";
import type { MoeursSim } from "./moeurs";
import type { NatureSim } from "./nature";
import type { ReligionsSim } from "./religions";
import type { ReponsesSim } from "./reponses";
import type { SuccessionsSim } from "./trones";
import type { TerresSim } from "./terres";
import type { ServitudeSim } from "./servitude";
import type { SocieteSim } from "./societe";
import type { PuissancesSim } from "./puissances";
import type { ViolencesSim } from "./violences";
import type { ViceSim } from "./vice";

/**
 * V3.2-186 (ADR 0137, spec §4) — L'état du monde simulé, que le pas annuel
 * fait avancer. Pour l'instant : ce que portent les fondations, les règnes et
 * les guerres. Les couches suivantes (V3.2-187 à 191) y ajoutent les
 * régions, les populations, les richesses, la stabilité.
 */

export interface SiteSim {
  id: string;
  /** L'État de la carte (`null` : ville libre, ou emplacement hors carte). */
  stateId: string | null;
  /** La ville est habitée (fondée et pas en ruine). */
  founded: boolean;
}

/**
 * V3.2-189 (spec §5.4) — la population, par ville (indices du monde indexé,
 * emplacements hors carte compris). Les parts de peuples sont à plat,
 * `nbParts` par ville (le dernier rang : aucun peuple connu), somme 1.
 */
export interface PopulationSim {
  pop: number[];
  nbParts: number;
  parts: number[];
  /** V4-32 (`lignees.ts`) — de quels peuples descendent les gens de la ville : la forme des parts, sans l'assimilation. Absentes d'un instantané écrit avant. */
  lignees?: number[];
  /** Année de fondation (ou de refondation) ; `null` : jamais fondée. */
  fondeeEn: (number | null)[];
  /** V4-232 — `fondeeEn` est une refondation : le journal l'écrit sous un autre genre, et une colonie doit citer le bon. Absent d'un instantané écrit avant. */
  refondee?: boolean[];
  /** Année où la ville a été désertée, et pourquoi ; `null` : jamais. */
  ruinee: (number | null)[];
  causeDeRuine: (string | null)[];
  /** Ce qui a le plus pesé sur la ville la dernière fois qu'elle a perdu du monde. */
  dernierFleau: (string | null)[];
  popMax: number[];
  popMaxAnnee: (number | null)[];
  /** Le plan des fondations : la date à partir de laquelle la ville peut naître, et celle où elle naît de toute façon (`null` : pas de date limite). */
  ouverture: (number | null)[];
  limite: (number | null)[];
  /** L'indice de récolte lissé, qui règle le plafond de la croissance. */
  recolteLissee: number[];
}

/**
 * V3.2-187 (spec §5.1, §12.2) — le climat. Que des nombres et des tableaux
 * indexés (régions, volcans du monde indexé, `monde.ts`) : l'état se
 * sérialise tel quel.
 */
export interface ClimatSim {
  /** La dernière année tirée : le climat se tire d'avance (§12.7), le pas ne le retire pas. */
  annee: number;
  /** Écart global lent (siècles froids, siècles doux), en °C. */
  lent: number;
  /** Refroidissement volcanique en cours, en °C (négatif), divisé par deux chaque année. */
  volcanique: number;
  /** L'écart global de l'année : lent plus volcanique. */
  global: number;
  /** L'âge froid ou doux en cours (pas encore écrit), ou `null`. */
  ereTon: "froid" | "doux" | null;
  ereDebut: number | null;
  /** Les volcans (indices) entrés en éruption cette année ; la couche récoltes en tire la récolte perdue. */
  eruptionsDeLAnnee: number[];
  /** Par région : écart de température (°C) et de précipitations (fraction de la normale) de l'année. */
  regionTemp: number[];
  regionPrec: number[];
  /** Par région : années de sécheresse qui restent (0 : aucune), et année de début de la sécheresse en cours. */
  secheresseReste: number[];
  secheresseDebut: (number | null)[];
  /** Par région : début et fin de la dernière sécheresse finie (une famine qui la suit en découle encore). */
  secheresseDerniere: (number | null)[];
  secheresseDerniereFin: (number | null)[];
  /** L'écart global de chaque année simulée, dans l'ordre. */
  series: number[];
}

/** Le nombre de termes de perte d'une récolte : froid, sécheresse (et chaleur), pluies, éruption, sauterelles (V3.2-188). */
export const TERMES = 5;
export const TERME_FROID = 0;
export const TERME_SECHERESSE = 1;
export const TERME_PLUIES = 2;
export const TERME_ERUPTION = 3;
export const TERME_SAUTERELLES = 4;

/** V3.2-187 (spec §5.2, §12.2) — la nourriture, par ville et par région (indices du monde indexé). */
export interface RecoltesSim {
  /** Greniers de chaque ville, en bouches-années (au plus 1,5 an de besoin). */
  stock: number[];
  /** Indice de la dernière récolte (1 = année normale). */
  indice: number[];
  /** Manque de l'année après secours, en part du besoin (0 à 1). V3.2-189 en tire les morts. */
  manque: number[];
  /** Années pendant lesquelles une éruption pèse encore sur la récolte, l'année de cette éruption et le volcan (indice). */
  volcan: number[];
  volcanAnnee: (number | null)[];
  volcanSource: number[];
  /** Mémoire courte des termes de perte, `TERMES` par ville : d'où vient le manque. */
  perte: number[];
  /** La famine en cours de chaque ville : début (`null` : aucune) et pire manque. V3.2-189 lit force et durée. */
  famineDebut: (number | null)[];
  famineForce: number[];
  /** La famine en cours de chaque région, qui s'écrira à sa fin. */
  regionFamineDebut: (number | null)[];
  regionFamineAnnee: (number | null)[];
  regionFamineForce: number[];
  regionFamineVilles: number[][];
  /** Poids cumulés des termes de perte des villes affamées, `TERMES` par région. */
  regionFamineCause: number[];
  /** Les événements dont la famine découle (identifiants). */
  regionFamineBecause: string[][];
}

/** V3.2-188 — une épidémie en cours, qui s'écrira quand plus aucune ville ne sera malade. */
export interface EpidemieSim {
  /** La ville d'origine (indice) et l'année de naissance. */
  origine: number;
  debut: number;
  /** La part des malades qui meurent, tirée une fois (0,1 à 0,4). */
  virulence: number;
  /** Les villes touchées (indices), dans l'ordre où elles sont tombées malades. */
  villes: number[];
  /** Les villes malades en ce moment : à zéro, l'épidémie est finie. */
  malades: number;
  /** Les morts, en personnes. */
  morts: number;
  cause: "densite" | "famine" | "guerre" | "personnage" | "vie_du_monde";
  /** V4-220 — le fait de la partie qui l'a apportée (`fleau_porte`). */
  fait?: string;
}

/**
 * V3.2-188 (spec §5.3) — ce que les catastrophes laissent aux autres couches.
 * Les champs « de l'année » sont remis à zéro (ou à 1) au début de la couche :
 * la population (V3.2-189) lit les morts, l'économie (V3.2-190) la richesse
 * perdue et le port abîmé, les récoltes le malus. La couche ne touche jamais à
 * la population elle-même : une seule couche applique les morts.
 */
export interface CatastrophesSim {
  /** Part de la population morte cette année (0 à 1), toutes catastrophes cumulées. */
  mortsDeLAnnee: number[];
  /** Part de la richesse perdue cette année (0 à 1). */
  perteRichesse: number[];
  /** Ce qui reste de la récolte de l'année (1 : rien de perdu ; 0,3 : sauterelles). */
  malusRecolte: number[];
  /** Années jusqu'auxquelles (incluse) le port est abîmé, les murailles abattues, la ville malade ou immunisée ; `null` : jamais. */
  portAbimeJusqua: (number | null)[];
  muraillesAbattuesJusqua: (number | null)[];
  maladeJusqua: (number | null)[];
  immuniseJusqua: (number | null)[];
  /** L'épidémie (indice dans `epidemies`) dont la ville est malade, −1 sinon. */
  epidemieDe: number[];
  epidemies: EpidemieSim[];
  /** L'écart de pluie de chaque région l'année d'avant (les sauterelles suivent une année pluvieuse). */
  precPrecedente: number[];
}

/**
 * V3.2-188 (spec §12.2) — la mémoire d'une ville : ses huit fléaux les plus
 * graves, `[année, genre, force]`, que le tamis, le wiki et la carte à une
 * date liront sans relire le journal.
 */
export type Fleau = [number, string, number];

export const FLEAUX_GARDES = 8;

export function retenirFleau(memoire: Fleau[], fleau: Fleau): void {
  if (memoire.length >= FLEAUX_GARDES && (memoire[memoire.length - 1]?.[2] ?? 0) >= fleau[2]) return;
  // La mémoire est toujours triée (la plus forte d'abord, puis la plus ancienne) : on glisse le nouveau à sa place, sans tri.
  let k = memoire.length;
  memoire.push(fleau);
  while (k > 0 && (memoire[k - 1][2] < fleau[2] || (memoire[k - 1][2] === fleau[2] && memoire[k - 1][0] > fleau[0]))) {
    memoire[k] = memoire[k - 1];
    k -= 1;
  }
  memoire[k] = fleau;
  if (memoire.length > FLEAUX_GARDES) memoire.length = FLEAUX_GARDES;
}

export interface StateSim {
  id: string;
  /** V3.2-191 — le nom (celui de la carte, ou tiré de sa capitale pour un État du passé). */
  name: string;
  cultureId: string | null;
  /** La capitale du moment. */
  capitalSiteId: string;
  /** L'État existe (vivant) : né et pas encore tombé. */
  founded: boolean;
  /** Numéro du règne en cours (1 pour le premier). */
  reignOrdinal: number;
  /** V4-344 (§8.7) : le règne dont le souverain a déjà été rappelé d'entre les morts ; on ne revient qu'une fois. */
  rappele?: number;
  /** Année où le règne en cours finit ; `null` tant qu'elle n'est pas tirée. */
  reignEnd: number | null;
  /** V3.2-190, V3.2-191 — la stabilité, 0 à 1 (spec §5.6). */
  stabilite: number;
  /** V3.2-191 — le terme qui pèse le plus sur la stabilité (la cause d'une révolte ou d'une chute), `null` s'il n'y en a pas. */
  causeStabilite: FacteurDInstabilite | null;
  /** V3.2-191 — un État du passé : absent de la carte, né des villes libres du départ. */
  passe: boolean;
  naissance: number | null;
  mort: number | null;
  causeDeMort: string | null;
  /** Les capitales successives, `[année, ville]`. */
  capitales: Array<[number, string]>;
  /** La plus grande étendue (villes tenues) et son année. */
  etendueMax: number;
  etendueMaxAnnee: number | null;
  /** Les villes qu'il tenait à son sommet (identifiants) : ce qu'un royaume disparu laisse derrière lui. */
  etendueMaxVilles: string[];
}

/**
 * V3.2-191 (spec §5.6) — la politique. Par ville : son maître (indice dans
 * `states`, −1 : libre) et la mémoire de ses maîtres (`[année, État]`). Par
 * paire d'États : la relation, −1 à 1 (`relation[a][b]`, symétrique). Par
 * État : la dernière année de guerre, les années de trésor négatif de suite,
 * l'année de naissance prévue d'un État de la carte qui n'est pas ancien.
 */
export interface PolitiqueSim {
  maitre: number[];
  maitres: Array<Array<[number, number]>>;
  /** L'année de fondation de la ville que la couche a vue (une ville fondée ou refondée reçoit un maître). */
  fondeeVue: (number | null)[];
  relation: number[][];
  derniereGuerre: (number | null)[];
  detteDepuis: number[];
  naissancePrevue: (number | null)[];
  /** V3.2-191 (troisième partie) — années de suite sous 0,15 de stabilité. */
  basDepuis: number[];
}

/**
 * V3.2-190 (spec §5.5) — l'économie. Par ville : la richesse (1 = une ville
 * normale), l'ouverture au commerce (moyenne de ses liens, pondérée par leur
 * volume ; elle règle le plafond de la population). Par État (indices de
 * `states`) : le trésor (années de recette), sa richesse et sa moyenne
 * glissante, l'âge d'or ou la crise en cours. Le volume des liens ne se
 * stocke pas : il se recalcule chaque année.
 */
export interface EconomieSim {
  richesse: number[];
  ouverture: number[];
  /** L'année de fondation que la couche a vue : une ville (re)fondée repart de son revenu. */
  fondeeVue: (number | null)[];
  /** Le revenu par tête de référence, figé la première année (le médian du monde) ; 0 avant. */
  reference: number;
  tresor: number[];
  richesseEtat: number[];
  richesseMoyenne: (number | null)[];
  ereTon: ("age_d_or" | "crise" | null)[];
  ereDebut: (number | null)[];
  /** Années de suite au-delà du seuil : positif au-dessus de l'âge d'or, négatif sous la crise. */
  ereSerie: number[];
  /** Pendant la série et l'ère : années de guerre et années de crise des vivres ou de la santé (la cause, à la fin). */
  ereGuerre: number[];
  ereDisette: number[];
}

/** V4-48 — la monnaie et la dette, par État (`monnaie.ts`). */
export interface MonnaieSim {
  /** Le métal des pièces : 1, bon ; 0,5, moitié moins. */
  titre: number[];
  /** Le niveau des prix : 1, l'ordinaire ; il rejoint `1 / titre`. */
  prix: number[];
  /** L'année où la dette en cours a commencé, et la ville qui a prêté (−1 : personne). */
  detteEn: (number | null)[];
  creanciere: number[];
  /** L'année où la dernière altération a commencé. */
  altereeEn: (number | null)[];
  /** Après un défaut, plus personne ne prête avant cette année. */
  creditFermeJusqua: (number | null)[];
  /** La dernière prise de pouvoir d'une créancière : l'identifiant de l'événement. */
  priseDuPouvoir: (string | null)[];
  /** La dernière révolte fiscale. */
  revolteEn: (number | null)[];
}

/** V3.2-191 (deuxième partie) — une guerre en cours, jouée année par année. */
export interface GuerreSim {
  /** Les chefs des deux camps (indices d'États) : l'attaquant, puis le défenseur. */
  chefs: [number, number];
  /** Les alliés et les vassaux entrés en guerre de chaque camp. */
  allies: [number[], number[]];
  debut: number;
  /** Une guerre de la carte : sa fin imposée (`null` : elle dure au présent). */
  imposee: boolean;
  finImposee: number | null;
  /** Positif : l'attaquant mène. */
  score: number;
  lassitude: [number, number];
  /** V4-45 — les morts de chaque camp depuis le début ; absent d'une guerre ouverte avant ce ticket (instantané). */
  pertes?: [number, number];
  /** Les villes de chaque chef au début de la guerre. */
  villesAuDebut: [number, number];
  /** Les villes occupées par l'un des chefs, et l'année de leur siège (tableaux parallèles). */
  occupees: number[];
  prisesEn: number[];
  /** La cause de la déclaration (`rapport_de_force`, `rancune`, `disette`, `hostilite`, `expansion`, `convoitise`, `ressource`, `foi`, `commerce`) et les événements dont elle découle. */
  cause: "rapport_de_force" | "rancune" | "disette" | "hostilite" | "expansion" | "convoitise" | "ressource" | "foi" | "commerce" | "scandale" | null;
  /** V4-103 — la ville convoitée, pour la cause `convoitise`. */
  convoitee?: string;
  /** V4-270 — pour la cause `scandale` : les pratiques de l'autre que l'attaquant ne pardonne pas, les plus graves d'abord. */
  pratiques?: string[];
  because: string[];
  /** V4-268 — qui l'a déclarée ; absent quand les personnes ne décident pas. */
  par?: Decideur;
  /** Les paires d'États (clés `a|b`) réservées dans `busy`, prolongées chaque année de guerre. */
  cles: string[];
}

/** V3.2-191 — une rancune d'un État contre un autre : la ville perdue (−1 : la défaite), son poids (−1 % par an), la paix qui l'a fait naître. */
export interface RancuneSim {
  contre: number;
  ville: number;
  poids: number;
  source: string;
}

/**
 * V3.2-191 (deuxième partie) — les guerres et la paix. Par ville : l'État qui
 * l'occupe pendant une guerre (−1 : personne ; elle compte pour son maître
 * jusqu'à la paix). Par État : son suzerain (−1), ses rancunes, sa dernière
 * défaite. Par paire d'États : la dernière paix.
 */
export interface GuerresSim {
  enCours: GuerreSim[];
  occupeePar: number[];
  suzerain: number[];
  /** V3.2-191 (troisième partie) — l'année où chaque vassal l'est devenu (lu seulement si `suzerain` ≥ 0). */
  vassalDepuis: number[];
  rancunes: RancuneSim[][];
  dernierePaix: (number | null)[][];
  defaiteEn: (number | null)[];
}

export interface WorldSimState {
  /** La prochaine année à simuler ; égale au présent à la fin. */
  year: number;
  startYear: number;
  presentYear: number;
  sites: SiteSim[];
  states: StateSim[];
  /** Périodes de guerre par paire d'États (clé `a|b`, a < b), bornes incluses. */
  busy: Map<string, Array<[number, number]>>;
  climat: ClimatSim;
  recoltes: RecoltesSim;
  catastrophes: CatastrophesSim;
  population: PopulationSim;
  economie: EconomieSim;
  politique: PolitiqueSim;
  guerres: GuerresSim;
  /** V3.2-188 — les huit fléaux les plus graves de chaque ville (indice). */
  fleaux: Fleau[][];
  /** V3.2-201 — le rattrapage à la saison des villes où le personnage arrive ; absent tant qu'aucune ville n'a été rattrapée. */
  rattrapage?: RattrapageSim;
  /** V3.2-199 — les religions ; absentes quand la carte n'en a pas (ou pour un instantané écrit avant). */
  religions?: ReligionsSim;
  /** V4-35 — les mœurs ; absentes quand la couche est coupée. */
  moeurs?: MoeursSim;
  /** V4-214 — ce que le trafic laisse sur les liens de terre ; absent d'un instantané écrit avant. */
  routes?: RoutesSim;
  /** V4-216 — les bandes vivantes ; absentes d'un instantané écrit avant, ou quand la couche est coupée. */
  bandes?: BandeSim[];
  /** V4-36 — les traces que les crises ont laissées ; absentes quand la couche est coupée. */
  reponses?: ReponsesSim;
  /** V4-40 — l'usure des terres (absente sans la couche, et d'un instantané écrit avant). */
  terres?: TerresSim;
  /** V4-44 — la loi de succession de chaque État, ses régences, ses crises et ses mariages (absentes sans les couches des règnes et de la politique). */
  successions?: SuccessionsSim;
  /** V4-50 — ce que la violence a marqué, ville par ville (absent sans la couche, et d'un instantané écrit avant). */
  violences?: ViolencesSim;
  /** V4-219 — ce que chaque État admet de la servitude, et la part de gens tenus dans chaque ville (absent sans la couche, et d'un instantané écrit avant). */
  servitude?: ServitudeSim;
  /** V4-39 — les institutions de chaque ville ; ses classes se recalculent (absent sans la couche, et d'un instantané écrit avant). */
  societe?: SocieteSim;
  /** V4-42 — les puissances, la magie et les terres marquées (absentes sans la couche, et d'un instantané écrit avant). */
  puissances?: PuissancesSim;
  /** V4-48 — la monnaie et la dette ; absentes quand la couche est coupée. */
  monnaie?: MonnaieSim;
  /** V4-87 — les édits en vigueur, par État ; absents quand la couche est coupée. */
  edits?: EditsSim;
  /** V4-277 — les régimes et les contestations ; absents d'un monde dont le réglage `politique` est simple. */
  regimes?: RegimesSim;
  /** V4-330 — ce que la parenté fait à chaque ville ; absent d'un monde dont le réglage `parente` est simple. */
  foyers?: FoyersSim;
  /** V4-279 — les pactes entre États ; absents d'un monde dont le réglage `diplomatie` est simple. */
  diplomatie?: DiplomatieSim;
  /** V4-268 — les rancunes des trônes ; absentes d'un monde où les personnes ne décident pas. */
  personnes?: PersonnesSim;
  /** V4-338 — les interdits suivis et leur degré de l'ombre ; absents d'un monde dont le réglage `ombre` est simple. */
  envers?: EnversSim;
  /** V4-341 — le budget de chaque État et les gens chassés ; absent au réglage simple. */
  finances?: FinancesSim;
  /** V4-217 — les drogues et les commerces du vice ; absents quand la couche est coupée. */
  vice?: ViceSim;
  /** V4-79 — le gibier et les prédateurs ; absents quand la couche est coupée. */
  nature?: NatureSim;
  /** V4-380 — ce qu'on parle dans chaque ville ; absent sauf au réglage `langues` « nées du monde ». */
  langues?: LanguesSim;
  /** V5-38 — les recettes de sorts ; absentes d'un monde sans catalogue de sorts (`world.sorts`). */
  recettes?: RecettesSim;
}

/** V5-38 — les sorts trouvés par l'histoire, par leur rang dans le catalogue du monde. */
export interface RecettesSim {
  /** `[sort, année, indice de la ville]`, dans l'ordre des trouvailles ; un sort retrouvé garde sa première. */
  trouvees: Array<[number, number, number]>;
  /** Ce que chaque ville tient, par indice, trié. */
  villes: number[][];
  /** Ce que garde la ruine d'une ville morte. */
  ruines: Record<number, number[]>;
}

/** V4-216 — une bande vivante : des nombres et une graine, d'où sortent le chef, le repaire et les membres. */
export interface BandeSim {
  /** `bande:année:ville d'origine`. */
  id: string;
  genre: GenreDeBande;
  naissance: number;
  cause: CauseDeBande;
  because: string[];
  /** Sa ville d'origine (indice), et l'État qui la tenait à sa naissance. */
  origine: number;
  etat: string | null;
  /** Son territoire : quatre liens au plus, tous depuis sa ville d'origine (les voisines, par indice). */
  liens: number[];
  effectif: number;
  effectifMax: number;
  butin: number;
  graine: number;
  /** Années de suite qu'une compagnie passe sans contrat. */
  sansContrat: number;
  /** Les chefs que le personnage a tués : un autre prend la suite, au même repaire. */
  chefs: number;
}

/**
 * V4-214 (spec §13.2) — les liens de terre, dans l'ordre de `MondeSim.liens`.
 * Le trafic de l'année n'est jamais gardé : seulement sa moyenne lente et ce
 * qu'elle a fait du chemin.
 */
export interface RoutesSim {
  usage: number[];
  /** 0 effacé, 1 sentier, 2 route. */
  genre: number[];
  /** L'année du dernier changement de genre : jamais deux en vingt ans. */
  depuis: number[];
  /** V4-215 — par ville : l'année où sa foire est née (`null` : elle n'en a pas). Absent d'un instantané écrit avant. */
  foireDepuis?: (number | null)[];
  /** V4-215 — les années de suite où la condition contredit l'état de la foire : à vingt, elle naît ou finit. */
  foireSerie?: number[];
}

/**
 * V3.2-201 (spec §8, §12.7) — ce que le rattrapage à la saison laisse au pas
 * annuel. Par ville : la dernière saison faite, en saisons absolues
 * (`année × 4 + saison + 1`, la saison comptée de 0, le printemps, à 3,
 * l'hiver) ; 0 : jamais rattrapée. Les fléaux ponctuels déjà frappés cette
 * année, `[genre, ville, part]`, que le pas annuel range dans l'événement de
 * leur région sans les rejouer, puis oublie.
 */
export interface RattrapageSim {
  faitJusqua: number[];
  frappes: Array<[string, number, number]>;
  /** V4-220 — les faits de la partie déjà comptés cette année, `[identifiant, force comptée]` : le pas annuel ne fait que le reste. */
  faits?: Array<[string, number]>;
}

/** Les saisons de l'année `year` déjà faites par le rattrapage pour la ville `i` (0 à 4). */
export function saisonsFaites(state: WorldSimState, i: number, year: number): number {
  const r = state.rattrapage;
  if (r === undefined) return 0;
  return Math.min(4, Math.max(0, (r.faitJusqua[i] ?? 0) - year * 4));
}

/** Les greniers de départ : une demi-année de besoin. */
const STOCK_DE_DEPART = 0.5;


export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function reserve(state: WorldSimState, a: string, b: string, from: number, to: number): void {
  const key = pairKey(a, b);
  state.busy.set(key, [...(state.busy.get(key) ?? []), [from, to]]);
  oublierLesGuerresLues(state);
}

/** V4-233 — les guerres d'une année, lues une fois dans `busy` : les paires (`pairKey`) en guerre, celles dont une période commence cette année, celles dont une a fini l'an passé. */
export interface GuerresDUneAnnee {
  annee: number;
  enCours: string[];
  commencees: string[];
  finies: string[];
}

const guerresLues = new WeakMap<WorldSimState["busy"], GuerresDUneAnnee>();

/**
 * V4-233 (spec §12.9) — les guerres de l'année. La table des périodes garde
 * toutes celles de l'histoire, et cinq couches la lisaient en entier chaque
 * année : la lecture de l'année est gardée jusqu'à la suivante. Qui change une
 * période en place appelle `oublierLesGuerresLues`.
 */
export function guerresDUneAnnee(state: WorldSimState, year: number): GuerresDUneAnnee {
  let g = guerresLues.get(state.busy);
  if (g !== undefined && g.annee === year) return g;
  if (g === undefined) {
    g = { annee: year, enCours: [], commencees: [], finies: [] };
    guerresLues.set(state.busy, g);
  }
  g.annee = year;
  g.enCours.length = 0;
  g.commencees.length = 0;
  g.finies.length = 0;
  for (const [cle, periodes] of state.busy) {
    let enCours = false;
    let commence = false;
    let finit = false;
    for (let k = 0; k < periodes.length; k++) {
      const debut = periodes[k][0];
      const fin = periodes[k][1];
      if (debut <= year && fin >= year) enCours = true;
      if (debut === year) commence = true;
      if (fin === year - 1) finit = true;
    }
    if (enCours) g.enCours.push(cle);
    if (commence) g.commencees.push(cle);
    if (finit) g.finies.push(cle);
  }
  return g;
}

/** Après tout changement de `busy` : la prochaine lecture reprend la table. */
export function oublierLesGuerresLues(state: WorldSimState): void {
  guerresLues.delete(state.busy);
}

export function overlaps(state: WorldSimState, key: string, from: number, to: number): boolean {
  return (state.busy.get(key) ?? []).some(([f, t]) => from <= t && to >= f);
}

/**
 * L'état de départ. Le plan des fondations et les populations de départ
 * viennent de la couche population (`planPopulation`, V3.2-189) : une ville
 * qui existe au départ y est déjà fondée, et l'État dont elle est la
 * capitale aussi.
 */
export function initialState(world: AbstractWorld, years: number, monde: MondeSim, population: PopulationSim, plan: PlanPolitique): WorldSimState {
  const presentYear = world.presentYear;
  const startYear = presentYear - years;
  const imposed = world.anchors.filter((a) => a.startYear >= startYear);
  const etat = (def: { id: string; name: string; cultureId: string | null; capitalSiteId: string }, vivant: boolean, passe: boolean): StateSim => ({
    ...def,
    founded: vivant,
    reignOrdinal: 1,
    reignEnd: null,
    stabilite: 1,
    causeStabilite: null,
    passe,
    naissance: vivant ? startYear : null,
    mort: null,
    causeDeMort: null,
    capitales: vivant ? [[startYear, def.capitalSiteId]] : [],
    etendueMax: 0,
    etendueMaxAnnee: null,
    etendueMaxVilles: [],
  });
  const states: StateSim[] = [
    ...world.states.map((s, e) => etat(s, plan.ancien[e], false)),
    ...plan.passes.map((p) => etat(p, true, true)),
  ];
  const S = states.length;

  const siteById = new Map(world.sites.map((s) => [s.id, s]));
  const state: WorldSimState = {
    year: startYear,
    startYear,
    presentYear,
    states,
    // Les villes dans l'ordre de leurs indices (identifiants triés, spec §12.2).
    sites: monde.siteIds.map((id, i) => {
      const s = siteById.get(id);
      return { id, stateId: s?.stateId ?? null, founded: population.fondeeEn[i] != null };
    }),
    busy: new Map(),
    climat: climatDeDepart(world, startYear, monde),
    recoltes: recoltesDeDepart(monde, population),
    catastrophes: catastrophesDeDepart(monde),
    population,
    economie: economieDeDepart(monde, states.length),
    politique: {
      maitre: [...plan.maitre],
      maitres: plan.maitre.map((e) => (e >= 0 ? [[startYear, e] as [number, number]] : [])),
      fondeeVue: [...population.fondeeEn],
      relation: Array.from({ length: S }, () => new Array<number>(S).fill(0)),
      derniereGuerre: new Array<number | null>(S).fill(null),
      detteDepuis: new Array<number>(S).fill(0),
      naissancePrevue: [...plan.naissancePrevue, ...plan.passes.map(() => null)],
      basDepuis: new Array<number>(S).fill(0),
    },
    guerres: {
      enCours: [],
      occupeePar: new Array<number>(monde.siteIds.length).fill(-1),
      suzerain: new Array<number>(S).fill(-1),
      vassalDepuis: new Array<number>(S).fill(0),
      rancunes: Array.from({ length: S }, () => []),
      dernierePaix: Array.from({ length: S }, () => new Array<number | null>(S).fill(null)),
      defaiteEn: new Array<number | null>(S).fill(null),
    },
    fleaux: monde.siteIds.map(() => []),
  };
  for (const war of imposed) {
    for (const a of war.attackers) for (const d of war.defenders) reserve(state, a, d, war.startYear, war.endYear ?? presentYear);
  }
  return state;
}

function economieDeDepart(monde: MondeSim, etats: number): EconomieSim {
  const n = monde.siteIds.length;
  return {
    richesse: new Array<number>(n).fill(1),
    ouverture: new Array<number>(n).fill(1),
    fondeeVue: new Array<number | null>(n).fill(null),
    reference: 0,
    tresor: new Array<number>(etats).fill(0),
    richesseEtat: new Array<number>(etats).fill(1),
    richesseMoyenne: new Array<number | null>(etats).fill(null),
    ereTon: new Array<"age_d_or" | "crise" | null>(etats).fill(null),
    ereDebut: new Array<number | null>(etats).fill(null),
    ereSerie: new Array<number>(etats).fill(0),
    ereGuerre: new Array<number>(etats).fill(0),
    ereDisette: new Array<number>(etats).fill(0),
  };
}

function climatDeDepart(world: AbstractWorld, startYear: number, monde: MondeSim): ClimatSim {
  const regions = monde.regionIds.length;
  // L'écart lent part de sa loi d'équilibre, pas de zéro : sinon le premier siècle serait toujours neutre.
  const lent = LENT_ECART_TYPE * gauss(rngOf(world.seed, "climat", "plan"));
  return {
    annee: startYear - 1,
    lent,
    volcanique: 0,
    global: lent,
    ereTon: null,
    ereDebut: null,
    eruptionsDeLAnnee: [],
    regionTemp: new Array<number>(regions).fill(0),
    regionPrec: new Array<number>(regions).fill(0),
    secheresseReste: new Array<number>(regions).fill(0),
    secheresseDebut: new Array<number | null>(regions).fill(null),
    secheresseDerniere: new Array<number | null>(regions).fill(null),
    secheresseDerniereFin: new Array<number | null>(regions).fill(null),
    series: [],
  };
}

function recoltesDeDepart(monde: MondeSim, population: PopulationSim): RecoltesSim {
  const n = monde.siteIds.length;
  const regions = monde.regionIds.length;
  return {
    stock: population.pop.map((p) => STOCK_DE_DEPART * p),
    indice: new Array<number>(n).fill(1),
    manque: new Array<number>(n).fill(0),
    volcan: new Array<number>(n).fill(0),
    volcanAnnee: new Array<number | null>(n).fill(null),
    volcanSource: new Array<number>(n).fill(-1),
    perte: new Array<number>(n * TERMES).fill(0),
    famineDebut: new Array<number | null>(n).fill(null),
    famineForce: new Array<number>(n).fill(0),
    regionFamineDebut: new Array<number | null>(regions).fill(null),
    regionFamineAnnee: new Array<number | null>(regions).fill(null),
    regionFamineForce: new Array<number>(regions).fill(0),
    regionFamineVilles: Array.from({ length: regions }, () => []),
    regionFamineCause: new Array<number>(regions * TERMES).fill(0),
    regionFamineBecause: Array.from({ length: regions }, () => []),
  };
}

function catastrophesDeDepart(monde: MondeSim): CatastrophesSim {
  const n = monde.siteIds.length;
  return {
    mortsDeLAnnee: new Array<number>(n).fill(0),
    perteRichesse: new Array<number>(n).fill(0),
    malusRecolte: new Array<number>(n).fill(1),
    portAbimeJusqua: new Array<number | null>(n).fill(null),
    muraillesAbattuesJusqua: new Array<number | null>(n).fill(null),
    maladeJusqua: new Array<number | null>(n).fill(null),
    immuniseJusqua: new Array<number | null>(n).fill(null),
    epidemieDe: new Array<number>(n).fill(-1),
    epidemies: [],
    precPrecedente: new Array<number>(monde.regionIds.length).fill(0),
  };
}

/** V3.2-188, 189 — les États en guerre cette année, dans `out` (vidé, pas recréé). */
export function etatsEnGuerre(state: WorldSimState, year: number, out: Set<string>): void {
  out.clear();
  for (const key of guerresDUneAnnee(state, year).enCours) {
    const bar = key.indexOf("|");
    out.add(key.slice(0, bar));
    out.add(key.slice(bar + 1));
  }
}

/**
 * V3.2-191 (troisième partie) — un État naît en cours d'histoire (sécession,
 * effondrement) : il prend l'indice suivant, jamais un indice réutilisé, et
 * chaque tableau par État grandit d'une case. Les tableaux de travail des
 * couches se mettent à la taille au début de leur pas suivant.
 */
export function ajouterEtat(state: WorldSimState, def: { id: string; name: string; cultureId: string | null; capitalSiteId: string }, year: number): number {
  const e = state.states.length;
  state.states.push({
    ...def,
    founded: true,
    reignOrdinal: 1,
    reignEnd: null,
    stabilite: NAISSANCE_STABILITE,
    causeStabilite: null,
    passe: true,
    naissance: year,
    mort: null,
    causeDeMort: null,
    capitales: [[year, def.capitalSiteId]],
    etendueMax: 0,
    etendueMaxAnnee: null,
    etendueMaxVilles: [],
  });
  const eco = state.economie;
  eco.tresor.push(0);
  eco.richesseEtat.push(1);
  eco.richesseMoyenne.push(null);
  eco.ereTon.push(null);
  eco.ereDebut.push(null);
  eco.ereSerie.push(0);
  eco.ereGuerre.push(0);
  eco.ereDisette.push(0);
  // V4-48 : un État neuf frappe une bonne monnaie, sans dette.
  const mon = state.monnaie;
  if (mon) {
    mon.titre.push(1);
    mon.prix.push(1);
    mon.detteEn.push(null);
    mon.creanciere.push(-1);
    mon.altereeEn.push(null);
    mon.creditFermeJusqua.push(null);
    mon.priseDuPouvoir.push(null);
    mon.revolteEn.push(null);
  }
  // V4-87 : et n'a encore rien édicté.
  state.edits?.enVigueur.push([]);
  state.edits?.dernier.push(null);
  const pol = state.politique;
  for (const ligne of pol.relation) ligne.push(0);
  pol.relation.push(new Array<number>(e + 1).fill(0));
  pol.derniereGuerre.push(null);
  pol.detteDepuis.push(0);
  pol.naissancePrevue.push(null);
  pol.basDepuis.push(0);
  const g = state.guerres;
  g.suzerain.push(-1);
  g.vassalDepuis.push(0);
  g.rancunes.push([]);
  for (const ligne of g.dernierePaix) ligne.push(null);
  g.dernierePaix.push(new Array<number | null>(e + 1).fill(null));
  g.defaiteEn.push(null);
  return e;
}

/** Un État né d'une sécession part d'une stabilité de 0,7. */
const NAISSANCE_STABILITE = 0.7;
