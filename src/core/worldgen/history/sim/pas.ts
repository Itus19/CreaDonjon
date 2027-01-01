import { deriveSeed } from "../../seed";
import { CLES_DE_TRACES } from "../../reponses";
import type { AbstractWorld } from "../../world";
import { COUCHES, graineDeLAnnee, rngOf, tirage, type Couche } from "./couches";
import { initialState, type WorldSimState } from "./etat";
import { finishGuerres, stepGuerres, travailGuerres, type TravailGuerres } from "./guerres";
import { stepRevoltes, travailRevoltes, type TravailRevoltes } from "./revoltes";
import { stepConvergence, travailConvergence, type TravailConvergence } from "./convergence";
import type { HistoryEvent } from "../simulate";
import { appliquerLesFaits, relierLesGreniers, sansEffet, type EffetsDesFaits, type FaitQuiPese } from "./faits";
import { importanceOf, relierLesCauses, type Cause, type CartePourLesCauses, type ContexteImportance, type SimEvent } from "./journal";
import { finishClimat, stepClimat } from "./climat";
import { finishRecoltes, stepRecoltes, travailRecoltes, type TravailRecoltes } from "./recoltes";
import { indexerMonde, type MondeSim } from "./monde";
import { succeder, veillerSurLeTrone, type OutilsDuTrone } from "./successions";
import { successionsInitiales } from "./trones";
import type { LoiDeSuccession } from "../../succession";
import { assurerTaillePolitique, planPolitique, stepPolitique, travailPolitique, type TravailPolitique } from "./politique";
import { calculerCommerce, finishEconomie, stepEconomie, travailEconomie, type TravailEconomie } from "./economie";
import { regimesInitiaux, stepContestations, travailContestations, type TravailContestations } from "./contestations";
import { stepRegimes } from "./regimes";
import { stepAccords } from "./accords";
import { stepCorps } from "./corps";
import { stepDroit } from "./droit";
import { stepLigues } from "./ligues";
import { stepApprovisionnement } from "./approvisionnement";
import { stepDiplomatie } from "./diplomatie";
import { diplomatieInitiale } from "./pactes";
import { personnesInitiales } from "./decideurs";
import { acceder, cleDuVivant, tenirLeCercle, travailDuPresent, vivreLesSaisons, type PresentDecide } from "./vivants";
import { editsDeDepart, stepEdits } from "./edits";
import { monnaieDeDepart, stepMonnaie } from "./monnaie";
import { finishVice, stepVice, viceDeDepart } from "./vice";
import { debutDeLaConvergence, planPopulation, stepPopulation, travailPopulation, type TravailPopulation } from "./population";
import { languesInitiales, stepLangues, travailLangues, type TravailLangues } from "./langues";
import { travailMigrations } from "./migrations";
import { foiresInitiales } from "./foires";
import { estUnPeuple } from "../../bandes";
import { bandesInitiales, finishBandes, stepBandes } from "./bandes";
import { ligneesInitiales } from "./lignees";
import { religionsInitiales, stepCourants, stepReligions, travailReligions, type TravailReligions } from "./religions";
import { routesInitiales, stepRoutes } from "./routes";
import { lireLaParente, stepParente, travailParente, type TravailParente } from "./parente";
import { financesInitiales } from "./coffres";
import { stepEnvers } from "./envers";
import { compterLesRefugies, depenser } from "./finances";
import { enversInitial } from "./silence";
import { foyersInitiaux } from "./foyers";
import { LOIS_DE_FAMILLE, type LoiDeFamille } from "../../parente";
import { completerLesIntimes, completerLesValeurs, moeursInitiales, stepMoeurs, travailMoeurs, type TravailMoeurs } from "./moeurs";
import { keeperDansLHistoire } from "./detenteurs";
import { ANS_APRES_LE_RAPPEL, CHANCE_DU_RAPPEL, magieCourante, RAPPEL_PERMIS, type Savoir } from "../../savoirs";
import { placeDeLaMagie } from "../../puissances";
import { cranDuRang, jugementsDeLAnnee, PRATIQUES_JUGEES_PAR_LA_SIMULATION } from "./scandales";
import { oter, reponsesInitiales, savoirsQuiPartent, stepReponses, travailReponses, type TravailReponses } from "./reponses";
import { puissancesInitiales, stepPuissances, travailPuissances, type TravailPuissances } from "./puissances";
import { stepRecettes } from "./recettes";
import { stepViolences, travailViolences, violencesInitiales, type TravailViolences } from "./violences";
import { societeInitiale, stepSociete, travailSociete, type TravailSociete } from "./societe";
import { maisonPermise } from "../../guilde";
import { guildeDeLAnnee, stepGuilde } from "./guilde";
import { stepTravail } from "./basculesDuTravail";
import { servitudeInitiale, stepServitude, travailServitude, type TravailServitude } from "./servitude";
import { planDesTerres, poserLesTerres, stepTerres, terresInitiales, type TravailTerres } from "./terres";
import { finishNature, natureInitiale, stepNature, travailNature, type TravailNature } from "./nature";
import { finishCatastrophes, stepCatastrophes, travailCatastrophes, type TravailCatastrophes } from "./catastrophes";

/**
 * V3.2-186 (ADR 0137, spec §5) — Le pas annuel. Chaque année, les couches
 * passent dans l'ordre de `COUCHES`, chacune avec son propre générateur
 * (`rngOf`) ; les guerres imposées par la carte tombent à leur date, quelles
 * que soient les couches actives.
 *
 * Pur et déterministe : même monde, même durée, mêmes couches, même journal.
 */

/** Un règne dure de 5 à 40 ans. */
const REIGN_MIN = 5;
const REIGN_SPREAD = 36;

