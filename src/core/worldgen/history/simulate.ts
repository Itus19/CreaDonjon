import type { ActeDeFoi } from "../../rules/foi";
import type { Parler, PolitiqueDesLangues } from "../parlers";
import type { RaisonDeLangue } from "./sim/langues";
import type { DegreDeLOmbre, TenantDeLOmbre } from "../envers";
import type { FamilleDeDenree } from "../../economie/familles";
import type { CauseDuTravail, Secteur, VisageDuGrief } from "../travail";
import type { Poigne, Politique } from "../../economie/politiques";
import type { MotifDeCourant } from "../courants";
import type { NatureDeRuine } from "../milieu";
import type { LoiDeSuccession, RaisonDeCrise } from "../succession";
import { ontDesMobiles, personnesDecident, RAISONS, siegeEnResume } from "../sieges";
import { signerLesUsurpations } from "./usurpations";
import { releverLesMoeurs } from "./releveDesMoeurs";
import { languesDuMonde } from "../langue";
import { especesDuMonde } from "../longevite";
import { oubliDeLaVille } from "./sim/longevite";
import { renommagesDesVilles } from "./renommages";
import { avecLesVivres } from "../../economie/vivres";
import type { AbstractWorld } from "../world";
import { simulateLineages, type Lineages } from "./lineages";
import { figureEnResume, figuresOf, mondeDesFigures, type Figure } from "./figures";
import { legendeEnResume, legendesOf, type Legende } from "./legendes";
import { artefactEnResume, artefactsOf, magesDeLHistoire, type Artefact } from "./artefacts";
import { avecLesGrandsDonjons, venuesDesGrandsDonjons } from "./grandDonjon";
import { lieuEnResume, lieuxDAventureOf } from "./lieuxAventure";
import { effacementsOf, faitsDesDeuxCamps } from "./memoire";
import { idOf, toHistoryEvent } from "./sim/journal";
import { mondeDuTamis, notesDeCause, PLAFOND_PAR_DEFAUT, sift } from "./sim/tamis";
import type { GenreDeFait, RangDeNotable } from "./sim/faits";
import { aLaFin, runSimulationParSiecles, type AvancementDuCalcul, type Simulation } from "./sim/pas";
import { richessesDuPresent } from "./sim/economie";
import { puissancesAuPresent } from "./sim/puissances";
import { resumeDeLHistoire } from "./sim/resume";
import { mondeDuPresent } from "./mondeDuPresent";
import type { GenreDeBande } from "../bandes";
import type { Degre, Issue } from "../contestation";
import type { ReponseAuDemandeur } from "../demandes";
import type { FaitDuRegime } from "../deplacements";
import type { AxeDuRegime } from "../regimeAxes";
import type { Paiement } from "../approvisionnement";
import type { FinDeCorps, GenreDeCorps } from "../corps";
import type { FinDePacte, GenreDePacte } from "../pactes";
import type { AxeDeParente, ConditionDeParente, CranDeParente, LoiDeFamille } from "../parente";
import { tronesDeLHistoire } from "./sim/successions";
import { versInstantane, type SimSnapshot } from "./sim/instantane";
import type { CleDeTrace, Crise } from "../reponses";
import type { CleDInstitution, FinDInstitution, OrigineDInstitution } from "../societe";
import type { FormeDeMarque } from "../violence";
import type { Conduite, FinDePuissance, GenreDePuissance } from "../puissances";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { PerteDeSavoir, Porteur, Savoir } from "../savoirs";
import type { SettlementWealth } from "../../schemas/blocks/settlement";

/**
 * Le simulateur d'histoire, couche 1 (specs/generation-du-monde.md §9,
 * ADR 0104 §7) : trois sortes d'événements, des fondations, des guerres et
 * des fins de règne, sur des siècles, au niveau des États et des villes,
 * jamais des individus.
 *
 * **Le présent est fixé.** La chronique aboutit au monde tel qu'il est :
 * chaque État existe à la fin, sa capitale est fondée avant ses autres
 * villes, les guerres imposées sont gardées telles quelles. Depuis
 * V3.2-191, les guerres inventées se jouent et leur paix cède des villes ;
 * la convergence vers la carte (V3.2-192) fera aboutir ces frontières au
 * présent.
 *
 * Pur et déterministe : même monde, même durée, même chronique. Depuis
 * V3.2-186 (ADR 0137), les années passent une à une dans le pas annuel
 * (`sim/pas.ts`), avec une graine par couche et par année ; cette fonction
 * passe le journal au tamis (V3.2-193) et appelle les couches 2 et 3.
 */

/** V3.2-188 — une catastrophe d'une année dans une région ; un membre par genre, pour que TypeScript les distingue. */
type RegionDisaster<K extends string> = { kind: K; year: number; regionId: string; siteIds: string[]; deathShare: number };

