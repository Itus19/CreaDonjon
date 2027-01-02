import type { JaugeFaim, JaugeSoif } from "@/src/core/rules/survival";
import type { VueDuTableau } from "@/src/i18n/guildeFr";
import type { IntentCatalog } from "@/src/core/rules/intent";
import type { TradeCatalog } from "@/src/core/rules/tradeIntent";
import type { PerceptionPercue } from "@/src/core/psyche/perception";
import type { EnversToi } from "@/src/core/psyche/enversToi";
import type { EtatVisible } from "@/src/core/rules/etatVisible";
import type { PartenaireVigilant } from "@/src/core/rules/vigilant";
import type { RaisonSansNarration } from "@/src/core/ai/providerError";

export type { RaisonSansNarration };
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import type { TraceStep } from "@/src/core/formula/evaluate";
import type { SlotChoice, SpellCost, SpellGenre } from "@/src/core/rules/spellCast";
import type { EffectArea } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import type { SpellCastingTime, SpellMaterial } from "@/src/core/schemas/rule-blocks/spellBlocks";

export type { PendingRequest };

/**
 * V3-B1 — Ce qui traverse la frontiere client/serveur pour un tour solo.
 *
 * Ces types vivent ici, et pas dans `src/server/services/turnIntent.ts`,
 * pour une raison mecanique : ce service porte `import "server-only"`, et
 * la barre d'intention est un composant client. Meme en `import type`,
 * pointer un module serveur depuis le client est une invitation a
 * l'accident le jour ou l'import cesse d'etre un type.
 */

/** `entity:<uuid>` (un present de la scene) ou `participant:<uuid>` (une ligne de combat). Le prefixe dit ou relire la cible. */
export type TargetId = string;

export interface IntentTargetDetail {
  id: TargetId;
  label: string;
  /** `null` pour un present de scene sans ligne de combat : sans CA, une attaque n'a pas de verdict, et on ne l'invente pas. */
  ac: number | null;
  hpCurrent: number | null;
  source: "combat" | "scene";
}

/**
 * V3.2-96 — un sort que ce personnage peut lancer, tel que la barre
 * d'intention le propose : son nom français, son niveau, ce que le moteur en
 * sait jouer, et les niveaux d'emplacement encore libres (vide pour un sort
 * mineur, qui n'en demande aucun).
 */
export interface SpellOption {
  key: string;
  label: string;
  level: number;
  genre: SpellGenre;
  concentration: boolean;
  slots: SlotChoice[];
  /** V3.2-97 : ce que le sort prend dans un round, d'après son temps d'incantation (`long` : une minute ou plus, hors combat seulement). */
  cost: SpellCost;
  /** V3.2-97 : sa zone (cône, sphère…, en mètres : V4-55), `null` pour un sort à une cible ; une zone touche tous les présents nommés. */
  area: EffectArea | null;
  /** V3.2-118 : sa durée en rounds (1 minute = 10), `null` pour un sort instantané ou sans durée chiffrée. */
  durationRounds: number | null;
  /** V3.2-219 : l'étiquette Rituel, et le temps d'incantation de la fiche (V4-55 : typé). Absents : pas un rituel, une action. */
  ritual?: boolean;
  castingTime?: SpellCastingTime;
  /** V3.2-222 : ses composantes (V, S, M) et la composante matérielle (V4-55 : prix et consommation typés). Absentes : aucune vérifiée. */
  components?: ("V" | "S" | "M")[];
  material?: SpellMaterial;
  /**
   * V4-59 (ADR 0157) : lancé depuis un objet du sac — `key` vaut alors `objet:<ligne>:<activation>`, `spellKey` la fiche
   * du sort. Aucun emplacement : `slots` liste les niveaux qu'on peut choisir en payant plus de charges (Baguette).
   */
  objet?: { spellKey: string; itemLabel: string; cout: string };
  /**
   * V4-129 : lancé sans emplacement à son niveau (Maîtrise des sorts : `at_will` ; Sorts de prédilection,
   * Initié à la magie : les usages qui restent). Absent : aucun lancer gratuit disponible.
   */
  freeCast?: "at_will" | number;
  /** V5-32 : la magie vient du monde, ce sort se paie en points ; `force`, le DD de Volonté quand il dépasse son plafond ; `hors`, de combien il est hors d'atteinte. */
  points?: { cout: number; reste: number; force?: number; hors?: number; /** V5-34, V5-35 : un sort prêté ; ces points sont de la Faveur, ou du crédit auprès d'une puissance. */ pret?: "foi" | "pacte" };
  /** V4-129 : l'école de magie (nom anglais, « Evocation ») : Façonneur de sorts. */
  school?: string;
  /** V4-197 : les listes de classes du sort (`spell_casting.classes`). */
  listes?: string[];
  /**
   * V4-171 : lançable par Intervention divine (« par intervention divine » dans la phrase), sans emplacement.
   * `prepare: false` : un sort de clerc que la fiche n'a pas préparé — il ne part que par l'Intervention.
   */
  intervention?: { prepare: boolean };
}

