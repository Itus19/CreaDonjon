import { z } from "zod";
import type { NouvelleValeur } from "./valeurs";
import type { IntimateAxis } from "./intime";
import type { MoresAxis } from "./moeurs";

/**
 * V4-36 (specs/histoire-du-monde.md §15) — le catalogue des réponses à une
 * crise : ce qu'une société peut faire d'une épidémie, d'une famine ou d'une
 * défaite, ce qui rend chaque réponse probable, et ce qu'elle laisse derrière
 * elle. Que des données : le tirage et les effets vivent dans
 * `history/sim/reponses.ts`.
 *
 * Module PUR.
 */

/** Les genres de crise que la simulation produit. L'ordre est celui des données gardées : on ajoute à la fin. */
export const CRISES = ["epidemic", "famine", "drought", "defeat", "conquest", "trade_ruin", "schism", "revolt", "disaster", "land_ruin", "magic_disaster", "servile_revolt"] as const;
export type Crise = (typeof CRISES)[number];

/** Les familles de réponses ; « subir » ne laisse aucune trace, c'est ne pas répondre. */
export type FamilleDeReponse = "croire" | "s_organiser" | "inventer" | "partir" | "se_durcir";

/** Ce qu'une trace change à la suite. Un facteur vaut 1 quand il ne change rien ; `stabilite` s'ajoute (0). */
export interface EffetsDeTrace {
  /** La chance d'attraper une épidémie d'une voisine. */
  contagion?: number;
  /** La part des malades qui meurent. */
  virulence?: number;
  /** Les morts d'une famine. */
  faim?: number;
  /** Ce qu'une année sèche coûte à la récolte. */
  secheresse?: number;
  /** La vitesse à laquelle la terre s'use. */
  terre?: number;
  /** La récolte de tous les ans. */
  recolte?: number;
  /** Les naissances. */
  croissance?: number;
  /** Ce que la ville gagne. */
  richesse?: number;
  /** L'attrait de la ville pour les gens qui partent d'ailleurs. */
  accueil?: number;
  /** Les morts d'une crue, d'un séisme ou d'une tempête. */
  catastrophe?: number;
  /** La chance que son État déclare une guerre (capitale). */
  guerre?: number;
  /** La chance qu'un siège l'emporte. */
  siege?: number;
  /** La chance d'une révolte. */
  revolte?: number;
  /** V4-343 — le volume des liens de mer de la ville (lu par le commerce, `economie.ts` et `mesures.ts`). */
  mer?: number;
  /** V4-343 — le volume des liens de terre de la ville (lu par le commerce, et par lui les routes et les bandes). */
  chemins?: number;
  /** V4-343 — le crédit de la ville (lu par la monnaie, `monnaie.ts`, comme celui des guildes). */
  credit?: number;
  /** V4-343 — l'usure des autres savoirs de la ville (lue par `reponses.ts`, comme une école). */
  oubli?: number;
  /** Ajouté à la stabilité vers laquelle tend son État. */
  stabilite?: number;
}

export interface TraceDef {
  famille: FamilleDeReponse;
  /** Le nom de la trace, au présent (« Quarantaine »). */
  nom: string;
  /** Une phrase pour le récit : ce que cela change à la vie des gens. */
  usage: string;
  effets: EffetsDeTrace;
  /** Où elle pousse les mœurs, en ±1 par axe. */
  moeurs?: Partial<Record<MoresAxis, number>>;
  /** V4-49 — où elle pousse les usages de l'intime, en ±1 par axe. */
  intimes?: Partial<Record<IntimateAxis, number>>;
  /** V4-270 — où elle pousse les valeurs nouvelles, en ±1 par valeur (la table `VALEURS_DES_TRACES`). */
  valeurs?: Partial<Record<NouvelleValeur, number>>;
  /** Une loi du royaume : la capitale l'impose à ses villes, et un conquérant l'apporte. */
  loi?: true;
  /** Une chose qu'on garde pour soi : elle ne passe pas aux voisines. */
  intime?: true;
  /** Un contenu dur : le récit ne le reçoit que si la partie l'a permis (thèmes durs). */
  dur?: true;
  /** Les traces qu'elle chasse en arrivant : on ne tient pas les deux. */
  chasse?: readonly string[];
}

const T = <K extends string>(t: Record<K, TraceDef>) => t;

