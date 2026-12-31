import { z } from "zod";
import { PREFERENCES_D_ORDRE } from "../rules/effetsSimultanes";
import { CLE_DE_SUJET } from "../rules/conversation";
import { zDateDeMort } from "../rules/relever";
import { CUNNING_STRIKES } from "./cunningStrikes";
import { COUPS_BRUTAUX } from "./brutalStrikes";
import { FRAPPES_DU_MOINE, TECHNIQUES_DU_MOINE } from "./techniquesDuMoine";

/**
 * V3-B5 — « Le moteur demande un jet, il ne le lance pas. » Ce que la barre
 * d'intention pose AVANT tout dé : le personnage sait ce qu'on lui demande,
 * jamais le résultat. Au plus une par personnage (`.nullable()`, jamais un
 * tableau) — une nouvelle intention remplace la précédente, elle ne s'y
 * empile pas.
 *
 * `modifier`/`chips`/`what`/`dc` sont déjà calculés au moment de la pose :
 * le chemin « annoncé à la main » ou « volet de dés » n'a plus qu'à ajouter
 * un nombre nu à `modifier`, jamais à relire la fiche une seconde fois — et
 * la fiche a pu changer entre la pose et la réponse (un +1 tiré, un
 * désavantage gagné), donc ce qui a été PROMIS au joueur au moment de la
 * demande est ce qui doit compter, pas ce que la fiche dit maintenant.
 */
export const PENDING_REQUEST_KINDS = ["weapon_attack", "weapon_damage", "skill_check", "ability_check", "saving_throw", "initiative"] as const;
export type PendingRequestKind = (typeof PENDING_REQUEST_KINDS)[number];

/**
 * V3.2-277 (ADR 0147) — le détail du DD fin : la base (la chose visée, ou le
 * palier), chaque condition de la scène, et le total borné. Même forme que
 * `DcDetail` (`fineDc.ts`) ; il part dans le fait du jet, jamais recalculé.
 */
export const zDcDetail = z.object({
  base: z.object({ label: z.string().min(1), dc: z.number().int() }),
  conditions: z.array(z.object({ label: z.string().min(1), delta: z.number().int().optional(), advantage: z.enum(["advantage", "disadvantage"]).optional() })),
  total: z.number().int(),
});

