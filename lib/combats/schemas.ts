import { z } from "zod";
import { PREFERENCES_D_ORDRE } from "@/src/core/rules/effetsSimultanes";
import { zDesDeLaTable } from "@/src/core/dice/deLaTable";
import { COUPS_BRUTAUX } from "@/src/core/schemas/brutalStrikes";
import { FRAPPES_DU_MOINE, TECHNIQUES_DU_MOINE } from "@/src/core/schemas/techniquesDuMoine";
import { METAMAGIES, TYPES_TRANSMUTABLES, type MetamagieId } from "@/src/core/rules/ensorceleur";

/** "Lancer le combat" (V1-E4) depuis la composition de Rencontres (V1-E3) — les PJ ne sont pas inclus ici, ajoutes ensuite depuis l'ecran d'initiative. */
export const createCombatSchema = z.object({
  name: z.string().trim().max(200).nullable().default(null),
  monsters: z.array(
    z.object({
      entryKey: z.string().trim().min(1),
      label: z.string().trim().min(1),
      count: z.number().int().positive().max(50),
    })
  ),
});

/**
 * V4-211 (brique A14) : les options au jet cochées qui jouent une activation de leur fiche (« Options au jet »).
 * `options` part avec le jet ; `damageOptions` se choisit aux dégâts qui suivent la touche. Le service relit la fiche.
 */
const OPTION_COCHEE = z.object({ rule: z.string().min(1).max(200), option: z.string().min(1).max(80) }).strict();

/** Renommage et/ou changement de statut manuel (V1-E4) — au moins un des deux, jamais un corps vide. */
export const patchCombatSchema = z
  .object({
    name: z.string().trim().max(200).nullable().optional(),
    status: z.enum(["draft", "rolling", "running", "ended"]).optional(),
    /** V3.1-181 (ADR 0078) : la lumière ambiante du combat. */
    lighting: z.enum(["sunlight", "bright", "dim", "dark"]).optional(),
  })
  .refine((data) => data.name !== undefined || data.status !== undefined || data.lighting !== undefined, { message: "Rien à modifier." });

export const turnSchema = z.object({
  direction: z.enum(["next", "previous"]),
});

/** V4-170 (ADR 0177) : « Finir mon tour » d'une joueuse — sa ligne, et le round et le tour qu'elle a vus. Jamais de direction. */
export const finirMonTourSchema = z
  .object({
    participantId: z.string().uuid(),
    round: z.number().int().min(0).max(100000),
    turnIndex: z.number().int().min(0).max(1000),
  })
  .strict();

export const rollInitiativeSchema = z
  .object({
    participantId: z.string().trim().min(1).nullable().default(null),
    /** V4-166 : le d20 jeté à la table pour ce participant (le MJ le tape à la place de la joueuse) ; l'app ajoute le modificateur. */
    natural: z.number().int().min(1).max(20).nullable().default(null),
  })
  .refine((v) => v.natural === null || v.participantId !== null, { message: "Le dé de la table vaut pour un seul participant.", path: ["natural"] });

/** Ajout d'un participant en cours de combat — trois provenances (specs/outils-mj.md §5.1), une seule renseignee a la fois. */
export const addParticipantSchema = z.discriminatedUnion("sourceKind", [
  z.object({ sourceKind: z.literal("entity"), entityId: z.string().trim().min(1), isAlly: z.boolean().default(true) }),
  z.object({
    sourceKind: z.literal("statblock"),
    entryKey: z.string().trim().min(1),
    label: z.string().trim().min(1),
    isAlly: z.boolean().default(false),
  }),
  z.object({
    sourceKind: z.literal("custom"),
    label: z.string().trim().min(1),
    isAlly: z.boolean().default(false),
    // V3.1-38 : un adversaire saisi à la main reçoit CA et PV dès l'ajout.
    ac: z.number().int().positive().max(99).optional(),
    hpMax: z.number().int().positive().max(9999).optional(),
  }),
]);