/** L'ordre des clés est celui des données gardées (rang) : on ajoute à la fin, on ne retire jamais. */
export const TRACES = T({
  // — Croire —
  penance_cult: { famille: "croire", nom: "Culte de pénitence", usage: "on y fait pénitence en public pour écarter le malheur", effets: { stabilite: 0.02 }, moeurs: { piety: 1, freedom: -0.5 }, chasse: ["lost_faith"] },
  new_cult: { famille: "croire", nom: "Culte nouveau", usage: "un culte né du malheur y a ses fidèles", effets: { stabilite: -0.01 }, moeurs: { novelty: 0.7, piety: 0.7 }, chasse: ["lost_faith"] },
  scapegoats: { famille: "croire", nom: "Chasse aux coupables", usage: "au premier malheur, on y cherche quelqu'un à accuser", effets: { accueil: 0.75 }, moeurs: { openness: -1, mutual_aid: -0.5 } },
  lost_faith: { famille: "croire", nom: "Foi perdue", usage: "on n'y attend plus rien des dieux", effets: {}, moeurs: { piety: -1, novelty: 0.4 }, chasse: ["penance_cult", "new_cult", "inquisition", "rain_sacrifice"] },
  remembrance: { famille: "croire", nom: "Jour du souvenir", usage: "un jour de l'année y est voué aux morts d'autrefois", effets: { stabilite: 0.02 }, moeurs: { mutual_aid: 0.7, novelty: -0.4 } },
  // — S'organiser —
  quarantine: { famille: "s_organiser", nom: "Quarantaine", usage: "à la première fièvre, on y ferme les portes et on isole les malades", effets: { contagion: 0.4 }, moeurs: { freedom: -0.3 } },
  public_granaries: { famille: "s_organiser", nom: "Greniers publics", usage: "la ville garde du grain pour les mauvaises années", effets: { faim: 0.5 }, moeurs: { mutual_aid: 0.6 }, loi: true },
  relief_fund: { famille: "s_organiser", nom: "Caisse de secours", usage: "chacun y verse un peu pour les gens que le malheur frappe", effets: { faim: 0.8, virulence: 0.9, catastrophe: 0.9 }, moeurs: { mutual_aid: 1 }, chasse: ["abandonment"] },
  birth_law: { famille: "s_organiser", nom: "Loi sur les naissances", usage: "la loi y limite le nombre d'enfants par foyer", effets: { croissance: 0.75, faim: 0.75 }, moeurs: { freedom: -0.8 }, loi: true, chasse: ["birth_reward"] },
  birth_reward: { famille: "s_organiser", nom: "Prime aux naissances", usage: "les familles nombreuses y sont récompensées", effets: { croissance: 1.25 }, moeurs: { novelty: -0.4 }, loi: true, chasse: ["birth_law"] },
  water_law: { famille: "s_organiser", nom: "Partage des eaux", usage: "l'eau y est comptée et partagée par une assemblée", effets: { secheresse: 0.75, stabilite: 0.01 }, moeurs: { mutual_aid: 0.6 } },
  council: { famille: "s_organiser", nom: "Conseil de la ville", usage: "un conseil y décide, et l'on y discute les ordres", effets: { stabilite: 0.03 }, moeurs: { freedom: 0.8 }, chasse: ["strong_rule"] },
  charter: { famille: "s_organiser", nom: "Charte de franchises", usage: "des droits écrits y protègent les habitants du pouvoir", effets: { revolte: 0.6, stabilite: 0.02, accueil: 1.15 }, moeurs: { freedom: 1 }, loi: true, chasse: ["strong_rule", "persecution"] },
  strong_rule: { famille: "s_organiser", nom: "Pouvoir sans partage", usage: "une seule autorité y commande, et sa garde est partout", effets: { stabilite: 0.05, revolte: 1.2 }, moeurs: { freedom: -1 }, loi: true, chasse: ["council", "charter"] },
  standing_army: { famille: "s_organiser", nom: "Armée de métier", usage: "des soldats y vivent de leur solde, même en temps de paix", effets: { siege: 0.75, guerre: 1.15, richesse: 0.97 }, moeurs: { warlike: 0.7 }, loi: true },
  debt_relief: { famille: "s_organiser", nom: "Remise des dettes", usage: "les dettes y sont effacées à dates fixes", effets: { stabilite: 0.02, richesse: 0.98 }, moeurs: { mutual_aid: 0.8 }, loi: true, chasse: ["debt_bondage"] },
  religious_peace: { famille: "s_organiser", nom: "Paix des cultes", usage: "chaque culte y a sa place, et la loi punit qui s'en prend à une foi", effets: { stabilite: 0.03, accueil: 1.2 }, moeurs: { openness: 1 }, loi: true, chasse: ["inquisition", "persecution"] },
  // — Inventer —
  medicine: { famille: "inventer", nom: "École de médecine", usage: "on y apprend à soigner, et les soins y sont meilleurs qu'ailleurs", effets: { virulence: 0.6, contagion: 0.85, croissance: 1.05 }, moeurs: { novelty: 0.5 } },
  crop_rotation: { famille: "inventer", nom: "Rotation des cultures", usage: "les champs y changent de culture chaque année et donnent mieux", effets: { recolte: 1.05, faim: 0.9, terre: 0.75 }, moeurs: { novelty: 0.3 } },
  irrigation: { famille: "inventer", nom: "Canaux et citernes", usage: "des canaux et des citernes y gardent l'eau des bonnes années", effets: { secheresse: 0.5, recolte: 1.02, terre: 1.15 }, moeurs: { novelty: 0.3, mutual_aid: 0.3 } },
  sturdy_building: { famille: "inventer", nom: "Art de bâtir solide", usage: "les maisons et les digues y sont faites pour tenir", effets: { catastrophe: 0.45 }, moeurs: { novelty: 0.3 } },
  fortification: { famille: "inventer", nom: "Art des remparts", usage: "ses remparts sont savants, et chacun sait quoi faire en cas de siège", effets: { siege: 0.55 }, moeurs: { warlike: 0.3 } },
  new_trades: { famille: "inventer", nom: "Métiers nouveaux", usage: "des métiers qu'on ne voit pas ailleurs y font vivre des rues entières", effets: { richesse: 1.08 }, moeurs: { novelty: 0.8 } },
  // — Partir —
  diaspora: { famille: "partir", nom: "Parents au loin", usage: "chaque famille y a des parents partis au loin, qui écrivent et envoient de l'argent", effets: { richesse: 1.03, accueil: 1.1 }, moeurs: { openness: 0.7 }, intime: true },
  // — Se durcir —
  closed_gates: { famille: "se_durcir", nom: "Portes closes aux étrangers", usage: "les étrangers y sont fouillés, taxés et renvoyés avant la nuit", effets: { contagion: 0.7, accueil: 0.5, richesse: 0.95 }, moeurs: { openness: -1 } },
  persecution: { famille: "se_durcir", nom: "Lois contre une minorité", usage: "une partie des habitants y vit sous des lois d'exception", effets: { accueil: 0.7, revolte: 1.3 }, moeurs: { openness: -1, mutual_aid: -0.5 }, loi: true, dur: true, chasse: ["charter", "religious_peace"] },
  inquisition: { famille: "se_durcir", nom: "Tribunal de la foi", usage: "un tribunal y juge ce que chacun croit", effets: { stabilite: 0.01, accueil: 0.8 }, moeurs: { piety: 0.8, freedom: -0.8 }, loi: true, chasse: ["religious_peace", "lost_faith"] },
  abandonment: { famille: "se_durcir", nom: "Abandon des plus faibles", usage: "dans les mauvaises années, on cesse d'y nourrir les personnes âgées et malades", effets: { faim: 0.8 }, moeurs: { mutual_aid: -1 }, intime: true, dur: true, chasse: ["relief_fund"] },
  cannibalism: { famille: "se_durcir", nom: "Chair des morts", usage: "on y a mangé ses morts pendant une famine, et on recommencerait", effets: { faim: 0.7, accueil: 0.7 }, moeurs: { piety: -0.4, openness: -0.6 }, intime: true, dur: true },
  rain_sacrifice: { famille: "croire", nom: "Sacrifices pour la pluie", usage: "les années sèches, on y offre une vie contre la pluie", effets: { stabilite: 0.01, accueil: 0.8 }, moeurs: { piety: 1, novelty: -0.5 }, dur: true, chasse: ["lost_faith"] },
  revenge_oath: { famille: "se_durcir", nom: "Serment de revanche", usage: "les enfants y apprennent le nom de l'ennemi et le jour de la revanche", effets: { guerre: 1.35 }, moeurs: { warlike: 1 }, loi: true },
  hidden_resistance: { famille: "se_durcir", nom: "Résistance cachée", usage: "un réseau y garde en secret la fidélité à l'ancien maître", effets: { revolte: 1.6, stabilite: -0.03 }, moeurs: { freedom: 0.6, openness: -0.4 }, intime: true, chasse: ["conqueror_ways"] },
  conqueror_ways: { famille: "s_organiser", nom: "Usages du vainqueur", usage: "on y a pris la langue, les modes et les lois des maîtres venus par les armes", effets: { stabilite: 0.03, revolte: 0.7 }, moeurs: { novelty: 0.3 }, intime: true, chasse: ["hidden_resistance", "revenge_oath"] },
  raiding: { famille: "se_durcir", nom: "Vie de pillage", usage: "on y vit pour une part de ce qu'on prend sur les routes et chez les autres", effets: { richesse: 1.04, guerre: 1.2, accueil: 0.8 }, moeurs: { warlike: 0.8, mutual_aid: -0.3 } },
  debt_bondage: { famille: "se_durcir", nom: "Servitude pour dettes", usage: "qui ne peut payer y travaille sans salaire pour son créancier, parfois à vie", effets: { richesse: 1.04, revolte: 1.25, accueil: 0.9 }, moeurs: { mutual_aid: -0.8, freedom: -0.5 }, loi: true, dur: true, chasse: ["debt_relief"] },
  // — V4-40 : ce qu'on apprend d'une terre qui cède —
  fallow_law: { famille: "s_organiser", nom: "Terres au repos", usage: "un champ sur trois y reste en friche chaque année, et l'on punit qui le laboure", effets: { terre: 0.5, recolte: 0.98 }, moeurs: { mutual_aid: 0.4, freedom: -0.3 } },
  terraces: { famille: "inventer", nom: "Terrasses et haies", usage: "des murets et des haies y retiennent la terre, et chacun entretient les siens", effets: { terre: 0.6 }, moeurs: { novelty: 0.4, mutual_aid: 0.4 } },
  forest_law: { famille: "s_organiser", nom: "Forêts gardées", usage: "on n'y coupe pas un arbre sans permission, et des gardes veillent sur les bois", effets: { terre: 0.65, stabilite: 0.01 }, moeurs: { freedom: -0.4 }, loi: true },
  // — V4-42 : ce que la magie permet, et ce qu'on en craint —
  healing_circle: { famille: "inventer", nom: "Cercle de guérison", usage: "des mages y soignent à la première fièvre, et l'on vient de loin pour eux", effets: { virulence: 0.5, accueil: 1.1 }, moeurs: { mutual_aid: 0.4 } },
  conjured_bread: { famille: "inventer", nom: "Pain de magie", usage: "dans les mauvaises années, des mages y font lever du pain de rien", effets: { faim: 0.5 }, moeurs: { mutual_aid: 0.4 } },
  called_rain: { famille: "inventer", nom: "Pluies appelées", usage: "les années sèches, on y paie des mages pour appeler la pluie", effets: { secheresse: 0.5 }, moeurs: { novelty: 0.3 }, chasse: ["rain_sacrifice"] },
  magic_school: { famille: "inventer", nom: "École de magie", usage: "on y apprend la magie dès l'enfance, sous l'œil de maîtres sévères", effets: { richesse: 1.04 }, moeurs: { novelty: 0.6 }, chasse: ["magic_ban"] },
  magic_ban: { famille: "se_durcir", nom: "Interdit de la magie", usage: "la magie y est un crime, et l'on y dénonce qui la pratique", effets: { accueil: 0.9 }, moeurs: { novelty: -0.7, openness: -0.4 }, loi: true, chasse: ["magic_school", "healing_circle", "conjured_bread", "called_rain"] },
  // — V4-219 : ce qu'une révolte servile oblige à regarder en face —
  abolition: { famille: "s_organiser", nom: "Personne n'est à vendre", usage: "on y tient que personne n'appartient à personne, et l'on y cache qui s'est enfui de ses maîtres", effets: { accueil: 1.1 }, moeurs: { freedom: 0.8, mutual_aid: 0.4 }, loi: true },
  // — V4-49 : ce qu'une crise fait des couples —
  imposed_unions: { famille: "s_organiser", nom: "Unions imposées", usage: "le pouvoir y marie les gens d'office pour repeupler, et refuser se paie", effets: { croissance: 1.08, stabilite: -0.01 }, moeurs: { freedom: -0.5 }, intimes: { union_choice: -1, couple: -0.4 }, loi: true, chasse: ["free_unions"] },
  chaste_orders: { famille: "croire", nom: "Ordres chastes", usage: "des adultes y font vœu de chasteté et vivent en communauté, à l'écart des familles", effets: { croissance: 0.94 }, moeurs: { piety: 0.5 }, intimes: { pleasure: -1 }, chasse: ["free_unions"] },
  free_unions: { famille: "s_organiser", nom: "Unions libres", usage: "on s'y unit et on s'y sépare sans demander à personne", effets: { stabilite: 0.01, accueil: 1.05 }, moeurs: { freedom: 0.4 }, intimes: { union_choice: 1, couple: 0.6, pleasure: 0.4 }, loi: true, chasse: ["imposed_unions", "chaste_orders"] },
  // — V4-330 : les quatre lois de famille (`specs/societes.md` §4.5) ; aucune crise ne les donne, on les réclame —
  one_spouse: { famille: "s_organiser", nom: "Une seule union", usage: "la loi n'y reconnaît qu'une seule union à la fois", effets: {}, loi: true },
  equal_shares: { famille: "s_organiser", nom: "Partage égal", usage: "la loi y partage tout héritage à parts égales entre les enfants", effets: {}, moeurs: { mutual_aid: 0.2 }, loi: true, chasse: ["entail"] },
  entail: { famille: "s_organiser", nom: "Domaine indivisible", usage: "la loi y donne tout le domaine à une seule personne, et l'on n'en vend rien", effets: {}, loi: true, chasse: ["equal_shares"] },
  no_bride_price: { famille: "s_organiser", nom: "Unions sans prix", usage: "la loi y interdit la dot et le prix de l'union", effets: {}, moeurs: { freedom: 0.2 }, loi: true },
  // — V4-333 : les deux lois du travail (`specs/societes.md` §5.7) ; qui possède les réclame —
  wage_cap: { famille: "se_durcir", nom: "Gages plafonnés", usage: "la loi y fixe le plus haut prix d'une journée de travail, et qui paie plus est puni", effets: {}, loi: true },
  enclosure: { famille: "se_durcir", nom: "Enclosure", usage: "les bois, l'eau et la pâture qui étaient à tous y ont été clos et donnés aux maisons", effets: {}, moeurs: { mutual_aid: -0.2 }, loi: true },
  // — V4-343 : cinq savoirs de plus (`specs/societes.md` §8.2) ; ils ne naissent qu'au réglage `savoirs` vivant, là où ce qu'ils exigent est réuni —
  shipwrights: { famille: "inventer", nom: "Charpentiers de marine", usage: "on y bâtit des navires qui tiennent la haute mer, et les marins s'y engagent", effets: { mer: 1.1 }, moeurs: { openness: 0.3 } },
  fine_metal: { famille: "inventer", nom: "Beau métal", usage: "ses forges tirent du fer un acier que les voisines n'égalent pas", effets: { guerre: 1.1 }, moeurs: { warlike: 0.2 } },
  writing: { famille: "inventer", nom: "L'écrit", usage: "on y écrit les lois, les contrats et ce qu'on sait, et les livres le gardent", effets: { oubli: 0.9 }, moeurs: { novelty: 0.2 } },
  accounts: { famille: "inventer", nom: "Les comptes", usage: "on y tient des livres de comptes, et une dette s'y prouve", effets: { credit: 1.1 }, moeurs: { novelty: 0.2 } },
  road_building: { famille: "inventer", nom: "Art des routes", usage: "ses routes sont pavées, drainées et entretenues, et l'on y passe en toute saison", effets: { chemins: 1.1 }, moeurs: { openness: 0.2 } },
});
export type CleDeTrace = keyof typeof TRACES;