export interface SimulationOptions {
  /** Durée simulée, de 10 à 2 000 ans. */
  years: number;
  /** Couches actives (toutes par défaut) ; pour les tests et l'aperçu. */
  couches?: readonly Couche[];
  /** Appelé à la fin de chaque année simulée ; pour les tests et l'aperçu. */
  onYear?: (state: WorldSimState, year: number) => void;
  /** V3.2-189 — si fourni, reçoit le temps passé dans chaque couche (ms) ; pour l'aperçu. */
  chrono?: Partial<Record<Couche, number>>;
  /** V3.2-196 — garder une copie de l'état au présent (`instantane`), pour la suite de l'histoire. */
  instantane?: boolean;
  /** V3.2-196 (tests) — continuer tant d'années au-delà du présent, convergence coupée, avant d'écrire ce qui dure encore. */
  anneesApres?: number;
  /** V4-44 (tests) — la même loi de succession pour tous les royaumes. */
  loiDeSuccession?: LoiDeSuccession;
}

export interface Simulation {
  startYear: number;
  /** Nombre d'années simulées. */
  stepped: number;
  state: WorldSimState;
  /** Tout ce qui s'est passé, dans l'ordre où le moteur l'a vécu, sans plafond. */
  journal: SimEvent[];
  /** Le monde indexé de la simulation (V3.2-190 : la richesse du présent s'y lit par ville). */
  monde: MondeSim;
  /** V3.2-196 — l'état au présent, si demandé (`instantane`), et la longueur du journal à ce moment. */
  instantane?: WorldSimState;
  journalAuPresent?: number;
}

interface Context {
  world: AbstractWorld;
  /** V3.2-187 — le monde indexé (villes, régions, volcans, voisinages), calculé une fois. */
  monde: MondeSim;
  travail: TravailRecoltes;
  travailCatastrophes: TravailCatastrophes;
  travailPopulation: TravailPopulation;
  travailEconomie: TravailEconomie;
  travailPolitique: TravailPolitique;
  travailGuerres: TravailGuerres;
  travailRevoltes: TravailRevoltes;
  travailConvergence: TravailConvergence;
  travailReligions: TravailReligions;
  travailMoeurs: TravailMoeurs;
  travailReponses: TravailReponses;
  travailTerres: TravailTerres;
  travailViolences: TravailViolences;
  travailServitude: TravailServitude;
  travailSociete: TravailSociete;
  travailPuissances: TravailPuissances;
  travailContestations: TravailContestations;
  travailParente: TravailParente;
  travailLangues: TravailLangues;
  /** V4-36 — le journal en cours : la couche des réponses y lit les crises de l'année. */
  journal: readonly SimEvent[];
  /** V4-44 (tests) — la même loi de succession pour tous. */
  loiDeSuccession?: LoiDeSuccession;
  travailNature: TravailNature;
  avecEconomie: boolean;
  avecRecoltes: boolean;
  /** V4-220 — les faits de la partie en attente ; vide pour une histoire d'avant le présent. */
  faits: readonly FaitQuiPese[];
  effets: EffetsDesFaits;
  emit: (event: HistoryEvent, cause?: Cause) => void;
}

type Step = (state: WorldSimState, year: number, ctx: Context) => void;

/**
 * V4-344 — le rappel d'un souverain mort, une fois par règne : sa capitale a
 * une magie courante, y rappeler un mort n'est pas mis au ban, et le sort
 * réussit (et le mort l'accepte) selon la place de la magie. Il vit alors
 * encore quelques années.
 */
const MAGIE_BANNIE = CLES_DE_TRACES.indexOf("magic_ban");
const RANG_DU_RAPPEL = PRATIQUES_JUGEES_PAR_LA_SIMULATION.indexOf("raise_dead");
export function rappelerLeSouverain(state: WorldSimState, monde: MondeSim, e: number, year: number, seed: number): boolean {
  const s = state.states[e]!;
  if (s.rappele === s.reignOrdinal) return false;
  const capitale = s.capitales.at(-1)?.[1];
  const c = capitale === undefined ? -1 : monde.siteIds.indexOf(capitale);
  if (c < 0 || !state.sites[c]!.founded) return false;
  const magie = state.puissances?.magie[c] ?? 0;
  const bannie = (state.reponses?.traces[c] ?? []).some((x) => x[0] === MAGIE_BANNIE);
  if (!magieCourante(magie, bannie)) return false;
  // Sans mœurs (une histoire d'avant elles), personne ne juge le rappel.
  if (state.moeurs && !RAPPEL_PERMIS.has(cranDuRang(jugementsDeLAnnee(state, monde, c, year)[RANG_DU_RAPPEL]!))) return false;
  const graine = deriveSeed(graineDeLAnnee(seed, "regnes", year), "rappels");
  const place = placeDeLaMagie(magie) === "everywhere" ? "everywhere" : "known";
  if (tirage(graine, e, 0) >= CHANCE_DU_RAPPEL[place]) return false;
  const [min, max] = ANS_APRES_LE_RAPPEL;
  s.rappele = s.reignOrdinal;
  s.reignEnd = year + min + Math.floor(tirage(graine, e, 1) * (max - min + 1));
  return true;
}

/** V4-341 : un règne qu'un coup de force a fini dit lequel. */
const renverse = (coup: string | undefined): Cause | undefined => (coup === undefined ? undefined : { kind: "contestation", because: [coup] });