export type HistoryEvent =
  | { kind: "founding"; year: number; siteId: string; stateId: string | null; isStateFounding: boolean }
  | {
      kind: "war";
      year: number;
      /** `null` : toujours en cours au présent. */
      endYear: number | null;
      attackers: string[];
      defenders: string[];
      /** Le nom imposé ; `null` pour une guerre inventée, nommée par ses camps à l'affichage. */
      name: string | null;
      imposed: boolean;
    }
  | { kind: "ruler_death"; year: number; stateId: string; rulerOrdinal: number }
  /** V3.2-187 — un volcan de la carte entre en éruption ; `siteIds` : les villes fondées qui en souffrent, la plus proche d'abord. */
  | { kind: "eruption"; year: number; volcanoId: string; name: string; siteIds: string[] }
  /** V3.2-187 — une sécheresse frappe une région (une province) ; `endYear` `null` : elle dure encore au présent. */
  | { kind: "drought"; year: number; endYear: number | null; regionId: string; siteIds: string[] }
  /** V3.2-187 — un âge froid ou doux d'au moins trente ans ; `endYear` `null` : il dure encore au présent. */
  | { kind: "climate_era"; year: number; endYear: number | null; tone: "froid" | "doux" }
  /** V3.2-187 — une famine dans une région ; `severity` de 0 à 1, le pire manque d'une de ses villes ; `endYear` `null` : elle dure encore. */
  | { kind: "famine"; year: number; endYear: number | null; regionId: string; siteIds: string[]; severity: number }
  /** V4-79 — le gibier d'une région est décimé (faim, mauvaises années) ; `endYear` `null` : il l'est encore au présent. */
  | { kind: "game_collapse"; year: number; endYear: number | null; regionId: string; siteIds: string[] }
  /** V4-79 — un hiver des loups : gibier décimé et prédateurs encore nombreux ; ils viennent aux portes de `siteIds`. */
  | { kind: "wolf_winter"; year: number; regionId: string; siteIds: string[] }
  /**
   * V3.2-188 — les catastrophes d'une année dans une région (crue, séisme,
   * sauterelles, tempête), ou d'une ville (incendie) ; `deathShare` : la pire
   * part de morts d'une de ses villes (0 à 1).
   */
  | RegionDisaster<"flood">
  | RegionDisaster<"earthquake">
  | RegionDisaster<"locusts">
  | RegionDisaster<"storm">
  | { kind: "fire"; year: number; siteId: string; deathShare: number; wealthLoss: number }
  /**
   * V3.2-188 — une épidémie, écrite à sa fin ; `siteIds` : les vingt plus
   * grandes villes touchées, `siteCount` : toutes ; `deaths` : les morts
   * (personnes) ; `endYear` `null` : elle court encore au présent.
   */
  | { kind: "epidemic"; year: number; endYear: number | null; originSiteId: string; siteIds: string[]; siteCount: number; deaths: number }
  /** V3.2-189 — une ville de la carte désertée puis refondée. */
  | { kind: "refounding"; year: number; siteId: string; stateId: string | null }
  /** V3.2-189 — une ville désertée (moins de cent âmes) : sa raison (`reason`), l'État qui la tenait, sa fondation. */
  | { kind: "ruin"; year: number; siteId: string; stateId: string | null; reason: string; foundedYear: number | null }
  /** V3.2-189 — un exode : des gens quittent une région pour une même cause, l'année dite ; `people` : combien. */
  | { kind: "exodus"; year: number; regionId: string; reason: string; people: number; toSiteIds: string[] }
  /** V3.2-190 — un âge d'or ou une crise d'un État, écrit à sa fin ; `endYear` `null` : il dure encore au présent. */
  | { kind: "economic_era"; year: number; endYear: number | null; stateId: string; tone: "age_d_or" | "crise" }
  /** V3.2-191 — un État naît en cours d'histoire dans une ville qui existait déjà (`fromStateId` : l'État qui la tenait, ou personne). */
  | { kind: "state_birth"; year: number; stateId: string; capitalSiteId: string; fromStateId: string | null }
  /**
   * V3.2-191 — la paix d'une guerre commencée en `warYear` : le camp vainqueur
   * (`null` : paix blanche), les villes cédées au vainqueur, le tribut, la
   * vassalité du vaincu. Les lignées y lisent qui a perdu.
   */
  | {
      kind: "war_end";
      year: number;
      warYear: number;
      attackers: string[];
      defenders: string[];
      winner: "attackers" | "defenders" | null;
      siteIds: string[];
      tribute: boolean;
      vassal: boolean;
      /** V4-45 — les morts des attaquants et des défenseurs (les deux chefs) ; absents d'une guerre ouverte avant ce ticket. */
      deaths?: [number, number];
    }
  /** V3.2-191 — une ville prise au siège (l'année du siège), gardée à la paix. */
  | { kind: "town_taken"; year: number; siteId: string; fromStateId: string; toStateId: string }
  /** V3.2-191 — un État qui a perdu sa capitale s'installe dans sa plus grande ville. */
  | { kind: "capital_moved"; year: number; stateId: string; fromSiteId: string; toSiteId: string; /** V4-48 — la ville créancière de l'État en prend le pouvoir : rien n'est perdu. */ byLender?: true }
  /** V3.2-191 — un État disparaît (`reason` : `conquete`, `effondrement`, `annexion`, `reglement`). */
  | { kind: "state_fall"; year: number; stateId: string; reason: string }
  /**
   * V3.2-192 — le règlement final : une cession de villes entre deux États
   * (`motive` : `paix`, `mariage`, `arbitrage`, `rachat`, `heritage`,
   * `partage` à la chute d'un État hors carte, ou `vassalite` quand le traité
   * ne fait que finir une vassalité).
   */
  | { kind: "treaty"; year: number; fromStateId: string; toStateId: string; siteIds: string[]; motive: string }
  /** V3.2-192 — dans la fenêtre de convergence, des villes se soulèvent contre leur maître pour rejoindre l'État que la carte leur donne. */
  | { kind: "uprising"; year: number; fromStateId: string; toStateId: string; siteIds: string[] }
  /** V3.2-192 — une ville libre se donne à un État. */
  | { kind: "rallying"; year: number; siteId: string; toStateId: string }
  /** V3.2-192 — une ville quitte son État et devient libre. */
  | { kind: "independence"; year: number; siteId: string; fromStateId: string }
  /** V3.2-199 — la religion d'un État (celle de sa capitale) change. */
  | { kind: "state_religion"; year: number; stateId: string; religionId: string; religionName: string; fromReligionId: string; fromReligionName: string }
  /** V3.2-199, V4-52 — un courant naît dans une religion : son motif, ses écarts (`ECARTS`), l'État où il naît (`null` : une ville libre) et les vingt premières villes qui le suivent. */
  | { kind: "schism"; year: number; religionId: string; name: string; parentId: string; parentName: string; motive: MotifDeCourant; ways: string[]; stateId: string | null; siteIds: string[] }
  /** V4-52 — la suite d'un courant : il s'éteint, rentre dans sa mère, ou devient une religion à part. */
  | { kind: "faith"; year: number; form: "extinct" | "reunion" | "own_faith"; religionId: string; name: string; parentId: string; parentName: string }
  /** V5-80 — un État se met à pourchasser une foi pour ses rites ; `act` : celui de ses actes que la loi punit le plus, `null` quand seul l'écart des valeurs l'explique. */
  | { kind: "faith"; year: number; form: "outlawed"; religionId: string; name: string; parentId: string; parentName: string; stateId: string; act: ActeDeFoi | null }
  /**
   * V4-36 — ce qu'une société fait d'une crise : la trace (`TRACES`) qu'elle laisse, les villes où elle s'installe (les vingt premières, la capitale
   * d'abord), l'État qui en fait sa loi (`null` : chaque ville pour soi), et si c'est la première fois au monde.
   */
  | { kind: "response"; year: number; crisis: Crise; trace: CleDeTrace; stateId: string | null; siteIds: string[]; siteCount: number; first: boolean }
  /**
   * V4-50 — une ville prise mise à sac, le massacre d'une minorité, la purge d'une capitale : l'État qui l'a fait (`null` : la foule), le peuple visé,
   * les morts, les gens partis (personnes) et la ville où ils vont.
   */
  | { kind: "violence"; year: number; form: FormeDeMarque; siteId: string; stateId: string | null; peopleId: string | null; deaths: number; fled: number; toSiteId: string | null; /** V4-338 — l'interdit que vise une purge ou un massacre (`cleDeLInterdit`), là où la règle de l'envers vaut. */ ban?: string }
  /** V4-338 — une rafle ou un procès : l'interdit visé (`cleDeLInterdit`), son nom si c'est une foi ou un peuple, et ce qui l'a déclenché. */
  | { kind: "crackdown"; year: number; siteId: string; stateId: string; ban: string; banName: string | null; form: "raid" | "trial"; trigger: "denunciation" | "new_master" | "edict" }
  /** V4-338 — ce qui était caché sort au jour : la loi est tombée, la ville a changé de maître, ou la garde a lâché. `since` : l'année de l'interdit ; `degree` : d'où il remonte. */
  | { kind: "coming_to_light"; year: number; since: number; siteId: string; stateId: string; ban: string; banName: string | null; degree: DegreDeLOmbre; reason: "law" | "new_master" | "grip" }
  /** V4-338 — des règlements de comptes : personne ne juge un litige de l'ombre. */
  | { kind: "shadow_feud"; year: number; siteId: string; stateId: string; ban: string; tenant: TenantDeLOmbre; deaths: number }
  /** V4-42 — une puissance s'installe près d'une ville et tient sa région (`siteIds`, les vingt premières villes). */
  | { kind: "power_rise"; year: number; siteId: string; power: GenreDePuissance; name: string; conduct: Conduite; siteIds: string[] }
  /** V4-42 — elle finit : tuée (par l'État `stateId` s'il y en a un), endormie ou partie. */
  | { kind: "power_end"; year: number; sinceYear: number; siteId: string; power: GenreDePuissance; name: string; conduct: Conduite; how: FinDePuissance; stateId: string | null }
  /** V4-42 — un sortilège tenté contre une crise tourne mal : les morts, et la terre maudite. */
  | { kind: "magic_disaster"; year: number; siteId: string; deaths: number }
  /** V4-219 — les gens qu'une ville tient se soulèvent : `freed`, ils l'emportent et partent libres ; les morts des deux côtés (personnes). */
  | { kind: "servile_revolt"; year: number; siteId: string; stateId: string | null; freed: boolean; deaths: number }
  /** V4-219 — un État interdit de posséder, de prendre et de condamner des gens au travail. */
  | { kind: "abolition"; year: number; stateId: string }
  /** V4-219 — un État qui l'avait interdite ramène la servitude, après une guerre gagnée à crédit. */
  | { kind: "servitude_restored"; year: number; stateId: string }
  /** V4-39 — une institution naît dans une ville : d'une réponse à une crise, de la richesse ou des mœurs. */
  | { kind: "institution_founded"; year: number; siteId: string; institution: CleDInstitution; origin: OrigineDInstitution }
  /** V4-39 — elle finit : `since`, l'année de sa naissance ; `law`, la loi du royaume qui l'a fait dissoudre. */
  | { kind: "institution_ended"; year: number; siteId: string; institution: CleDInstitution; since: number; reason: FinDInstitution; law: CleDeTrace | null }
  /** V4-37 — une ville prend un nom dans la langue de son nouveau maître ; `to` est le nom de la carte, ou le nom suivant de la chaîne. */
  | { kind: "town_renamed"; year: number; siteId: string; stateId: string; from: string; to: string }
  /** V4-40 — la terre d'une ville, trop exploitée, cède : comment, et la part de ce qu'elle nourrissait encore qui est perdue. */
  | { kind: "land_ruined"; year: number; siteId: string; nature: NatureDeRuine; severity: number }
  /**
   * V4-44 — ce qu'une fin de règne a fait du trône : une régence, une crise
   * (`reason`), un royaume partagé (`otherStateId` : la couronne neuve), deux
   * couronnes unies, un mariage entre deux maisons. `newLaw` : la loi que la
   * crise a fait changer. `endYear` : pour une régence ou une crise, `null`
   * tant qu'elle dure.
   */
  | {
      kind: "succession";
      year: number;
      endYear: number | null;
      stateId: string;
      otherStateId: string | null;
      outcome: "regency" | "crisis" | "partition" | "union" | "marriage";
      law: LoiDeSuccession;
      newLaw: LoiDeSuccession | null;
      reason: RaisonDeCrise | null;
      siteIds: string[];
    }
  /**
   * V4-220 (spec §13.8) — un fait de la partie que l'histoire a pris en compte
   * (`sim/faits.ts`). Jamais dans une histoire d'avant le présent.
   */
  | { kind: "played_fact"; year: number; factId: string; fact: GenreDeFait; siteId: string | null; stateId: string | null; force: number; rank: RangDeNotable | null; title: string | null }
  /** V4-214 — un chemin gagne un genre entre deux villes : un sentier devient une route (`road`), ou un chemin effacé se retrace (`trail`). `stateIds` : les maîtres de ses bouts. */
  | { kind: "road_built"; year: number; siteIds: [string, string]; stateIds: string[]; to: "road" | "trail" }
  /** V4-214 — un chemin perd un genre : une route redevient un sentier (`trail`), ou le sentier s'efface (`erased`). */
  | { kind: "road_lost"; year: number; siteIds: [string, string]; stateIds: string[]; to: "trail" | "erased" }
  /** V4-215 — une ville marchande prend sa foire annuelle ; `stateId` : son maître. */
  | { kind: "fair_founded"; year: number; siteId: string; stateId: string | null }
  /** V4-215 — une foire née en `since` ne se tient plus. */
  | { kind: "fair_lost"; year: number; siteId: string; stateId: string | null; since: number }
  /**
   * V4-216 — une bande ou une compagnie, écrite une fois, à sa fin, et datée de
   * sa naissance ; `endYear` et `end` `null` : elle tient encore la route au
   * présent. `size` : son plus grand effectif ; `linkedSiteIds` : les villes au
   * bout des liens qu'elle tenait depuis `siteId` ; `stateId` : son maître alors.
   */
  | {
      kind: "band";
      year: number;
      endYear: number | null;
      bandId: string;
      band: GenreDeBande;
      siteId: string;
      stateId: string | null;
      linkedSiteIds: string[];
      size: number;
      end: "dispersee" | "detruite" | "seigneur" | "engagee" | "personnage" | "fixee" | null;
    }
  /** V4-48 — le trésor d'un État passe sous zéro : une ville lui prête. */
  | { kind: "debt"; year: number; stateId: string; lenderSiteId: string }
  /** V4-48 — un État endetté commence à mettre moins de métal dans ses pièces : les prix vont monter. */
  | { kind: "debasement"; year: number; stateId: string }
  /** V4-48 — un État ne rembourse pas : sa créancière (`null` : en ruine) y perd, et plus personne ne lui prête pendant trente ans. */
  | { kind: "bankruptcy"; year: number; stateId: string; lenderSiteId: string | null }
  /** V4-48 — les prix et l'impôt soulèvent une ville contre son État. */
  | { kind: "tax_revolt"; year: number; stateId: string; siteId: string }
  /** V4-341 — deux ans sans solde : l'armée d'un État se mutine, dans sa capitale. */
  | { kind: "mutiny"; year: number; stateId: string; siteId: string }
  /** V4-341 — faute d'argent depuis dix ans, un usage que le pouvoir payait s'éteint dans ses villes. */
  | { kind: "usage_lost"; year: number; stateId: string; trace: CleDeTrace; siteCount: number }
  /** V4-87 — un État règle le commerce d'une famille de denrées (`grip` : comment il gouverne alors), ou lève son édit. */
  | { kind: "edict"; year: number; stateId: string; policy: Politique; family: FamilleDeDenree; outcome: "issued" | "lifted"; grip: Poigne | null }
  /**
   * V4-277 — la fin d'une contestation : dans une ville, un groupe (« genre:clé ») contre une loi (`cleDeLoi`), depuis `since` ;
   * `degree` : le plus haut degré atteint ; `groupName` : le nom d'une foi ou d'un peuple.
   */
  | { kind: "contest"; year: number; since: number; stateId: string; siteId: string; group: string; groupName: string | null; law: string; degree: Degre; outcome: Issue; /** V4-333 : le visage du grief de qui travaille (§5.10). */ face?: VisageDuGrief }
  /** V4-277 — un axe du régime d'un État se déplace, et le fait qui l'a déplacé (`deplacements.ts`). */
  | { kind: "regime_change"; year: number; stateId: string; axis: AxeDuRegime; from: string; to: string; fact: FaitDuRegime | "voice_granted" }
  /** V4-279 — un corps qui n'est d'aucun État se donne un siège : `siteIds`, ses maisons ; `faithName`, la foi d'une Église ou d'une confrérie ; `stateId`, qui a donné sa charte à une compagnie. */
  | { kind: "body_founded"; year: number; body: GenreDeCorps; siteId: string; siteIds: string[]; faithName: string | null; stateId: string | null; /** Les États membres d'une ligue. */ stateIds?: string[] }
  /** V4-279 — un corps qui finit ; `siteId` : son dernier siège. */
  | { kind: "body_ended"; year: number; body: GenreDeCorps; siteId: string; since: number; reason: FinDeCorps }
  /** V4-279 — un pacte entre États, ou un État qui s'y joint (`joinedId`) ; `stateIds` : tous ses membres, qui se joint compris. */
  | { kind: "pact_signed"; year: number; pact: GenreDePacte; stateIds: string[]; againstId: string | null; joinedId: string | null; /** Un accord d'approvisionnement : l'acheteur, puis le vendeur, dans `stateIds` ; la denrée, et ce qu'on donne contre elle. */ family?: FamilleDeDenree; payment?: Paiement }
  /** V4-279 — un pacte qui finit, ou un membre qui en sort (`byStateId`, `ended` à faux s'il tient sans lui). */
  | { kind: "pact_broken"; year: number; since: number; pact: GenreDePacte; stateIds: string[]; againstId: string | null; reason: FinDePacte; byStateId: string | null; ended: boolean; family?: FamilleDeDenree; /** Les deux bouts de la route coupée. */ siteIds?: string[] }
  /** V4-277 — un groupe de la capitale réclame une loi, sa fin, ou la voix (`cleDeDemande`), et ce que le pouvoir répond. */
  | { kind: "law_demand"; year: number; stateId: string; siteId: string; group: string; groupName: string | null; demand: string; answer: ReponseAuDemandeur }
  /**
   * V4-328 — dans une ville, un axe de la parenté bascule : `reason`, la condition (ou la loi de famille tenue une génération)
   * qui l'a fait ; `fallen` : elle a cessé d'être vraie, au lieu de le devenir.
   */
  | { kind: "kinship_shift"; year: number; siteId: string; axis: AxeDeParente; from: CranDeParente; to: CranDeParente; reason: ConditionDeParente | LoiDeFamille; fallen: boolean }
  /** V4-333 — un axe du régime de travail d'un secteur change dans une ville (`specs/societes.md` §5.6), et ce qui l'a fait changer. */
  /** V4-344 — un savoir passe d'une ville à une autre par un porteur (le voisinage ne s'écrit pas). */
  | { kind: "knowledge_passed"; year: number; knowledge: Savoir; fromSiteId: string; siteId: string; carrier: Porteur }
  /** V4-344 — un savoir s'efface d'une ville, avec sa cause. */
  | { kind: "knowledge_lost"; year: number; knowledge: Savoir; siteId: string; reason: PerteDeSavoir }
  /** V4-344 — une ville refondée sur une ruine y retrouve le savoir qu'elle gardait (`since` : l'année de la ruine). */
  | { kind: "knowledge_recovered"; year: number; knowledge: Savoir; siteId: string; since: number }
  /** V4-344 (§8.7) — le souverain mort a été rappelé par la magie de sa capitale ; son règne continue, la succession attend. */
  | { kind: "ruler_raised"; year: number; stateId: string; rulerOrdinal: number; siteId: string }
  /** V4-380 (`specs/societes.md` §1.10 bis) — la première langue d'une ville change, et ce qui a donné l'avantage à la nouvelle. */
  | { kind: "language_shift"; year: number; siteId: string; from: Parler; to: Parler; reason: RaisonDeLangue }
  /** V4-381 — une langue naît : un pays coupé du foyer de la sienne (`apart`), ou un marché où deux langues se mêlent (`market`). `mothers` : la mère, ou les deux. */
  | { kind: "language_born"; year: number; siteId: string; language: Parler; mothers: Parler[]; reason: "apart" | "market" }
  /** V4-381 — plus aucune ville ne parle cette langue. `siteId` : sa dernière grande ville ; `to` : ce qu'on y parle, `null` si la ville est tombée. */
  | { kind: "language_died"; year: number; siteId: string; language: Parler; to: Parler | null }
  /** V4-425 (§1.10 septies) — un État change ce qu'il fait des langues de ses gens. `language` : celle de sa cour. */
  | { kind: "language_law"; year: number; stateId: string; policy: PolitiqueDesLangues; language: Parler }
  /** V4-425 — une langue interdite pendant des générations se reparle au grand jour dans cette ville (`since` : l'année de l'interdit). */
  | { kind: "language_revived"; year: number; siteId: string; language: Parler; since: number }
  | { kind: "labour_shift"; year: number; siteId: string; sector: Secteur; axis: "owner" | "bond" | "wage_setter" | "entry"; from: string; to: string; reason: CauseDuTravail }
  /** V4-217 — une crise de la drogue dans un État, écrite à sa fin ; `siteIds` : les villes touchées ; `endYear` `null` : elle dure encore. */
  | { kind: "drug_crisis"; year: number; endYear: number | null; stateId: string; siteIds: string[] }
  /** V4-217 — un État change le statut d'un commerce de l'ombre (rangs de `COMMERCES_DE_L_OMBRE` et de `STATUTS_LEGAUX`) ; le même avant et après : il soigne. */
  | { kind: "vice_policy"; year: number; stateId: string; trade: number; from: number; to: number };