export interface IntentBarData {
  /** V4-64 : `vitesseMetres`, la vitesse au sol en mètres (bandeau du tour en combat). */
  actor: { entityId: string; name: string; vitesseMetres?: number };
  catalog: IntentCatalog;
  /** V3.2-10 : ce qui s'achète, se vend ou se donne ici, et la bourse — lu par `interpretTrade` dans le navigateur. */
  trade: TradeCatalog;
  targetDetails: IntentTargetDetail[];
  /** V3.1-132 : les clés des règles du personnage (aptitudes de classe, d'espèce, dons), pour l'avertissement « règle non jouable » du mode solo. */
  ruleKeys: string[];
  /** V3.2-96 : les sorts que le personnage peut lancer ; absent ou vide pour qui n'en a pas. */
  spells?: SpellOption[];
  /** À 0 PV, ni stabilisé ni mort : le tour est un jet contre la mort. */
  aTerre?: boolean;
  /** Mort (trois échecs) : en solo, la partie est terminée. */
  mort?: boolean;
  /** V3.2-220 : le familier a pris l'action Aider ; la prochaine attaque du personnage a l'avantage. */
  aideRecue?: boolean;
}

export interface TurnRecord {
  /** `roll` des qu'un de est tombe, `player_action` pour une action libre — les deux `kind` existants de `session_events`, jamais un nouveau. */
  kind: "roll" | "player_action";
  /**
   * Les faits etablis, en phrases. C'est ce que V3-B2 donnera au modele —
   * deja resolus, deja journalises. Le modele les habille, il ne les
   * produit pas.
   */
  facts: string[];
  /** `null` hors campagne : sans campagne il n'y a pas de session ou journaliser. */
  eventId: string | null;
  detail: Record<string, unknown>;
}

/**
 * La scène courante, ses identifiants déjà résolus en noms (V3-B2). Le
 * client n'a jamais à retraduire un `uuid` : le serveur envoie ce qui
 * s'affiche.
 */
/** ME-5 — la météo telle que l'écran l'affiche : des clés, libellées par `messages/` (`solo.meteo`). */
export interface SceneWeatherView {
  sky: "clear" | "hazy" | "cloudy" | "overcast";
  precipitation: "none" | "drizzle" | "rain" | "downpour" | "thunderstorm" | "snow" | "sleet" | "hail";
  wind: "calm" | "breeze" | "wind" | "gale";
  /** V5-15 : d'où il vient, quand la carte le dit. */
  windFrom?: "north" | "northeast" | "east" | "southeast" | "south" | "southwest" | "west" | "northwest";
  fog: boolean;
  temperatureC: number;
  season: "winter" | "spring" | "summer" | "autumn" | null;
  exposure: "outdoor" | "sheltered" | "indoor";
}