/**
 * V4-270 (`specs/societes.md` §1.2) — où chaque trace pousse les valeurs
 * nouvelles : une ligne par trace, des données. Un tribunal de la foi tire la
 * pureté et la bienséance, une charte la loi écrite, un jour du souvenir les
 * ancêtres, des ordres chastes la pudeur vers le corps couvert.
 */
export const VALEURS_DES_TRACES: Partial<Record<CleDeTrace, Partial<Record<NouvelleValeur, number>>>> = {
  penance_cult: { purity: 0.5, sacrifice: 0.4 },
  scapegoats: { concord: -0.4 },
  lost_faith: { purity: -0.4, ancestors: -0.3 },
  remembrance: { ancestors: 1 },
  quarantine: { purity: 0.3 },
  public_granaries: { labour: 0.2, sacrifice: 0.2 },
  relief_fund: { sacrifice: 0.5 },
  birth_law: { law: 0.4 },
  water_law: { law: 0.5 },
  council: { eloquence: 0.5, law: 0.4 },
  charter: { law: 1 },
  strong_rule: { rank: 0.7, law: -0.3 },
  standing_army: { rank: 0.4 },
  debt_relief: { commerce: -0.3 },
  religious_peace: { concord: 0.6 },
  medicine: { knowledge: 0.6 },
  sturdy_building: { craft: 0.5 },
  fortification: { craft: 0.3 },
  new_trades: { craft: 0.5, commerce: 0.5 },
  diaspora: { commerce: 0.3 },
  persecution: { purity: 0.4, concord: -0.3 },
  inquisition: { purity: 0.6, decorum: 0.5 },
  abandonment: { sacrifice: -0.8 },
  cannibalism: { purity: -0.6, ancestors: -0.4 },
  rain_sacrifice: { sacrifice: 0.8 },
  revenge_oath: { oath: 0.7, concord: -0.6 },
  hidden_resistance: { oath: 0.6, candour: -0.5 },
  conqueror_ways: { kinship: -0.3 },
  raiding: { concord: -0.5, commerce: -0.4 },
  debt_bondage: { rank: 0.5, commerce: 0.3 },
  fallow_law: { nature: 0.4 },
  terraces: { labour: 0.4, nature: 0.3 },
  forest_law: { nature: 0.8 },
  magic_school: { knowledge: 0.8 },
  magic_ban: { knowledge: -0.6, purity: 0.4 },
  abolition: { rank: -0.6 },
  imposed_unions: { kinship: 0.6 },
  chaste_orders: { modesty: -1 },
  free_unions: { modesty: 0.3 },
  shipwrights: { craft: 0.3 },
  fine_metal: { craft: 0.5 },
  writing: { knowledge: 0.5, law: 0.3 },
  accounts: { commerce: 0.5 },
  road_building: { labour: 0.2 },
};
export const CLES_DE_TRACES = Object.keys(TRACES) as CleDeTrace[];
export const traceDe = (cle: CleDeTrace): TraceDef => TRACES[cle];