export interface Chronicle {
  startYear: number;
  presentYear: number;
  events: HistoryEvent[];
  /** Événements écartés par le tamis. */
  dropped: number;
  /**
   * V3.2-193 — pour un événement gardé dont la cause directe a été écartée,
   * cette cause en quelques mots (« après trois ans de sécheresse ») ; clé :
   * l'identifiant de l'événement (`idOf`).
   */
  notes?: Record<string, string>;
  /** V3.2-146 — couches 2 et 3 : les maisons, les souverains nommés, les usurpations et les exils. */
  lineages: Lineages;
  /** V3.2-200 — les figures de l'histoire (généraux, chefs, fondateurs, héros, guides), tirées après coup du journal gardé. */
  figures?: Figure[];
  /** V3.2-199 — les légendes : les grands faits anciens, déformés (sans prose). */
  legends?: Legende[];
  /** V3.2-199 — les artefacts nés des faits (épées, reliques, couronnes), avec leur dernier lieu connu. */
  artefacts?: Artefact[];
  /** V3.2-187 — le climat du présent, pour la météo (V3.2-195) : l'écart de la dernière année et son évolution sur un siècle, en °C. */
  climate: { globalAnomalyC: number; centuryTrendC: number };
  /** V3.2-193 — le résumé compact de l'histoire (spec §7.2), gardé dans le bloc `generated_world`. */
  summary?: HistorySummary;
  /** V3.2-196 — l'instantané de l'état au présent, si demandé (`HistoryOptions.instantane`). */
  instantane?: SimSnapshot;
  /** V3.2-190 — la richesse du présent de chaque ville de la carte, telle que l'histoire l'a faite (bloc `settlement`, `wealth`). */
  wealth: Record<string, SettlementWealth>;
  /** V4-266 — au présent libre, le monde tel que l'histoire l'a laissé ; absent, le présent est celui de la carte. */
  world?: AbstractWorld;
  /**
   * V3.2-191 — les États absents de la carte (du passé, ou nés d'une
   * sécession), pour nommer ce qui les cite. Un royaume disparu garde sa
   * cause (`endCause`), ses capitales successives et ses villes à son sommet.
   */
  pastStates: Array<{
    id: string;
    name: string;
    cultureId: string | null;
    capitalSiteId: string;
    foundedYear: number | null;
    endYear: number | null;
    endCause: string | null;
    capitals: Array<{ year: number; siteId: string }>;
    peakYear: number | null;
    peakSiteIds: string[];
  }>;
}