export interface SceneView {
  /** ADR 0130 : présent quand la partie attend le personnage qui reprend après une mort (la page envoie à l'ouverture). */
  releve?: true;
  locationId: string;
  locationName: string;
  /** `null` si le lieu a ete supprime entre-temps — pas de lien a poser sur une fiche introuvable (V3-D2). */
  locationSlug: string | null;
  /**
   * Le parent `part_of` direct du lieu de la scene, s'il en a un et s'il
   * est lui-meme un lieu (V3-D2, en-tete d'etat) — "la ville la plus
   * proche" au sens le plus litteral : le prochain conteneur, jamais la
   * racine de toute la hierarchie. `null` si le lieu n'a pas de parent, ou
   * si son parent n'est pas un lieu.
   */
  nearestCity: { name: string; slug: string } | null;
  /** V3.2-19 — la pièce où se trouve le personnage dans ce lieu (bloc « Pièces » ou esquisse) ; `null` hors de toute pièce. */
  roomName: string | null;
  time: { day: number; hour: number; minute: number };
  lighting: "bright" | "dim" | "dark";
  /**
   * ME-5 (specs/meteo.md) — calculée par le moteur à l'heure de la scène
   * (climat du lieu, saison du calendrier), jamais inventée ni stockée ; avec
   * l'exposition de l'endroit où se tient le personnage (dedans, à l'abri,
   * dehors). `null` : la météo n'a pas pu être calculée.
   */
  weather: SceneWeatherView | null;
  inCombat: boolean;
  /** V4-180 (esquisse C) : ce que le personnage a lâché là où il se tient ; absent : rien au sol. */
  auSol?: { itemId: string; label: string }[];
  /** V4-299 : le personnage tient au moins une fonction ; l'entrée « Mes charges » du rail en dépend. Rien d'autre n'en sort ici. */
  charges?: true;
  /** V4-347 — ce qu'il sait et qu'il sait interdit de dire dans cette ville ; absent tant qu'il ignore cette loi (filtré au serveur). `surveille` : des oreilles traînent. */
  aTaire?: { ville: string; sujet: "ruler" | "succession" | "defeat" | "famine" | "faith" | "proscribed"; surveille: boolean }[];
  /** V3.2-230 — le voyage en cours, résumé par le serveur (`resumeDuVoyage`) ; absent hors voyage. */
  voyage?: { destinationName: string; kmRestants: number; joursRestants: number; moyen: "pied" | "monture" | "charrette" };
  /** V3.2-67 : le combat en cours, pour le volet Combat du rail. `null` ou absent : aucun. */
  combatId?: string | null;
  /**
   * V3.2-106 — la faim et la soif du personnage, en mots, recalculées à
   * l'heure de la scène (`jaugesDeSurvie`). `null` : la scène ne les compte
   * pas pour lui (survie coupée, ou pas encore commencée).
   */
  survival?: { faim: JaugeFaim; soif: JaugeSoif } | null;
  /**
   * V4-225 — au cran « sans récit » : ce que le wiki laisse voir du lieu au personnage (personne ne le décrit).
   * Absent aux autres crans.
   */
  lieu?: { description: string | null; pieces: string[]; sorties: string[] };
  present: {
    entityId: string;
    name: string;
    /** ADR 0120 (V3.2-60) : pour ouvrir sa page du wiki dans le volet d'une personne. `null` ou absent : pas de lien. */
    slug?: string | null;
    zone: "engaged" | "near" | "far";
    /** Un mot sur l'attitude ("mefiant"), pose a l'entree en scene — `undefined` : rien n'ecrit ce champ aujourd'hui (V3-D3, colonne Présents). */
    disposition?: string;
    /** V3.2-14 (ADR 0111) : ce que ce present LAISSE VOIR envers le personnage, en bandes. `null` : aucune attitude connue. Absent hors du solo. */
    perception?: PerceptionPercue | null;
    /** V3.2-61 (ADR 0120 §6) : « Envers toi », les axes perçus arrondis à 5 avec leur flou. `null` : rien de connu. Absent hors du solo. */
    envers?: EnversToi | null;
    /** V3.2-61 : comment cette personne appelle le personnage (`knownAs` de son bloc Relation, s'il est lisible). */
    appelle?: string | null;
    /** V3.2-60 : la fiche a un portrait (servi par `/api/entities/[id]/portrait`). Absent hors du solo. */
    hasPortrait?: boolean;
    /** V3.2-60 : l'état qu'on voit, blessure en mot et conditions ; jamais les PV. Absent hors du solo. */
    etat?: EtatVisible;
    /** V3.2-268 (ADR 0144) : le personnage ignore son nom ; `name` est ce qu'on voit de lui. Absent hors du solo. */
    inconnu?: boolean;
    /** V4-97 : une personne à gages du personnage. Absent sinon. */
    aGages?: true;
  }[];
  /** V3-C2 — les personnages incidents de la scene : un nom et un trait tires au generateur, jamais une fiche. */
  sketches: {
    id: string;
    name: string;
    trait: string;
    zone: "engaged" | "near" | "far";
    disposition?: string;
    /** V3.2-268 (ADR 0144) : le personnage ignore son nom ; `name` est son titre. Le vrai nom ne quitte jamais le serveur. */
    inconnu: boolean;
  }[];
}