export const patchParticipantSchema = z.object({
  /** V3.1-38 : renommer (« Monstre non identifié ») ; le joueur ne reçoit que ce nom. */
  label: z.string().trim().min(1).max(80).optional(),
  initiative: z.number().int().optional(),
  ac: z.number().int().positive().optional(),
  hpCurrent: z.number().int().nonnegative().optional(),
  tempHp: z.number().int().nonnegative().optional(),
  conditions: z.array(z.string()).optional(),
  /** V4-105 (esquisse A) : l'état à source qu'on vient de poser (Effrayé…) et la ligne qui en est la source ; `null` : personne en particulier. */
  sourceDEtat: z.object({ etat: z.string().trim().min(1).max(80), sourceId: z.string().uuid().nullable() }).optional(),
  concentration: z.object({ label: z.string().trim().min(1) }).nullable().optional(),
  /** V3.1-129 : usages consommés de l'instance (capacité à recharge : 1 = dépensée), remplacés en entier. Clés en slug. */
  resourcesUsed: z
    .record(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80), z.number().int().min(0).max(99))
    .refine((r) => Object.keys(r).length <= 32, "32 capacités au plus.")
    .optional(),
  /** V4-146 (esquisse A) : « Dans l'aura de… » sans plan, les lignes porteuses d'aura, remplacées en entier. */
  inAuraOf: z.array(z.string().uuid()).max(12).optional(),
  note: z.string().trim().min(1).max(200),
});

/** V3.1-129 : le d6 de recharge d'UNE capacité dépensée, lancé par le serveur (règle 8). */
export const rechargeParticipantSchema = z.object({ key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80) });

/**
 * V3.1-103 (ADR 0040) — une joueuse écrit l'initiative de son PJ pendant les
 * jets. « roll » : le serveur tire (règle 8). « die » : le dé de la table ;
 * `natural` est le d20 (1 à 20), ou le total déjà annoncé si
 * `modifierIncluded` (borné comme en base, −10 à 40).
 */
/** V4-197 (Embuscade, esquisse A) : les cases cochées avant le jet, `<règle>/<activation>`. */
const zChoisies = z.array(z.string().min(3).max(240)).max(8).optional();
export const myInitiativeSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("roll"), choisies: zChoisies }),
  z
    .object({ mode: z.literal("die"), natural: z.number().int().min(-10).max(40), modifierIncluded: z.boolean(), choisies: zChoisies })
    .refine((v) => v.modifierIncluded || (v.natural >= 1 && v.natural <= 20), {
      message: "Un d20 naturel va de 1 à 20.",
      path: ["natural"],
    }),
]);
export type MyInitiativeInput = z.infer<typeof myInitiativeSchema>;

/**
 * V3.1-169 (ADR 0077) — déplacer un jeton sur le plan, en mètres. `null`
 * retire le jeton (MJ seulement, vérifié par le service). Les bornes sont
 * celles de la base (±1000 m).
 */
const zMetres = z.number().finite().min(-1000).max(1000);
export const moveParticipantSchema = z
  .object({
    participantId: z.string().uuid(),
    position: z.object({ x: zMetres, y: zMetres }).strict().nullable(),
    /** V4-182 (esquisse A) : l'allure choisie dans la capsule du tour ; absente, à pied. */
    allure: z.enum(["marche", "escalade", "nage", "vol"]).optional(),
    /** V4-182 : un saut (« Sauter… ») au lieu d'un pas. */
    saut: z.object({ genre: z.enum(["longueur", "hauteur"]), elan: z.boolean() }).strict().optional(),
    /** V4-132 (règles 2014) : un pas prudent, à la moitié de sa Vitesse (coût double, pas de jet dans les chausse-trappes ou les billes). */
    prudent: z.literal(true).optional(),
  })
  .strict();
export type MoveParticipantInput = z.infer<typeof moveParticipantSchema>;

/** V4-182 (esquisse A) — la hauteur d'un jeton en vol (flèches ▲▼ de la capsule) ; 0 : il se pose. */
export const hauteurSchema = z.object({ participantId: z.string().uuid(), metres: z.number().finite().min(0).max(150) }).strict();
export type HauteurInput = z.infer<typeof hauteurSchema>;

/** V4-182 (esquisse A) — la chute d'un jeton en l'air devenu À terre : dés de l'app, total des vrais dés, ou posé sans dommage (MJ). */
export const chuteSchema = z
  .object({ participantId: z.string().uuid(), resolution: z.enum(["rouler", "saisir", "poser"]), total: z.number().int().min(0).max(120).optional() })
  .strict()
  .refine((c) => c.resolution !== "saisir" || c.total !== undefined, { message: "Le total des dés manque." });
export type ChuteInput = z.infer<typeof chuteSchema>;