export interface HistoryOptions {
  /** Durée simulée, de 10 à 2 000 ans. */
  years: number;
  /** V3.2-193 — le plafond du tamis (1 500 par défaut) : chaque partie copie sa frise (docs/QUOTAS.md, ADR 0126). */
  plafond?: number;
  /** V3.2-196 — rendre aussi l'instantané de l'état au présent (`Chronicle.instantane`), pour que l'histoire continue après. */
  instantane?: boolean;
}

const KIND_ORDER: Record<HistoryEvent["kind"], number> = {
  climate_era: 0,
  eruption: 1,
  earthquake: 2,
  flood: 3,
  storm: 4,
  fire: 5,
  locusts: 6,
  drought: 7,
  famine: 8,
  game_collapse: 9,
  wolf_winter: 10,
  epidemic: 11,
  founding: 12,
  refounding: 13,
  exodus: 14,
  ruin: 15,
  war: 16,
  town_taken: 17,
  war_end: 18,
  capital_moved: 19,
  state_fall: 20,
  state_birth: 21,
  treaty: 22,
  rallying: 23,
  independence: 24,
  uprising: 25,
  economic_era: 26,
  ruler_death: 27,
  state_religion: 28,
  schism: 29,
  faith: 29.5,
  debt: 30,
  debasement: 31,
  bankruptcy: 32,
  tax_revolt: 33,
  response: 34,
  town_renamed: 35,
  land_ruined: 36,
  succession: 37,
  violence: 38,
  drug_crisis: 39,
  vice_policy: 40,
  magic_disaster: 41,
  power_rise: 42,
  power_end: 43,
  edict: 44,
  played_fact: 45,
  road_built: 46,
  road_lost: 47,
  fair_founded: 48,
  fair_lost: 49,
  band: 50,
  servile_revolt: 51,
  abolition: 52,
  servitude_restored: 53,
  institution_founded: 54,
  institution_ended: 55,
  contest: 56,
  pact_signed: 60,
  pact_broken: 61,
  body_founded: 62,
  body_ended: 63,
  law_demand: 57,
  regime_change: 58,
  kinship_shift: 59,
  labour_shift: 65,
  knowledge_passed: 66,
  knowledge_lost: 67,
  knowledge_recovered: 68,
  ruler_raised: 69,
  language_shift: 70,
  language_born: 70,
  language_died: 70,
  language_law: 70,
  language_revived: 70,
  crackdown: 62,
  coming_to_light: 63,
  shadow_feud: 64,
  mutiny: 66,
  usage_lost: 67,
};