const regnes: Step = (state, year, { world, monde, travailPolitique, travailContestations, travailGuerres, travailParente, loiDeSuccession, emit, effets }) => {
  const trone: OutilsDuTrone = { graine: graineDeLAnnee(world.seed, "regnes", year), monde, politique: travailPolitique, guerres: travailGuerres, emit, ...(loiDeSuccession ? { loi: loiDeSuccession } : {}), ...(monde.parente === "alive" ? { filiation: (i) => lireLaParente(state, monde, travailParente, i, year, travailPolitique.enGuerre).parente.descent } : {}) };
  if (state.successions) assurerTaillePolitique(state, monde, travailPolitique);
  const rng = rngOf(world.seed, "regnes", year);
  // Un État né d'un partage cette année entre dans la liste, et tire son premier règne.
  for (let e = 0; e < state.states.length; e++) {
    const s = state.states[e];
    if (!s.founded) continue;
    // V4-220 : un souverain mort en jeu finit son règne ici, par la même porte qu'une mort de l'histoire.
    const tue = effets.souverains.get(e);
    // V4-364 : près du personnage, un règne finit avec une vie, jamais à une date tirée d'avance ; un coup de force le renverse toujours.
    const present = monde.personnes?.present?.par.has(cleDuVivant("throne", s.id)) ? monde.personnes.present : undefined;
    const fini = s.reignEnd === year && (!present || travailContestations.coups.has(e));
    // V4-344 (§8.7) : là où la magie est courante, la cour tente de rappeler son souverain ; la succession ne s'ouvre qu'à l'échec ou au refus.
    if ((present ? tue?.kind === "vie_du_monde" : s.reignEnd === year && !tue) && !travailContestations.coups.has(e) && monde.savoirs === "alive" && rappelerLeSouverain(state, monde, e, year, world.seed)) {
      if (present) present.par.get(cleDuVivant("throne", s.id))!.retour = s.reignEnd!;
      emit({ kind: "ruler_raised", year, stateId: s.id, rulerOrdinal: s.reignOrdinal, siteId: s.capitales.at(-1)![1] }, { kind: "savoir", because: [] });
      continue;
    }
    if (fini || tue) {
      emit({ kind: "ruler_death", year, stateId: s.id, rulerOrdinal: s.reignOrdinal }, tue ?? renverse(travailContestations.coups.get(e)));
      s.reignOrdinal += 1;
      s.reignEnd = null;
      // V4-44 : la loi du royaume dit qui hérite, et ce que cela coûte.
      succeder(state, e, year, trone);
      if (present) acceder(state, present, e, year, state.successions?.trones[e]?.trouble?.depuis === year && state.successions.trones[e]!.trouble!.genre === 1);
      if (state.successions) assurerTaillePolitique(state, monde, travailPolitique);
      if (!s.founded) continue;
    } else veillerSurLeTrone(state, e, year, trone);
    if (s.reignEnd === null) {
      const duree = REIGN_MIN + rng.nextInt(REIGN_SPREAD);
      // V4-41 : on règne à la mesure de sa vie, jamais au-delà.
      const vie = s.cultureId === null ? undefined : monde.regnes.get(s.cultureId);
      s.reignEnd = year + (vie ? Math.min(vie.max, Math.max(1, Math.round(duree * vie.facteur))) : duree);
    }
  }
};

// V3.2-191 : les guerres se déclarent, se jouent année par année et finissent par une paix qui a des effets.
// V3.2-191 (troisième partie) : puis les révoltes, les sécessions et les effondrements, avec la même graine.
const guerres: Step = (state, year, { world, monde, travailPolitique, travailGuerres, travailRevoltes, emit }) => {
  const graine = graineDeLAnnee(world.seed, "guerres", year);
  stepGuerres(state, year, graine, monde, travailPolitique, travailGuerres, emit);
  stepRevoltes(state, year, graine, monde, travailPolitique, travailGuerres, travailRevoltes, emit);
};

const climat: Step = (state, year, { world, monde, emit }) => stepClimat(state, year, rngOf(world.seed, "climat", year), monde, emit);

const recoltes: Step = (state, year, { world, monde, travail, travailEconomie, avecEconomie, emit, effets }) => {
  // V3.2-190 : avec l'économie, la nourriture ne voyage que par les liens ouverts, au prorata de leur volume.
  if (avecEconomie) calculerCommerce(state, year, monde, travailEconomie);
  stepRecoltes(state, year, graineDeLAnnee(world.seed, "recoltes", year), monde, travail, emit, avecEconomie ? travailEconomie : undefined);
  relierLesGreniers(state, effets.greniers, monde);
};

// V4-341 : là où les finances vivent, chaque État tient ses comptes d'après son impôt, son armée et ses postes.
const economie: Step = (state, year, { monde, travailEconomie, travailPolitique: tp, avecRecoltes, emit }) =>
  stepEconomie(state, year, monde, travailEconomie, emit, avecRecoltes, state.finances ? (e, m) => depenser(state, year, monde, tp, e, m, emit) : undefined);

// V4-214 : ce que le trafic de l'année laisse sur les chemins ; après l'économie (le volume) et la population (les passages).
const routes: Step = (state, year, { world, monde, travailEconomie, travailPopulation: t, emit }) =>
  stepRoutes(state, year, graineDeLAnnee(world.seed, "routes", state.startYear), monde, travailEconomie, t.migrations, emit);
// V4-48 : la monnaie et la dette, sur le trésor et le commerce de l'année ; sans l'économie, il n'y a rien à compter.
const monnaie: Step = (state, year, { monde, travailEconomie, travailPolitique, avecEconomie, emit }) => {
  if (avecEconomie) stepMonnaie(state, year, monde, travailEconomie, travailPolitique, emit);
};

// V4-87 : les édits, sur la faim, la guerre et la dette de l'année ; la graine ne départage que des denrées équivalentes.
const edits: Step = (state, year, { world, monde, travailEconomie, travailPolitique, avecEconomie, emit }) => {
  if (avecEconomie) stepEdits(state, year, graineDeLAnnee(world.seed, "edits", year), monde, travailEconomie, travailPolitique, emit);
};

// V4-217 : les drogues et les commerces du vice, après la dette de l'année (elle pousse à les taxer) ; sans l'économie, ni misère ni trafic à lire.
const vice: Step = (state, year, { world, monde, travailEconomie, travailPolitique, avecEconomie, emit }) => {
  if (avecEconomie) stepVice(state, year, world.seed, monde, travailEconomie, travailPolitique, emit);
};

// V4-216 : les bandes, sur le trafic et la garde de l'année ; avant la politique, qui met ses tableaux à la taille d'un État né d'une bande.
const bandes: Step = (state, year, { world, monde, travailEconomie: eco, travailPopulation: t, travailPolitique: tp, travailGuerres: tg, emit }) =>
  stepBandes(state, year, graineDeLAnnee(world.seed, "bandes", year), { monde, eco, migrations: t.migrations, tp, tg, emit });