/** V4-147 (esquisse A) — « Placer les jetons » : la place signée par le serveur à l'annonce d'une poussée. */
export const placerJetonSchema = z.object({ jeton: z.string().min(10).max(2000).regex(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/) }).strict();
export type PlacerJetonInput = z.infer<typeof placerJetonSchema>;

/** V4-65 (esquisse A) — la réponse à une attaque d'opportunité offerte : qui peut frapper, qui part, frapper ou laisser partir. */
/** V4-162 (V4-159) : le dé de la table d'une attaque au passage : un d20, puis les dés de l'arme (lancés seulement si elle touche). */
const zDesDuCoupAuPassage = zDesDeLaTable.refine((des) => des.filter((d) => d.faces === 20).length <= 1, { message: "Un seul d20 pour cette attaque." });

export const opportuniteTableSchema = z.object({ reactorId: z.string().uuid(), moverId: z.string().uuid(), frapper: z.boolean(), tableDice: zDesDuCoupAuPassage.optional() }).strict();
export type OpportuniteTableInput = z.infer<typeof opportuniteTableSchema>;

/** V4-197 : la clé d'une place du demi-déplacement (`placesDuDemiDeplacement`). */
const zClePlaceDeDanse = z.string().regex(/^(rester|ecarter|(allie|ennemi):[0-9a-f-]{36})$/);

/** V4-109 (esquisse A) — répondre à une réaction offerte à la table (Représailles) : la règle en clé kebab-case, sans « : ». */
export const reactionTableSchema = z
  .object({
    reactorId: z.string().uuid(),
    sourceId: z.string().uuid(),
    regle: z.string().regex(/^[a-z0-9-]{1,80}$/),
    reagir: z.boolean(),
    tableDice: zDesDuCoupAuPassage.optional(),
    /** V4-197 (Déplacement exaltant, esquisse B) : la place du barde et, s'il en entraîne un, celle de l'allié (clés des places). */
    danse: z.object({ barde: zClePlaceDeDanse, allie: z.object({ id: z.string().uuid(), cle: zClePlaceDeDanse }).strict().nullable(), frapper: z.boolean().optional() }).strict().optional(),
    /** V4-197 (Illusion guérisseuse, esquisse A) : la ligne choisie pour le soin ; absente, celle que l'offre cochait. */
    soigne: z.string().uuid().optional(),
  })
  .strict();

/** V4-197 — demander les places de la danse (Déplacement exaltant) offertes sous une ligne. */
export const placesDeDanseSchema = z.object({ reactorId: z.string().uuid(), sourceId: z.string().uuid(), regle: z.string().regex(/^[a-z0-9-]{1,80}$/) }).strict();

/** V3.1-181 (ADR 0078) — Se cacher : le participant qui se cache (le MJ : n'importe lequel ; une joueuse : son PJ). */
export const hideParticipantSchema = z.object({ participantId: z.string().uuid() }).strict();

/** V4-66 — Esquiver, Se désengager, Foncer, Aider à la table ; Aider nomme l'allié aidé. */
/** V4-258 — le soin au contact d'une créature convoquée : qui soigne, et qui est soigné. */
export const summonHealSchema = z.object({ participantId: z.string().uuid(), cibleId: z.string().uuid() }).strict();

/** V4-197 (Convocation de fée) : la Foulée féerique de l'esprit à la table, puis son humeur (rieuse : sur qui). */
export const feyStepSchema = z
  .object({
    participantId: z.string().uuid(),
    etape: z.enum(["foulee", "humeur"]),
    cibleId: z.string().uuid().optional(),
  })
  .strict();

export const commonActionSchema = z
  .object({
    participantId: z.string().uuid(),
    action: z.enum(["dodge", "disengage", "dash", "help"]),
    allyParticipantId: z.string().uuid().optional(),
  })
  .strict()
  .refine((v) => v.action !== "help" || v.allyParticipantId !== undefined, { message: "Aider qui ? Choisis un allié." })
  .refine((v) => v.allyParticipantId !== v.participantId, { message: "On n'aide pas soi-même." });

/**
 * V4-90 — les actions qui restent à la table (esquisse A) : l'interaction
 * gratuite, Influencer (une compétence d'Influence, le MJ peut accorder ou
 * refuser sans test), Étudier une créature, Utiliser un outil. Listes fermées.
 */