const zPendingRequestBase = z.object({
  kind: z.enum(PENDING_REQUEST_KINDS),
  /** id d'objet d'inventaire pour une arme, clé de compétence/caractéristique sinon — même `action_id` que `IntentChoice`. */
  action_id: z.string().min(1),
  target_id: z.string().nullable(),
  target_label: z.string().nullable(),
  advantage: z.enum(["normal", "advantage", "disadvantage"]),
  dc: z.number().int().nullable(),
  /**
   * Borne haute du nombre nu attendu : 20 pour un d20 (attaque, test,
   * sauvegarde) — mais des dégâts se lisent sur le dé de L'ARME, jamais un
   * d20. Une épée courte (1d6) plafonne à 6, doublé (dés du critique
   * comptés deux fois, jamais le modificateur — même règle qu'`action.ts`)
   * si `critical` est vrai. Fixé à la pose, comme `modifier`.
   */
  die_max: z.number().int().min(1),
  /** Somme déjà calculée des `chips` — c'est ce qu'un résultat nu (volet, à la main) doit recevoir en plus du dé. */
  modifier: z.number().int(),
  /** Le détail des sources du modificateur, pour le rejournaliser avec le jet une fois encaissé — jamais recalculé depuis la fiche à ce moment-là. */
  chips: z.array(z.object({ label: z.string(), value: z.number() })),
  /** Libellé humain de ce qui est demandé — « Attaque — épée longue », « Sauvegarde de Constitution ». */
  what: z.string().min(1),
  /** V3-B2 : quel intent.text a posé cette demande, pour le fait final ("Perrin attaque..."). */
  actor_name: z.string().min(1),
  player_action_text: z.string(),
  /** Vrai seulement pour une demande de DÉGÂTS posée après une attaque qui a touché en critique — double les dés au moment d'encaisser. */
  critical: z.boolean(),
  /**
   * V3.1-156 (ADR 0074) : les dés de bonus de la fiche (Bénédiction), fixés à
   * la pose comme `modifier`. Le serveur les lance à la résolution, quelle que
   * soit l'origine du naturel (règle 8). Absent des demandes d'avant : aucun.
   */
  // V4-173 : `damage_type`, un dé d'un autre type que l'arme (la force de la Marque du chasseur), lancé et appliqué à part.
  bonus_dice: z.array(z.object({ count: z.number().int().min(1), faces: z.number().int().min(1), label: z.string(), damage_type: z.string().max(40).optional(), soustrait: z.literal(true).optional() })).optional(),
  /**
   * ADR 0119 — une demande de dégâts dont chaque dé compte au moins cette
   * valeur (Armes à deux mains : 3). Le serveur l'applique aux dés qu'il lance
   * (l'arme au clic de fiche, les dés de bonus) ; aux vrais dés, `what` le dit.
   */
  die_min: z.number().int().min(2).max(20).optional(),
  /** V4-197 : un test dont le d20 compte au moins cette valeur (une forme qui assure les tests d'Intelligence et de Sagesse), avec le nom de la règle pour la trace. */
  d20_floor: z.object({ value: z.number().int().min(2).max(20), label: z.string().max(80) }).optional(),
  /** Combat à deux armes : l'attaque en plus d'une arme Légère, et ses dégâts chaînés (le modificateur ne s'ajoute pas, sauf don ou négatif). */
  light_extra: z.boolean().optional(),
  /** V4-105 (D9) : ce que les états de la cible font au critique de cette attaque, lu à la pose : d'office au contact (Paralysé, Inconscient), ou jamais. */
  etats_critique: z.enum(["contact", "jamais"]).optional(),
  /** ADR 0121 : l'attaque qui a ouvert le combat en solo porte son fait (qui contre qui, qui est surpris), rejoué en tête des faits du jet. */
  combat_opened: z.string().optional(),
  /** ADR 0121 : le combat que cette attaque a ouvert — « Annuler ce tour » le retire avec elle. */
  combat_opened_id: z.string().uuid().optional(),
  /** V3.2-277 : le détail du DD fin, quand le moteur l'a calculé (chose visée, conditions). Absent : DD saisi, opposé, ou sans DD. */
  dc_detail: zDcDetail.optional(),
  /** V3.2-68 : une attaque posée après le jet d'initiative qui ouvre le combat ; le fil ne remontre pas la phrase du joueur au-dessus d'elle. */
  after_initiative: z.boolean().optional(),
  /** V4-70 : les marques de botte qui ont changé l'avantage de cette attaque (Vexé, Sapé, Étudié) ; elles tombent à la résolution. */
  marks_used: z.array(z.object({ who: z.string(), key: z.string() })).optional(),
  /** V4-70 : l'attaque d'un combat solo, ses lignes et son round, pour poser les marques des bottes à la résolution. */
  combat_ref: z.object({ attacker: z.string().uuid(), target: z.string().uuid(), round: z.number().int().min(0) }).optional(),
  /** V4-70 : Botte tactique, choisie par la phrase (« pour le repousser ») ; la résolution vérifie que l'arme est maîtrisée. */
  tactical_mastery: z.enum(["push", "sap", "slow"]).optional(),
  /** V4-197 (Rossée de racines) : la botte en plus choisie par la phrase (« pour le renverser ») ; la résolution vérifie l'arme. */
  extra_mastery: z.enum(["push", "topple"]).optional(),
  /**
   * V4-119 (esquisse B) : le d20 vient de tomber, le personnage a l'Inspiration
   * héroïque ; le tour attend « Relancer » ou « Garder ». Le naturel et le total
   * (dés de bonus compris, déjà lancés) sont gardés ici, rien n'est encore écrit.
   */
  /** V4-125 : la condition de l'Attaque sournoise, constatée à la touche et portée par les dégâts chaînés ; absente, la fenêtre propose. */
  sneak_edge: z.boolean().optional(),
  /** V4-125 : les Frappes malicieuses choisies par la phrase et vérifiées à la pose ; leurs dés sortent de l'Attaque sournoise. */
  cunning_strikes: z.array(z.enum(CUNNING_STRIKES)).max(2).optional(),
  /** V4-130 : le Coup brutal choisi par la phrase et vérifié à la pose (l'avantage y est renoncé) ; joué à la touche. */
  brutal_strikes: z.array(z.enum(COUPS_BRUTAUX)).max(2).optional(),
  /** V4-172 : la frappe à mains nues en action Bonus (Arts martiaux) ou du Déluge de coups, nommée par la phrase ; payée à la résolution (`moineSolo.ts`). */
  monk_strike: z.enum(FRAPPES_DU_MOINE).optional(),
  /** V4-172 : les techniques du moine choisies par la phrase, jouées aux dégâts si le coup a porté (Frappe étourdissante, Technique de la Paume, Paume vibratoire). */
  monk_techniques: z.array(z.enum(TECHNIQUES_DU_MOINE)).max(3).optional(),
  inspiration_offer: z.object({ natural: z.number().int().min(1).max(20), total: z.number().int() }).optional(),
  /** V4-93 : la munition que ce tir dépense (la ligne du sac, sa fiche, son nom), retirée à la résolution. */
  ammunition: z.object({ ligne: z.string().min(1).max(120), cle: z.string().min(1).max(120), label: z.string().max(200) }).optional(),
  /** V4-93 : sous l'eau, au-delà de la portée normale : le tir rate d'office, quel que soit le dé. */
  auto_miss: z.boolean().optional(),
  /** V4-93 : « je l'assomme » au corps à corps : un coup qui mettrait la cible à 0 PV la laisse Inconsciente à 1 PV. */
  knock_out: z.boolean().optional(),
  /** V4-184 : un tir (arme à distance, ou arme lancée), lu à la pose ; ses dégâts chaînés le gardent (Dévier le projectile). */
  ranged_shot: z.boolean().optional(),
  /** V4-189 : une arme lancée, qui restera au sol près de sa cible une fois le dé tombé. */
  thrown: z.boolean().optional(),
  /** V4-189 : l'attaque vise la chose que nomme la phrase (« je frappe la porte ») ; ses dégâts vont à la chose. */
  object_hit: z.boolean().optional(),
  /** V4-183 : un test d'Influence (la créature, la demande lue) ; raté, la même demande de la même manière attendra 24 heures. */
  // V4-228 : `sujet`, ce qu'on cherche à lui faire dire ; la réponse se joue avec les suites du jet. V4-229 : `replique`, ce qu'elle dit en hésitant.
  influence: z.object({ npc_id: z.string().uuid(), demande: z.string().max(40).nullable(), sujet: z.string().regex(CLE_DE_SUJET).optional(), replique: z.string().max(400).optional() }).optional(),
  /** V4-86 : ce jet est un marchandage ; sa marge fixe les prix du jour dans le lieu. */
  marchandage: z.literal(true).optional(),
  /** V4-88 : ce jet cherche le marché noir de la ville ; la réussite mène à la personne qui le tient. */
  marche_noir: z.literal(true).optional(),
  /** V4-339 : ce jet cherche un milieu de l'ombre de la ville (la clé de l'interdit). */
  milieu: z.string().min(1).max(200).optional(),
  /** V4-348 : ce jet lance, dément ou étouffe un bruit ; la phrase dit lequel. */
  bruit: z.literal(true).optional(),
  /** V4-102 : ce jet cherche la valeur d'un objet du sac ; il n'aura pas d'autre essai. */
  estimation: z.object({ objet: z.string().min(1).max(80) }).optional(),
});