const catastrophes: Step = (state, year, { world, monde, travailCatastrophes: travail, emit }) =>
  stepCatastrophes(state, year, rngOf(world.seed, "catastrophes", year), graineDeLAnnee(world.seed, "catastrophes", year), monde, travail, emit);

// V4-40 : les terres, avant tout ce qui lit la capacité et les bois ; l'état des pluies de l'année est déjà connu.
const terres: Step = (state, year, { world, monde, travailTerres: t, emit }) => stepTerres(state, year, graineDeLAnnee(world.seed, "terres", year), monde, t, emit);

const population: Step = (state, year, { monde, travailPopulation: travail, emit }) => stepPopulation(state, year, monde, travail, emit);

// V4-79 : la nature, après la population (la faim et les gens de l'année sont connus) ; elle réagit, elle ne tire aucun dé.
const nature: Step = (state, year, { monde, travailNature: t, emit }) => stepNature(state, year, monde, t, emit);

const politique: Step = (state, year, { world, monde, travailPolitique: travail, travailContestations: t, travailReligions, travailGuerres, emit }) => {
  const graine = graineDeLAnnee(world.seed, "politique", year);
  stepPolitique(state, year, monde, travail, emit, graine);
  // V4-277 : les régimes et les lois contestées, une fois la stabilité de l'année connue ; rien si le monde est au réglage simple.
  stepContestations(state, year, graine, monde, t, travail, emit);
  // V4-279 : les pactes, sur la force et les guerres de l'année ; rien au réglage simple.
  stepDiplomatie(state, year, graine, travail, emit);
  stepApprovisionnement(state, year, graine, monde, travail, emit);
  stepAccords(state, year, graine, monde, travail, emit);
  stepCorps(state, year, graine, monde, travail, travailReligions.centres, emit);
  stepLigues(state, year, graine, monde, travail, travailGuerres, emit);
  stepDroit(state, year, graine, monde, travail, emit);
};

// V3.2-192 : la convergence passe en dernier dans l'année, avec sa propre graine.
const convergence: Step = (state, year, { world, monde, travailPolitique, travailGuerres, travailConvergence, emit }) =>
  stepConvergence(state, year, graineDeLAnnee(world.seed, "convergence", year), monde, travailPolitique, travailGuerres, travailConvergence, emit);

// V3.2-199 : les religions, après les guerres (les maîtres de l'année sont connus), avant la convergence.
const religions: Step = (state, year, { world, monde, travailReligions: t, emit }) => stepReligions(state, year, graineDeLAnnee(world.seed, "religions", year), monde, t, emit);

// V4-35 : les mœurs, après les religions (la foi et le maître de l'année sont connus) ; la carte n'en dit rien, la convergence ne les touche pas.
const moeurs: Step = (state, year, { world, monde, travailMoeurs: t, travailParente, travailPolitique: tp, emit }) => {
  stepMoeurs(state, year, graineDeLAnnee(world.seed, "moeurs", year), monde, t);
  // V4-328 : ce que les valeurs et la vie de la ville font à ses maisons ; rien si le monde est au réglage simple.
  stepParente(state, year, monde, travailParente, tp.enGuerre, emit);
};

// V4-36 : les réponses aux crises, en dernier : elles lisent ce que toute l'année a écrit. Les faits du règlement (convergence) n'en sont pas.
const reponses: Step = (state, year, { world, monde, travailReponses: t, journal, emit }) => stepReponses(state, year, graineDeLAnnee(world.seed, "reponses", year), monde, t, journal, emit);

// V4-42 : les puissances et la magie, avant les réponses : on répond la même année à un sortilège qui a mal tourné.
const puissances: Step = (state, year, { world, monde, travailPuissances: t, journal, emit }) => stepPuissances(state, year, graineDeLAnnee(world.seed, "puissances", year), monde, t, journal, emit);

// V4-50 : les violences, après les réponses : elles lisent les guerres et les malheurs de l'année, et les traces qui désignent des coupables.
const violences: Step = (state, year, { world, monde, travailViolences: t, travailGuerres, travailContestations: tc, travailPolitique: tp, journal, emit }) => {
  const graine = graineDeLAnnee(world.seed, "violences", year);
  stepViolences(state, year, graine, monde, travailGuerres.murailles, t, journal, emit);
  // V4-338 : ce que les interdits deviennent, les rafles et ce qui sort au jour ; rien au réglage simple.
  stepEnvers(state, year, graine, monde, tc, tp, journal, t.debutDuJournal, emit);
};

// V4-219 : la servitude, après les violences : elle lit les villes cédées, les paix et les réponses de l'année.
const servitude: Step = (state, year, { world, monde, travailServitude: t, journal, emit }) =>
  stepServitude(state, year, graineDeLAnnee(world.seed, "servitude", year), world.seed, monde, t, journal, emit);

// V4-39 : la société, après la servitude : elle lit les réponses et les villes prises de l'année.
const societe: Step = (state, year, { world, monde, travailSociete: t, travailPolitique: tp, journal, emit }) => {
  // V4-352 : ce que les pouvoirs et la guilde font aux maisons d'aventure ; rien sans le réglage.
  const guilde = maisonPermise(monde.guilde) ? guildeDeLAnnee(state, monde, year) : undefined;
  stepSociete(state, year, graineDeLAnnee(world.seed, "societe", year), monde, t, journal, emit, guilde);
  if (guilde) stepGuilde(state, year, monde, t, journal, guilde, emit);
  // V4-333 : ce que l'année fait au travail ; rien si le monde est au réglage simple.
  stepTravail(state, year, monde, tp.enGuerre, emit);
};

