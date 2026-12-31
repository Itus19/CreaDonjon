import { passageEnCours, passagesDuJour, type GenreDePassage, type RepereDeLAnnee } from "./passages";
import { facteurDuTrone } from "./troneEnVille";
import { assembleeDesEtats } from "./diplomatieEnVille";
import { facteurDesFinances } from "./financesPresentes";
import { causeDeLEvenement, facteurDeLaContestation, semaineDeLAssemblee } from "./politiqueEnVille";
import { SeededRng } from "../dice/rng";
import type { SettlementBlockData, SettlementHistoryPresent, SettlementZone } from "../schemas/blocks/settlement";
import type { OccupantPlaceType } from "./occupants";
import { facteurDeLIntime } from "./intime";
import { facteurDeViolence } from "./violenceEnVille";
import type { RegimeAggregate, RegimeValues } from "./regime";
import { deriveSeed } from "./seed";

/**
 * V3.2-34 — Les événements d'une ville (`specs/vie-du-monde.md` §7, ADR 0115).
 *
 * Un catalogue fermé, en données : chaque type dit son échelle (l'heure ou
 * la semaine), la sorte de lieu où il se produit, son taux de base, ses
 * sensibilités aux agrégats du régime, sa tendance à se cacher, et s'il est
 * un crime. Rien n'est simulé en continu : les événements d'une heure se
 * TIRENT à graine fixe (ville, type, jour, heure), au moment où le jeu fait
 * passer cette heure. Rejouer la même heure redonne les mêmes événements.
 *
 * - **Fréquence** (§7.2) : taux de base × (population en milliers)^1,15
 *   × exp(Σ sensibilité × agrégat / 100), borné à ×0,1 – ×10.
 * - **Visibilité** (§7.3) : l'emprise étouffe et cache ; le laisser-faire
 *   montre. Les événements de la répression elle-même (patrouille, contrôle)
 *   restent visibles et sont plus fréquents sous une forte emprise.
 * - **Arrestation** : jamais tirée seule. Elle suit un crime connu (visible
 *   ou étouffé) à la même heure, avec une probabilité qui monte avec
 *   l'emprise et baisse avec la corruption ; la peine dépend de la gravité et
 *   de l'emprise, et finit toujours (décision 11).
 *
 * Module PUR.
 */

export type EventPlace = OccupantPlaceType | "street";
export type EventVisibility = "visible" | "stifled" | "hidden";

export interface EventType {
  key: string;
  label: string;
  scale: "hour" | "week";
  place: EventPlace;
  /** Taux pour mille habitants : par jour pour l'heure, par semaine pour la semaine. */
  base: number;
  sensitivity: Partial<Record<RegimeAggregate, number>>;
  /** Heures où il peut se produire (`from` inclus, `to` exclu, peut passer minuit) ; absent : à toute heure. */
  hours?: readonly [number, number];
  /** Tendance à se cacher, de 0 à 1, avant l'emprise. */
  hidden?: number;
  /** Gravité d'un crime (1 à 3) ; absent : pas un crime. */
  crime?: number;
  /** Un événement de la répression : toujours visible. */
  repression?: boolean;
  /** Un trouble de l'ordre, compté dans la tranquillité d'une ville. */
  incident?: boolean;
  /** Ce que voit le personnage, en une phrase pour les faits établis du tour. */
  phrase: string;
  /** Le chemin vers le personnage joué (V3.2-39) : jamais tiré ici. */
  targetsPc?: boolean;
  /** V3.2-35 : ce qu'un événement de la semaine fait aux agrégats du régime (un choc, qui fond ensuite vers l'équilibre). */
  effects?: Partial<Record<RegimeAggregate, number>>;
  /** V3.2-35 : jusqu'où la nouvelle voyage ; absent, elle reste dans la ville. `loin` : partout, avec un délai selon la distance. */
  reach?: "region" | "loin";
}

/**
 * Le catalogue de départ (§7.1, décision 10). Relu par l'auteur avant de
 * s'étoffer ; un monde pourra ajouter ses types en données plus tard.
 */