export const remainingActionSchema = z.object({
  participantId: z.string().uuid(),
  action: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("interaction") }).strict(),
    z
      .object({
        kind: z.literal("influence"),
        cibleId: z.string().uuid(),
        skill: z.enum(["persuasion", "deception", "intimidation", "performance", "animal_handling"]),
        disposition: z.enum(["disposee", "reticente"]).optional(),
      })
      .strict(),
    z.object({ kind: z.literal("study"), cibleId: z.string().uuid() }).strict(),
    // V4-195 (Croissance d'épines) : Chercher, un test de Sagesse avec l'une des cinq compétences du SRD.
    z.object({ kind: z.literal("search"), skill: z.enum(["insight", "medicine", "perception", "survival", "animal_handling"]) }).strict(),
    z.object({ kind: z.literal("utilize"), outil: z.string().min(1).max(80), usage: z.string().min(1).max(80) }).strict(),
  ]),
}).strict();

export type RemainingActionInput = z.infer<typeof remainingActionSchema>;

/** V4-185 : le MJ pose l'ordre des effets simultanés d'un monstre (sa ligne de combat). */
export const effectOrderParticipantSchema = z.object({ participantId: z.string().uuid(), preference: z.enum(PREFERENCES_D_ORDRE) }).strict();

/**
 * V4-67 — Se tenir prêt à la table : préparer (déclencheur et action en listes
 * fermées, règle 8), ou déclencher depuis le rappel du MJ, contre celui dont c'est le tour.
 */
export const readyActionSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("preparer"),
      participantId: z.string().uuid(),
      declencheur: z.enum(["approche", "attaque", "sort", "sortie"]),
      action: z.enum(["attaque", "recul", "sort"]),
    })
    .strict(),
  z.object({ mode: z.literal("declencher"), participantId: z.string().uuid(), cibleId: z.string().uuid() }).strict(),
]);

/**
 * V4-129 — ce que le magicien (et, V4-134, l'ensorceleur) choisit au lancer d'un sort, à la table : la Surcharge (dégâts au maximum),
 * l'épargne du Façonneur de sorts (cette cible réussit d'office, sans dégâts), et le lancer gratuit
 * (`never` : l'emplacement se dépense et l'usage reste ; `only` : sans emplacement ou rien). Le service vérifie que l'aptitude s'applique.
 */
const MAGICIEN_AU_LANCER = {
  overchannel: z.boolean().optional(),
  // V4-171 (esquisse 2A) : le clerc de niveau 10 lance ce sort par Intervention divine (sans emplacement ni composante matérielle).
  divineIntervention: z.literal(true).optional(),
  spared: z.boolean().optional(),
  // V4-144 : à plusieurs cibles, les créatures cochées que le lanceur protège (Façonneur de sorts, ou Sort prudent payé).
  protectedIds: z.array(z.string().uuid()).max(30).optional(),
  freeCast: z.enum(["auto", "never", "only"]).optional(),
  // V4-134 : les options de Métamagie de l'ensorceleur (deux au plus, Sorcellerie incarnée), et le type de Sort transmuté.
  metamagic: z.array(z.enum(METAMAGIES.map((m) => m.id) as [MetamagieId, ...MetamagieId[]])).max(2).optional(),
  transmuteTo: z.enum(TYPES_TRANSMUTABLES).optional(),
  // V4-197 (Sorts psychiques) : tous les dégâts du sort dans ce type ; le service vérifie qu'une aptitude le permet.
  convertTo: z.string().regex(/^[a-z]{1,20}$/).optional(),
  // V4-134 (esquisse 2A) : la relance de Sort ciblé après un raté de CE sort ce tour-ci ; sans nouvel emplacement, 1 point.
  seekingReroll: z.literal(true).optional(),
  options: z.array(OPTION_COCHEE).max(3).optional(),
} as const;

/**
 * V4-130 (esquisses A et B) — ce que le barbare choisit à une attaque d'arme, à la table : la Témérité
 * (première attaque du tour, de Force), renoncer à l'avantage pour un Coup brutal, puis aux dégâts qui
 * suivent la touche, l'effet du Coup brutal (deux au niveau 17). Le service vérifie tout.
 */
/** V4-138 (esquisse 1A) : l'attaque du familier payée par une attaque cédée ou l'action Bonus de l'occultiste ; ses dégâts radiants ou nécrotiques. */
const FAMILIER_AU_JET = z
  // V4-197 : `force`, les dégâts de force du compagnon primitif (Coordination facilitée).
  .object({ paiement: z.enum(["attaque", "bonus"]).optional(), type: z.enum(["radiant", "necrotic", "force"]).optional() })
  .strict();