// V4-52 : la vie des courants, une fois l'année écrite : une crise, une succession, une conquête peuvent en faire naître un.
const courants: Step = (state, year, { world, monde, travailReligions: t, journal, emit }) => stepCourants(state, year, graineDeLAnnee(world.seed, "courants", year), monde, t, journal, emit);

// V4-380 : les langues, une fois l'année écrite : elles lisent les gens, la cour, le négoce, la foi et l'école, et rien ne les lit. Sans dé ; rien hors du réglage « nées du monde ».
const langues: Step = (state, year, { monde, travailEconomie: eco, travailLangues: t, emit }) => stepLangues(state, year, monde, eco, t, emit);

// V5-38 : les recettes de sorts, tous les dix ans, sur la magie et les gens de l'année ; rien ne les lit. Rien sans catalogue.
const recettes: Step = (state, year, { world, monde }) => stepRecettes(state, year, world.seed, monde);

const STEPS: Record<Couche, Step> = { climat, terres, catastrophes, recoltes, population, nature, economie, routes, bandes, monnaie, edits, vice, politique, regnes, guerres, religions, moeurs, puissances, reponses, violences, servitude, societe, courants, langues, recettes, convergence };

/** Les guerres de la carte, à leur date : des faits imposés, hors des couches. */
function ancres(year: number, { world, emit }: Context, startYear: number): void {
  for (const war of world.anchors) {
    if (war.startYear !== year || war.startYear < startYear) continue;
    emit({ kind: "war", year, endYear: war.endYear, attackers: [...war.attackers], defenders: [...war.defenders], name: war.name, imposed: true });
  }
}

/**
 * V3.2-197 — où en est la simulation, à la fin de chaque siècle : l'année qui
 * vient de finir, les bornes, et le nombre d'événements du journal par genre
 * depuis le début. Le noyau ne sait pas qui l'écoute (un Web Worker, ou le fil
 * principal par tranches).
 */
export interface AvancementDuCalcul {
  annee: number;
  debut: number;
  fin: number;
  parGenre: Record<string, number>;
  /** V4-266 — l'essai en cours, quand un présent libre a dû être rejoué (à partir de 2 ; un de plus que les essais permis : le présent de la carte). */
  essai?: number;
}

/** Les années entre deux avancements. */
export const ANNEES_PAR_TRANCHE = 100;

/** Mène un calcul par tranches jusqu'au bout, sans rien écouter. */
export function aLaFin<R>(calcul: Generator<AvancementDuCalcul, R>): R {
  for (;;) {
    const pas = calcul.next();
    if (pas.done) return pas.value;
  }
}

export function runSimulation(world: AbstractWorld, options: SimulationOptions): Simulation {
  return aLaFin(runSimulationParSiecles(world, options));
}

/** La même simulation, rendue siècle par siècle (V3.2-197) : même résultat que `runSimulation`. */
export function* runSimulationParSiecles(carte: AbstractWorld, options: SimulationOptions): Generator<AvancementDuCalcul, Simulation> {
  // V4-266 : au présent libre, rien n'impose une guerre datée entre deux États qui ont pu tomber.
  const world: AbstractWorld = carte.presentLibre ? { ...carte, anchors: [] } : carte;
  const { years } = options;
  if (!Number.isInteger(years) || years < 10 || years > 2_000) {
    throw new RangeError("La durée simulée doit être un entier de 10 à 2 000 ans");
  }
  const actives = new Set(options.couches ?? COUCHES);
  if (world.presentLibre) actives.delete("convergence");
  const monde = indexerMonde(world);
  // V4-40 : dans le passé, la terre dit ce que chaque ville nourrit ; les villes du départ le savent déjà.
  const planTerres = actives.has("terres") ? planDesTerres(world, monde, years, debutDeLaConvergence(world.presentYear, years)) : null;
  if (planTerres) monde.capacite.set(planTerres.passe);
  const plan = planPopulation(world, monde, years);
  const state = initialState(world, years, monde, plan, planPolitique(world, monde, years, plan));
  // V3.2-199 : les religions de la carte, quand elle en a et que la couche est active.
  const religionsDuDepart = actives.has("religions") ? religionsInitiales(world, monde, state.states.length) : undefined;
  if (religionsDuDepart) state.religions = religionsDuDepart;
  if (actives.has("moeurs")) state.moeurs = moeursInitiales(world, monde, state, { penchants: true });
  if (actives.has("routes")) state.routes = routesInitiales(state, monde);
  if (actives.has("bandes")) state.bandes = bandesInitiales();
  if (actives.has("reponses")) state.reponses = reponsesInitiales(monde);
  if (actives.has("terres")) state.terres = terresInitiales(monde);
  if (actives.has("violences")) state.violences = violencesInitiales(monde);
  if (actives.has("servitude")) state.servitude = servitudeInitiale(world, monde, state);
  if (actives.has("societe")) state.societe = societeInitiale(monde);
  if (actives.has("politique") && actives.has("regnes")) state.successions = successionsInitiales();
  if (actives.has("monnaie")) state.monnaie = monnaieDeDepart(state.states.length);
  if (actives.has("edits")) state.edits = editsDeDepart(state.states.length);
  if (actives.has("politique") && monde.politique === "alive") state.regimes = regimesInitiaux();
  if (actives.has("moeurs") && monde.parente === "alive") state.foyers = foyersInitiaux(monde.siteIds.length);
  if (actives.has("politique") && monde.diplomatie === "alive") state.diplomatie = diplomatieInitiale();
  if (monde.personnes) state.personnes = personnesInitiales();
  if (actives.has("violences") && monde.ombre === "alive") state.envers = enversInitial();
  if (actives.has("politique") && actives.has("economie") && monde.finances === "alive") state.finances = financesInitiales();
  if (actives.has("vice")) state.vice = viceDeDepart(monde.siteIds.length);
  if (actives.has("nature")) state.nature = natureInitiale(state, monde);
  if (actives.has("langues") && world.langues === "peoples") state.langues = languesInitiales(world, monde, state);
  const journal: SimEvent[] = [];
  const ctx = contexte(world, monde, state, journal, actives);
  ctx.travailTerres.plan = planTerres;
  if (actives.has("puissances")) state.puissances = puissancesInitiales(state, monde, ctx.travailPuissances);
  ctx.loiDeSuccession = options.loiDeSuccession;

  // V3.2-192 : la fenêtre de convergence, que les couches population, politique et guerres lisent quand la couche est active.
  if (actives.has("convergence")) {
    const tc = ctx.travailConvergence;
    ctx.travailPolitique.convergence = tc.debut;
    ctx.travailPolitique.stricte = tc.stricte;
    ctx.travailPopulation.stricte = tc.stricte;
    ctx.travailPopulation.reglement = tc.reglement;
    ctx.travailServitude.reglement = tc.reglement;
    ctx.travailPopulation.refonder = true;
    ctx.travailReligions.convergence = tc.debut;
    ctx.travailPuissances.convergence = tc.debut;
  } else if (world.presentLibre) {
    sansConvergence(ctx);
    ctx.travailPolitique.libre = true;
  }

  const startYear = state.startYear;
  const parGenre: Record<string, number> = {};
  let comptes = 0;
  for (let year = startYear; year < state.presentYear; year++) {
    unAn(state, year, ctx, actives, startYear, options.chrono);
    options.onYear?.(state, year);
    if ((year - startYear + 1) % ANNEES_PAR_TRANCHE === 0 || year === state.presentYear - 1) {
      for (; comptes < journal.length; comptes++) parGenre[journal[comptes]!.kind] = (parGenre[journal[comptes]!.kind] ?? 0) + 1;
      yield { annee: year, debut: startYear, fin: state.presentYear, parGenre: { ...parGenre } };
    }
  }
  // V3.2-196 : l'instantané du présent, avant que les fins d'histoire n'écrivent ce qui dure encore.
  const instantane = options.instantane ? structuredClone(state) : undefined;
  const journalAuPresent = journal.length;
  // V3.2-196 (tests) : l'histoire qui continue au-delà du présent, convergence coupée, avec le même contexte.
  if (options.anneesApres) {
    sansConvergence(ctx);
    actives.delete("convergence");
    for (let k = 0; k < options.anneesApres; k++) {
      unAn(state, state.presentYear + k, ctx, actives, startYear);
      options.onYear?.(state, state.presentYear + k);
    }
  }
  if (actives.has("climat")) finishClimat(state, monde, ctx.emit);
  if (actives.has("catastrophes")) finishCatastrophes(state, monde, ctx.emit);
  if (actives.has("recoltes")) finishRecoltes(state, monde, ctx.emit);
  if (actives.has("nature")) finishNature(state, monde, ctx.emit);
  if (actives.has("economie")) finishEconomie(state, ctx.emit);
  if (actives.has("vice")) finishVice(state, monde, ctx.emit);
  if (actives.has("guerres")) finishGuerres(state, ctx.emit);
  if (actives.has("bandes")) finishBandes(state, monde, ctx.emit);
  // V4-223 : les ruines et les exodes reliés au fléau qui les a causés, une fois tous les fléaux écrits.
  relierLesCauses(journal, carteDesCauses(monde, state));
  return { startYear, stepped: state.presentYear - startYear, state, journal, monde, ...(instantane ? { instantane, journalAuPresent } : {}) };
}