function presentClimate(series: readonly number[]): Chronicle["climate"] {
  const round = (n: number) => Math.round(n * 100) / 100;
  const last = series[series.length - 1] ?? 0;
  const before = series[Math.max(0, series.length - 101)] ?? last;
  return { globalAnomalyC: round(last), centuryTrendC: round(last - before) };
}

export function simulateHistory(world: AbstractWorld, options: HistoryOptions): Chronicle {
  return aLaFin(simulateHistoryParSiecles(world, options));
}

/** V3.2-197 — la même histoire, rendue siècle par siècle (Web Worker, ou fil principal par tranches). */
export function* simulateHistoryParSiecles(carte: AbstractWorld, options: HistoryOptions): Generator<AvancementDuCalcul, Chronicle> {
  return chroniqueDe(carte, yield* simulerLHistoire(carte, options), options);
}

/** Une histoire simulée, et ce qui s'est relevé en chemin. */
export interface HistoireSimulee {
  sim: Simulation;
  releve: ReturnType<typeof releverLesMoeurs> | null;
}

/** La seule simulation, avant tout récit : le garde-fou du présent libre (V4-266) la juge avant d'en tirer la chronique. */
export function* simulerLHistoire(carte: AbstractWorld, options: Pick<HistoryOptions, "years" | "instantane">): Generator<AvancementDuCalcul, HistoireSimulee> {
  // V4-362 : au réglage « mobiles », les mœurs des villes se relèvent en chemin, sans rien changer à la simulation.
  const releve = ontDesMobiles(carte.personnes) ? releverLesMoeurs() : null;
  const sim = yield* runSimulationParSiecles(carte, { years: options.years, instantane: options.instantane === true, ...(releve ? { onYear: releve.noter } : {}) });
  return { sim, releve };
}