const BARBARE_AU_JET = {
  reckless: z.boolean().optional(),
  brutal: z.boolean().optional(),
  brutalEffects: z.array(z.enum(COUPS_BRUTAUX)).max(2).optional(),
  /** V4-146 (esquisse A) : l'Arme sacrée prise avec cette attaque, sur l'arme du jet. */
  sacred: z.boolean().optional(),
  /** V4-189 (esquisse A), aux dégâts d'un coup au corps à corps : la pastille « Assommer » ; à 0 PV, la cible reste à 1 PV, Inconsciente. */
  knockOut: z.boolean().optional(),
  /** V4-173 (Proie supérieure) : la seconde créature qui subit la Marque ; absente, le service prend la plus proche. */
  proieSuperieure: z.string().uuid().optional(),
  /** V4-173 (esquisse 2A) : cette attaque est celle du Briseur de hordes (gratuite, une fois par tour, à 1,5 m de la cible initiale). */
  hordeBreaker: z.boolean().optional(),
  /**
   * V4-172 (esquisses 1A et 2A) : la frappe à mains nues du moine en action Bonus ou du Déluge de coups,
   * prise au jet ; aux dégâts qui suivent la touche, ses techniques (Étourdir, Technique de la Paume, Paume vibratoire).
   */
  monkStrike: z.enum(FRAPPES_DU_MOINE).optional(),
  monkTechniques: z.array(z.enum(TECHNIQUES_DU_MOINE)).max(3).optional(),
  /**
   * V4-195 (Coup au but, l'option au jet) : cette attaque d'arme EST le sort : la caractéristique d'incantation,
   * l'action Magie au lieu de l'action Attaque, les dés radiants à la touche ; `trueStrikeRadiant` : des dégâts radiants.
   */
  trueStrike: z.boolean().optional(),
  trueStrikeRadiant: z.boolean().optional(),
  /** V4-195 (Crosse des druides) : ce coup du gourdin ou du bâton sous le sort fait des dégâts de force (choisi à chaque coup). */
  shillelaghForce: z.boolean().optional(),
  /** V4-197 (Rossée de racines) : la botte jouée en plus de celle de l'arme, à son tour (arme lourde ou polyvalente). */
  extraMastery: z.enum(["push", "topple"]).optional(),
  options: z.array(OPTION_COCHEE).max(3).optional(),
  damageOptions: z.array(OPTION_COCHEE).max(3).optional(),
} as const;

/**
 * V3.1-105 (ADR 0042) — un jet ciblé contre un participant du combat en cours.
 * L'acteur : un personnage (sa fiche) ou un participant (un monstre et son
 * bloc de stats). L'action : une arme de l'inventaire, un sort connu, ou une
 * action du bloc de stats. Les combinaisons sont vérifiées par le service.
 */
/** V4-59 (ADR 0157) : l'identifiant d'un sort lancé depuis un objet du sac. */
const ITEM_SPELL_ID = z.string().max(300).regex(/^objet:[^:]+:[^:]+$/);

/**
 * V4-159 — les dés saisis selon le jet : une attaque prend un ou deux d20 (deux avec l'avantage ou le
 * désavantage), plus les dés de dégâts d'un sort qui touche ; des dégâts, des soins ou un sort à sauvegarde,
 * aucun d20 (la sauvegarde est le jet de la cible, demandé à part).
 */
function desDeLaTableSelonLeJet(v: { kind: string; tableDice?: readonly { faces: number }[] | undefined }, ctx: z.RefinementCtx): void {
  const d20 = (v.tableDice ?? []).filter((d) => d.faces === 20).length;
  const attaque = v.kind === "attack" || v.kind === "spell_attack";
  // V4-175 : Dissipation de la magie prend un d20 par sort plus haut que l'emplacement (son test d'incantation).
  const permis = attaque ? 2 : v.kind === "spell_effect" ? 9 : 0;
  if (d20 > permis) ctx.addIssue({ code: "custom", path: ["tableDice"], message: attaque ? "Une attaque prend un ou deux d20." : permis > 0 ? "Neuf d20 au plus." : "Ce jet ne prend pas de d20." });
  if (v.kind === "attack" && (v.tableDice ?? []).some((d) => d.faces !== 20)) ctx.addIssue({ code: "custom", path: ["tableDice"], message: "Les dégâts se saisissent après la touche." });
}

