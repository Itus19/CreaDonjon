import { zCatastropheVecue, type CatastropheVecue } from "./catastrophe";
import { zCielAppele, type CielAppele } from "../weather/cielAppele";
import { OUBLIS_MAX, zOubli, type Oubli } from "./npcKnowledge";
import { zRegistreDuSavoir, type RegistreDuSavoir } from "../reputation/savoirVendu";
import { HUMEURS_DE_FOULEE } from "./convocation";
import { REVEAL_KINDS } from "./reveler";
import { zObjetDuMonde, type ObjetDuMonde } from "./objetDuMonde";
import { zIllusion, type Illusion } from "./illusion";
import type { CompagnonDuPj } from "./compagnonPrimitif";
import { SKILLS, type Skill } from "./abilities";
import { TAILLES } from "./tailles";
import { DEMANDES, type InfluenceRatee } from "./influence";
import { CONVERSATIONS_GARDEES, ETAPES_GARDEES, type ConversationEnCours } from "./conversation";
import { z } from "zod";
import { zStoredEffectDuration, zStoredEffectPayload } from "./durableEffects";
import { TRIGGER_ZONES, type TriggerZone } from "./triggers";
import { budgetForTurn, zActionBudget, type ActionBudget } from "./actionBudget";
import { computeSortKey, dateFromSortKey, yearLength } from "../calendar/sortKey";
import type { CalendarConfig, GameDate } from "../calendar/types";
import type { AnneeDesNouvelles } from "../worldgen/troneEnVille";
import { NOUVELLES_SUES_MAX, zDelaisDeNouvelles, zNouvelleSue, type DelaisDeNouvelles, type NouvelleSue } from "../worldgen/nouvelles";
import { seasonOfDate } from "../calendar/startDate";
import { rafraichirLaVie, zSceneLife, type SceneLife } from "./sceneLife";
import { zFaitsQuiPesent, type FaitQuiPese } from "../worldgen/history/sim/faits";
import { zFilsDeLaScene, type FilsDeLaScene } from "./tamisDuPresent";
import type { EspritDeCombat } from "./combatMinds";
import type { Preparation } from "./actionPreparee";
import { zSurvieEtat, type SurvieEtat } from "./survival";
import { zEtatDuMilieu, zMilieuPose, type EtatDuMilieu, type MilieuPose } from "./milieu";
import { zJustice, type Justice } from "../reputation/justice";
import { zMaisonDuPersonnage, type MaisonDuPersonnage } from "./maisonDuPersonnage";
import { zCoutumesDuPersonnage, type CoutumesDuPersonnage } from "./coutumesEtat";
import { zFoiEnVue, type FoiEnVue } from "./foiEnVue";
import { zDevoirs, type Devoirs } from "./devoirsEtat";
import { zFonctionsTenues, type FonctionTenue } from "../fonctions/fonction";
import { zGouvernements, type Gouvernement } from "../fonctions/gouvernement";
import { zDonjons, zNiveauCourant, type Donjons, type NiveauCourant } from "./donjonsEtat";
import { zEtudes, type Etudes } from "./etudesEtat";
import { rangerLesVies, zViesSuivies, type ViesSuivies } from "../worldgen/filDeVieEtat";
import { zLanguesDuPersonnage, type LanguesDuPersonnage } from "./languesEtat";
import { zBruits, type Bruits } from "./bruitsEtat";
import { zMetier, type Metier } from "./metierEtat";
import { zCredit, type Credit } from "./creditEtat";
import { zMilieux, type Milieux } from "./milieuxEtat";
import { zTrainDeVieEtat, type TrainDeVieEtat } from "./trainDeVie";
import { zLogis, type Logis } from "../economie/logement";
import { zCompagnie, type Compagnie } from "./compagnie";
import { zRivales, type Rivales } from "./rivales";
import { ENGAGES_MAX, zEngagement, type Engagement } from "./gages";
import { zUsagesDuJour, type UsagesDuJour } from "./sortsPayants";
import { LIENS_D_HERITAGE, type LienDHeritage } from "./heritage";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { CARTE_PROCHE_MAX, type LieuDeLaCarte } from "../worldgen/reveal";
import { zDecouverteDifferee, DECOUVERTES_MAX, type DecouverteDifferee } from "../worldgen/pickpocket";
import { zStoredRedThread, type StoredRedThread } from "../intrigues/redThread";
import { zScenePositions, type ScenePositions } from "./scenePositions";
import { zBatimentDeLaScene, type BatimentDeLaScene } from "../worldgen/ville/placesNotees";
import { zRueDeLaScene, zTronconsParcourus, type RueDeLaScene } from "../worldgen/ville/marcheEnVille";
import { zPasDansLaContree, type PasDansLaContree } from "../worldgen/contree/pas";
import { zVoyage, type Voyage } from "../voyage/etat";
import {
  CONNAISSEURS_CONNUS_MAX, ETALS_SUIVIS_MAX, ESTIMATIONS_SUIVIES_MAX, VENTES_SUIVIES_MAX, zConnaisseurConnu, zEstimationTentee, zEtalEntame, zMarchandage, zVentesRecentes,
  type ConnaisseurConnu, type EstimationTentee, type EtalEntame, type Marchandage, type VentesRecentes,
  CONTACTS_CONNUS_MAX, zContactDuMilieu, zRechercheDuMarcheNoir, type ContactDuMilieu, type RechercheDuMarcheNoir,
} from "../economie/memoire";
import { zIntimeEnScene, type IntimeEnScene } from "../psyche/avances";
import { BLESSURES_MAX, zBlessureLaissee, type BlessureLaissee } from "../plume/anatomie";
import { CARCASSES_MAX, FOSSILES_SUIVIS_MAX, PIEDS_SUIVIS_MAX, PRELEVEMENTS_SUIVIS_MAX, zBetesDeLaScene, zCarcasse, zFossilesConnus, zPiedPris, type BetesDeLaScene, type Carcasse, type FossilesConnus, type PiedPris, zPrelevementGarde, type PrelevementGarde } from "../nature/memoire";
import { zVisiteDeVille, VISITES_GARDEES, type VisiteDeVille } from "../worldgen/history/visiteDeVille";
import { CERCLES_CONNUS_MAX, compterLeTempsEnVille, VILLES_SUIVIES, type CercleConnu, type TempsEnVille } from "./voyageLointain";

/**
 * V3-A4 — L'etat de scene (specs/moteur-de-jeu.md §6).
 *
 * Module PUR. Toutes les fonctions rendent une NOUVELLE scene : rien n'est
 * mute sur place, pour qu'une scene puisse etre comparee a la precedente et
 * qu'annuler un tour (V3-F2) reste possible.
 *
 * Le point qui justifie ce fichier : **le temps avance parce que le code le
 * fait avancer.** L'ADR 0009 a constate qu'un modele perd le fil du temps et
 * de qui est present — c'est la premiere cause d'incoherence en solo. Ici
 * franchir minuit est de l'arithmetique, pas une intuition.
 */

export const DAY_MINUTES = 24 * 60;

export type Lighting = "bright" | "dim" | "dark";

export interface GameTime {
  day: number;
  hour: number;
  minute: number;
}

export interface ScenePresence {
  entityId: string;
  /** Les trois zones abstraites, jamais une grille tactique (spec §6). */
  zone: TriggerZone;
  /** Un mot sur l'attitude ("mefiant"), pour la colonne « Présents » de V3-D3. */
  disposition?: string;
  /**
   * V3.2-28 — la pièce du lieu où se tient cette personne (`scenePresence.ts`).
   * `null` : l'espace principal du lieu. Absente : elle suit le personnage
   * (scène écrite avant ce ticket, ou personne entrée hors de toute pièce).
   */
  room?: string | null;
}

/**
 * V3-C2 — Un personnage incident : un nom et un trait tires par le
 * generateur (jamais invente par le modele), un identifiant LOCAL a cette
 * scene, jamais un UUID d'entite — c'est ce qui empeche le modele de la
 * confondre avec une vraie fiche (ADR 0009, trou n° 4). « Aucune ligne en
 * base hors du journal » : elle ne vit que dans `scene_states.state`, et
 * disparait quand la scene change de lieu (`setScene`), sauf a etre
 * ancree en entite reelle avant (`promoteToEntity`).
 */
export interface SceneSketch {
  id: string;
  name: string;
  trait: string;
  zone: TriggerZone;
  disposition?: string;
  /** Combien de fois elle a pris la parole (`npc_reaction`) — au-dela de trois, elle s'ancre. */
  timesSpoken: number;
  /** Le lieu ou elle a ete tiree — ce qui la fait disparaitre quand la scene change de lieu. */
  locationId: string;
  /** V3.2-28 — sa pièce dans le lieu, même sens que `ScenePresence.room`. */
  room?: string | null;
  /**
   * V3.2-268 (ADR 0144) — le nom tiré, secret tant que le récit ne l'a pas dit ;
   * `name` porte alors le titre vu. Jamais envoyé à l'écran (règle 5).
   */
  trueName?: string;
  /** V4-215 — ce qu'elle fait dans la vie, quand le moteur le sait (les gens croisés sur la route) : sa fiche en part si elle s'ancre. */
  archetype?: string;
  /** V4-354 — la fiche de départ, quand son rang la dit mieux que son métier. */
  fiche?: string;
}

/** V3.2-11 — une ligne de l'ardoise (`tab.ts`) : ce qui est dû, où, et à qui. */
export interface SceneTabLine {
  locationId: string;
  /** Le libellé de l'offre de la carte (« Bière »). */
  label: string;
  priceCp: number;
  /** Le nom de la personne qui a servi, si la phrase la désignait ; sinon dû « au lieu ». */
  creditor: string | null;
}