/** Le contexte d'une simulation : le monde indexé, les tableaux de travail des couches (recalculés depuis l'état) et l'écriture au journal. */
function contexte(world: AbstractWorld, monde: MondeSim, state: WorldSimState, journal: SimEvent[], actives: ReadonlySet<Couche>): Context {
  // V3.2-193 — ce que l'importance lit de l'état à l'écriture : populations, capitales du moment, cités et États de la carte.
  const indiceDe = new Map(monde.siteIds.map((id, i) => [id, i]));
  const cites = new Set(world.sites.filter((s) => s.settlement.zone !== "bourg").map((s) => s.id));
  const etatsDeLaCarte = new Set(world.states.map((s) => s.id));
  const contexteImportance: ContexteImportance = {
    presentYear: state.presentYear,
    population: (id) => state.population.pop[indiceDe.get(id) ?? -1] ?? 0,
    estCapitale: (id) => state.states.some((s) => s.founded && s.capitalSiteId === id),
    estCite: (id) => cites.has(id),
    // V4-266 : au présent libre, nul État n'est promis au présent ; tous pèsent autant.
    etatDeLaCarte: (id) => world.presentLibre === true || etatsDeLaCarte.has(id),
  };
  const tReligions = travailReligions(world, monde, state);
  const tMoeurs = travailMoeurs(monde, state);
  const tParente = travailParente(world, monde);
  const tReponses: TravailReponses = { ...travailReponses(monde), ...(monde.savoirs === "alive" ? { detenteur: (st: WorldSimState, i: number, savoir: Savoir) => keeperDansLHistoire(st, monde, i, savoir) } : {}) };
  return {
    world,
    monde,
    travail: travailRecoltes(monde),
    travailCatastrophes: travailCatastrophes(monde),
    travailPopulation: travailPopulation(world, state, monde, travailMigrations(monde, state.population.nbParts, tReligions, tMoeurs)),
    travailReligions: tReligions,
    travailMoeurs: tMoeurs,
    travailReponses: tReponses,
    travailTerres: { plan: null },
    travailViolences: travailViolences(monde),
    travailServitude: travailServitude(monde),
    travailSociete: { ...travailSociete(monde), ...(tReponses.detenteur ? { savoirsQuiPartent: (st, i, institution) => savoirsQuiPartent(st, monde, tReponses, i, institution) } : {}) },
    travailPuissances: travailPuissances(world, monde),
    travailContestations: {
      ...travailContestations(world, monde),
      ...(monde.parente === "alive" ? { parenteDe: (i, year, enGuerre) => lireLaParente(state, monde, tParente, i, year, enGuerre) } : {}),
    },
    travailParente: tParente,
    travailLangues: travailLangues(world, monde),
    journal,
    travailNature: travailNature(state),
    travailEconomie: travailEconomie(state, monde),
    travailPolitique: travailPolitique(state, monde),
    travailGuerres: travailGuerres(world, state, monde),
    travailRevoltes: travailRevoltes(monde),
    travailConvergence: travailConvergence(world, state),
    avecEconomie: actives.has("economie"),
    avecRecoltes: actives.has("recoltes"),
    faits: [],
    effets: sansEffet(),
    emit: (event, cause) => {
      const importance = importanceOf(event, contexteImportance);
      journal.push(cause === undefined ? { ...event, importance } : { ...event, importance, cause });
    },
  };
}