export const EVENT_TYPES: readonly EventType[] = [
  // — À l'heure —
  { key: "rixe", label: "Rixe", scale: "hour", place: "tavern", base: 0.5, sensitivity: { cohesion: -1.2, crime: 0.6 }, hours: [18, 2], crime: 1, incident: true, phrase: "Une rixe éclate entre deux clients ; des bancs se renversent." },
  { key: "vol_a_la_tire", label: "Vol à la tire", scale: "hour", place: "market", base: 0.6, sensitivity: { crime: 1.5, prosperity: -0.5 }, hours: [8, 18], crime: 1, incident: true, phrase: "Quelqu'un crie au voleur : un tire-laine file entre les étals." },
  { key: "cambriolage", label: "Cambriolage", scale: "hour", place: "street", base: 0.25, sensitivity: { crime: 1.5, prosperity: -0.4 }, hours: [0, 5], hidden: 0.6, crime: 2, incident: true, phrase: "Un volet forcé claque dans la ruelle ; une ombre s'enfuit." },
  { key: "dispute_de_couple", label: "Dispute de couple", scale: "hour", place: "street", base: 0.4, sensitivity: { cohesion: -0.5, prosperity: -0.4 }, hours: [17, 23], incident: true, phrase: "Des éclats de voix : un couple se dispute sans se soucier des passants." },
  { key: "ivrogne_expulse", label: "Ivrogne expulsé", scale: "hour", place: "tavern", base: 0.6, sensitivity: { prosperity: 0.3 }, hours: [20, 2], incident: true, phrase: "On jette dehors un ivrogne qui refusait de partir." },
  { key: "bagarre_de_joueurs", label: "Bagarre de joueurs", scale: "hour", place: "tavern", base: 0.25, sensitivity: { crime: 0.8, cohesion: -0.5 }, hours: [21, 3], crime: 1, incident: true, phrase: "Une partie de dés tourne mal : un joueur accuse l'autre de tricher." },
  { key: "client_qui_ne_paie_pas", label: "Client qui ne paie pas", scale: "hour", place: "inn", base: 0.2, sensitivity: { prosperity: -0.6, crime: 0.4 }, hours: [19, 23], crime: 1, incident: true, phrase: "Un client tente de filer sans payer ; l'aubergiste le rattrape par la manche." },
  { key: "menaces_d_usurier", label: "Menaces d'usurier", scale: "hour", place: "street", base: 0.15, sensitivity: { crime: 1, prosperity: -1 }, hidden: 0.5, crime: 1, incident: true, phrase: "Deux hommes de main menacent un débiteur contre un mur." },
  { key: "accident_d_atelier", label: "Accident d'atelier", scale: "hour", place: "workshop", base: 0.12, sensitivity: { prosperity: -0.3 }, hours: [7, 18], incident: true, phrase: "Un cri dans l'atelier : un apprenti s'est blessé à l'outil." },
  { key: "feu_de_cheminee", label: "Feu de cheminée", scale: "hour", place: "inn", base: 0.04, sensitivity: {}, hours: [17, 23], incident: true, phrase: "La cheminée crache une gerbe d'étincelles ; on court chercher un seau." },
  { key: "marchand_arrive", label: "Arrivée d'un marchand", scale: "hour", place: "market", base: 0.5, sensitivity: { prosperity: 1, stability: 0.4 }, hours: [7, 12], phrase: "Un marchand étranger arrive avec une charrette pleine et déballe sa marchandise." },
  { key: "chanteur_de_rue", label: "Chanteur de rue", scale: "hour", place: "market", base: 0.35, sensitivity: { prosperity: 0.8, grip: -0.5 }, hours: [10, 20], phrase: "Un chanteur de rue entonne une complainte ; quelques pièces tintent dans son chapeau." },
  { key: "preche_de_rue", label: "Prêche de rue", scale: "hour", place: "market", base: 0.25, sensitivity: { legitimacy: -0.6, grip: -0.4 }, hours: [9, 17], phrase: "Un prêcheur harangue la foule et promet des jours meilleurs." },
  { key: "offrande_au_temple", label: "Offrande au temple", scale: "hour", place: "temple", base: 0.45, sensitivity: { legitimacy: 0.5, stability: 0.3 }, hours: [6, 12], phrase: "Une famille dépose une offrande devant l'autel en murmurant une prière." },
  { key: "voyageur_perdu", label: "Voyageur égaré", scale: "hour", place: "inn", base: 0.25, sensitivity: { prosperity: 0.3 }, hours: [16, 22], phrase: "Un voyageur crotté entre et demande s'il reste une chambre." },
  { key: "rumeur_politique", label: "Rumeur politique", scale: "hour", place: "tavern", base: 0.35, sensitivity: { legitimacy: -1, stability: -0.6 }, hours: [18, 24], hidden: 0.2, phrase: "À la table voisine, on parle à voix basse de ceux qui gouvernent." },
  { key: "patrouille", label: "Patrouille", scale: "hour", place: "street", base: 0.4, sensitivity: { grip: 2 }, repression: true, phrase: "Une patrouille passe au pas, hallebardes à l'épaule." },
  { key: "controle_de_garde", label: "Contrôle de garde", scale: "hour", place: "market", base: 0.15, sensitivity: { grip: 2.5, corruption: 0.5 }, hours: [8, 20], repression: true, phrase: "Des gardes contrôlent les passants et fouillent un panier." },
  { key: "mendiant_chasse", label: "Mendiant chassé", scale: "hour", place: "market", base: 0.2, sensitivity: { grip: 1.2, prosperity: -0.8 }, hours: [8, 18], repression: true, phrase: "Un garde chasse un mendiant à coups de bâton." },
  { key: "pot_de_vin", label: "Pot-de-vin", scale: "hour", place: "barracks", base: 0.15, sensitivity: { corruption: 2 }, hidden: 0.7, crime: 1, phrase: "Une bourse change de main entre un sergent et un inconnu." },
  { key: "marche_noir", label: "Marché noir", scale: "hour", place: "tavern", base: 0.15, sensitivity: { crime: 1, grip: 1 }, hours: [22, 4], hidden: 0.8, crime: 2, phrase: "Dans l'arrière-salle, on marchande des caisses sans marque." },
  { key: "reunion_secrete", label: "Réunion secrète", scale: "hour", place: "tavern", base: 0.1, sensitivity: { legitimacy: -1.5, grip: 1 }, hours: [22, 2], hidden: 0.9, phrase: "Quelques silhouettes encapuchonnées se retrouvent dans un coin sombre." },
  // V4-50 : la violence ordinaire d'une ville ; son histoire en règle la fréquence (`facteurDeViolence`).
  { key: "duel", label: "Duel", scale: "hour", place: "street", base: 0.04, sensitivity: { cohesion: -0.5, stability: -0.3 }, hours: [5, 8], crime: 2, incident: true, phrase: "Deux personnes se battent en duel à l'écart, devant leurs témoins." },
  { key: "coups_dans_un_foyer", label: "Coups dans un foyer", scale: "hour", place: "street", base: 0.2, sensitivity: { prosperity: -0.8, cohesion: -0.8 }, hours: [19, 1], hidden: 0.7, crime: 1, incident: true, phrase: "Derrière une porte close, des coups et des cris étouffés ; les voisins baissent les yeux." },
  { key: "chatiment_public", label: "Châtiment public", scale: "hour", place: "market", base: 0.04, sensitivity: { grip: 2.5 }, hours: [10, 16], repression: true, phrase: "On châtie quelqu'un au pilori devant une foule partagée." },
  // N'arrive que là où la servitude est dans les usages.
  { key: "travail_force", label: "Travail forcé", scale: "hour", place: "street", base: 0.4, sensitivity: { grip: 0.8 }, hours: [6, 19], repression: true, phrase: "Une file de gens au travail forcé passe sous l'œil d'un contremaître." },
  // V4-49 : l'intime se voit selon les usages de la ville (`facteurDeLIntime`). Entre adultes.
  { key: "noces", label: "Noces", scale: "hour", place: "temple", base: 0.12, sensitivity: { prosperity: 0.5, stability: 0.3 }, hours: [10, 17], phrase: "Un cortège de noces entre au temple sous les fleurs et les quolibets." },
  { key: "couple_au_grand_jour", label: "Couple au grand jour", scale: "hour", place: "market", base: 0.3, sensitivity: { cohesion: 0.4 }, hours: [9, 20], phrase: "Un couple s'embrasse entre deux étals ; personne ne se retourne." },
  { key: "liaison_decouverte", label: "Liaison découverte", scale: "hour", place: "street", base: 0.1, sensitivity: { cohesion: -0.4 }, hours: [7, 21], incident: true, phrase: "On se presse devant une porte : une liaison vient de se savoir, et la rue prend parti." },
  { key: "union_punie", label: "Union punie", scale: "hour", place: "street", base: 0.06, sensitivity: { grip: 1.5 }, hours: [6, 20], repression: true, phrase: "La garde emmène deux adultes que l'on accuse de s'aimer contre l'usage." },
  // — À la semaine —
  { key: "vendetta", label: "Vendetta", scale: "week", place: "street", base: 0.01, sensitivity: { cohesion: -1.5, crime: 0.8 }, incident: true, phrase: "Deux familles se rendent coup pour coup ; il y a eu un mort de plus.", effects: { cohesion: -5, stability: -3 } },
  { key: "enlevement", label: "Enlèvement", scale: "week", place: "street", base: 0.008, sensitivity: { crime: 1.5, grip: -0.5 }, incident: true, phrase: "Quelqu'un a disparu : on parle d'un enlèvement et d'une rançon.", effects: { crime: 3, stability: -3 } },
  { key: "emeute", label: "Émeute", scale: "week", place: "street", base: 0.01, sensitivity: { legitimacy: -2, prosperity: -1.5, stability: -1, grip: -0.5 }, incident: true, phrase: "Une émeute a éclaté : on parle de vitres brisées et de gardes débordés.", effects: { stability: -15, legitimacy: -8, grip: 5 }, reach: "loin" },
  { key: "incendie", label: "Incendie", scale: "week", place: "street", base: 0.03, sensitivity: { prosperity: -0.5 }, incident: true, phrase: "Un incendie a ravagé plusieurs maisons d'un quartier.", effects: { prosperity: -8, cohesion: 4 }, reach: "region" },
  { key: "epidemie", label: "Épidémie", scale: "week", place: "street", base: 0.005, sensitivity: { prosperity: -1 }, phrase: "Une fièvre court dans les quartiers pauvres ; les temples ne désemplissent pas.", effects: { prosperity: -10, stability: -6, cohesion: -4 }, reach: "loin" },
  { key: "foire", label: "Foire", scale: "week", place: "market", base: 0.06, sensitivity: { prosperity: 1.5, stability: 0.5 }, phrase: "Une foire s'installe : bateleurs, bestiaux et marchands venus de loin.", effects: { prosperity: 6, cohesion: 2 }, reach: "region" },
  { key: "execution_publique", label: "Exécution publique", scale: "week", place: "market", base: 0.01, sensitivity: { grip: 2.5 }, repression: true, phrase: "Une exécution publique a eu lieu sur la grand-place.", effects: { grip: 5, legitimacy: -3, crime: -3 }, reach: "region" },
  { key: "mariage_notable", label: "Mariage notable", scale: "week", place: "temple", base: 0.04, sensitivity: { stability: 0.5, prosperity: 0.5 }, phrase: "Deux familles en vue ont célébré un mariage fastueux.", effects: { stability: 3 } },
  { key: "mort_notable", label: "Mort d'un notable", scale: "week", place: "street", base: 0.02, sensitivity: {}, phrase: "Un notable de la ville est mort ; sa succession fait jaser.", effects: { stability: -4 }, reach: "region" },
  { key: "disette", label: "Disette", scale: "week", place: "market", base: 0.01, sensitivity: { prosperity: -2.5 }, phrase: "Le pain manque ; les prix du grain flambent.", effects: { prosperity: -12, stability: -8, crime: 6 }, reach: "loin" },
  { key: "complot_decouvert", label: "Complot découvert", scale: "week", place: "barracks", base: 0.01, sensitivity: { legitimacy: -1.5, grip: 1 }, phrase: "On dit qu'un complot contre le pouvoir a été déjoué.", effects: { grip: 8, legitimacy: -5 }, reach: "loin" },
  // V3.2-195 : n'arrive que dans une ville où l'histoire a laissé des réfugiés (`facteurDuPresent`).
  { key: "refugies", label: "Réfugiés", scale: "week", place: "street", base: 0.05, sensitivity: {}, phrase: "Des familles de réfugiés campent aux portes de la ville, avec ce qu'elles ont pu emporter.", effects: { cohesion: -3, prosperity: -2 }, reach: "region" },
  // V4-325 : n'arrivent que là où le trône dont dépend la ville est en trouble (`facteurDuTrone`).
  { key: "portes_closes", label: "Portes closes la nuit", scale: "week", place: "street", base: 0.5, sensitivity: { grip: 0.5 }, repression: true, phrase: "On ferme les portes à la nuit tombée : le trône est disputé, et l'on craint les partisans de l'autre camp.", effects: { grip: 3, prosperity: -1 } },
  { key: "recrutement", label: "Recrutement", scale: "week", place: "market", base: 0.15, sensitivity: { stability: -0.5 }, phrase: "Des sergents recrutent sur la place : on dit que le trône aura besoin de bras si la querelle tourne mal.", effects: { grip: 2, prosperity: -2 }, reach: "region" },
  { key: "greve", label: "Grève", scale: "week", place: "workshop", base: 0.02, sensitivity: { prosperity: -1.5, cohesion: -1 }, phrase: "Les ateliers d'une guilde ont cessé le travail.", effects: { prosperity: -6, cohesion: -4 } },
  // V4-277 : une loi qu'on conteste (`facteurDeLaContestation`), et le jour où l'on s'assemble (`semaineDeLAssemblee`).
  { key: "supplique", label: "Supplique", scale: "week", place: "market", base: 0.2, sensitivity: {}, hidden: 0.1, phrase: "On fait signer une supplique au marché ; chacun y met son nom ou sa croix.", effects: { legitimacy: -2 } },
  { key: "refus_de_l_impot", label: "Refus de l'impôt", scale: "week", place: "street", base: 0.15, sensitivity: { grip: -0.5 }, phrase: "Des rues entières ont fermé leur porte à qui venait lever l'impôt.", effects: { legitimacy: -4, stability: -3 }, reach: "region" },
  // V4-342 : n'arrivent que là où l'État l'a décidé, ou n'a plus de quoi payer (`facteurDesFinances`).
  { key: "levee", label: "Levée", scale: "week", place: "market", base: 0.3, sensitivity: {}, phrase: "On appelle aux armes : les noms se lisent sur la place, et des familles se disent adieu.", effects: { prosperity: -3, grip: 2 }, reach: "region" },
  { key: "mutinerie", label: "Mutinerie", scale: "week", place: "barracks", base: 0.2, sensitivity: { grip: -0.5 }, incident: true, phrase: "Des soldats sans solde ont fermé la caserne et réclament leur dû.", effects: { stability: -8, grip: -6, legitimacy: -4 }, reach: "loin" },
  { key: "garde_sans_solde", label: "Garde sans solde", scale: "week", place: "barracks", base: 0.2, sensitivity: {}, phrase: "Des gardes qu'on ne paie plus tendent la main aux passants, ou ne viennent plus.", effects: { crime: 3, corruption: 3 } },
  { key: "grenier_vide", label: "Grenier vide", scale: "week", place: "market", base: 0.2, sensitivity: {}, phrase: "On a trouvé vides les greniers de la ville : personne ne les remplit plus.", effects: { legitimacy: -3 }, reach: "region" },
  // V4-279 : un congrès, une diète, un concile se réunit dans la ville de son siège (`assembleeDesEtats`).
  { key: "congres", label: "Assemblée des États", scale: "week", place: "street", base: 0, sensitivity: {}, phrase: "Des délégations de plusieurs pays arrivent en ville : les auberges sont pleines, et la garde est doublée.", effects: { prosperity: 4, grip: 2 }, reach: "region" },
  { key: "assemblee", label: "Jour d'assemblée", scale: "week", place: "market", base: 0, sensitivity: {}, phrase: "C'est la semaine de l'assemblée : on débat des lois sur la place, et l'on y vote.", effects: { legitimacy: 3, cohesion: 2 } },
];