/** V4-123 — une attaque d'une créature convoquée, chiffrée au lancer (la forme de `NpcAttack`). */
const zAttaqueDeConvoque = z.object({
  name: z.string().min(1).max(80),
  melee: z.boolean(),
  ranged: z.boolean(),
  attackBonus: z.number().int(),
  damage: z.array(z.object({ count: z.number().int().min(0), faces: z.number().int().min(0), bonus: z.number().int(), type: z.string().max(40) })).max(6),
  /** V4-184 : la touche baisse le maximum de PV (Drain de vie du spectre levé par une âme-en-peine). */
  drain: z.object({ type: z.string().max(40).nullable(), soigneLaSource: z.boolean() }).optional(),
  /** V4-247 (Griffes du slaad) : la touche empêche la cible de regagner des PV jusqu'au début du prochain tour de la créature. */
  soinsBloques: z.literal(true).optional(),
  /** V4-258 : ce que la touche fait en plus (`play.riders`, chiffré au lancer). */
  cavaliers: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("condition"), condition: z.string().min(1).max(40), siEtat: z.string().min(1).max(40).optional() }),
        z.object({ kind: z.literal("temp_hp"), count: z.number().int().min(0).max(20), faces: z.number().int().min(0).max(20), bonus: z.number().int(), metres: z.number().min(0).max(30) }),
        z.object({ kind: z.literal("teleport"), metres: z.number().positive().max(60) }),
      ]),
    )
    .max(3)
    .optional(),
});
export const zConvoqueEnScene = z.object({
  combatId: z.string().min(1),
  participantId: z.string().min(1),
  maitreId: z.string().min(1),
  noms: z.array(z.string().min(1).max(80)).max(10),
  attaques: z.array(zAttaqueDeConvoque).max(6),
  parTour: z.number().int().min(1).max(10),
  /** L'ordre reçu : attaquer `cibleId` (une ligne de combat), ou se protéger (`null`). Il tient jusqu'au prochain. */
  ordre: z
    .object({
      cibleId: z.string().min(1).nullable(),
      /** V4-197 (Coordination facilitée) : l'action commune que le compagnon prend en plus, et ses dégâts de force. */
      commune: z.enum(["dodge", "disengage", "dash", "help"]).optional(),
      force: z.literal(true).optional(),
      /** V4-197 (Charge de la bête des terres) : l'ordre la fait charger sa cible. */
      charge: z.literal(true).optional(),
    })
    .optional(),
  /**
   * V4-197 (Compagnon primitif) : un compagnon n'agit que sur un ordre payé, qui ne vaut que pour son prochain tour ;
   * sans ordre il esquive, et il agit de lui-même quand son maître est Neutralisé.
   */
  compagnon: z.literal(true).optional(),
  /** V4-197 (Fureur bestiale) : le dé que la Marque du chasseur de son maître ajoute à sa première touche du tour. */
  marqueDuMaitre: z.object({ count: z.number().int().min(1).max(4), faces: z.number().int().min(1).max(20) }).optional(),
  /** V4-197 (Asservissement) : les dés de plus de sa première touche du tour sur une créature sous un effet de son maître (préfixe de l'id). */
  /** V4-197 (Convocation d'aberration) : la Régénération de sa forme, au début de son tour s'il a au moins 1 PV. */
  regeneration: z.object({ nom: z.string().min(1).max(80), pv: z.number().int().min(1).max(100) }).optional(),
  /** V4-197 (Convocation d'aberration) : l'aura de sa forme, au début de son tour s'il peut agir (sauvegarde ou dégâts). */
  aura: z
    .object({ nom: z.string().min(1).max(80), metres: z.number().min(0).max(30), ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int().min(1).max(40), count: z.number().int().min(1).max(10), faces: z.number().int().min(2).max(12), type: z.string().min(1).max(40) })
    .optional(),
  contreMarque: z.object({ effectPrefix: z.string().min(1).max(40), count: z.number().int().min(1).max(10), faces: z.number().int().min(2).max(12), damageType: z.string().min(1).max(40) }).optional(),
  /** V4-197 (Charge de la bête des terres) : le coup à élan de sa frappe, lu dans son texte (`chargeDuTexte`). */
  charge: z.object({ minM: z.number().min(0).max(60), des: z.object({ count: z.number().int().min(1).max(10), faces: z.number().int().min(1).max(20) }), renverseJusqua: z.enum(TAILLES).nullable() }).optional(),
  /** V4-258 : les noms des traits de sa forme, lus par le moteur (Tactique de meute, Résistance à la magie, Repli aérien). */
  traits: z.array(z.string().min(1).max(80)).max(8).optional(),
  /** V4-258 : ses vitesses de la forme, en mètres (au sol, en vol), pour rejoindre sa cible sur le plan. */
  vitesse: z.object({ metres: z.number().min(0).max(100), vol: z.literal(true).optional() }).optional(),
  /** V4-258 : sa riposte à qui la blesse, par sa réaction (`play.riposte`). */
  riposte: z.object({ nom: z.string().min(1).max(80), attaque: z.string().min(1).max(80), part: z.number().min(0).max(1) }).optional(),
  /** V4-184 : ses actions bonus chiffrées au lancer (Regard fiélon, Contact guérisseur de la monture d'outre-monde). */
  bonus: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("regard"), nom: z.string().min(1).max(80), cle: z.string().min(1).max(120), ability: z.literal("wis"), dc: z.number().int(), portee: z.number().min(0), etat: z.literal("frightened") }),
        z.object({ kind: z.literal("soin"), nom: z.string().min(1).max(80), cle: z.string().min(1).max(120), count: z.number().int().min(0), faces: z.number().int().min(0), bonus: z.number().int(), portee: z.number().min(0), /** V4-258 : son action, pas une action bonus. */ action: z.literal(true).optional() }),
        /** V4-197 (Convocation de fée) : la Foulée féerique et son humeur. */
        z.object({ kind: z.literal("foulee"), nom: z.string().min(1).max(80), cle: z.string().min(1).max(120), portee: z.number().min(0).max(60), humeur: z.enum(HUMEURS_DE_FOULEE).nullable(), dc: z.number().int().nullable() }),
      ]),
    )
    .max(4)
    .optional(),
});
export type ConvoqueEnScene = z.infer<typeof zConvoqueEnScene>;

/** V5-45 — ce que la scène retient d'une créature unique. `villes` : celles dont le personnage a entendu la version. */
export interface UniqueConnue {
  entityId: string;
  cle?: string;
  villes: string[];
  morte?: number;
}