/** La chronique d'une histoire déjà simulée : le tamis, puis tout ce qui se tire du journal après coup. */
export function chroniqueDe(carte: AbstractWorld, { sim: histoire, releve }: HistoireSimulee, options: Pick<HistoryOptions, "plafond"> = {}): Chronicle {
  // V4-266 : au présent libre, tout ce qui suit lit le monde que l'histoire a produit, pas celui de la carte.
  const { world, sim } = carte.presentLibre ? mondeDuPresent(carte, histoire) : { world: carte, sim: histoire };
  const presentYear = world.presentYear;
  // V4-37 — la langue de chaque peuple, et les noms que des villes ont perdus avec leur maître.
  const langues = languesDuMonde(world);
  const renommages = renommagesDesVilles(sim, world, langues);
  sim.journal.push(...renommages);

  const climate = presentClimate(sim.state.climat.series);
  // Le tamis (V3.2-193), puis l'ordre chronologique.
  const gardes = sift(sim.journal, mondeDuTamis(world, sim.startYear), options.plafond ?? PLAFOND_PAR_DEFAUT);
  // V4-360 : la cause d'un grand donjon se lit toujours dans la frise.
  const venues = venuesDesGrandsDonjons(sim.state.puissances && puissancesAuPresent(sim.state, sim.monde));
  if (venues.size > 0) sim.journal.forEach((e, k) => void (e.kind === "power_rise" && venues.has(idOf(e)) && !gardes.includes(k) && gardes.push(k)));
  const kept = gardes
    .map((index) => ({ event: sim.journal[index], index }))
    .sort((x, y) => x.event.year - y.event.year || KIND_ORDER[x.event.kind] - KIND_ORDER[y.event.kind] || x.index - y.index)
    .map((x) => toHistoryEvent(x.event));
  const finsDeRegne = new Map<string, number[]>();
  for (const e of sim.journal) if (e.kind === "ruler_death") finsDeRegne.set(e.stateId, [...(finsDeRegne.get(e.stateId) ?? []), e.year]);
  const naissances = new Map(sim.state.states.flatMap((s) => (s.naissance === null ? [] : [[s.id, s.naissance] as const])));
  const lineages = simulateLineages(world, { presentYear, events: kept }, langues, finsDeRegne, tronesDeLHistoire(sim), naissances);
  // V3.2-200 — les figures, après coup, sur tout le journal (une figure vivante naît souvent d'un événement récent que le tamis écarte) ;
  // au plus une pour dix entrées de frise, et la frise nomme celles dont l'événement est gardé.
  const mondeFigures = mondeDesFigures(world, sim.state.states, lineages, langues, especesDuMonde(world), releve?.moeursDe(sim.monde.siteIds));
  if (personnesDecident(world.personnes)) signerLesUsurpations(lineages, sim.journal, mondeFigures);
  const figures = figuresOf(
    sim.journal,
    mondeFigures,
    kept.length,
  );
  // V3.2-199 — les légendes, après coup : la religion de chaque ville et de chaque État au présent.
  const religionDeVille = new Map(world.sites.flatMap((s) => (s.religionId ? [[s.id, s.religionId] as const] : [])));
  const legends = legendesOf(sim.journal, {
    seed: world.seed,
    presentYear,
    religionDeVille,
    ...(sim.monde.longevif ? { oubliDeVille: new Map(sim.monde.siteIds.map((id, i) => [id, oubliDeLaVille(sim.state, sim.monde, i)])) } : {}),
    religionDEtat: new Map(world.states.flatMap((s) => (religionDeVille.has(s.capitalSiteId) ? [[s.id, religionDeVille.get(s.capitalSiteId)!] as const] : []))),
    figures,
  });

  const pastStates = sim.state.states
    // V4-266 : un État de la carte que l'histoire n'a jamais fait naître n'est pas un royaume disparu.
    .filter((s) => s.passe && !(world.presentLibre && s.naissance === null && s.capitales.length === 0))
    .map((s) => ({
      id: s.id,
      name: s.name,
      cultureId: s.cultureId,
      capitalSiteId: s.capitales[0]?.[1] ?? s.capitalSiteId,
      foundedYear: s.naissance,
      endYear: s.mort,
      endCause: s.causeDeMort,
      capitals: s.capitales.map(([year, siteId]) => ({ year, siteId })),
      peakYear: s.etendueMaxAnnee,
      peakSiteIds: [...s.etendueMaxVilles],
    }));
  // V4-42 — qui pratiquait la magie, d'après la place qu'elle tient là où chaque vie s'est jouée.
  const rangDe = new Map(sim.monde.siteIds.map((id, i) => [id, i]));
  const mages = magesDeLHistoire(world.seed, figures, pastStates, (id) => sim.state.puissances?.magie[rangDe.get(id) ?? -1]);
  const artefacts = artefactsOf(figures, pastStates, { annees: presentYear - sim.startYear, villes: world.sites.length }, new Set(mages));
  const resume = avecLesVivres(world, resumeDeLHistoire(sim, world, climate));
  // V4-43 — les lieux d'aventure, après coup, sur les seuls faits gardés : la cause de chacun se lit dans la frise.
  // V4-360 : et les grands donjons, que creusent les puissances en place.
  const places = avecLesGrandsDonjons(lieuxDAventureOf(world, { events: kept, ruins: resume.ruins, pastStates }), { world, powers: resume.present?.powers, ruins: resume.ruins });
  // V4-45 — les faits que deux camps se racontent autrement (ceux de la frise, et ceux dont une légende est née), et les noms effacés.
  const enLegende = new Set(legends.map((l) => l.factId));
  const accounts = faitsDesDeuxCamps([...new Map([...kept, ...sim.journal.filter((e) => enLegende.has(idOf(e))).map(toHistoryEvent)].map((e) => [idOf(e), e])).values()], enLegende);
  const erased = effacementsOf(world, { events: kept, lineages, places });
  return {
    startYear: sim.startYear,
    presentYear,
    events: kept,
    dropped: sim.journal.length - kept.length,
    notes: notesDeCause(sim.journal, gardes, presentYear),
    lineages,
    figures,
    legends,
    climate,
    summary: { ...resume, figures: figures.map(figureEnResume), legends: legends.map(legendeEnResume), artefacts: artefacts.map(artefactEnResume), mages, places: places.map(lieuEnResume), ...(releve ? { seats: figures.flatMap((f) => (f.siege ? [siegeEnResume(f.id, f.siege)] : [])) } : {}), ...(personnesDecident(world.personnes) ? { decided: figures.flatMap((f) => (f.raisons ?? []).map(([id, r]): [string, number] => [id, RAISONS.indexOf(r)])) } : {}), accounts, erased, tongues: [...langues], oldNames: renommages.map((r) => [r.siteId, r.year, r.from]) },
    wealth: richessesDuPresent(sim.state, sim.monde, world.presentLibre ? sim.state.population.pop : undefined),
    ...(world.presentLibre ? { world } : {}),
    pastStates,
    artefacts,
    ...(sim.instantane ? { instantane: versInstantane(sim.instantane) } : {}),
  };
}