const ARRESTATION: EventType = {
  key: "arrestation",
  label: "Arrestation",
  scale: "hour",
  place: "street",
  base: 0,
  sensitivity: {},
  repression: true,
  phrase: "Des gardes arrivent et emmènent le coupable, les mains liées.",
};

export const eventTypeOf = (key: string): EventType | null => (key === ARRESTATION.key ? ARRESTATION : (EVENT_TYPES.find((t) => t.key === key) ?? null));

export interface EventCity {
  seed: number;
  population: number;
  zone: SettlementZone;
  /** V3.2-195 : le présent laissé par l'histoire (bloc Ville) ; absent, rien ne change. */
  present?: SettlementHistoryPresent;
  /** V4-215 : où tombe l'année au lieu ; absent, l'année de repli. */
  annee?: RepereDeLAnnee;
}

/** La ville des événements d'un bloc Ville. */
export function villeDEvenements(settlement: SettlementBlockData, annee?: RepereDeLAnnee): EventCity {
  return { seed: settlement.seed, population: settlement.population, zone: settlement.zone, ...(settlement.history_present ? { present: settlement.history_present } : {}), ...(annee ? { annee } : {}) };
}

/**
 * V3.2-195 (spec §7.5) — ce que le présent de l'histoire fait à la fréquence
 * d'un événement de la semaine : une famine en cours multiplie la disette
 * par 1 + 4 × force, une épidémie en cours l'épidémie par 5, et les réfugiés
 * n'arrivent que là où l'histoire en a laissé (un de plus par tranche de
 * cent, dix au plus). Sans présent, 1 partout, sauf les réfugiés : 0.
 */