export const targetedRollSchema = z.object({
  kind: z.enum(["attack", "damage", "spell_attack", "spell_save", "heal", "spell_effect"]),
  actor: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("character"), entityId: z.string().uuid() }),
    z.object({ kind: z.literal("participant"), participantId: z.string().uuid() }),
  ]),
  action: z.discriminatedUnion("kind", [
    // Combat à deux armes : `extra: "light"`, l'attaque en plus d'une arme Légère (action Bonus).
    z.object({ kind: z.literal("weapon"), itemId: z.string().min(1).max(200), extra: z.literal("light").optional(), ...BARBARE_AU_JET }),
    // V4-59 (ADR 0157) : `itemSpell`, lancé depuis un objet du sac (`objet:<ligne>:<activation>`) ; `slotLevel` dit alors le niveau choisi.
    z.object({ kind: z.literal("spell"), spellKey: z.string().min(1).max(200), slotLevel: z.number().int().min(0).max(9), ...MAGICIEN_AU_LANCER, itemSpell: ITEM_SPELL_ID.optional() }),
    // V4-138 : l'attaque du familier (Pacte de la chaîne) : qui la paie, et le type investi (Engagement du maître des chaînes).
    z.object({ kind: z.literal("monster_action"), name: z.string().min(1).max(200), familier: FAMILIER_AU_JET.optional() }),
  ]),
  targetId: z.string().uuid(),
  /**
   * V4-144 (esquisse A), sort à sauvegarde seulement : les autres cibles cochées ; le serveur lance alors toutes les sauvegardes.
   * V4-151 : un mot de pouvoir (`spell_effect`) ou Mot de pouvoir guérisseur (`heal`) sous le Verbe de la création, la seconde cible.
   */
  extraTargetIds: z.array(z.string().uuid()).max(29).optional(),
  advantage: z.enum(["normal", "advantage", "disadvantage"]).default("normal"),
  /** Dégâts seulement : la demande chaînée d'une attaque critique double les dés. */
  critical: z.boolean().default(false),
  /** V4-125, dégâts seulement : la condition de l'Attaque sournoise constatée à l'attaque (demande chaînée) ; absente, la table tranche. */
  edge: z.boolean().optional(),
  /** V4-133, dégâts seulement : le d20 naturel de l'attaque valait 20 (demande chaînée, Frappe écrasante). */
  natural20: z.boolean().optional(),
  /** Les jets d'un monstre (MJ) restent cachés ; les jets d'une fiche restent publics (ADR 0038 pas encore fait). */
  secret: z.boolean().default(false),
  /** V4-159 : le dé de la table, saisi seul (jamais le total) ; le serveur ajoute bonus et dés en plus. */
  tableDice: zDesDeLaTable.optional(),
  /**
   * V4-161 (MJ seulement) : l'abri de la cible. Absent ou `auto` : celui lu sur le plan (et les auras) ;
   * sinon le MJ l'impose (l'ignorer : `none` ; en ajouter un à la main), et le journal le note.
   */
  cover: z.enum(["auto", "none", "half", "three_quarters"]).optional(),
  /** V4-179 (esquisse A) : la cible est un mur (son objet de sort), et ce pan-ci est visé. */
  pan: z.number().int().min(0).max(200).optional(),
  /** V4-138 (esquisse 3A) : un sort lancé depuis l'espace de la créature liée par la Perception transférée (sa ligne). */
  depuis: z.string().uuid().optional(),
  /** V4-95 (esquisse A, MJ seulement) : la pastille « Bouclier de X : à 3 m ? » : ce tir va sur ce porteur (sa ligne). */
  attirePar: z.string().uuid().optional(),
}).superRefine(desDeLaTableSelonLeJet);
export type TargetedRollInput = z.infer<typeof targetedRollSchema>;

/**
 * V3.1-107 (ADR 0069) — le jet ciblé d'un joueur : son PJ seulement, une arme
 * ou un sort, jamais d'action de monstre ni de jet secret. Le critique des
 * dégâts n'est pas accepté du client : il vient du jeton signé de l'attaque.
 * Strict : rien d'autre ne passe.
 */