export interface SceneState {
  /**
   * V3-B2 : passe de 1 a 2 en ajoutant `budgets`. V3-C2 : passe de 2 a 3 en
   * ajoutant `sketches`. V3-C6 : passe de 3 a 4 en ajoutant `weather`.
   * Aucune migration — la scene est un `jsonb` valide par Zod, et
   * SCHEMA.md §26 l'a voulu ainsi précisément pour qu'un champ ajoute au
   * moteur n'en demande pas.
   */
  __v: 4;
  locationId: string;
  present: ScenePresence[];
  time: GameTime;
  lighting: Lighting;
  activeCombatId: string | null;
  /** Les cinq derniers `session_events`, le plus recent en tete. */
  recentEvents: string[];
  /**
   * Le budget d'action de chaque acteur pour le tour EN COURS, indexe par
   * identifiant.
   *
   * Il vit dans la scene, et pas sur l'entite, parce qu'un budget de tour
   * est un fait de CETTE scene : annuler un tour (V3-F2) restaure une scene
   * entiere, et le budget doit suivre le meme sort que les zones et
   * l'heure. Le poser dans `entity_runtime_state` l'en aurait separe.
   */
  budgets: Record<string, ActionBudget>;
  /** V3-C2 — les personnages incidents de la scene courante, jamais persistants au-dela. */
  sketches: SceneSketch[];
  /**
   * V3-C6 — la condition tiree au generateur `meteo` (jamais une invention
   * du modele, meme hierarchie que le tirage d'un PNJ, V3-C2). `null` tant
   * qu'aucun tirage n'a reussi (aucun outil MJ dans ce monde, table vide) —
   * omise plutot qu'inventee (meme principe que la date sans calendrier
   * regle, V3-D2).
   */
  weather: string | null;
  /**
   * V3.2-11 — l'ardoise de la personne qui joue, tous lieux confondus
   * (`tab.ts`). Facultative et sans changer `__v` : une scène écrite avant
   * ce ticket n'a simplement rien de dû.
   */
  tabs?: SceneTabLine[];
  /** V4-86 : ce qu'on a vendu ces jours-ci, ville par ville : le marché s'en lasse. */
  ventes?: VentesRecentes[];
  /** V4-86 : le dernier marchandage, valable un jour dans son lieu. */
  marchandage?: Marchandage;
  /** V4-75 : ce qui a été chassé, pêché ou cueilli, contrée par contrée ; la réserve s'en remet avec le temps. Facultatif, sans changer `__v`. */
  prelevements?: PrelevementGarde[];
  /** V4-99 : les pieds altérés déjà pris, par contrée ; ils mettent des années à revenir. Ne part pas à l'écran. Facultatif, sans changer `__v`. */
  piedsAlteres?: PiedPris[];
  /** V4-101 : les sites de fossiles connus, et ce qu'on en a sorti. Facultatif, sans changer `__v`. */
  fossiles?: FossilesConnus[];
  /** V4-102 : les connaisseurs rencontrés, et les objets du sac dont le personnage a cherché la valeur. Facultatifs, sans changer `__v`. */
  connaisseurs?: ConnaisseurConnu[];
  estimations?: EstimationTentee[];
  /** V4-409 : ce que le personnage a déjà pris à un étal ce mois-ci. Facultatif, sans changer `__v`. */
  etals?: EtalEntame[];
  /** V4-88 : les gens du milieu que le personnage a trouvés, et sa dernière recherche du marché noir. Facultatifs, sans changer `__v`. */
  contactsDuMilieu?: ContactDuMilieu[];
  marcheNoirCherche?: RechercheDuMarcheNoir;
  /** V4-78 : les bêtes de la rencontre en cours (route, nuit, traque) ; à la fin du combat, les mortes pèsent sur la réserve et laissent une carcasse. */
  betes?: BetesDeLaScene;
  /** V4-390 : les corps et les blessures graves que les combats ont laissés, pour les décrire quand on les revoit. */
  blessures?: BlessureLaissee[];
  /** V4-388 : la nuit ouverte, l'avance qui attend une réponse, les refus du jour. Facultatif, sans changer `__v`. */
  intime?: IntimeEnScene;
  /** V4-78 : les carcasses à dépecer, là où elles sont tombées, tant que la viande est fraîche. */
  carcasses?: Carcasse[];
  /** V4-77 : le pays où chaque personnage a commencé ; il en reconnaît les plantes communes. Facultatif, sans changer `__v`. */
  terroir?: Record<string, Biome>;
  /**
   * ADR 0130 — la partie attend un nouveau personnage : le précédent est mort
   * et quelqu'un d'autre reprend. La scène garde le lieu et l'heure de la mort
   * ; l'ouverture (`ouvrirLaPartie`) repart d'elles puis retire la marque.
   * Facultative et sans changer `__v`.
   */
  releve?: true;
  /**
   * V4-189 — les PNJ assommés laissés après le combat : sans connaissance là où ils sont tombés, jusqu'à la fin du
   * repos court que l'assommé commence (SRD 5.2.1, « Assommer une créature »), une heure de jeu. Facultative, sans changer `__v`.
   */
  assommes?: { entityId: string; locationId: string; reveil: GameTime; zone: TriggerZone; room?: string | null }[];
  /** V4-180 (esquisse C) : ce que chaque personnage a lâché, là où il l'a lâché (`auSol.ts`). Facultative, sans changer `__v`. */
  auSol?: { entityId: string; itemId: string; label: string; locationId: string; room: string | null; point?: { x: number; y: number } }[];
  /**
   * ADR 0130 (2c) — la relève est un héritage : l'ouverture remet à
   * l'héritier ce qui reste au défunt, et écrit le lien (`lien`) quand
   * l'héritier est créé pour l'occasion (`null` : un parent qui existait).
   */
  heritage?: { defuntId: string; lien: LienDHeritage | null };
  /**
   * V3.2-158 (ADR 0135) — des années ont passé entre la mort et la relève :
   * leur durée et les faits que l'ouverture raconte, puis retire.
   */
  absence?: { mois: number; faits: string[] };
  /**
   * V3.2-155 — la ville de la carte autour de laquelle les lieux à une
   * journée de marche sont nés (`siteId`), et les lieux de la carte à portée
   * de nom (`carte`) : nommés par la personne qui joue, ils naissent depuis
   * la carte. Facultative et sans changer `__v`.
   */
  alentour?: { siteId: string; carte: LieuDeLaCarte[] };
  /**
   * V3.2-19 — la pièce où se trouve le personnage, dans le lieu courant.
   * `anchored` : elle vient du bloc « Pièces » de la page du lieu ; sinon
   * c'est une esquisse (`roomSketches`). Facultative et sans changer `__v`,
   * comme `tabs` : absente, on est dans le lieu sans pièce précise.
   */
  room?: SceneRoom | null;
  /** V3.2-19 — les pièces inventées et pas encore entrées dans le wiki, avec leurs visites. Laissées derrière quand on change de lieu. */
  roomSketches?: SceneRoomSketch[];
  /**
   * La fin du dernier repos long pris en dormant dans le récit, par entité
   * (`sleepRest.ts`, règle des 16 heures). Facultative et sans changer `__v`.
   */
  lastLongRestEnd?: Record<string, GameTime>;
  /**
   * V3.2-219 — les magiciens dont la préparation des sorts est ouverte depuis
   * leur repos long : l'action suivante la referme. Facultative.
   */
  preparationOuverte?: string[];
  /**
   * V3.2-220 — le familier de chaque personnage (Appel de familier) : sa page
   * du wiki, sa forme, et s'il a disparu (0 PV ; un nouvel appel le
   * rappelle). Facultative.
   */
  familiers?: Record<string, { entityId: string; forme: string; absent?: boolean }>;
  /**
   * V4-195 (Animation des morts) — les morts-vivants animés de chaque personnage : leur page du wiki et la minute du
   * monde où son emprise finit (`mortsAnimes.ts`). Ils le suivent et se battent dans son camp jusque-là. Facultative.
   */
  mortsAnimes?: Record<string, { entityId: string; jusqua: number; cle: string }[]>;
  /**
   * V4-197 (Compagnon primitif) — le compagnon de chaque personnage : sa page du wiki, sa fiche et ses PV gardés d'un
   * combat à l'autre (`compagnonPrimitif.ts`). Il le suit et entre au combat dans son camp. Facultative.
   */
  compagnons?: Record<string, CompagnonDuPj>;
  /** V3.2-220 — les personnages qu'un familier vient d'aider (action Aider) : avantage à leur prochaine attaque. Facultative. */
  aideRecue?: string[];
  /** V4-183 : les Influences ratées, la même demande de la même manière attendant l'heure dite (`influence.ts`). */
  influencesRatees?: InfluenceRatee[];
  /** V4-228 : les conversations par sujets, la dernière à la fin (`conversation.ts`) : la patience de chacun et ce qui a déjà été dit. Facultative. */
  conversations?: ConversationEnCours[];
  /** V4-275 : ce que le personnage a vendu de ce qu'il sait, le renom dépensé et les recettes obtenues (`savoirVendu.ts`). Rien avant la première vente. Facultative. */
  savoir?: RegistreDuSavoir;
  /**
   * V4-123 — les créatures convoquées en combat solo (Convocation de dragon…),
   * par ligne de combat : leur maître, les noms qui les désignent dans une
   * phrase, leurs attaques chiffrées au lancer (le profil suit le niveau du
   * sort, règle 16 : rien sur la fiche) et l'ordre reçu. Sans ordre, elles
   * esquivent (règles 2024). Une entrée dont la ligne a disparu est ignorée.
   * Facultative.
   */
  convoques?: ConvoqueEnScene[];
  /**
   * V4-67 — les actions préparées (Se tenir prêt) qui attendent leur
   * déclencheur, une par participant du combat (`actionPreparee.ts`).
   * Perdue au début du tour suivant de celui qui la tient. Facultative.
   */
  actionsPreparees?: Preparation[];
  /**
   * V3.2-221 — le tour des PNJ arrêté sur une attaque qui touche le
   * personnage, le temps qu'il réponde à la fenêtre de réaction : le PNJ, son
   * jet déjà lancé et la phrase du coup. La reprise le reprend sans relancer
   * de dé. Facultative.
   */
  npcEnPause?: {
    combatId: string;
    pnjParticipantId: string;
    avantLePj?: boolean;
    naturel: number;
    total: number;
    degats: number;
    critique: boolean;
    ca: number;
    phrase: string;
    /** V4-248 : le nom de l'attaque arrêtée, pour ce que sa touche fait de plus à la reprise (soins bloqués). */
    action?: string;
    types: string;
    /** V4-167 : les parts typées des dégâts du coup, pour les défenses du personnage à la reprise. */
    parts?: { type: string; amount: number }[];
    parBouclier?: boolean;
    /** V4-150 : le coup a porté ; la fenêtre attend la réaction du personnage aux dégâts (`degats`), pas à l'attaque. */
    surLesDegats?: true;
    /**
     * V4-173 : la pause est venue d'une action légendaire, jouée entre deux tours (Défense du chasseur supérieure sur
     * ses dégâts). `pnjParticipantId` est alors celui dont le tour suit et se joue à la reprise ; `fin` : c'était après
     * le dernier tour du round (la reprise s'arrête là). `finissantAvant` : la créature dont le tour venait de finir.
     */
    legendaire?: { fin: boolean; finissantAvant: string };
    /** V4-150 : il tente de se dégager de la prise du personnage ; la fenêtre attend sa réaction à ce test réussi. */
    degagement?: true;
    /**
     * V4-153 : le personnage a raté la sauvegarde qu'impose une capacité de ce PNJ ; la fenêtre attend sa
     * réaction (Contre-charme, Indomptable). Ce qu'il faut pour refaire l'issue sans relancer : la capacité
     * (nom, caractéristique, DD, état d'un échec, moitié sur réussite, type des dégâts), les dégâts déjà
     * lancés, et l'Esquive totale du personnage avec ses états. Le reste de la zone est déjà appliqué.
     */
    /**
     * V4-154 : la touche a imposé une sauvegarde que le personnage a ratée ; la fenêtre attend sa réaction.
     * `degats` et `etats` du coup sont ceux de l'échec ; ici, ceux d'une réussite (mêmes dés, rejoués).
     */
    /**
     * V4-154 : le sort d'un PNJ impose un état ; le personnage a raté sa sauvegarde et la fenêtre attend sa réaction.
     * `degats` : ceux d'un échec ; ici ceux d'une réussite, et de quoi tenir l'état s'il rate encore.
     */
    sortDuPnj?: {
      sortKey: string;
      nom: string;
      etats: string[];
      concentration: boolean;
      repete: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number } | null;
      lanceurId: string;
      degatsSiReussi: number;
      /** V4-114 (C18) : la conduite qu'il impose au personnage (Suggestion), rangée s'il rate encore. */
      conduite?: ConduiteEnAttente;
    };
    sauvegardeDuCoup?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number; total: number; degats: number; etats: string[] };
    sauvegardeDuPj?: {
      nom: string;
      ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
      dc: number;
      degatsLances: number;
      typeDegats: string | null;
      etat: string | null;
      moitie: boolean;
      /** V4-118 (H1) : `evasion`, les caractéristiques protégées ; absent : la Dextérité. */
      derobade?: { conditions: string[]; evasion?: string[] };
      /** V4-176 : l'état ratée se secoue par une sauvegarde refaite à la fin de chacun de ses tours (tenu par un effet qui dure). */
      repetee?: true;
      /** V4-184 : l'état tombe à la fin du prochain tour du PNJ ; `immunite` : réussie, elle immunise pour 24 heures. */
      prochainTour?: true;
      immunite?: true;
      /** V4-184 : la sauvegarde refaite ratée aggrave l'état (souffles de Sommeil et de Paralysie). */
      aggrave?: { conditions: string[]; repeat: boolean; rounds: number | null; endsOnDamage: boolean };
      /** V4-184 : les états posés avec le sien (Paralysé des Tentacules du chtuul), et la minute au bout de laquelle il tombe. */
      etatsLies?: string[];
      rounds?: number;
      /** V4-184 : l'état tient par la concentration de la créature (Chant envoûtant). */
      concentration?: true;
      /** V4-184 : ratée, la Domination de l'esprit de l'aboleth (Charmé, l'ordre « Sers », `effetDeDomination`). */
      domination?: true;
    };
    /** V4-65 : ce PNJ fuit l'allonge du personnage ; le tour attend sa réponse (« Frapper au passage » ou « Le laisser partir »). */
    opportunite?: true;
    /**
     * V4-197 (Vengeur implacable, esquisse A) : le coup au passage a touché et arrêté le PNJ ; la carte attend la
     * place où le personnage fait son demi-déplacement. `faits` : ce que le coup a déjà joué (dégâts appliqués),
     * repris à la reprise du tour des PNJ ; `places` : celles que le moteur a calculées sur le plan.
     */
    demiDeplacement?: {
      faits: string[];
      /** Sur le plan : la place (`x`, `y`) ; sans plan : les zones qui changent autour du personnage (`zones`). */
      places: { cle: string; label: string; x?: number; y?: number; metres: number; zones?: { entityId: string; zone: TriggerZone }[] }[];
    };
    /**
     * V4-65 : sans fuir, il quitte l'allonge du personnage en se déplaçant sur le plan (un tireur qui gagne un abri,
     * un PNJ qui change de cible). La reprise le pose à `vers`, puis il joue contre `cibleId` les attaques de `suite`
     * (rien si `suite` est vide : `phrase` dit alors son déplacement ; sinon `phrase` ouvre celle de l'attaque).
     */
    vers?: { x: number; y: number };
    cibleId?: string;
    /** V4-104 : les états que le coup pose s'il porte. */
    etats?: string[];
    /** V4-104 : les attaques de sa multiattaque qui restent après la réaction (noms), et l'abri de la cible. */
    suite?: string[];
    abri?: number;
    /**
     * V4-67 (esquisse B, choix de l'auteur) — le déclencheur de l'action que le personnage tenait prête vient
     * d'arriver : le tour attend sa réponse, une des `cibles` (ids de lignes, celles que l'action atteint à cet
     * instant) ou « Pas encore ». Vide pour un recul. La reprise achève ensuite le tour de ce PNJ
     * (sa fuite, ou les attaques de `suite` contre `cibleId`).
     */
    pret?: { declencheur: "approche" | "attaque" | "sort" | "sortie"; cibles: string[] };
    /**
     * V4-109 (esquisse A, choix de l'auteur) — le personnage peut réagir à ce que fait ce PNJ : contrer le sort
     * qu'il lance (`contresort` : le sort déjà résolu attend, ses dégâts par ligne et ses phrases, appliqués
     * seulement s'il passe), ou lui rendre le coup reçu (`represailles` : la reprise joue ensuite les attaques de
     * `suite` contre le personnage). La règle de la fiche qui réagit, et son nom.
     */
    reactionPj?: {
      /** V4-197 (Revitalisation) : `rattrapage`, rattraper le compagnon `cibleId` tombé à 0 PV (`pv` : ses PV après). */
      /** V4-197 (Branches de l'arbre) : `branches`, attirer le PNJ qui commence son tour, avant qu'il agisse. */
      kind: "contresort" | "represailles" | "rattrapage" | "branches";
      regle: string;
      label: string;
      pv?: number;
      sort?: {
        nom: string;
        cle: string;
        degats: Record<string, number>;
        faits: string[];
        usage: boolean;
        concentration?: string;
        /** V4-154 : l'état qu'il impose à ceux qui ont raté, posé (et tenu) s'il part. */
        etats?: { ratees: string[]; etats: string[]; concentration: boolean; repete: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number } | null };
        /** V4-114 (C18) : la conduite qu'il impose à ceux qui ont raté, rangée s'il part. */
        conduites?: ConduiteEnAttente[];
        /** V4-197 (Voleur de sorts) : le niveau où il le lance et sa caractéristique d'incantation, pour le voler. */
        niveau?: number;
        carac?: "str" | "dex" | "con" | "int" | "wis" | "cha";
        /** Son vrai nom (le voleur l'apprend en le volant), quand `nom` le cache (« un sort »). */
        nomReel?: string;
        /** V4-195 (Image miroir) : un sort d'attaque qui touche le personnage ; s'il part, ses répliques le jouent alors. */
        attaqueSurLePj?: true;
      };
    };
  };
  /**
   * V3.2-213 — un sort de détection tenu par concentration (Détection de la
   * magie), par entité : le sort et l'heure où il cesse. Tant qu'il tient, le
   * moteur redit à chaque tour ce qui rayonne autour du personnage. Facultative
   * et sans changer `__v`.
   */
  /** V4-197 (Illusion guérisseuse, esquisse A) : par personnage, qui sa phrase a nommé pour le soin de fin d'un effet (l'instance de l'effet, le nom). */
  soinsChoisis?: Record<string, { effet: string; nom: string }>;
  detection?: Record<string, { spellKey: string; until: GameTime; /** V4-112 (C16) : ce que le sort révèle, quand ce n'est pas la magie, et son nom. */ reveal?: { what: "magic" | "creatures" | "poison_disease"; creature_types?: string[]; range_m: number }; label?: string; /** V4-191 (Perception divine) : tenue sans concentration. */ concentration?: false }>;
  /**
   * V4-191 — la question de Vigilant posée après le jet d'Initiative : les plus
   * rapides attendent la réponse (échanger ou garder) avant de jouer. Facultative
   * et sans changer `__v`.
   */
  vigilant?: { combatId: string };
  /**
   * V3.2-109 — la dernière semaine de jeu rattrapée pour les intrigues de
   * chaque ville (`src/core/intrigues/catchUp.ts`), par identifiant de ville.
   * Facultative et sans changer `__v`. Un tour annulé la remet en arrière :
   * le rattrapage rejoué ne refait pas naître les mêmes intrigues.
   */
  intrigueWeeks?: Record<string, number>;
  /** V3.2-35 — la dernière semaine dont les rumeurs des autres villes ont été passées au crible (`cityWeeks.ts`). */
  rumourWeek?: number;
  /**
   * V4-222 — le tamis du présent (`tamisDuPresent.ts`) : les faits simulés qui
   * attendent d'arriver au personnage, et les vingt derniers fils montrés. Les
   * affaires secrètes y sont : jamais envoyé au client. Facultative et sans
   * changer `__v`.
   */
  fils?: FilsDeLaScene;
  /**
   * V4-220 — ce qui s'est passé en jeu et que l'histoire du monde n'a pas
   * encore vécu (greniers brûlés, argent déplacé, fléau porté). Le pas annuel
   * et le rattrapage de la ville les lisent ; chacun sait par son année ce qui
   * est déjà compté. Secret du MJ, jamais envoyé au client.
   */
  faitsQuiPesent?: FaitQuiPese[];
  /** V4-46 — le temps que les nouvelles mettent entre la ville où l'on est et les autres, par les routes de la carte (`nouvelles.ts`). Secret du MJ. */
  delaisDeNouvelles?: DelaisDeNouvelles;
  /** V4-46 — les nouvelles que le personnage a vues ou entendues, et celles qu'il a annoncées. */
  nouvellesSues?: NouvelleSue[];
  /** V4-47 — les démêlés du personnage avec la loi, par ville (`reputation/justice.ts`). */
  justice?: Justice;
  /** V3.2-38 — les villes dont le personnage connaît déjà de nom les personnalités publiques. */
  publicFiguresCities?: string[];
  /**
   * V3.2-114 — le fil rouge des destinées héroïque et élu·e, tiré une fois de
   * la chronique (`redThread.ts`) et gardé tel quel : une frise retouchée
   * ensuite ne le change pas. Secret du MJ, jamais envoyé au client. Un tour
   * annulé l'enlève s'il venait d'être tiré ; le prochain passage retire le même.
   */
  redThread?: StoredRedThread;
  /**
   * V3.2-31 — la vie du lieu (`sceneLife.ts`) : de quoi recalculer qui s'y
   * trouve à chaque heure, ceux que le moteur a fait entrer, et les
   * nouvelles à raconter. Facultative et sans changer `__v`.
   */
  life?: SceneLife;
  /** V3.2-201 — la dernière visite de chaque ville où le personnage est passé (par site), pour dire ce qui a changé au retour. */
  visitesDesVilles?: Record<string, VisiteDeVille>;
  /** V3.2-201 — ce que seul le MJ sait de ce qui a changé dans la ville depuis la dernière visite (ADR 0117), tant qu'on y reste. */
  retourEnVille?: { cityId: string; nom: string; secret: string };
  /**
   * ADR 0122 — le but et le moral de chaque PNJ du combat en cours, par
   * entité, fixés à l'ouverture (`espritDeCombat`). Dans la scène pour
   * qu'« Annuler ce tour » les restaure avec le reste. Facultatif et sans
   * changer `__v`.
   */
  combatMinds?: SceneCombatMinds;
  /**
   * V3.2-106 — la faim et la soif de chaque personnage, par entité
   * (`survival.ts`) : ce qu'il a mangé et bu depuis minuit, et l'état de la
   * règle. Dans la scène pour qu'« Annuler ce tour » le restaure avec
   * l'heure. Absente : la survie est coupée, ou n'a pas encore commencé.
   */
  survival?: Record<string, SurvieEtat>;
  /** V4-97 — les comptes du train de vie de chaque personnage, quand le réglage est allumé (`trainDeVie.ts`). */
  trainDeVie?: Record<string, TrainDeVieEtat>;
  /** V4-331 — ce que la parenté fait de la vie de chaque personnage : union annoncée, toits, dettes, propositions (`maisonDuPersonnage.ts`). Absent là où elle est restée simple. */
  maisons?: Record<string, MaisonDuPersonnage>;
  /** V4-350 — où loge chaque personnage, et ce qu'il doit (`economie/logement.ts`). */
  logis?: Record<string, Logis>;
  /** V4-339 (`specs/societes.md` §6.7) : par personnage, les milieux de l'ombre rencontrés, la confiance qu'ils lui font, et ses trahisons. */
  milieux?: Record<string, Milieux>;
  /** V4-342 (`specs/societes.md` §7.8) : par personnage, son impôt, l'appel aux armes, son engagement. */
  devoirs?: Record<string, Devoirs>;
  /** V4-334 (`specs/societes.md` §5.11) : par personnage, son travail, les métiers et les communes qui l'ont reçu, son dernier secours. */
  metiers?: Record<string, Metier>;
  /** V4-345 (`specs/societes.md` §8.8) : par personnage, sa leçon, les savoirs et les langues qu'il a appris, ceux qu'il a portés ailleurs. */
  etudes?: Record<string, Etudes>;
  /** V4-274 — les vies qui avancent (réglage de monde `vies`) ; absent : chacun reste une photographie. */
  vies?: ViesSuivies;
  /** V4-356 (`specs/histoire-du-monde.md` §32.2) : ce qu'on a changé dans chaque niveau des lieux d'aventure ; le niveau, lui, se retire. */
  donjons?: Donjons;
  /** V4-359 : le niveau de lieu d'aventure où l'on se tient ; jamais envoyé tel quel au client. */
  niveau?: NiveauCourant;
  langues?: Record<string, LanguesDuPersonnage>;
  bruits?: Bruits;
  /** V4-335 (`specs/societes.md` §5.8) : par personnage, ce qu'il doit, ce qu'on lui doit, et les villes où l'on sait qu'il ne rend pas. */
  credits?: Record<string, Credit>;
  /** V4-271 : ce que les villes ont relevé du personnage, et qui l'a reçu comme hôte. */
  coutumes?: Record<string, CoutumesDuPersonnage>;
  /** V5-80 (`specs/histoire-du-monde.md` §25.8) : qui connaît la foi du personnage, et où on l'a vue ; jamais envoyé tel quel au client. */
  foiEnVue?: Record<string, FoiEnVue>;
  /** V4-293 (`specs/societes.md` §12.2) : par personnage, ce qu'il tient et ce qu'il y a décidé ; jamais un compte (`fonctions/`). */
  fonctions?: Record<string, FonctionTenue[]>;
  /** V4-298 (`specs/societes.md` §12.5) : par ville, ce que le personnage y a décidé, la colère qu'il y lève, sa campagne. */
  gouvernements?: Record<string, Gouvernement>;
  /** V4-97 — les personnes à gages de chaque personnage (`gages.ts`). */
  gages?: Record<string, Engagement[]>;
  /** V4-354 — la compagnie de chaque personnage, quand il en a une (`compagnie.ts`). */
  compagnies?: Record<string, Compagnie>;
  /** V4-354 — ce que font les autres compagnies des maisons où l'on est passé (`compagniesRivales.ts`). */
  rivales?: Rivales;
  /** V4-93 — les munitions tirées pendant le combat en cours, par personnage puis par ligne du sac ; la moitié revient à la fin. */
  munitionsTirees?: Record<string, Record<string, { cle: string; nombre: number; label?: string }>>;
  /** V4-97 — les sorts vendus aujourd'hui par chaque lanceur, hors combat (ses usages par jour). */
  sortsVendus?: Record<string, UsagesDuJour>;
  /**
   * V3.2-39 — les vols que le personnage n'a pas remarqués : les pièces sont
   * déjà parties, le manque s'annonce plus tard, une fois (`pickpocket.ts`).
   * Dans la scène pour survivre au changement de lieu et pour qu'« Annuler
   * ce tour » les restaure. Absente : rien en attente.
   */
  deferredDiscoveries?: DecouverteDifferee[];
  /**
   * V3.2-125 (ADR 0132 §7) — où se tiennent le personnage et les présents
   * dans le plan de la pièce courante, en mètres (`scenePositions.ts`). Dans
   * la scène pour qu'« Annuler ce tour » les restaure. Absente, ou d'un autre
   * lieu ou d'une autre pièce : les zones restent celles d'aujourd'hui.
   */
  positions?: ScenePositions;
  /**
   * V3.2-163 (ADR 0132) — le tronçon de rue de la ville où se tient le
   * personnage (`marcheEnVille.ts`), gardé pendant qu'il est dans un lieu de
   * cette ville : la prochaine marche en part.
   */
  street?: RueDeLaScene;
  /** V3.2-163 — les tronçons parcourus, par ville : l'onglet Ville les montre. */
  streetsWalked?: Record<string, string[]>;
  /** V5-13 — l'enveloppe du bâtiment du lieu où l'on est, figée à l'arrivée : ses pièces y tiennent. Absente (monde d'avant, lieu hors d'une ville) : elles se tirent sans bâtiment. */
  batiment?: BatimentDeLaScene;
  /** V5-11 — les pas faits hors des routes de la carte, par pays : la carte de la contrée montre ce qui les borde. */
  contreeWalked?: PasDansLaContree;
  /** V3.2-225 (ADR 0139) — le voyage en cours, quand le personnage est sur la route. */
  voyage?: Voyage;
  /**
   * V4-237 (specs/intrigues.md §15.3) — quelqu'un est venu au personnage pour
   * un tort qu'il a commis ; sa réponse se lit dans la phrase du tour suivant.
   */
  confrontation?: {
    blockId: string;
    porteurId: string;
    sorte: "embuscade" | "demande" | "jugement" | "chantage" | "affront";
    prixCp: number | null;
    /** Le porteur accepte-t-il de l'argent (`accepteLaReparation`) ? Sinon payer ne débite rien. */
    accepteLArgent: boolean;
    locationId: string;
  };
  /**
   * V4-240 (specs/intrigues.md §17) — les créatures d'une menace que le
   * personnage affronte : toutes mortes, la menace recule d'une étape ; à sa
   * source, elle est détruite (`apresLeCombatDeLaMenace`).
   */
  menace?: { blockId: string; aLaSource: boolean; creatures: string[] };
  /** V4-216 — les gens d'une bande que le personnage affronte : leurs morts pèseront sur elle (`apresLeCombatDeLaBande`). */
  bandeCroisee?: { id: string; chef: string; effectif: number; repaire: string; creatures: string[]; chefId?: string };
  /** V4-216 — les chefs de bande déjà croisés, par bande : les recroiser, c'est retrouver la même page. */
  chefsDeBande?: Record<string, { entityId: string; nom: string }>;
  /**
   * V5-45 — les créatures uniques dont le personnage a entendu parler ou qu'il a vues : leur page, leur clé (dès la
   * première rencontre), les villes dont il a la version, et le jour de leur mort.
   */
  uniques?: Record<string, UniqueConnue>;
  /** V5-41 — les villes qu'un sort démesuré a frappées, par ville de la carte, tant que l'histoire du monde n'a pas récrit leur page (`catastrophe.ts`). Secret du MJ. */
  catastrophes?: Record<string, CatastropheVecue>;
  /** V3.2-229 — un sommeil interrompu, par personnage : ce qui a été dormi, combien d'interruptions, l'heure du réveil. */
  sommeilCoupe?: Record<string, { dormies: number; interruptions: number; fin: GameTime }>;
  /**
   * V4-184 — les guenaudes nocturnes qui hantent le sommeil d'un personnage, par personnage : celles qui ont fui un combat
   * contre lui, vivantes. Au prochain repos long, Hantise cauchemardesque (Rêve, sauvegarde de Sagesse), une fois par jour.
   */
  hantises?: Record<string, { entityId: string; nom: string; dc: number; dernierJour?: number }[]>;
  /** V4-110 — sous l'eau, par personnage : le souffle dépensé (minutes) et l'Épuisement de la suffocation (`souffleSousLEau`). */
  sousLEau?: Record<string, { minutes: number; epuisement: number }>;
  /** V4-182 — en l'air, par personnage : la hauteur dite (0 : au ras du sol), d'où il tombe jeté à terre ou neutralisé. */
  enVol?: Record<string, { metres: number }>;
  /**
   * V4-92 — les dangers du milieu où se tient chaque personnage (`milieu.ts`) :
   * ceux déjà annoncés, les minutes d'exposition qui n'ont pas fait une heure,
   * s'il est dans l'eau. Des faits, pas des jauges (règle 16).
   */
  milieu?: Record<string, EtatDuMilieu>;
  /** V4-92 — à la table, les dangers que le MJ pose ou retire (outil « Milieu »), et ceux en jeu. */
  milieuPose?: MilieuPose;
  /**
   * V4-116 (G1) — les objets du monde qu'un sort ou un geste a touchés (une
   * porte déverrouillée, un coffre sous Verrou magique), par `cleDObjet`.
   * Facultatif et sans changer `__v`.
   */
  objetsDuMonde?: Record<string, ObjetDuMonde>;
  /** V4-116 (G2) — les illusions posées dans le monde de la partie (`illusion.ts`). Facultatif et sans changer `__v`. */
  illusions?: Illusion[];
  /** V5-40 — le ciel qu'un sort a posé sur un lieu (`cielAppele.ts`). Facultatif et sans changer `__v`. */
  ciel?: CielAppele;
  /** V5-40 — ce qu'un sort a fait oublier du personnage à un PNJ. Il l'a su, donc rien ne le lui réapprend ; il ne s'en sert plus. Facultatif et sans changer `__v`. */
  oublis?: Oubli[];
  /** V4-116 (G3) — le sanctuaire que chaque lanceur a désigné pour Mot de retour : le lieu et son nom. Facultatif et sans changer `__v`. */
  sanctuaires?: Record<string, { locationId: string; nom: string }>;
  /** V4-196 (G3) — le temps passé dans chaque ville de la carte (par site) : la familiarité d'une Téléportation. */
  tempsEnVille?: Record<string, TempsEnVille>;
  /** V4-196 — la ville où l'horloge a compté la dernière fois : y revenir après l'avoir quittée ouvre un séjour. */
  derniereVille?: string;
  /** V4-196 (G3) — les séquences de runes de cercles permanents que connaît chaque lanceur (Cercle de téléportation). */
  cerclesConnus?: Record<string, CercleConnu[]>;
  /** V4-196 — les lieux dont la scène a déjà repris le bloc « Magie du lieu » (une lecture par lieu, au plus `MAGIE_LUE_MAX`). */
  magieLue?: string[];
  /** V4-196 — les lieux et pièces où le moteur a déjà tiré s'il cache une mimique (`mimiqueTiree`), au plus `MAGIE_LUE_MAX`. */
  mimiquesTirees?: string[];
  /**
   * V4-198 — la concentration de chaque PNJ qui tient une image (par entité) : le nom du sort, et le combat
   * sur la ligne duquel elle est passée (le tour des PNJ la pose et la relit), absent hors combat.
   */
  concentrationsPnj?: Record<string, { sort: string; combatId?: string }>;
  /**
   * V4-198 — les usages bornés (« 1/Day ») de chaque PNJ, d'un combat à l'autre et hors combat, jusqu'à son
   * repos long (`reposDuPnj.ts`) ; `retour` : la minute absolue où ils lui reviennent.
   */
  usagesPnj?: Record<string, { retour: number; cles: Record<string, number> }>;
}