/**
 * V3.2-68 (ADR 0121, point 4) — `initiative` : le jet d'initiative du
 * personnage, demandé quand son attaque ouvre un combat. `then` est la
 * demande qui le suit (l'attaque elle-même), posée une fois l'ordre connu et
 * les PNJ plus rapides passés. Un seul niveau : `then` n'a pas de `then`.
 */
export const zPendingRequest = zPendingRequestBase.extend({ then: zPendingRequestBase.optional() });
export type PendingRequest = z.infer<typeof zPendingRequest>;

/**
 * V3.1-24 (ADR 0036 §3) — la concentration en cours : le sort (`spell_key`,
 * `null` pour une concentration posee a la main ou venue d'un participant
 * d'initiative) et son libelle. Au plus une par personnage.
 */
export const zConcentration = z.object({ spell_key: z.string().nullable(), label: z.string() });
export type Concentration = z.infer<typeof zConcentration>;

/**
 * Forme de `entity_runtime_state.state` (V1-B3, specs/wiki-blocs.md §4.2) :
 * ni build, ni valeur derivee — ce qui change a chaque tour de jeu et
 * depend de la campagne. Jamais dans le bloc `character` (V1-B2), jamais
 * une `entity_revision` : une mutation de jeu ecrit un `session_event`
 * (specs/wiki-blocs.md §4.5).
 */