export function facteurDuPresent(key: string, present: SettlementHistoryPresent | undefined): number {
  const trone = facteurDuTrone(key, present?.throne);
  if (trone !== null) return trone;
  const conteste = facteurDeLaContestation(key, present?.politics);
  if (conteste !== null) return conteste;
  const finances = facteurDesFinances(key, present);
  if (finances !== null) return finances;
  if (key === "refugies") return present && present.refugees > 0 ? Math.min(10, present.refugees / 100) : 0;
  if (!present) return 1;
  if (key === "disette" && present.famine?.end === null) return 1 + 4 * present.famine.force;
  if (key === "epidemie" && present.epidemic?.end === null) return 5;
  return 1;
}

/**
 * V4-215 (spec §13.3) — la foire et les réfugiés d'une ville dont l'histoire
 * connaît les passages ne se tirent plus : la foire a lieu la semaine où elle
 * se tient, les réfugiés arrivent tant que dure ce qu'ils fuient, une vague par
 * mois. `null` : l'événement garde son tirage (un autre genre, ou une histoire
 * plus ancienne).
 */
function deLaVilleAuCalendrier(type: EventType, city: EventCity, week: number, span: number): { fois: number; from: string | null } | null {
  if (type.key === "assemblee") {
    const semaine = semaineDeLAssemblee(city.seed, city.present?.politics);
    return { fois: semaine !== null && passageEnCours([semaine], week * JOURS_PAR_SEMAINE, city.annee, span) ? 1 : 0, from: null };
  }
  if (type.key === "congres") {
    const a = assembleeDesEtats(city.seed, city.present?.diplomacy);
    return { fois: a !== null && passageEnCours([a.semaine], week * JOURS_PAR_SEMAINE, city.annee, span) ? 1 : 0, from: null };
  }
  const passages = city.present?.passages;
  if (passages === undefined || (type.key !== "foire" && type.key !== "refugies")) return null;
  const ici = passages.filter((p) => p.genre === type.key && passageEnCours(p.weeks, week * JOURS_PAR_SEMAINE, city.annee, span));
  if (ici.length === 0) return { fois: 0, from: null };
  if (type.key === "foire") return { fois: 1, from: null };
  const duMois = Array.from({ length: span }, (_, k) => week + k).filter((w) => (w + city.seed) % SEMAINES_ENTRE_DEUX_VAGUES === 0);
  return { fois: Math.min(1, duMois.length), from: ici[Math.floor((week + (city.seed % 1000)) / SEMAINES_ENTRE_DEUX_VAGUES) % ici.length].from };
}
const JOURS_PAR_SEMAINE = 7;
const SEMAINES_ENTRE_DEUX_VAGUES = 4;