/**
 * V3-D3 — La colonne gauche, onglet Wiki : une entree deja resolue en nom,
 * slug et court extrait (premier paragraphe visible a CE joueur,
 * `resolveEntityRefExcerpts`). Aucun marqueur de decouverte : la donnee qui
 * le porterait (`entity_discoveries`) n'est jamais ecrite avant V3-C4.
 */
export interface WikiColumnEntry {
  id: string;
  name: string;
  slug: string;
  /** V3.2-120 (ADR 0129) : les autres noms de la fiche, pour lier le récit qui la cite ainsi. */
  aliases: string[];
  /** `null` : aucun bloc `text` visible sur cette fiche — la colonne l'affiche comme "Rien d'écrit pour l'instant.", jamais comme une erreur. */
  excerpt: string | null;
}

export interface WikiColumnGroup {
  /** `entity_kind` brut ("location", "pnj"...) — cle React, le libelle francais vit dans `label`. */
  kind: string;
  label: string;
  entries: WikiColumnEntry[];
}

/** V3-D3, onglet Quêtes — un objectif deja resolu, jamais de reference brute côté client. */
export interface QuestColumnObjective {
  id: string;
  text: string;
  done: boolean;
  /** V4-24 — le moteur ne sait pas la vérifier : la personne qui joue la coche elle-même. */
  aLaMain: boolean;
}

export interface QuestColumnEntry {
  /** L'id du bloc `quest` — stable, jamais reconstruit a partir du titre. */
  id: string;
  title: string;
  /** `null` : sans donneur, ou donneur non resolu (une reference de regle, hors de portee de ce ticket). */
  giverName: string | null;
  /** Les recompenses de la quete, deja jointes en une phrase — `null` si aucune n'est renseignee. */
  rewardText: string | null;
  objectives: QuestColumnObjective[];
}

/**
 * Un tour complet (V3-B2) : le jet, puis ce que les déclencheurs ont
 * réveillé, appliqué et persisté. Le fil de l'écran affiche les deux —
 * d'abord le fait, ensuite ce qu'il a changé.
 */
export interface TurnOutcome {
  record: TurnRecord;
  /** En français, dans l'ordre d'application : « Gobelin 2 : 7 → 2 PV ». */
  changes: string[];
  /** Les `narrate_hint` des règles déclenchées — pour la narration (V3-B4), jamais pour la mécanique. */
  hints: string[];
  /** Ce que le moteur n'a PAS pu appliquer, avec sa raison. Jamais tu. */
  ignored: string[];
  /** L'heure de jeu après le tour, `null` si la campagne n'a pas encore de scène. */
  time: { day: number; hour: number; minute: number } | null;
  /** V3.2-19 — la scène après un déplacement proposé par la narration et appliqué par le moteur ; absente sinon. */
  scene?: SceneView;
  /** V4-230 — la conversation après un échange de ce tour ; absente quand le tour n'en était pas un. */
  conversation?: ConversationVue;
  /** V4-191 — la question de Vigilant, après le jet d'Initiative ; absente sinon. */
  vigilant?: QuestionVigilantSolo;
  /** V3.2-227 — la route a ouvert un combat ce tour (une embuscade) : au premier round, seuls ceux plus rapides que le personnage jouent avant lui. */
  embuscade?: true;
  /** V3.2-100 — les PV max du personnage, déjà calculés par le tour : la narration dit son état sans recalculer la fiche. */
  actorHpMax?: number;
  /**
   * La narration IA de ce tour (câblage de V3-B2) — `null` dans TOUS les cas
   * où elle n'a pas abouti : pas de fournisseur configuré, appel raté,
   * sortie invalide, hors campagne. Jamais essentiel : le tour ci-dessus
   * est complet et journalisé que ce champ soit rempli ou non.
   */
  narration: { text: string; npcReaction: { npcId: string; text: string } | null } | null;
  /**
   * V3.1-223 — pourquoi `narration` est restée `null`, quand un appel était
   * attendu (tour en campagne) : aucun fournisseur, quota épuisé, clé
   * refusée… Absent quand la narration a abouti ou n'était pas attendue.
   */
  sansNarration?: RaisonSansNarration;
  /** La phrase du fournisseur quand il a refusé l'appel (« 402 : You need a subscription… »), clés masquées. */
  sansNarrationDetail?: string;
}