/**
 * Une réponse possible à une crise. Son poids est `base`, multiplié par
 * `1 + k × valeur` pour chaque condition (jamais sous 0,1, jamais au-dessus de
 * 3) : la valeur d'un axe des mœurs, la richesse (−1 pauvre, 1 riche), la
 * stabilité de l'État (−1, 1).
 */
export interface ReponsePossible {
  trace: CleDeTrace;
  base: number;
  moeurs?: Partial<Record<MoresAxis, number>>;
  /** V4-49 — ses usages de l'intime, comme les mœurs. */
  intimes?: Partial<Record<IntimateAxis, number>>;
  richesse?: number;
  stabilite?: number;
  /** V4-40 — la terre de la ville (−1 ingrate, 1 grasse) : une terre pauvre pousse à partir, à commercer ou à prendre. */
  terre?: number;
  /** V4-42 — elle demande de la magie : le poids est multiplié par ce nombre fois le carré de la magie de la ville (0 à 1), et tombe à zéro sans elle. */
  magie?: number;
  /** Les traces qui la rendent deux fois plus probable (un savoir en amène un autre). */
  apres?: readonly CleDeTrace[];
}

/** Subir : ne rien changer. C'est le plus fréquent d'une crise ordinaire. */
export const POIDS_DE_SUBIR = 6;