export const zRuntimeState = z.object({
  hp: z.object({
    current: z.number().int().nonnegative(),
    temp: z.number().int().nonnegative(),
  }),
  // Cle libre ("d10", "d8"...) plutot qu'un type ferme : depend des classes du personnage.
  hit_dice: z.record(z.string(), z.number().int().nonnegative()),
  exhaustion: z.number().int().min(0).max(6),
  /**
   * V2.1-26 — l'inspiration héroïque, qui n'existait nulle part.
   *
   * `.default(0)` et jamais un champ requis : `zRuntimeState.parse` tourne à
   * chaque ouverture de fiche (`getOrInitializeRuntimeState`), et toutes les
   * lignes déjà en base ont été écrites sans ce champ. Aucune migration SQL —
   * `state` est un `jsonb`, seule sa forme Zod change.
   *
   * Un ENTIER, pas un booléen : le SRD 2024 rend l'inspiration binaire, mais
   * beaucoup de tables en distribuent plusieurs. L'entier couvre les deux, la
   * borne haute évite qu'un clic répété fasse dériver le compteur.
   */
  inspiration: z.number().int().min(0).max(5).default(0),
  xp: z.number().int().nonnegative(),
  // Cle = id de tracker du bloc `resources` (V1-B2) ; valeur = usages consommes, pas restants.
  resources: z.record(z.string(), z.number().int().nonnegative()),
  // Cle = niveau d'emplacement ("1".."9") ; valeur = emplacements consommes.
  spell_slots_used: z.record(z.string(), z.number().int().nonnegative()),
  /** V3.1-113 (ADR 0045) — emplacements de pacte consommés. `.default(0)` : les lignes déjà en base n'ont pas ce champ, aucune migration SQL. */
  pact_slots_used: z.number().int().nonnegative().default(0),
  conditions: z.array(z.string()),
  death_saves: z.object({
    success: z.number().int().min(0).max(3),
    fail: z.number().int().min(0).max(3),
  }),
  // Ids d'entites (objets attunes, cf. `inventory.items[].attuned`).
  attuned: z.array(z.string()),
  /** V3-B5 — `.default(null)`, même raison que `inspiration` : toutes les lignes déjà en base ont été écrites sans ce champ, aucune migration SQL. */
  pending_request: zPendingRequest.nullable().default(null),
  /** V3.1-24 — `.default(null)`, même raison que `inspiration` : les lignes déjà en base n'ont pas ce champ, aucune migration SQL. */
  concentration: zConcentration.nullable().default(null),
  /** V3.1-119 — les choix qu'un repos a rouverts (clés de `character.choices`), en attente d'une réponse. `.default([])`, même raison que `inspiration`. */
  choices_to_refresh: z.array(z.string().min(1)).max(50).default([]),
  /**
   * V4-111 (brique A5) — l'heure de jeu jusqu'où les aubes ont été comptées
   * pour ce personnage (ses charges « à l'aube »). `null` : jamais encore ;
   * la première lecture pose la marque sans rien recharger. Facultatif
   * (les lignes déjà en base n'en ont pas) : aucune migration SQL.
   */
  dawn_checked_at: z.object({ day: z.number().int().nonnegative(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).nullable().optional(),
  /**
   * V4-183 (choix A de l'auteur) — l'ordre des effets simultanés que la
   * personne a posé d'avance pour son personnage (`effetsSimultanes.ts`).
   * Absent : soins d'abord. Facultatif : aucune migration SQL.
   */
  ordre_des_effets: z.enum(PREFERENCES_D_ORDRE).optional(),
  /**
   * V4-175 (ADR 0176) — quand la fiche est morte (trois échecs) : le round du combat en cours, l'heure de la
   * scène. Posée et effacée par la base seule (déclencheur `stamp_runtime_death`), jamais par le code : un fait,
   * pas un calcul. Facultative : les lignes d'avant n'en ont pas, et une fiche vivante non plus.
   */
  died_at: zDateDeMort.nullable().optional(),
  /**
   * V4-197 (Belluaire, choix de l'auteur) — à la table, sans horloge de scène : les PV que garde le compagnon primitif
   * entre deux combats, posés à la fin d'un combat, lus quand il revient au combat suivant. Absent ou `null` : PV au
   * maximum (le Repos long l'efface). Un état, pas une valeur dérivée : son maximum se recalcule à chaque combat.
   */
  companion_hp: z.number().int().nonnegative().nullable().optional(),
  /**
   * V4-195 (Animation des morts) — à la table, les morts-vivants que la fiche a animés : le nom de chacun (celui de sa
   * ligne de combat), sa sorte et la minute du monde où l'emprise prend fin (24 heures). Le solo les garde dans la
   * scène (`mortsAnimes`). Facultatif (jsonb) : aucune migration.
   */
  morts_animes: z.array(z.object({ entityId: z.string().min(1).max(80), jusqua: z.number().int(), cle: z.string().min(1).max(60) }).strict()).max(60).optional(),
  /**
   * V4-197 (Chaos maîtrisé) : un double tirage de table en attente du choix — l'activation qui l'a lancé, la table,
   * les deux dés du serveur et leurs entrées ; `tour_des_pnj` : le tour du solo s'est arrêté là, les PNJ jouent après
   * la réponse. Facultatif (jsonb) : aucune migration.
   */
  table_choice: z
    .object({
      rule_key: z.string().min(1).max(160),
      activation_id: z.string().min(1).max(160),
      label: z.string().min(1).max(80),
      tirages: z.array(z.object({ valeur: z.number().int().min(1), entree: z.string().max(80).nullable() })).length(2),
      tour_des_pnj: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  /**
   * V5-20 (ADR 0223) — la pratique d'une entité sans classe : ses heures par compétence, jamais son niveau (règle 16) ;
   * `day`, les heures déjà comptées dans la journée en cours. Facultatif (jsonb) : aucune migration.
   */
  practice: z
    .object({
      hours: z.record(z.string().min(1).max(240), z.number().finite().positive().max(1e15)),
      day: z.object({ key: z.string().min(1).max(60), hours: z.number().min(0).max(24) }).optional(),
      /** V5-32 : les mélanges d'éléments déjà essayés, réussis ou non : l'atelier ne les cache plus. */
      mixes: z.array(z.string().min(1).max(60)).max(200).optional(),
      /** V5-28 : l'âge et le jour où ses années ont été comptées pour la dernière fois ; `hours`, ses heures ce jour-là (tare qui rouille). */
      aged: z.object({ age: z.number().int().min(0).max(100_000), day: z.number().finite(), hours: z.record(z.string().min(1).max(240), z.number().finite().positive().max(1e15)).optional() }).optional(),
    })
    .optional(),
});
export type RuntimeState = z.infer<typeof zRuntimeState>;
export type PratiqueGardee = NonNullable<RuntimeState["practice"]>;

export function defaultRuntimeState(): RuntimeState {
  return {
    hp: { current: 0, temp: 0 },
    hit_dice: {},
    exhaustion: 0,
    inspiration: 0,
    xp: 0,
    resources: {},
    spell_slots_used: {},
    pact_slots_used: 0,
    conditions: [],
    pending_request: null,
    concentration: null,
    choices_to_refresh: [],
    death_saves: { success: 0, fail: 0 },
    attuned: [],
  };
}