/** V4-196 — les lieux dont la scène garde la trace d'avoir lu la « Magie du lieu ». */
export const MAGIE_LUE_MAX = 60;

export interface SceneCombatMinds {
  combatId: string;
  agresseurId: string;
  cibleId: string;
  esprits: Record<string, EspritDeCombat>;
}

export interface SceneRoom {
  locationId: string;
  name: string;
  description: string;
  anchored: boolean;
}

export interface SceneRoomSketch {
  locationId: string;
  name: string;
  description: string;
  visits: number;
}

export const RECENT_EVENTS_KEPT = 5;

const zGameTime = z.object({
  day: z.number().int().nonnegative(),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
});

const zSceneSketch = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  trait: z.string().min(1),
  zone: z.enum(TRIGGER_ZONES),
  disposition: z.string().min(1).optional(),
  timesSpoken: z.number().int().nonnegative(),
  locationId: z.string().min(1),
  room: z.string().min(1).max(80).nullable().optional(),
  trueName: z.string().min(1).max(160).optional(),
  archetype: z.string().min(1).max(40).optional(),
  fiche: z.string().min(1).max(40).optional(),
});

/**
 * V4-114 (C18) — une conduite imposée par le sort d'un PNJ, en attente le temps d'une réaction du personnage :
 * la forme stockée d'un effet (`effectToRow`) et son porteur (l'identifiant de ligne), relue par `effectFromRow`.
 */