export const REPONSES: Record<Crise, readonly ReponsePossible[]> = {
  epidemic: [
    { trace: "penance_cult", base: 1.2, moeurs: { piety: 1.4, freedom: -0.4 } },
    { trace: "scapegoats", base: 0.8, moeurs: { openness: -1.4, mutual_aid: -0.4 } },
    { trace: "lost_faith", base: 0.5, moeurs: { piety: -1.5, novelty: 0.5 } },
    { trace: "quarantine", base: 1.1, moeurs: { freedom: -0.7 }, stabilite: 0.6, apres: ["medicine"] },
    { trace: "relief_fund", base: 0.8, moeurs: { mutual_aid: 1.5 } },
    { trace: "medicine", base: 0.5, moeurs: { novelty: 1.5, piety: -0.4 }, richesse: 0.8, apres: ["quarantine"] },
    { trace: "diaspora", base: 0.5, terre: -0.7, moeurs: { openness: 0.7, freedom: 0.6 }, stabilite: -0.6 },
    { trace: "closed_gates", base: 0.7, moeurs: { openness: -1.5 } },
    { trace: "birth_reward", base: 0.4, moeurs: { novelty: -0.7, freedom: -0.4 }, stabilite: 0.4 },
    { trace: "healing_circle", base: 1.6, moeurs: { mutual_aid: 0.6 }, magie: 6, apres: ["magic_school", "medicine"] },
  ],
  famine: [
    { trace: "birth_law", base: 0.6, moeurs: { freedom: -1.4 }, stabilite: 0.6 },
    { trace: "public_granaries", base: 1.1, moeurs: { mutual_aid: 1 }, stabilite: 0.7, richesse: 0.4 },
    { trace: "crop_rotation", base: 0.7, moeurs: { novelty: 1.5 }, apres: ["irrigation"] },
    { trace: "abandonment", base: 0.6, moeurs: { mutual_aid: -1.5 }, richesse: -0.5 },
    { trace: "cannibalism", base: 0.25, moeurs: { piety: -0.7, mutual_aid: -0.7 }, richesse: -0.8, stabilite: -0.8 },
    { trace: "penance_cult", base: 0.7, moeurs: { piety: 1.4 } },
    { trace: "diaspora", base: 0.7, terre: -0.7, moeurs: { openness: 0.8 }, richesse: -0.5 },
    { trace: "raiding", base: 0.5, terre: -0.7, moeurs: { warlike: 1.5 }, stabilite: -0.6, richesse: -0.4 },
    { trace: "conjured_bread", base: 1.6, moeurs: { mutual_aid: 0.6 }, magie: 6, apres: ["magic_school"] },
    // V4-343 : une ville que ses voisines n'ont pu ravitailler apprend à bâtir des routes.
    { trace: "road_building", base: 0.5, moeurs: { mutual_aid: 0.6, novelty: 0.6 }, stabilite: 0.4 },
  ],
  drought: [
    { trace: "irrigation", base: 0.8, moeurs: { novelty: 1.2, mutual_aid: 0.4 }, richesse: 0.6, apres: ["crop_rotation", "water_law"] },
    { trace: "water_law", base: 0.9, moeurs: { mutual_aid: 1.2 }, stabilite: 0.5 },
    { trace: "rain_sacrifice", base: 0.35, moeurs: { piety: 1.5, novelty: -0.8 } },
    { trace: "penance_cult", base: 0.6, moeurs: { piety: 1.3 } },
    { trace: "diaspora", base: 0.6, terre: -0.7, moeurs: { openness: 0.8 }, richesse: -0.5 },
    { trace: "raiding", base: 0.4, terre: -0.7, moeurs: { warlike: 1.4 }, stabilite: -0.5 },
    { trace: "called_rain", base: 1.4, moeurs: { novelty: 0.4 }, magie: 6, apres: ["magic_school"] },
  ],
  defeat: [
    { trace: "revenge_oath", base: 1.1, moeurs: { warlike: 1.4, novelty: -0.3 } },
    { trace: "standing_army", base: 0.7, moeurs: { warlike: 0.7, novelty: 0.5 }, richesse: 0.8, stabilite: 0.4 },
    { trace: "fortification", base: 0.8, moeurs: { warlike: -0.4, novelty: 0.5 }, richesse: 0.6, apres: ["sturdy_building"] },
    { trace: "strong_rule", base: 0.8, moeurs: { freedom: -1.4 }, stabilite: -0.5 },
    { trace: "council", base: 0.6, moeurs: { freedom: 1.5 } },
    { trace: "remembrance", base: 0.6, moeurs: { warlike: -1, mutual_aid: 0.6 } },
    { trace: "birth_reward", base: 0.4, moeurs: { warlike: 0.6, freedom: -0.5 } },
    { trace: "magic_school", base: 0.7, moeurs: { novelty: 0.8 }, richesse: 0.6, magie: 4 },
    { trace: "imposed_unions", base: 0.35, moeurs: { freedom: -1.2, warlike: 0.4 }, intimes: { union_choice: -1 }, stabilite: 0.4 },
    { trace: "fine_metal", base: 0.7, moeurs: { warlike: 0.8, novelty: 0.5 }, richesse: 0.5, apres: ["fortification"] },
  ],
  conquest: [
    { trace: "conqueror_ways", base: 1.4, moeurs: { openness: 1.1, novelty: 0.8 } },
    { trace: "hidden_resistance", base: 1.1, moeurs: { freedom: 1.2, openness: -0.7 } },
    { trace: "diaspora", base: 0.7, terre: -0.7, moeurs: { freedom: 0.7, openness: 0.4 } },
    { trace: "new_cult", base: 0.6, moeurs: { piety: 1.2 } },
    { trace: "remembrance", base: 0.6, moeurs: { novelty: -1 } },
  ],
  trade_ruin: [
    { trace: "new_trades", base: 0.9, terre: -0.7, moeurs: { novelty: 1.5 } },
    { trace: "debt_relief", base: 0.7, moeurs: { mutual_aid: 1.4 }, stabilite: 0.4 },
    { trace: "debt_bondage", base: 0.6, moeurs: { mutual_aid: -1.3, freedom: -0.7 } },
    { trace: "raiding", base: 0.5, terre: -0.7, moeurs: { warlike: 1.4 }, stabilite: -0.6 },
    { trace: "closed_gates", base: 0.6, moeurs: { openness: -1.4 } },
    { trace: "diaspora", base: 0.5, terre: -0.7, moeurs: { openness: 0.8 } },
    // V4-343 : un blocus, une dette qu'on ne peut prouver, un défaut.
    { trace: "shipwrights", base: 0.4, moeurs: { novelty: 0.8, openness: 0.6 } },
    { trace: "writing", base: 0.5, moeurs: { novelty: 0.8 }, stabilite: 0.3 },
    { trace: "accounts", base: 0.7, moeurs: { novelty: 0.8 }, apres: ["writing"] },
  ],
  schism: [
    { trace: "religious_peace", base: 0.9, moeurs: { openness: 1.3, piety: -0.4 } },
    { trace: "inquisition", base: 0.8, moeurs: { piety: 1, freedom: -1.2 } },
    { trace: "lost_faith", base: 0.4, moeurs: { piety: -1.5 } },
    { trace: "persecution", base: 0.5, moeurs: { openness: -1.4 }, stabilite: -0.4 },
    { trace: "new_cult", base: 0.6, moeurs: { novelty: 1.2 } },
    { trace: "chaste_orders", base: 0.5, moeurs: { piety: 1.3 }, intimes: { pleasure: -0.8 } },
  ],
  revolt: [
    { trace: "charter", base: 0.9, moeurs: { freedom: 1.4 }, stabilite: 0.3 },
    { trace: "strong_rule", base: 1, moeurs: { freedom: -1.4 } },
    { trace: "persecution", base: 0.5, moeurs: { openness: -1.2, warlike: 0.5 } },
    { trace: "council", base: 0.7, moeurs: { freedom: 1, mutual_aid: 0.5 } },
    { trace: "standing_army", base: 0.5, moeurs: { warlike: 1 }, richesse: 0.6 },
    { trace: "scapegoats", base: 0.5, moeurs: { openness: -1.2, piety: 0.4 } },
    { trace: "diaspora", base: 0.4, terre: -0.7, moeurs: { openness: 0.8 }, stabilite: -0.5 },
    { trace: "free_unions", base: 0.35, moeurs: { freedom: 1.2, novelty: 0.8 }, intimes: { union_choice: 0.8, couple: 0.6 } },
    // V4-343 : une succession disputée, qu'aucun écrit ne tranchait.
    { trace: "writing", base: 0.4, moeurs: { novelty: 0.8, freedom: 0.4 } },
  ],
  disaster: [
    { trace: "sturdy_building", base: 0.8, moeurs: { novelty: 1.1 }, richesse: 0.7 },
    { trace: "relief_fund", base: 0.8, moeurs: { mutual_aid: 1.4 } },
    { trace: "penance_cult", base: 0.7, moeurs: { piety: 1.4 } },
    { trace: "remembrance", base: 0.6, moeurs: { novelty: -0.8, mutual_aid: 0.4 } },
    { trace: "scapegoats", base: 0.4, moeurs: { openness: -1.3 } },
    { trace: "diaspora", base: 0.4, terre: -0.7, moeurs: { openness: 0.7 }, richesse: -0.4 },
    { trace: "magic_school", base: 0.6, moeurs: { novelty: 1 }, richesse: 0.6, magie: 4 },
    // V4-343 : un naufrage.
    { trace: "shipwrights", base: 0.5, moeurs: { novelty: 1 }, richesse: 0.5, apres: ["sturdy_building"] },
  ],
  land_ruin: [
    { trace: "fallow_law", base: 1, moeurs: { mutual_aid: 1 }, stabilite: 0.6 },
    { trace: "terraces", base: 0.8, moeurs: { novelty: 1.2, mutual_aid: 0.5 }, richesse: 0.4, apres: ["water_law", "irrigation"] },
    { trace: "forest_law", base: 0.7, moeurs: { freedom: -1 }, stabilite: 0.7 },
    { trace: "crop_rotation", base: 0.7, moeurs: { novelty: 1.5 }, apres: ["irrigation"] },
    { trace: "penance_cult", base: 0.5, moeurs: { piety: 1.4 } },
    { trace: "new_trades", base: 0.6, terre: -0.7, moeurs: { novelty: 1.2 }, richesse: 0.4 },
    { trace: "diaspora", base: 0.8, terre: -0.7, moeurs: { openness: 0.8 }, richesse: -0.4 },
    { trace: "raiding", base: 0.5, terre: -0.7, moeurs: { warlike: 1.4 }, stabilite: -0.5 },
  ],
  magic_disaster: [
    { trace: "magic_ban", base: 2.5, moeurs: { novelty: -0.9, openness: -0.7, piety: 0.4 } },
    { trace: "magic_school", base: 1, moeurs: { novelty: 1.2 }, richesse: 0.4, stabilite: 0.4, magie: 4 },
    { trace: "scapegoats", base: 0.7, moeurs: { openness: -1.4 } },
    { trace: "penance_cult", base: 0.7, moeurs: { piety: 1.4 } },
    { trace: "remembrance", base: 0.7, moeurs: { mutual_aid: 0.6 } },
    { trace: "diaspora", base: 0.7, moeurs: { openness: 0.6 }, stabilite: -0.4 },
  ],
  servile_revolt: [
    { trace: "abolition", base: 2.2, moeurs: { freedom: 1.5, mutual_aid: 0.8, warlike: -0.4 } },
    { trace: "remembrance", base: 0.4, moeurs: { mutual_aid: 0.6, piety: 0.4 } },
    { trace: "strong_rule", base: 1, moeurs: { freedom: -1.4 } },
    { trace: "standing_army", base: 0.6, moeurs: { warlike: 1 }, richesse: 0.6 },
    { trace: "persecution", base: 0.5, moeurs: { openness: -1.3, mutual_aid: -0.4 } },
    { trace: "charter", base: 0.4, moeurs: { freedom: 1.3 }, stabilite: 0.3 },
  ],
};