/**
 * V4-230 — la conversation par sujets telle que l'écran la montre : les sujets
 * à choisir, et ce qui vient de se passer. Jamais la couche, l'issue ni la
 * patience (règle 5, `specs/module-joueur-et-solo.md` §B4.10).
 */
export interface ConversationVue {
  npc: { id: string; nom: string };
  sujets: { cle: string; libelle: string; etat: "neuf" | "aborde" }[];
  /** La personne vient d'être abordée : ce qu'elle dit pour saluer. */
  salut?: string;
  /** V4-275 : ce que la liste montrée demande de savoir (« Ton renom : 3 »), à la place de la question d'usage. */
  note?: string;
  /** La liste s'est ouverte sans qu'un tour passe : personne abordée, ou phrase dont le sujet n'est pas reconnu. */
  sansTour?: true;
  /** Elle a pris congé : plus de sujets pour l'instant. */
  conge?: true;
  /** Les pages du wiki que la réponse a complétées ou fait connaître. */
  appris?: { nom: string; slug: string }[];
}

/**
 * V3-B5 — ce que `POST /api/solo/tour` rend pour un choix MECANIQUE en
 * campagne : rien n'est joue encore, la demande est posee, en attente du
 * nombre que le joueur annoncera (`POST /api/solo/tour/encaisser`).
 */
export interface PendingTurnResponse {
  /** V4-228 : `null`, la demande tombe et aucun tour n'est joué (le personnage n'insiste pas). */
  pending: PendingRequest | null;
}

/**
 * Un tour dont le jet vient d'etre ENCAISSE — meme forme qu'un tour immediat
 * (`TurnOutcome`), plus la demande de degats CHAINEE quand l'attaque a
 * touche : l'ecran doit alors relancer immediatement un encaissement, sans
 * repasser par une phrase a interpreter.
 */
export interface EncashedTurnOutcome extends TurnOutcome {
  chained: PendingRequest | null;
}

/**
 * V4-191 (esquisse S-B) — la question de Vigilant, posée avec le jet
 * d'Initiative : échanger son rang avec un allié, ou le garder. Les plus
 * rapides attendent la réponse (`POST /api/solo/vigilant`).
 */
export interface QuestionVigilantSolo {
  monInitiative: number | null;
  partenaires: PartenaireVigilant[];
}

/** V4-197 (Chaos maîtrisé) : ce que rend le dé gardé d'un double tirage — l'entrée jouée, puis les PNJ qui attendaient. */
export interface ReponseTirageSolo {
  faits: string[];
}

/** Ce que rend la réponse à la question de Vigilant : la phrase, les plus rapides joués, l'attaque encore à lancer. */
export interface ReponseVigilantSolo {
  faits: string[];
  chained: PendingRequest | null;
}

/**
 * V3.1-216 — un encaissement qui n'a pas joué le tour : une réaction peut
 * intervenir sur ce jet. La demande reste posée, rien n'est écrit, et le
 * bandeau de réaction prend la main ; le tour se jouera à la reprise.
 */
export interface FenetreReactionResponse {
  fenetre: string;
}

export type EncashedTurnResponse = EncashedTurnOutcome | FenetreReactionResponse;