const zConduiteEnAttente = z.object({
  bearer: z.string().min(1).max(120),
  label: z.string().min(1).max(120),
  source_key: z.string().max(120).nullable(),
  modifiers: z.array(z.unknown()).max(20),
  duration: zStoredEffectDuration,
  payload: zStoredEffectPayload,
});
export type ConduiteEnAttente = z.infer<typeof zConduiteEnAttente>;

export const zSceneState = z.object({
  __v: z.literal(4),
  locationId: z.string().min(1),
  present: z.array(
    z.object({
      entityId: z.string().min(1),
      zone: z.enum(TRIGGER_ZONES),
      disposition: z.string().min(1).optional(),
      room: z.string().min(1).max(80).nullable().optional(),
    }),
  ),
  time: zGameTime,
  lighting: z.enum(["bright", "dim", "dark"]),
  activeCombatId: z.string().min(1).nullable(),
  recentEvents: z.array(z.string().min(1)).max(RECENT_EVENTS_KEPT),
  budgets: z.record(z.string(), zActionBudget),
  sketches: z.array(zSceneSketch),
  weather: z.string().min(1).nullable(),
  tabs: z
    .array(
      z.object({
        locationId: z.string().min(1),
        label: z.string().min(1).max(160),
        priceCp: z.number().int().nonnegative(),
        creditor: z.string().min(1).max(160).nullable(),
      })
    )
    .max(60)
    .optional(),
  ventes: z.array(zVentesRecentes).max(VENTES_SUIVIES_MAX).optional(),
  marchandage: zMarchandage.optional(),
  prelevements: z.array(zPrelevementGarde).max(PRELEVEMENTS_SUIVIS_MAX).optional(),
  piedsAlteres: z.array(zPiedPris).max(PIEDS_SUIVIS_MAX).optional(),
  fossiles: z.array(zFossilesConnus).max(FOSSILES_SUIVIS_MAX).optional(),
  connaisseurs: z.array(zConnaisseurConnu).max(CONNAISSEURS_CONNUS_MAX).optional(),
  etals: z.array(zEtalEntame).max(ETALS_SUIVIS_MAX).optional(),
  estimations: z.array(zEstimationTentee).max(ESTIMATIONS_SUIVIES_MAX).optional(),
  contactsDuMilieu: z.array(zContactDuMilieu).max(CONTACTS_CONNUS_MAX).optional(),
  marcheNoirCherche: zRechercheDuMarcheNoir.optional(),
  betes: zBetesDeLaScene.optional(),
  blessures: z.array(zBlessureLaissee).max(BLESSURES_MAX).optional(),
  intime: zIntimeEnScene.optional(),
  carcasses: z.array(zCarcasse).max(CARCASSES_MAX).optional(),
  terroir: z.record(z.string().min(1), z.enum(BIOMES)).optional(),
  room: z
    .object({ locationId: z.string().min(1), name: z.string().min(1).max(80), description: z.string().max(600), anchored: z.boolean() })
    .nullable()
    .optional(),
  roomSketches: z
    .array(z.object({ locationId: z.string().min(1), name: z.string().min(1).max(80), description: z.string().max(600), visits: z.number().int().positive() }))
    .max(40)
    .optional(),
  lastLongRestEnd: z.record(z.string(), zGameTime).optional(),
  preparationOuverte: z.array(z.string().min(1)).max(20).optional(),
  aideRecue: z.array(z.string().min(1)).max(20).optional(),
  influencesRatees: z
    .array(z.object({ cible: z.string().min(1), demande: z.enum(DEMANDES).nullable(), skill: z.enum(SKILLS as unknown as [Skill, ...Skill[]]), jusqua: zGameTime }))
    .max(20)
    .optional(),
  conversations: z
    .array(
      z.object({
        avec: z.string().min(1).max(80),
        echanges: z.number().int().min(0),
        derniere: zGameTime,
        dites: z.array(z.object({ cle: z.string().min(1).max(60), etape: z.number().int().min(0), menti: z.literal(true).optional() })).max(ETAPES_GARDEES),
        abordes: z.array(z.string().min(1).max(60)).max(ETAPES_GARDEES).optional(),
        tournure: z.string().max(60).optional(),
      })
    )
    .max(CONVERSATIONS_GARDEES)
    .optional(),
  savoir: zRegistreDuSavoir.optional(),
  convoques: z.array(zConvoqueEnScene).max(12).optional(),
  actionsPreparees: z
    .array(
      z.object({
        combatId: z.string().min(1),
        participantId: z.string().min(1),
        declencheur: z.enum(["approche", "attaque", "sort", "sortie"]),
        action: z.enum(["attaque", "recul", "sort"]),
        round: z.number().int(),
        sortKey: z.string().min(1).max(120).optional(),
        sortLabel: z.string().min(1).max(120).optional(),
        slotLevel: z.number().int().min(0).max(9).optional(),
      })
    )
    .max(20)
    .optional(),
  npcEnPause: z
    .object({
      combatId: z.string().min(1),
      pnjParticipantId: z.string().min(1),
      avantLePj: z.boolean().optional(),
      naturel: z.number().int(),
      total: z.number().int(),
      degats: z.number().int().min(0),
      critique: z.boolean(),
      ca: z.number().int(),
      phrase: z.string().max(400),
      action: z.string().max(120).optional(),
      types: z.string().max(120),
      parts: z.array(z.object({ type: z.string().max(30), amount: z.number().int().min(0) })).max(8).optional(),
      parBouclier: z.boolean().optional(),
      surLesDegats: z.literal(true).optional(),
      legendaire: z.object({ fin: z.boolean(), finissantAvant: z.string().min(1) }).optional(),
      degagement: z.literal(true).optional(),
      sortDuPnj: z
        .object({
          sortKey: z.string().min(1).max(120),
          nom: z.string().min(1).max(120),
          etats: z.array(z.string().min(1).max(40)).max(8),
          concentration: z.boolean(),
          repete: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int().min(0).max(40) }).nullable(),
          lanceurId: z.string().min(1),
          degatsSiReussi: z.number().int().min(0),
          conduite: zConduiteEnAttente.optional(),
        })
        .optional(),
      sauvegardeDuCoup: z
        .object({
          ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
          dc: z.number().int().min(0).max(40),
          total: z.number().int(),
          degats: z.number().int().min(0),
          etats: z.array(z.string().min(1).max(40)).max(8),
        })
        .optional(),
      sauvegardeDuPj: z
        .object({
          nom: z.string().min(1).max(120),
          ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
          dc: z.number().int().min(0).max(40),
          degatsLances: z.number().int().min(0),
          typeDegats: z.string().max(40).nullable(),
          etat: z.string().max(40).nullable(),
          moitie: z.boolean(),
          derobade: z.object({ conditions: z.array(z.string().max(60)).max(30), evasion: z.array(z.enum(["str", "dex", "con", "int", "wis", "cha"])).max(6).optional() }).optional(),
          repetee: z.literal(true).optional(),
          prochainTour: z.literal(true).optional(),
          immunite: z.literal(true).optional(),
          aggrave: z.object({ conditions: z.array(z.string().min(1).max(40)).min(1).max(4), repeat: z.boolean(), rounds: z.number().int().positive().nullable(), endsOnDamage: z.boolean() }).optional(),
          etatsLies: z.array(z.string().min(1).max(40)).max(4).optional(),
          rounds: z.number().int().positive().max(14400).optional(),
          concentration: z.literal(true).optional(),
          domination: z.literal(true).optional(),
        })
        .optional(),
      opportunite: z.literal(true).optional(),
      demiDeplacement: z
        .object({
          faits: z.array(z.string().max(600)).max(12),
          places: z
            .array(
              z.object({
                cle: z.string().min(1).max(80),
                label: z.string().min(1).max(140),
                x: z.number().optional(),
                y: z.number().optional(),
                metres: z.number().min(0),
                zones: z.array(z.object({ entityId: z.string().min(1), zone: z.enum(TRIGGER_ZONES) })).max(40).optional(),
              }),
            )
            .max(6),
        })
        .optional(),
      vers: z.object({ x: z.number(), y: z.number() }).optional(),
      cibleId: z.string().min(1).optional(),
      etats: z.array(z.string().min(1).max(40)).max(8).optional(),
      suite: z.array(z.string().min(1).max(80)).max(12).optional(),
      abri: z.number().int().min(0).max(10).optional(),
      pret: z.object({ declencheur: z.enum(["approche", "attaque", "sort", "sortie"]), cibles: z.array(z.string().min(1)).max(20) }).optional(),
      reactionPj: z
        .object({
          kind: z.enum(["contresort", "represailles", "rattrapage", "branches"]),
          regle: z.string().min(1).max(120),
          label: z.string().min(1).max(120),
          pv: z.number().int().min(1).max(999).optional(),
          sort: z
            .object({
              nom: z.string().min(1).max(120),
              cle: z.string().min(1).max(120),
              degats: z.record(z.string(), z.number().int().min(0)),
              faits: z.array(z.string().max(800)).max(16),
              usage: z.boolean(),
              concentration: z.string().max(120).optional(),
              etats: z
                .object({
                  ratees: z.array(z.string().max(80)).max(20),
                  etats: z.array(z.string().max(40)).max(15),
                  concentration: z.boolean(),
                  repete: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int().min(0).max(40) }).nullable(),
                })
                .optional(),
              conduites: z.array(zConduiteEnAttente).max(20).optional(),
              niveau: z.number().int().min(0).max(9).optional(),
              carac: z.enum(["str", "dex", "con", "int", "wis", "cha"]).optional(),
              nomReel: z.string().min(1).max(120).optional(),
              attaqueSurLePj: z.literal(true).optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
  familiers: z
    .record(z.string(), z.object({ entityId: z.string().min(1), forme: z.string().min(1).max(40), absent: z.boolean().optional() }))
    .optional(),
  mortsAnimes: z.record(z.string(), z.array(z.object({ entityId: z.string().min(1), jusqua: z.number().int(), cle: z.string().min(1).max(60) })).max(60)).optional(),
  compagnons: z
    .record(
      z.string(),
      z.object({ entityId: z.string().min(1), cle: z.string().min(1).max(200), variante: z.string().min(1).max(40).optional(), pv: z.number().int().nullable(), mortA: z.number().int().optional(), remplacable: z.literal(true).optional() }),
    )
    .optional(),
  soinsChoisis: z.record(z.string(), z.object({ effet: z.string().min(1).max(120), nom: z.string().min(1).max(120) })).optional(),
  detection: z
    .record(
      z.string(),
      z.object({
        spellKey: z.string().min(1),
        until: zGameTime,
        reveal: z.object({ what: z.enum(REVEAL_KINDS), creature_types: z.array(z.string().min(1)).optional(), range_m: z.number().positive() }).optional(),
        label: z.string().min(1).optional(),
        concentration: z.literal(false).optional(),
      })
    )
    .optional(),
  vigilant: z.object({ combatId: z.string().min(1) }).optional(),
  intrigueWeeks: z.record(z.string(), z.number().int()).optional(),
  rumourWeek: z.number().int().optional(),
  fils: zFilsDeLaScene.optional(),
  faitsQuiPesent: zFaitsQuiPesent.optional(),
  delaisDeNouvelles: zDelaisDeNouvelles.optional(),
  nouvellesSues: z.array(zNouvelleSue).max(NOUVELLES_SUES_MAX).optional(),
  justice: zJustice.optional(),
  publicFiguresCities: z.array(z.string().min(1)).max(200).optional(),
  redThread: zStoredRedThread.optional(),
  life: zSceneLife.optional(),
  visitesDesVilles: z
    .record(z.string().min(1), zVisiteDeVille)
    .refine((v) => Object.keys(v).length <= VISITES_GARDEES)
    .optional(),
  retourEnVille: z.object({ cityId: z.string().min(1), nom: z.string().min(1).max(120), secret: z.string().min(1).max(1000) }).optional(),
  combatMinds: z
    .object({
      combatId: z.string().min(1),
      agresseurId: z.string().min(1),
      cibleId: z.string().min(1),
      esprits: z.record(
        z.string(),
        z.object({
          but: z.enum(["arreter", "piller", "defendre", "survivre", "vaincre"]),
          protege: z.string().min(1).nullable(),
          mod: z.number().int().min(-6).max(6),
          etat: z.enum(["combat", "fuite", "rendu"]),
          testes: z.array(z.string().min(1)).max(40),
          impitoyable: z.boolean().optional(),
          proie: z.boolean().optional(),
        })
      ),
    })
    .optional(),
  survival: z.record(z.string(), zSurvieEtat).optional(),
  /** V4-97 : les comptes du train de vie de chaque personnage (jours dus depuis le dernier règlement). */
  trainDeVie: z.record(z.string(), zTrainDeVieEtat).optional(),
  maisons: z.record(z.string(), zMaisonDuPersonnage).optional(),
  logis: z.record(z.string(), zLogis).optional(),
  milieux: z.record(z.string(), zMilieux).optional(),
  devoirs: z.record(z.string(), zDevoirs).optional(),
  metiers: z.record(z.string(), zMetier).optional(),
  etudes: z.record(z.string(), zEtudes).optional(),
  vies: zViesSuivies.optional(),
  /** V4-356 : les écarts des niveaux visités des lieux d'aventure. */
  donjons: zDonjons.optional(),
  niveau: zNiveauCourant.optional(),
  /** V4-375 : les langues de chaque personnage, l'interprète loué, et les villes dont on lui a dit la langue. */
  langues: z.record(z.string(), zLanguesDuPersonnage).optional(),
  /** V4-348 : les bruits lancés dans la partie, avec leur auteur et leur vérité ; jamais envoyé au client. */
  bruits: zBruits.optional(),
  credits: z.record(z.string(), zCredit).optional(),
  coutumes: z.record(z.string(), zCoutumesDuPersonnage).optional(),
  /** V5-80 : ce que les gens savent de la foi du personnage ; jamais envoyé tel quel au client. */
  foiEnVue: z.record(z.string(), zFoiEnVue).optional(),
  fonctions: z.record(z.string(), zFonctionsTenues).optional(),
  gouvernements: zGouvernements.optional(),
  /** V4-97 : les personnes à gages de chaque personnage. */
  gages: z.record(z.string(), z.array(zEngagement).max(ENGAGES_MAX)).optional(),
  /** V4-354 : la compagnie de chaque personnage, et les autres. */
  compagnies: z.record(z.string(), zCompagnie).optional(),
  rivales: zRivales.optional(),
  /** V4-93 : les munitions tirées pendant le combat en cours. */
  munitionsTirees: z.record(z.string(), z.record(z.string(), z.object({ cle: z.string().min(1).max(120), nombre: z.number().int().positive().max(10000), label: z.string().max(200).optional() }))).optional(),
  sortsVendus: z.record(z.string(), zUsagesDuJour).optional(),
  deferredDiscoveries: z.array(zDecouverteDifferee).max(DECOUVERTES_MAX).optional(),
  positions: zScenePositions.optional(),
  street: zRueDeLaScene.optional(),
  streetsWalked: zTronconsParcourus.optional(),
  batiment: zBatimentDeLaScene.optional(),
  contreeWalked: zPasDansLaContree.optional(),
  voyage: zVoyage.optional(),
  /**
   * V4-237 (specs/intrigues.md §15.3) — Quelqu'un est venu au personnage pour
   * un tort qu'il a commis (une intrigue de suite arrivée à sa face) : sa
   * réponse se lit dans la phrase du tour suivant (`repondreALaConfrontation`).
   * `prixCp` : le prix de la réparation, de l'amende ou du silence.
   */
  confrontation: z
    .object({
      blockId: z.string().min(1).max(64),
      porteurId: z.string().min(1).max(64),
      sorte: z.enum(["embuscade", "demande", "jugement", "chantage", "affront"]),
      prixCp: z.number().int().nonnegative().max(1_000_000_000).nullable(),
      accepteLArgent: z.boolean(),
      locationId: z.string().min(1).max(64),
    })
    .optional(),
  menace: z.object({ blockId: z.string().min(1).max(64), aLaSource: z.boolean(), creatures: z.array(z.string().min(1).max(64)).min(1).max(16) }).optional(),
  bandeCroisee: z.object({ id: z.string().min(1).max(200), chef: z.string().min(1).max(120), effectif: z.number().int().min(0), repaire: z.string().min(1).max(300), creatures: z.array(z.string().min(1).max(64)).min(1).max(16), chefId: z.string().min(1).max(64).optional() }).optional(),
  chefsDeBande: z.record(z.string(), z.object({ entityId: z.string().min(1).max(64), nom: z.string().min(1).max(120) })).optional(),
  uniques: z.record(z.string().max(200), z.object({ entityId: z.string().min(1).max(64), cle: z.string().min(1).max(120).optional(), villes: z.array(z.string().min(1).max(160)).max(200), morte: z.number().int().optional() })).optional(),
  catastrophes: z.record(z.string().max(200), zCatastropheVecue).optional(),
  sommeilCoupe: z.record(z.string(), z.object({ dormies: z.number().int().nonnegative(), interruptions: z.number().int().positive(), fin: zGameTime })).optional(),
  hantises: z
    .record(z.string(), z.array(z.object({ entityId: z.string().max(200), nom: z.string().max(200), dc: z.number().int().min(1).max(40), dernierJour: z.number().int().optional() })).max(20))
    .optional(),
  sousLEau: z.record(z.string(), z.object({ minutes: z.number().nonnegative().max(100000), epuisement: z.number().int().min(0).max(6) })).optional(),
  enVol: z.record(z.string(), z.object({ metres: z.number().nonnegative().max(10000), levitation: z.literal(true).optional() })).optional(),
  milieu: z.record(z.string(), zEtatDuMilieu).optional(),
  milieuPose: zMilieuPose.optional(),
  objetsDuMonde: z.record(z.string(), zObjetDuMonde).refine((o) => Object.keys(o).length <= 60).optional(),
  illusions: z.array(zIllusion).max(12).optional(),
  ciel: zCielAppele.optional(),
  oublis: z.array(zOubli).max(OUBLIS_MAX).optional(),
  sanctuaires: z.record(z.string(), z.object({ locationId: z.string().min(1), nom: z.string().min(1).max(120) })).optional(),
  tempsEnVille: z
    .record(z.string().min(1), z.object({ minutes: z.number().int().nonnegative(), sejours: z.number().int().nonnegative() }))
    .refine((v) => Object.keys(v).length <= VILLES_SUIVIES)
    .optional(),
  derniereVille: z.string().min(1).max(64).optional(),
  magieLue: z.array(z.string().min(1).max(64)).max(MAGIE_LUE_MAX).optional(),
  mimiquesTirees: z.array(z.string().min(1).max(40)).max(MAGIE_LUE_MAX).optional(),
  concentrationsPnj: z
    .record(z.string().min(1).max(64), z.object({ sort: z.string().min(1).max(80), combatId: z.string().min(1).max(64).optional() }))
    .refine((o) => Object.keys(o).length <= 40)
    .optional(),
  usagesPnj: z
    .record(z.string().min(1).max(64), z.object({ retour: z.number().int(), cles: z.record(z.string().min(1).max(120), z.number().int().nonnegative()) }))
    .refine((o) => Object.keys(o).length <= 60)
    .optional(),
  cerclesConnus: z
    .record(z.string(), z.array(z.object({ siteId: z.string().min(1).max(64).optional(), locationId: z.string().min(1).max(64).optional(), nom: z.string().min(1).max(120) })).max(CERCLES_CONNUS_MAX))
    .optional(),
  releve: z.literal(true).optional(),
  assommes: z.array(z.object({ entityId: z.string().min(1), locationId: z.string().min(1), reveil: zGameTime, zone: z.enum(TRIGGER_ZONES), room: z.string().min(1).max(80).nullable().optional() })).max(40).optional(),
  auSol: z.array(z.object({ entityId: z.string().min(1), itemId: z.string().min(1), label: z.string().min(1).max(200), locationId: z.string().min(1), room: z.string().min(1).max(80).nullable(), point: z.object({ x: z.number(), y: z.number() }).optional() })).max(40).optional(),
  heritage: z.object({ defuntId: z.string().min(1), lien: z.enum(LIENS_D_HERITAGE).nullable() }).optional(),
  absence: z.object({ mois: z.number().int().min(1).max(1200), faits: z.array(z.string().min(1).max(400)).max(20) }).optional(),
  alentour: z
    .object({
      siteId: z.string().min(1).max(64),
      carte: z.array(z.object({ siteId: z.string().min(1).max(64), name: z.string().min(1).max(120), entityId: z.string().min(1).optional() })).max(CARTE_PROCHE_MAX),
    })
    .optional(),
});

export function emptyScene(locationId: string, time: GameTime = { day: 1, hour: 8, minute: 0 }): SceneState {
  return {
    __v: 4,
    locationId,
    present: [],
    time,
    lighting: lightingAt(time),
    activeCombatId: null,
    recentEvents: [],
    budgets: {},
    sketches: [],
    weather: null,
  };
}

/**
 * Ouvre le tour de quelqu'un : son budget repart neuf.
 *
 * C'est le CODE qui le remet a zero, jamais le joueur ni un modele — meme
 * discipline que l'horloge. Le budget de l'acteur precedent est conserve :
 * hors combat les tours ne s'alternent pas vraiment, et effacer celui d'un
 * autre ferait disparaitre une reaction deja depensee.
 */
export function startTurn(scene: SceneState, who: string, speed: number): SceneState {
  return { ...scene, budgets: { ...scene.budgets, [who]: budgetForTurn(speed) } };
}

/** Le budget courant de quelqu'un, ou celui d'un tour neuf s'il n'en a pas encore. */
export function budgetOf(scene: SceneState, who: string, speed: number): ActionBudget {
  return scene.budgets[who] ?? budgetForTurn(speed);
}

/**
 * Avance l'horloge de jeu. Refuse un delta negatif : le temps de jeu ne
 * remonte pas, et laisser passer un recul transformerait un bug d'appelant
 * en incoherence de partie difficile a retrouver. Annuler un tour (V3-F2)
 * restaurera une scene ENTIERE, il ne reculera pas l'horloge.
 */
export function advanceTime(time: GameTime, minutes: number): GameTime {
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new Error(`Le temps de jeu n'avance que de minutes entieres positives (recu : ${minutes}).`);
  }
  const total = time.day * DAY_MINUTES + time.hour * 60 + time.minute + minutes;
  return {
    day: Math.floor(total / DAY_MINUTES),
    hour: Math.floor((total % DAY_MINUTES) / 60),
    minute: total % 60,
  };
}

/**
 * V3-C6 — « Le passage jour/nuit change l'éclairage de la scène. » Avancer
 * l'heure sans jamais recalculer `lighting` laissait le décor figé au moment
 * où la scène avait été posée — corrigé ici, au même endroit que l'horloge,
 * pour qu'aucun appelant n'oublie l'un des deux.
 */
export function advanceSceneTime(scene: SceneState, minutes: number): SceneState {
  const time = advanceTime(scene.time, minutes);
  // V3.2-31 : les gens du lieu vont et viennent avec l'heure, au même endroit pour la même raison.
  // V3.2-34 : et la ville vit les heures passées ; le personnage voit ce qui arrive dans son lieu.
  return compterLaVille(garderLesAssommes(rafraichirLaVie({ ...scene, time, lighting: lightingAt(time) }, scene.time)), minutes);
}

/** V4-196 — la ville de la carte où se tient la scène, ou `null` hors des villes. */
export function villeDeLaScene(scene: SceneState): string | null {
  return scene.life && scene.life.locationId === scene.locationId ? (scene.life.settlement.siteId ?? null) : null;
}

/** La ville où l'on est : celle de la carte, sinon celle de la vie du lieu (monde sans carte). */
export function villeDIci(scene: SceneState): string | null {
  const siteId = villeDeLaScene(scene);
  if (siteId) return siteId;
  const vie = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  return vie ? `ville-${vie.settlement.seed}` : null;
}

/** V4-196 (G3) — l'horloge compte le temps passé en ville, au même endroit que l'heure (`compterLeTempsEnVille`). */
function compterLaVille(scene: SceneState, minutes: number): SceneState {
  const apres = villeDeLaScene(scene);
  if (!apres) {
    if (scene.derniereVille === undefined) return scene;
    const sans = { ...scene };
    delete sans.derniereVille;
    return sans;
  }
  const tempsEnVille = compterLeTempsEnVille(scene.tempsEnVille, { avant: scene.derniereVille ?? null, apres, minutes });
  return { ...scene, derniereVille: apres, ...(tempsEnVille ? { tempsEnVille } : {}) };
}

/** V4-189 — le mot des Présents pour un PNJ assommé (épicène). */
export const SANS_CONNAISSANCE = "sans connaissance";

const enMinutes = (t: GameTime) => t.day * DAY_MINUTES + t.hour * 60 + t.minute;

/**
 * V4-189 — le combat fini, ces PNJ assommés restent sans connaissance là où ils sont, une heure de jeu (le repos
 * court qu'ils commencent). Rien si la liste est vide.
 */
export function laisserLesAssommes(scene: SceneState, entityIds: readonly string[]): SceneState {
  const nouveaux = entityIds.filter((id) => !(scene.assommes ?? []).some((a) => a.entityId === id));
  if (nouveaux.length === 0) return scene;
  const reveil = advanceTime(scene.time, 60);
  const ajoutes = nouveaux.flatMap((id) => {
    const p = scene.present.find((x) => x.entityId === id);
    return p ? [{ entityId: id, locationId: scene.locationId, reveil, zone: p.zone, ...(p.room !== undefined ? { room: p.room } : {}) }] : [];
  });
  if (ajoutes.length === 0) return scene;
  return garderLesAssommes({ ...scene, assommes: [...(scene.assommes ?? []), ...ajoutes] });
}

/**
 * V4-189 — après chaque avance de l'heure : un assommé encore endormi reste aux Présents (la vie du lieu ne le fait
 * pas partir), « sans connaissance » ; l'heure passée, il reprend connaissance et la liste l'oublie.
 */
export function garderLesAssommes(scene: SceneState): SceneState {
  const liste = scene.assommes;
  if (!liste || liste.length === 0) return scene;
  const maintenant = enMinutes(scene.time);
  const dorment = liste.filter((a) => enMinutes(a.reveil) > maintenant);
  const reveilles = new Set(liste.filter((a) => enMinutes(a.reveil) <= maintenant).map((a) => a.entityId));
  let present = scene.present.map((p) => (reveilles.has(p.entityId) && p.disposition === SANS_CONNAISSANCE ? { entityId: p.entityId, zone: p.zone, ...(p.room !== undefined ? { room: p.room } : {}) } : p));
  // Ailleurs (le personnage a changé de lieu), l'assommé dort où il est tombé : rien à poser ici.
  for (const a of dorment.filter((x) => x.locationId === scene.locationId)) {
    const ici = present.find((p) => p.entityId === a.entityId);
    present = ici
      ? present.map((p) => (p.entityId === a.entityId ? { ...p, disposition: SANS_CONNAISSANCE } : p))
      : [...present, { entityId: a.entityId, zone: a.zone, disposition: SANS_CONNAISSANCE, ...(a.room !== undefined ? { room: a.room } : {}) }];
  }
  const { assommes: _liste, ...reste } = scene;
  void _liste;
  return { ...reste, present, ...(dorment.length > 0 ? { assommes: dorment } : {}) };
}

/**
 * Eclairage naturel deduit de l'heure. Bornes volontairement grossieres :
 * une regle qui a besoin de plus precis pose son propre eclairage sur la
 * scene (une cave reste `dark` a midi). Le calendrier reel du monde —
 * saisons, latitude — n'existe pas et n'est pas simule.
 */
export function lightingAt(time: GameTime): Lighting {
  // Plein jour 8h-17h, penombre 6h-7h et 18h-21h, nuit 22h-5h.
  if (time.hour >= 8 && time.hour < 18) return "bright";
  if (time.hour >= 6 && time.hour < 22) return "dim";
  return "dark";
}

export function sceneZoneOf(scene: SceneState, entityId: string): TriggerZone | undefined {
  return scene.present.find((p) => p.entityId === entityId)?.zone;
}

/** V3.2-28 — le nom de la pièce où se trouve le personnage dans le lieu courant, `null` hors de toute pièce. */
export function pieceCourante(scene: SceneState): string | null {
  return scene.room && scene.room.locationId === scene.locationId ? scene.room.name : null;
}

/**
 * Idempotent : quelqu'un de deja present n'entre pas deux fois. Arrive par defaut a portee de vue,
 * et (V3.2-28) dans la piece ou se trouve le personnage.
 */
export function enterScene(
  scene: SceneState,
  who: { entityId: string; zone?: TriggerZone; disposition?: string; room?: string | null },
): SceneState {
  if (scene.present.some((p) => p.entityId === who.entityId)) return scene;
  const ici = pieceCourante(scene);
  const room = who.room !== undefined ? { room: who.room } : ici !== null ? { room: ici } : {};
  return {
    ...scene,
    present: [...scene.present, { entityId: who.entityId, zone: who.zone ?? "far", disposition: who.disposition, ...room }],
  };
}

/** Faire sortir un absent ne change rien : une sortie est un etat vise, pas une transition a verifier. */
export function leaveScene(scene: SceneState, entityId: string): SceneState {
  if (!scene.present.some((p) => p.entityId === entityId)) return scene;
  return { ...scene, present: scene.present.filter((p) => p.entityId !== entityId) };
}

/**
 * Deplacer quelqu'un d'ABSENT leve, la ou le faire sortir ne leve pas : le
 * second decrit un etat vise deja atteint, le premier est une regle qui
 * croit agir sur quelqu'un qui n'est pas la — un silence ici cacherait un
 * declencheur mal ecrit.
 */
export function moveToZone(scene: SceneState, entityId: string, zone: TriggerZone): SceneState {
  if (!scene.present.some((p) => p.entityId === entityId)) {
    throw new Error(`"${entityId}" n'est pas dans la scene : impossible de le deplacer.`);
  }
  return { ...scene, present: scene.present.map((p) => (p.entityId === entityId ? { ...p, zone } : p)) };
}

/** Retient un evenement de session ; ne garde que les cinq plus recents, le plus recent en tete. */
export function rememberEvent(scene: SceneState, eventId: string): SceneState {
  return { ...scene, recentEvents: [eventId, ...scene.recentEvents].slice(0, RECENT_EVENTS_KEPT) };
}

/**
 * V3-C2 — Au-dela de ce nombre de repliques, une esquisse s'ancre : « elle a
 * parle plus de trois fois » (docs/BACKLOG_V3.md). Compte a part de
 * `RECENT_EVENTS_KEPT`, qui borne un contexte de prompt, pas une regle
 * d'ancrage.
 */
export const SKETCH_SPOKEN_ANCHOR_THRESHOLD = 3;

/** Ajoute une esquisse a la scene — jamais deux fois le meme identifiant local. */
export function addSketch(scene: SceneState, sketch: SceneSketch): SceneState {
  if (scene.sketches.some((s) => s.id === sketch.id)) return scene;
  // V3.2-28 : tirée là où se trouve le personnage, sauf pièce déjà dite.
  const room = pieceCourante(scene);
  const placed = sketch.room === undefined && room !== null ? { ...sketch, room } : sketch;
  return { ...scene, sketches: [...scene.sketches, placed] };
}

/** Retire une esquisse — ancree en entite reelle, ou disparue avec la scene. Une esquisse absente ne leve pas : elle est deja dans l'etat vise. */
export function removeSketch(scene: SceneState, sketchId: string): SceneState {
  if (!scene.sketches.some((s) => s.id === sketchId)) return scene;
  return { ...scene, sketches: scene.sketches.filter((s) => s.id !== sketchId) };
}

/** Une esquisse absente ne leve pas : un `npc_reaction` sur une esquisse deja ancree ce meme tour n'a rien a incrementer. */
export function recordSketchSpoke(scene: SceneState, sketchId: string): SceneState {
  if (!scene.sketches.some((s) => s.id === sketchId)) return scene;
  return { ...scene, sketches: scene.sketches.map((s) => (s.id === sketchId ? { ...s, timesSpoken: s.timesSpoken + 1 } : s)) };
}

/** Vrai une fois le seuil d'ancrage par la parole franchi (docs/BACKLOG_V3.md, V3-C2). */
export function sketchShouldAnchorForSpeaking(sketch: SceneSketch): boolean {
  return sketch.timesSpoken > SKETCH_SPOKEN_ANCHOR_THRESHOLD;
}

/**
 * Les esquisses ne survivent qu'a LEUR lieu de tirage : changer de lieu
 * (`setScene`) les laisse derriere, ancrees ou non — « les esquisses non
 * ancrees disparaissent a la fin de la scene » (V3-C2). Elles restent
 * retrouvables : leur tirage est deja journalise (`world_update`), disparaitre
 * de `scene_states` ne les efface pas du journal.
 */
/** V3.2-19 — changer de lieu laisse la pièce et les esquisses de pièces des autres lieux derrière. */
export function dropRoomsOutsideLocation(scene: SceneState, locationId: string): SceneState {
  const room = scene.room && scene.room.locationId === locationId ? scene.room : null;
  const roomSketches = (scene.roomSketches ?? []).filter((r) => r.locationId === locationId);
  if (room === (scene.room ?? null) && roomSketches.length === (scene.roomSketches ?? []).length) return scene;
  return { ...scene, room, roomSketches };
}

export function dropSketchesOutsideLocation(scene: SceneState, locationId: string): SceneState {
  const kept = scene.sketches.filter((s) => s.locationId === locationId);
  if (kept.length === scene.sketches.length) return scene;
  return { ...scene, sketches: kept };
}

/**
 * « Le joueur l'a nommee explicitement » (V3-C2) : le nom de l'esquisse
 * apparait comme un mot ENTIER dans le texte, jamais une sous-chaine
 * (« Bram » ne doit pas matcher dans « Brame », ni dans une phrase qui ne le
 * cite pas) — deterministe, jamais un jugement du modele.
 *
 * V3.2-44 — la tête du nom, avant la virgule, suffit : « Mabelle, du Fanal »
 * se nomme « Mabelle ». Un nom sans virgule (« Petit Wil ») reste entier,
 * sinon « un petit pain » l'ancrerait.
 */
export function textNamesSketch(text: string, sketchName: string): boolean {
  const entier = sketchName.trim();
  const tete = entier.split(",")[0]!.trim();
  return [entier, tete].some((nom) => {
    const escaped = nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return escaped !== "" && new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, "iu").test(text);
  });
}