/** V4-223 — la région et l'État de la carte de chaque ville, pour `relierLesCauses`. */
function carteDesCauses(monde: MondeSim, state: WorldSimState): CartePourLesCauses {
  const indice = new Map(monde.siteIds.map((id, i) => [id, i]));
  const villes = new Map(monde.regionIds.map((id, r) => [id, monde.regionVilles[r].map((i) => monde.siteIds[i])]));
  return {
    regionDe: (id) => {
      const i = indice.get(id);
      return i === undefined ? undefined : monde.regionIds[monde.region[i]];
    },
    etatDe: (id) => state.sites[indice.get(id) ?? -1]?.stateId ?? null,
    villesDe: (r) => villes.get(r) ?? [],
    tenait: (etat, id, annee) => {
      let maitre = -1;
      for (const [y, m] of state.politique.maitres[indice.get(id) ?? -1] ?? []) if (y <= annee) maitre = m;
      return state.states[maitre]?.id === etat;
    },
  };
}

/** Après le présent (V3.2-196, spec §8) : plus de fenêtre de convergence, le présent n'est plus fixé. */
function sansConvergence(ctx: Context): void {
  ctx.travailPolitique.convergence = Infinity;
  ctx.travailPolitique.stricte = Infinity;
  ctx.travailPolitique.libre = false;
  ctx.travailPopulation.convergence = Infinity;
  ctx.travailPopulation.stricte = Infinity;
  ctx.travailPopulation.reglement = Infinity;
  ctx.travailServitude.reglement = Infinity;
  ctx.travailPopulation.refonder = false;
  ctx.travailReligions.convergence = Infinity;
  ctx.travailPuissances.convergence = Infinity;
}

/** Une année : les guerres de la carte à leur date, puis chaque couche active dans l'ordre. */
function unAn(state: WorldSimState, year: number, ctx: Context, actives: ReadonlySet<Couche>, startYear: number, chrono?: Partial<Record<Couche, number>>): void {
  // Un État né l'an dernier a déjà sa place ici : la monnaie, les édits et le vice passent avant la politique et lisent sa
  // capitale. Sans cela, dix fois un an ne vaudraient pas dix ans.
  assurerTaillePolitique(state, ctx.monde, ctx.travailPolitique);
  const debut = ctx.journal.length;
  ctx.travailReponses.debutDuJournal = debut;
  ctx.travailViolences.debutDuJournal = ctx.journal.length;
  ctx.travailServitude.debutDuJournal = ctx.journal.length;
  ctx.travailSociete.debutDuJournal = ctx.journal.length;
  ctx.travailPuissances.debutDuJournal = ctx.journal.length;
  ctx.travailReligions.debutDuJournal = ctx.journal.length;
  ancres(year, ctx, startYear);
  // V4-220 (spec §13.8) — les faits de la partie d'abord : toutes les couches de l'année réagissent à l'état déjà changé.
  // V4-364 : près du personnage, les personnes en place vivent d'abord leurs quatre saisons ; ce qui leur arrive est un fait comme un autre.
  const present = ctx.monde.personnes?.present;
  if (present) tenirLeCercle(state, ctx.monde, present, year);
  const vecus = present ? vivreLesSaisons(state, present, year, ctx.faits) : [];
  ctx.effets = appliquerLesFaits(state, year, vecus.length > 0 ? [...ctx.faits, ...vecus] : ctx.faits, ctx.monde, ctx.emit);
  ctx.travailCatastrophes.portes = ctx.effets.fleaux;
  ctx.travailCatastrophes.desastres = ctx.effets.desastres;
  for (const couche of COUCHES) {
    if (!actives.has(couche)) continue;
    if (chrono === undefined) {
      STEPS[couche](state, year, ctx);
      continue;
    }
    const t = performance.now();
    STEPS[couche](state, year, ctx);
    chrono[couche] = (chrono[couche] ?? 0) + performance.now() - t;
  }
  // V4-277 : l'année finie, ses faits déplacent les régimes.
  if (actives.has("politique")) stepRegimes(state, year, ctx.monde, ctx.travailContestations, ctx.travailPolitique, ctx.journal, debut, ctx.emit);
  // V4-341 : et ses violences ont jeté des gens sur les routes, que leur ville d'accueil compte.
  compterLesRefugies(state, year, ctx.travailContestations, ctx.journal, debut);
  state.year = year + 1;
}

/** Les couches après le présent : toutes, sauf la convergence. */
const COUCHES_APRES: ReadonlySet<Couche> = new Set(COUCHES.filter((c) => c !== "convergence"));

/**
 * V3.2-196 (spec §8, lignes directrices) — un an de plus pour le monde, après
 * le présent : le même pas que l'histoire, convergence coupée, depuis un
 * instantané de l'état. L'instantané reçu n'est pas modifié ; le nouveau est
 * rendu avec les événements de l'année. Une absence de dix ans l'appelle dix
 * fois. Les tableaux de travail des couches se recalculent depuis l'état.
 */
export function avancerDUnAn(instantane: WorldSimState, world: AbstractWorld, year: number, faits: readonly FaitQuiPese[] = []): { state: WorldSimState; events: SimEvent[] } {
  if (year !== instantane.year) throw new RangeError(`L'instantané attend l'année ${instantane.year}, pas ${year}`);
  return avancerDesAnnees(instantane, world, 1, faits);
}