/** V4-215 — ce que la foule d'une foire ou d'un pèlerinage fait aux événements de l'heure. */
const FACTEUR_DU_PASSAGE: Partial<Record<GenreDePassage, Readonly<Record<string, number>>>> = {
  foire: { marchand_arrive: 3, chanteur_de_rue: 3, vol_a_la_tire: 2, rixe: 1.5, voyageur_perdu: 2 },
  pelerinage: { offrande_au_temple: 3, preche_de_rue: 2, voyageur_perdu: 2 },
};

export interface CityEvent {
  /** Stable : `ev-<graine>`. */
  id: string;
  key: string;
  day: number;
  hour: number;
  placeType: EventPlace;
  /** Laquelle des places de cette sorte (de 0 au nombre de places de la ville) : sert à savoir si c'est celle du personnage. */
  placeIndex: number;
  visibility: EventVisibility;
  /** La graine du coupable d'un crime, ou de la personne arrêtée. */
  culpritSeed?: number;
  /** V4-215 : la ville que fuient les réfugiés. */
  from?: string;
  /** V4-277 : la loi contestée et qui la conteste, en une phrase. */
  why?: string;
  /** Le crime qui a causé l'arrestation. */
  causeId?: string;
  /** La peine d'une arrestation, en heures. */
  sentenceHours?: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const unit = (rng: SeededRng) => rng.nextInt(1_000_000) / 1_000_000;

function poisson(lambda: number, rng: SeededRng): number {
  // Knuth : assez juste pour les petits taux d'une heure ou d'une semaine.
  const limit = Math.exp(-Math.min(lambda, 30));
  let k = 0;
  let p = unit(rng);
  while (p > limit && k < 50) {
    k += 1;
    p *= unit(rng);
  }
  return k;
}

/** Le facteur des agrégats : exp(Σ s × v / 100), borné. */
export function regimeFactor(type: EventType, regime: RegimeValues): number {
  let x = 0;
  for (const [agg, s] of Object.entries(type.sensitivity) as [RegimeAggregate, number][]) x += s * (regime[agg] ?? 0) / 100;
  return clamp(Math.exp(x), 0.1, 10);
}

function activeAt(type: EventType, hour: number): boolean {
  if (!type.hours) return true;
  const [from, to] = type.hours;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to % 24 || (to === 24 && hour >= from);
}

function windowLength(type: EventType): number {
  if (!type.hours) return 24;
  const [from, to] = type.hours;
  return from < to ? to - from : 24 - from + to;
}

/** Le nombre de places d'une sorte dans une ville (une estimation par taille, pour savoir si l'événement a lieu dans celle du personnage). */
const PLACES_PER_ZONE: Record<SettlementZone, Record<EventPlace, number>> = {
  bourg: { inn: 1, tavern: 1, temple: 1, market: 1, barracks: 1, workshop: 3, hermitage: 1, embassy: 1, bathhouse: 1, burial_ground: 1, smoking_den: 1, gambling_house: 1, brothel: 1, fighting_pit: 1, street: 4 },
  ville: { inn: 4, tavern: 8, temple: 3, market: 2, barracks: 2, workshop: 15, hermitage: 1, embassy: 1, bathhouse: 1, burial_ground: 1, smoking_den: 2, gambling_house: 3, brothel: 3, fighting_pit: 1, street: 30 },
  capitale: { inn: 15, tavern: 30, temple: 8, market: 5, barracks: 5, workshop: 60, hermitage: 1, embassy: 1, bathhouse: 1, burial_ground: 1, smoking_den: 5, gambling_house: 5, brothel: 5, fighting_pit: 5, street: 120 },
};

/** La visibilité tirée selon l'emprise (§7.3). */
function visibilityOf(type: EventType, regime: RegimeValues, rng: SeededRng): EventVisibility {
  if (type.repression) return "visible";
  const grip = regime.grip ?? 0;
  const rep = Math.max(0, grip) / 100;
  const lax = Math.max(0, -grip) / 100;
  const pHidden = clamp((type.hidden ?? 0.05) * (1 - 0.6 * lax) + 0.35 * rep, 0, 0.95);
  const pStifled = clamp(0.1 + 0.45 * rep - 0.08 * lax, 0, 0.95 - pHidden);
  const r = unit(rng);
  if (r < pHidden) return "hidden";
  if (r < pHidden + pStifled) return "stifled";
  return "visible";
}

/** `fois` : le nombre d'événements quand le calendrier le dit ; sans lui, il se tire. */
function draw(city: EventCity, regime: RegimeValues, type: EventType, lambda: number, day: number, hour: number, scaleKey: string | number, fois?: number): CityEvent[] {
  const rng = new SeededRng(deriveSeed(city.seed, "event", type.key, scaleKey, day, hour));
  const n = fois ?? poisson(lambda, rng);
  const out: CityEvent[] = [];
  for (let i = 0; i < n; i++) {
    const seed = deriveSeed(city.seed, "event", type.key, scaleKey, day, hour, i);
    const own = new SeededRng(seed);
    const visibility = visibilityOf(type, regime, own);
    const placeIndex = own.nextInt(PLACES_PER_ZONE[city.zone][type.place]);
    const ev: CityEvent = { id: `ev-${seed}`, key: type.key, day, hour, placeType: type.place, placeIndex, visibility };
    if (type.crime) ev.culpritSeed = deriveSeed(seed, "culprit");
    out.push(ev);
    const arrest = type.crime ? arrestFor(ev, type, regime, own) : null;
    if (arrest) out.push(arrest);
  }
  return out;
}

/** Un crime connu peut mener à une arrestation, à la même heure et au même endroit. */
function arrestFor(crime: CityEvent, type: EventType, regime: RegimeValues, rng: SeededRng): CityEvent | null {
  if (crime.visibility === "hidden" || crime.culpritSeed === undefined) return null;
  const rep = Math.max(0, regime.grip ?? 0) / 100;
  const corrupt = Math.max(0, regime.corruption ?? 0) / 100;
  const p = clamp(0.15 + 0.5 * rep - 0.15 * corrupt, 0.02, 0.9);
  if (unit(rng) >= p) return null;
  const severity = type.crime ?? 1;
  // Une nuit au cachot pour une rixe, quelques jours pour un vol ; davantage sous un régime dur. Toujours une fin.
  const sentenceHours = Math.round(severity * 24 * (1 + 2 * rep) * (0.5 + unit(rng)));
  return {
    id: `${crime.id}-arrest`,
    key: ARRESTATION.key,
    day: crime.day,
    hour: crime.hour,
    placeType: crime.placeType,
    placeIndex: crime.placeIndex,
    visibility: crime.visibility,
    culpritSeed: crime.culpritSeed,
    causeId: crime.id,
    sentenceHours: Math.max(6, sentenceHours),
  };
}

/** Les événements de l'heure `hour` du jour `day` dans cette ville ; `only` : ceux de ces types seulement (mêmes tirages, mêmes identifiants). */
export function eventsAt(city: EventCity, regime: RegimeValues, day: number, hour: number, only?: ReadonlySet<string>): CityEvent[] {
  if (city.population <= 0) return [];
  // Un peu plus que proportionnel : la ville dense a plus d'incidents par habitant que le hameau.
  const thousands = Math.pow(city.population / 1000, 1.15);
  const passages = passagesDuJour(city.present?.passages, day, city.annee);
  const out: CityEvent[] = [];
  for (const type of EVENT_TYPES) {
    if (type.scale !== "hour" || type.targetsPc || !activeAt(type, hour) || (only && !only.has(type.key))) continue;
    const perDay = type.base * thousands * regimeFactor(type, regime) * passages.reduce((f, p) => Math.max(f, FACTEUR_DU_PASSAGE[p.genre]?.[type.key] ?? 1), 1) * facteurDeViolence(type.key, city.present) * facteurDeLIntime(type.key, city.present);
    out.push(...draw(city, regime, type, perDay / windowLength(type), day, hour, "h"));
  }
  return out;
}

/** Les événements de la semaine `week` dans cette ville (le rattrapage, V3.2-35, les tire pour les villes lointaines). */
export function eventsOfWeek(city: EventCity, regime: RegimeValues, week: number, span = 1): CityEvent[] {
  if (city.population <= 0) return [];
  const thousands = city.population / 1000;
  const out: CityEvent[] = [];
  for (const type of EVENT_TYPES) {
    if (type.scale !== "week") continue;
    const calendrier = deLaVilleAuCalendrier(type, city, week, span);
    if (calendrier) {
      const venus = draw(city, regime, type, 0, week * 7, 12, span === 1 ? "w" : `w${span}`, calendrier.fois);
      out.push(...(calendrier.from === null ? venus : venus.map((ev) => ({ ...ev, from: calendrier.from! }))));
      continue;
    }
    // V3.2-35 : au-delà d'un an d'absence, on tire par mois (`span` = 4 semaines d'un coup).
    const lambda = type.base * Math.sqrt(thousands) * regimeFactor(type, regime) * span * facteurDuPresent(type.key, city.present) * facteurDeViolence(type.key, city.present) * facteurDeLIntime(type.key, city.present);
    const why = causeDeLEvenement(type.key, city.present?.politics);
    out.push(...draw(city, regime, type, lambda, week * 7, 12, span === 1 ? "w" : `w${span}`).map((ev) => (why === null ? ev : { ...ev, why })));
  }
  return out;
}

/** Laquelle des places de cette sorte est le lieu du personnage (stable pour un lieu donné). */
export function placeIndexOf(placeKey: string, placeType: EventPlace, city: EventCity): number {
  return deriveSeed(city.seed, "place", placeKey) % PLACES_PER_ZONE[city.zone][placeType];
}

/**
 * Le personnage s'en aperçoit (décision 13) : l'événement a lieu dans SON
 * lieu, et il n'est pas caché. Un événement étouffé se voit à peine, mais se
 * voit.
 */
export function perceivedBy(event: CityEvent, here: { placeType: OccupantPlaceType; placeKey: string }, city: EventCity): boolean {
  if (event.visibility === "hidden" || event.placeType !== here.placeType) return false;
  return event.placeIndex === placeIndexOf(here.placeKey, here.placeType, city);
}

/** La fin de la peine d'une arrestation, en heures absolues ; `null` pour tout autre événement. */
export function sentenceEnds(event: CityEvent): number | null {
  return event.sentenceHours === undefined ? null : event.day * 24 + event.hour + event.sentenceHours;
}

/**
 * V4-50 — ce qu'un événement violent montre de plus quand la partie permet la
 * violence crue ; clé : sa phrase ordinaire, celle que la scène garde.
 */
const PHRASES_CRUES: Readonly<Record<string, string>> = {
  rixe: "Le sang coule sur le plancher, et l'un des deux ne se relève pas tout de suite.",
  duel: "L'un tombe, l'acier dans le ventre, et met longtemps à se taire.",
  coups_dans_un_foyer: "On entend le bruit mat des poings, puis plus rien.",
  chatiment_public: "Le fouet ouvre le dos à chaque coup ; on compte à voix haute.",
  mendiant_chasse: "Le bâton lui casse une dent ; il rampe pour ramasser son écuelle.",
  travail_force: "Les fers ont mis les chevilles à vif, et qui ralentit reçoit la trique.",
  execution_publique: "Le bourreau s'y est repris à deux fois, et la foule a crié.",
  vendetta: "On a trouvé le corps devant la porte de sa famille, la gorge ouverte.",
};
const CRUES_PAR_PHRASE = new Map(EVENT_TYPES.flatMap((t) => (PHRASES_CRUES[t.key] ? [[t.phrase, PHRASES_CRUES[t.key]!] as const] : [])));

/** Une nouvelle de la ville telle que la partie permet de la dire ; une affaire étouffée ne montre rien. */
export function direLEvenement(phrase: string, violenceCrue: boolean): string {
  const crue = violenceCrue ? CRUES_PAR_PHRASE.get(phrase) : undefined;
  return crue === undefined ? phrase : `${phrase} ${crue}`;
}

/** La phrase de l'événement pour les faits établis ; un événement étouffé se dit à demi-mot. */
export function eventPhrase(event: CityEvent): string {
  const phrase = `${eventTypeOf(event.key)?.phrase ?? event.key}${event.from ? ` Ces gens ont quitté ${event.from}.` : ""}${event.why ? ` ${event.why}` : ""}`;
  return event.visibility === "stifled" ? `${phrase} (l'affaire est vite étouffée)` : phrase;
}