/**
 * V3-D2 — Convertit `GameTime.day` (un compteur relatif, sans ancrage
 * calendaire) en une date du calendrier du monde, en posant que le premier
 * jour d'une scene neuve (`day: 1`, `emptyScene`) tombe sur la date que le
 * MJ a marquee comme "aujourd'hui" (`calendar.currentDate`).
 *
 * `null` si aucune date n'a ete reglee, ou reglee a une precision plus
 * large que le jour (annee seule, decennie...) : afficher un jour et un
 * mois calcules a partir d'une precision plus grossiere inventerait une
 * exactitude que le MJ n'a jamais donnee — meme principe que la meteo
 * omise tant que V3-C6 n'existe pas.
 */
export function sceneCalendarDate(day: number, calendar: CalendarConfig): GameDate | null {
  const anchor = calendar.currentDate;
  if (anchor === null || anchor.precision !== "day" || anchor.month === null || anchor.day === null) return null;

  const totalDays = computeSortKey(anchor, calendar) + (day - 1);
  const { year, month, day: dayOfMonth } = dateFromSortKey(totalDays, calendar);
  return { year, month, day: dayOfMonth, precision: "day", end: null, label: null };
}

/**
 * V3.2-196 — l'année du calendrier d'un jour de jeu : la date du calendrier
 * quand il en a une au jour près, sinon l'année d'aujourd'hui plus les années
 * écoulées depuis le premier jour. `null` si le calendrier n'a pas d'année.
 */