export const playerTargetedRollSchema = z
  .object({
    // V3.1-200 (ADR 0099) : les sorts à sauvegarde aussi ; la demande s'écrit par un changement signé.
    kind: z.enum(["attack", "damage", "spell_attack", "spell_save", "heal", "spell_effect"]),
    // V3.1-183 (ADR 0078) : ou une créature que la joueuse pilote (invoquée par son PJ), avec une action de son bloc de stats.
    actor: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("character"), entityId: z.string().uuid() }).strict(),
      z.object({ kind: z.literal("participant"), participantId: z.string().uuid() }).strict(),
    ]),
    action: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("weapon"), itemId: z.string().min(1).max(200), extra: z.literal("light").optional(), ...BARBARE_AU_JET }).strict(),
      z.object({ kind: z.literal("spell"), spellKey: z.string().min(1).max(200), slotLevel: z.number().int().min(0).max(9), ...MAGICIEN_AU_LANCER, itemSpell: ITEM_SPELL_ID.optional() }).strict(),
      z.object({ kind: z.literal("monster_action"), name: z.string().min(1).max(200), familier: FAMILIER_AU_JET.optional() }).strict(),
    ]),
    targetId: z.string().uuid(),
    /** V4-144 : les autres cibles cochées d'un sort à sauvegarde. */
    extraTargetIds: z.array(z.string().uuid()).max(29).optional(),
    advantage: z.enum(["normal", "advantage", "disadvantage"]).default("normal"),
    damageToken: z.string().min(1).max(2000).optional(),
    /** V4-159 : le dé de la table, pour son PJ ou sa créature pilotée seulement (vérifié par le service). */
    tableDice: zDesDeLaTable.optional(),
    /** V4-179 : un pan de mur visé (la cible est l'objet de sort du mur). */
    pan: z.number().int().min(0).max(200).optional(),
    /** V4-138 (esquisse 3A) : un sort lancé depuis l'espace de la créature liée (Perception transférée). */
    depuis: z.string().uuid().optional(),
    /** V4-95 (esquisse A) : la pastille du bouclier maudit de son personnage cochée (sa ligne) ; le service revérifie. */
    attirePar: z.string().uuid().optional(),
  })
  .strict()
  .superRefine(desDeLaTableSelonLeJet)
  .refine((v) => v.kind !== "damage" || v.damageToken !== undefined, { message: "Les dégâts suivent une attaque qui touche." });
export type PlayerTargetedRollInput = z.infer<typeof playerTargetedRollSchema>;

/** V4-127 (esquisse A) — le MJ fait lancer à un monstre un sort de son incantation, ou une action à sauvegarde, sur les cibles cochées. */
export const zQuoiLancer = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("sort"), cle: z.string().min(1).max(120) }).strict(),
  z.object({ kind: z.literal("sauvegarde"), nom: z.string().min(1).max(200) }).strict(),
]);
export const monsterCastSchema = z
  .object({
    acteurId: z.string().uuid(),
    quoi: zQuoiLancer,
    cibleIds: z.array(z.string().uuid()).min(1).max(30),
    /** V4-115 (F3) : le nom de l'action légendaire qui porte ce lancer (son coût part du budget du round). */
    legendaire: z.string().min(1).max(200).optional(),
  })
  .strict();

/** V4-188 (esquisse 1A) — un geste de selle à la table : monter (sur `montureId`), descendre, un ordre à la monture contrôlée, ou la bascule du MJ. */
export const selleSchema = z
  .object({
    participantId: z.string().uuid(),
    geste: z.enum(["monter", "descendre", "dash", "disengage", "dodge", "controlee", "libre"]),
    montureId: z.string().uuid().optional(),
  })
  .strict()
  .refine((s) => s.geste !== "monter" || s.montureId !== undefined, { message: "La monture manque." });
export type SelleInput = z.infer<typeof selleSchema>;

/** V4-191 : l'échange d'Initiative de Vigilant à la table (demander, garder, annuler, répondre). */
export const vigilantSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("demander"), ligneId: z.string().uuid(), allieId: z.string().uuid() }),
  z.object({ kind: z.literal("garder"), ligneId: z.string().uuid() }),
  z.object({ kind: z.literal("annuler"), ligneId: z.string().uuid() }),
  z.object({ kind: z.literal("repondre"), allieId: z.string().uuid(), accepte: z.boolean() }),
]);
export type VigilantInput = z.infer<typeof vigilantSchema>;