/**
 * V4-119 (esquisse B) — le d20 est tombé et le personnage a l'Inspiration
 * héroïque : la pastille s'arrête sur le dé avec « Relancer » et « Garder ».
 * Rien n'est joué ; la réponse part à `POST /api/solo/tour/inspiration`.
 */
export interface OffreInspirationResponse {
  inspiration: { natural: number; total: number };
}

/**
 * V3.2-20 — la narration d'un jet déjà encaissé, demandée à part
 * (`POST /api/solo/tour/[eventId]/raconter`) pour que le dé s'affiche sans
 * attendre le modèle. Mêmes champs que dans `TurnOutcome`.
 */
export type NarrationTourResponse = Pick<TurnOutcome, "narration" | "sansNarration" | "sansNarrationDetail" | "time" | "scene">;

/**
 * V3-D4 — le fil, tel que `session_events` le rend. Un item par `kind`
 * RÉELLEMENT écrit par ce module (`turnFil.ts`) — `system` n'existe
 * encore nulle part dans le code : `other` est un repli défensif, jamais un
 * type qu'un appelant doit prévoir en pratique aujourd'hui. `note` (V3-D4
 * Phase 3) est la réponse du MJ à une question posée hors du temps de jeu.
 */
export type FilItem =
  | {
      id: string;
      seq: number;
      createdAt: string;
      kind: "narration";
      text: string;
      /** `npcName`/`attitude` : `null` pour une réplique écrite avant qu'on les garde (le fil montre alors la bulle seule). */
      npcReaction: { npcId: string; text: string; npcName: string | null; attitude: string | null } | null;
      /** V4-18 : le récit s'est arrêté en route ; `tourId` sert à le redemander. Absent pour un récit entier. */
      coupe?: { raison: "delai" | "echec"; tourId: string | null };
    }
  | { id: string; seq: number; createdAt: string; kind: "player_action"; text: string; facts: string[]; /** V4-226 : la scène dite par le moteur, quand aucun récit n'a raconté ce tour. */ scene?: string; /** V4-316 : pourquoi elle dit ce qui se sent, si le réglage le montre. */ causes?: string[] }
  | {
      id: string;
      seq: number;
      createdAt: string;
      kind: "roll";
      facts: string[];
      /** V4-226 : la scène dite par le moteur, quand aucun récit n'a raconté ce tour. */
      scene?: string;
      /** V4-316 : pourquoi elle dit ce qui se sent, si le réglage le montre. */
      causes?: string[];
      total: number | null;
      verdict: "success" | "fail" | null;
      trace: TraceStep[];
      origin: string | null;
      /** V3.2-20 : la phrase du joueur qui a demandé ce jet ; `null` pour des dégâts chaînés ou un jet sans phrase. */
      actionText: string | null;
    }
  | { id: string; seq: number; createdAt: string; kind: "rule_application"; changes: string[]; hints: string[]; ignored: string[] }
  /**
   * V3.2-213 — l'ouverture de la partie : la mise en contexte écrite par le
   * moteur (`texteDOuverture`), toujours là ; `narrated` : l'IA l'a déjà
   * racontée (sinon le fil propose de la redemander) ; `others` : les autres
   * faits du premier tour (des années passées, un héritage).
   */
  | { id: string; seq: number; createdAt: string; kind: "opening"; text: string; narrated: boolean; others: string[] }
  | { id: string; seq: number; createdAt: string; kind: "world_update"; note: string }
  /**
   * V4-166 — la note d'une modification de combat (`session_events.kind = combat`) : le sort d'un monstre qui
   * attend un Contresort, son issue, un tour passé, une correction. Seulement dans le journal du MJ (écran de
   * bataille) ; `byHand` : une correction à la main (V4-160).
   */
  | { id: string; seq: number; createdAt: string; kind: "combat_note"; note: string; byHand: boolean }
  | { id: string; seq: number; createdAt: string; kind: "note"; question: string; answer: string }
  /**
   * V3.2-27 (ADR 0114) — la ligne du tour, sous son dernier événement : l'heure
   * (`null` : pas de relevé), puis ce que le tour a changé. Elle remplace, DANS
   * un tour, les lignes `rule_application` et `world_update`. `last` : le seul
   * tour qu'on peut annuler. Construite à la lecture, jamais écrite.
   */
  | { id: string; seq: number; createdAt: string; kind: "turn_summary"; time: string | null; changes: string[]; hints: string[]; ignored: string[]; worldNotes: number; last: boolean; /** V4-18 : le tour est resté sans récit ; l'événement que « Raconter ce tour » redemande. */ aRaconter?: string | null }
  /**
   * V3.2-94 — la carte d'une quête qu'un PNJ confie : ce qu'elle demande et
   * rapporte, et si elle attend encore une réponse. L'état se lit dans le
   * journal (`etatDesOffres`), jamais stocké sur la carte.
   */
  | {
      id: string;
      seq: number;
      createdAt: string;
      kind: "quest_offer";
      blockId: string;
      title: string;
      giverName: string | null;
      objectives: string[];
      rewardText: string | null;
      etat: "en_attente" | "acceptee" | "refusee";
    }
  /** V4-355 — ce qui est affiché au tableau de la guilde, lu sur place : une ligne par affiche. Un bouton écrit sa phrase, il ne prend rien. */
  | ({ id: string; seq: number; createdAt: string; kind: "guild_board" } & VueDuTableau)
  /**
   * V3.2-68 (ADR 0120 §3) — la carte « Ordre d'initiative », posée sous le jet
   * d'initiative du personnage : tout l'ordre, chaque rang, les camps vus
   * depuis lui. Jamais une créature cachée. Lue dans le payload du jet.
   */
  | { id: string; seq: number; createdAt: string; kind: "initiative_order"; round: number; rangs: { label: string; initiative: number | null; soi: boolean; camp: "allie" | "adverse" }[] }
  /**
   * V4-65 (esquisse B) — l'attaque d'opportunité offerte au personnage : un PNJ
   * fuit son allonge, le tour des PNJ attend « Frapper au passage » ou « Le
   * laisser partir ». Une fois répondue, la carte garde sa réponse.
   */
  | { id: string; seq: number; createdAt: string; kind: "opportunity_offer"; pnjParticipantId: string; pnjLabel: string; etat: "en_attente" | "frappe" | "laisse" }
  /**
   * V4-109 (esquisse A, choix de l'auteur) — le personnage peut réagir à ce que
   * fait un PNJ : contrer le sort qu'il lance (Contresort), lui rendre un coup
   * reçu (Représailles). Le tour des PNJ attend ; deux boutons, « réagir » ou
   * « laisser ». Une autre phrase vaut « laisser ». Une fois répondue, la ligne garde sa réponse.
   */
  | {
      id: string;
      seq: number;
      createdAt: string;
      kind: "event_reaction_offer";
      pnjParticipantId: string;
      pnjLabel: string;
      reaction: "contresort" | "represailles" | "rattrapage" | "branches";
      /** Le nom de la réaction de la fiche (« Contresort », « Représailles »). */
      label: string;
      /** V4-197 (Revitalisation) : le compagnon tombé que le personnage peut rattraper. */
      cible?: string;
      /** Le sort qu'il lance, tel que le personnage le connaît (« un sort » s'il ne le reconnaît pas). */
      sort: string | null;
      etat: "en_attente" | "reagi" | "laisse";
    }
  /**
   * V4-67 (esquisse B, choix de l'auteur) — l'action que le personnage tenait
   * prête vient de se déclencher : le tour des PNJ attend. La ligne propose
   * chaque cible que l'action atteint à cet instant (aucune pour un recul :
   * « Reculer »), et « Pas encore ». Une fois répondue, elle garde la réponse.
   */
  | {
      id: string;
      seq: number;
      createdAt: string;
      kind: "ready_offer";
      pnjParticipantId: string;
      pnjLabel: string;
      action: "attaque" | "sort" | "recul";
      sort: string | null;
      cibles: { id: string; label: string }[];
      etat: "en_attente" | "joue" | "garde";
      cibleLabel: string | null;
    }
  | { id: string; seq: number; createdAt: string; kind: "other"; label: string };