export function anneeDuJourDeJeu(jour: number, calendar: CalendarConfig): number | null {
  const date = sceneCalendarDate(jour, calendar);
  if (date) return date.year;
  const base = calendar.currentDate?.year;
  if (base === undefined || base === null) return null;
  return base + Math.floor((jour - 1) / (yearLength(calendar) || 365));
}

/**
 * V4-325 — où tombe l'année au calendrier pour le jour de scène `jour` : son
 * numéro, le jour de scène où elle a commencé et sa longueur, que la scène
 * garde avec les délais des nouvelles. Absent sans date réglée au jour.
 */
export function anneeDesNouvelles(jour: number, calendar: CalendarConfig): AnneeDesNouvelles | undefined {
  const date = sceneCalendarDate(jour, calendar);
  const longueur = yearLength(calendar);
  if (date === null || date.month === null || date.day === null || longueur <= 0) return undefined;
  const debutDeLAnnee = computeSortKey({ year: date.year, month: 1, day: 1 }, calendar);
  const aujourdhui = computeSortKey(date, calendar);
  return { an: date.year, premierJour: jour - (aujourdhui - debutDeLAnnee), longueur };
}

/**
 * V3.2-201 — l'année et la saison de la simulation d'un jour de jeu, pour le
 * rattrapage d'une ville : 0 printemps, 1 été, 2 automne, 3 hiver, la saison
 * de la météo (specs/meteo.md §4) lue au calendrier. L'hiver du début de
 * l'année du calendrier compte comme le printemps qui vient (0 : rien de
 * l'année n'est encore vécu) ; celui de la fin, comme l'hiver de l'année.
 * Sans date au jour près, le quart de l'année. `null` si le calendrier n'a
 * pas d'année.
 */
export function saisonDeLaSimulation(jour: number, calendar: CalendarConfig): { annee: number; saison: number } | null {
  const annee = anneeDuJourDeJeu(jour, calendar);
  if (annee === null) return null;
  const date = sceneCalendarDate(jour, calendar);
  const longueur = yearLength(calendar) || 365;
  if (!date || calendar.months.length === 0) return { annee, saison: Math.min(3, Math.floor((4 * ((jour - 1) % longueur)) / longueur)) };
  const avant = calendar.months.slice(0, (date.month ?? 1) - 1).reduce((n, m) => n + m.days, 0) + (date.day ?? 1);
  const saison = seasonOfDate(date, calendar);
  if (saison === "winter") return { annee, saison: avant <= longueur / 2 ? 0 : 3 };
  return { annee, saison: saison === "spring" ? 0 : saison === "summer" ? 1 : 2 };
}

/** V4-274 — la scène telle que la base la garde : `zSceneState` la relit entière. */
export const sceneAGarder = (scene: SceneState): unknown => (scene.vies ? { ...scene, vies: rangerLesVies(scene.vies) } : scene);