/** « après une épidémie », pour la page d'une ville et la frise. */
export const APRES_LA_CRISE: Record<Crise, string> = {
  epidemic: "après une épidémie",
  famine: "après une famine",
  drought: "après une sécheresse",
  defeat: "après une défaite",
  conquest: "après une conquête",
  trade_ruin: "après la ruine du commerce",
  schism: "après un schisme",
  revolt: "après une révolte",
  disaster: "après une catastrophe",
  land_ruin: "quand la terre a cédé",
  magic_disaster: "après un sortilège qui a mal tourné",
  servile_revolt: "après une révolte d'esclaves",
};

/** Une trace au présent, telle que la page d'une ville la garde : ce que c'est, depuis quand, la crise d'origine, et si elle vient d'ailleurs. */
export const zTracePresente = z.object({
  key: z.enum(CLES_DE_TRACES as [CleDeTrace, ...CleDeTrace[]]),
  since: z.number().int(),
  crisis: z.enum(CRISES),
  /** Apprise ou reçue d'une autre ville, au lieu d'être née ici. */
  borrowed: z.boolean(),
});
export type TracePresente = z.infer<typeof zTracePresente>;
/** Une ville garde au plus tant de traces : les plus vives. */
export const TRACES_MAX = 8;

/** « née ici en 812, après une épidémie », « venue d'ailleurs en 840 ». */
export function origineDeLaTrace(t: TracePresente): string {
  return t.borrowed ? `venue d'ailleurs, an ${t.since}` : `an ${t.since}, ${APRES_LA_CRISE[t.crisis]}`;
}

/** Ce que ces traces font à la vie des gens, pour la narration, les plus vives d'abord ; les contenus durs seulement si la partie les permet. */
export function usagesDesTraces(traces: readonly TracePresente[], themesDurs: boolean, max = 4): string[] {
  return traces
    .filter((t) => themesDurs || TRACES[t.key].dur !== true)
    .slice(0, max)
    .map((t) => `${TRACES[t.key].usage[0].toUpperCase()}${TRACES[t.key].usage.slice(1)}.`);
}