/**
 * Plusieurs années d'affilée (une absence) : le même pas, un contexte
 * construit une seule fois. La mise en route (copie de l'état, index du
 * monde, tableaux de travail) coûte bien plus qu'une année. V4-220 : `faits`, ce qui
 * s'est passé en jeu ; chaque fait passe au pas de son année. V4-364 : `present`, autour de qui l'on joue.
 */
export function avancerDesAnnees(instantane: WorldSimState, world: AbstractWorld, nombre: number, faits: readonly FaitQuiPese[] = [], present?: PresentDecide): { state: WorldSimState; events: SimEvent[] } {
  if (!Number.isInteger(nombre) || nombre < 0) throw new RangeError("Le nombre d'années doit être un entier positif");
  const state = structuredClone(instantane);
  const events: SimEvent[] = [];
  if (nombre === 0) return { state, events };
  const monde = indexerMonde(world);
  // V4-35 : un monde créé avant les mœurs les reçoit ici, d'après les peuples de ses villes.
  state.moeurs ??= moeursInitiales(world, monde, state);
  // V4-49 : un monde plus ancien reçoit ses usages de l'intime d'après ses mœurs.
  completerLesIntimes(world, monde, state);
  // V4-270 : et ses valeurs nouvelles, d'après ses peuples, ses mœurs et son intime.
  completerLesValeurs(world, monde, state);
  // V4-32 : et des lignées, celles de ses peuples du jour.
  state.population.lignees ??= ligneesInitiales(state.population);
  // V4-214 : de même pour les chemins, qui repartent alors de la carte.
  if (state.routes?.genre.length !== monde.liens.a.length) state.routes = routesInitiales(state, monde);
  // V4-215 : et pour les foires.
  if (state.routes.foireDepuis?.length !== monde.siteIds.length) Object.assign(state.routes, foiresInitiales(state));
  // V4-216 : et pour les bandes, qui naissent au fil des années jouées.
  state.bandes ??= bandesInitiales();
  // V4-36 : un monde plus ancien n'a encore rien gardé de ses crises.
  state.reponses ??= reponsesInitiales(monde);
  // V4-40 : et ses terres sont intactes.
  state.terres ??= terresInitiales(monde);
  // V4-50 : et aucune violence n'a encore marqué ses villes.
  state.violences ??= violencesInitiales(monde);
  // V4-219 : et chaque État dit ce qu'il admet, d'après ses mœurs.
  state.servitude ??= servitudeInitiale(world, monde, state);
  // V4-39 : et ses villes n'ont encore fondé aucune institution.
  state.societe ??= societeInitiale(monde);
  // V4-44 : et chaque trône tire sa loi à la première année.
  state.successions ??= successionsInitiales();
  poserLesTerres(state, monde);
  // V4-48 : un monde créé avant la monnaie part d'une bonne monnaie.
  state.monnaie ??= monnaieDeDepart(state.states.length);
  // V4-87 : et ses États n'ont encore rien édicté.
  state.edits ??= editsDeDepart(state.states.length);
  // V4-277 : le réglage peut changer en cours de partie. Éteint, tout ce qu'il gardait s'efface ; allumé, chaque État lit son régime.
  if (monde.politique === "alive") state.regimes ??= regimesInitiaux();
  else {
    delete state.regimes;
    state.bandes = state.bandes.filter((b) => !estUnPeuple(b.genre));
  }
  // V4-330 : de même pour la parenté ; éteinte, ses lois s'effacent avec elle.
  if (monde.parente === "alive") state.foyers ??= foyersInitiaux(monde.siteIds.length);
  else if (state.foyers) {
    delete state.foyers;
    for (let i = 0; i < monde.siteIds.length; i++) for (const loi of Object.keys(LOIS_DE_FAMILLE) as LoiDeFamille[]) oter(state, i, loi);
  }
  // V4-279 : de même pour les pactes.
  // Un instantané du premier lot ne garde pas encore les convois rompus.
  if (monde.diplomatie === "alive") state.diplomatie = { ...diplomatieInitiale(), ...state.diplomatie };
  else delete state.diplomatie;
  // V4-268 : de même pour les personnes ; quand elles ne décident plus, leurs rancunes s'effacent.
  if (monde.personnes) state.personnes ??= personnesInitiales();
  else delete state.personnes;
  // V4-364 : au cran « vivent », les personnes du cercle décident ; ailleurs et aux autres crans, elles penchent.
  if (monde.personnes && present && world.personnes === "vivent") monde.personnes.present = travailDuPresent(present);
  else if (state.personnes) delete state.personnes.vivants;
  // V4-338 : le réglage de l'envers change en cours de partie comme les autres.
  if (monde.ombre === "alive") state.envers ??= enversInitial();
  else delete state.envers;
  // V4-341 : de même pour les finances ; éteintes, le trésor reprend ses comptes d'avant.
  if (monde.finances === "alive") state.finances ??= financesInitiales();
  else delete state.finances;
  // V4-217 : de même pour le vice.
  state.vice ??= viceDeDepart(monde.siteIds.length);
  // V4-79 : de même pour la nature, à l'équilibre avec les gens du jour.
  state.nature ??= natureInitiale(state, monde);
  // V4-380 : le réglage des langues change en cours de partie comme les autres ; allumé, chaque peuple part de la sienne.
  if (world.langues === "peoples") state.langues ??= languesInitiales(world, monde, state);
  else delete state.langues;
  const ctx = contexte(world, monde, state, events, COUCHES_APRES);
  sansConvergence(ctx);
  ctx.faits = faits;
  // V4-42 : et la magie y a la place que ses mœurs lui donnent, sans puissance encore.
  state.puissances ??= puissancesInitiales(state, monde, ctx.travailPuissances);
  for (let k = 0; k < nombre; k++) unAn(state, state.year, ctx, COUCHES_APRES, state.startYear);
  return { state, events };
}
