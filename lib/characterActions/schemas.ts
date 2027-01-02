import { z } from "zod";
import { GENRES_DE_PUISSANCE } from "@/src/core/worldgen/puissances";
import { CLES_D_ACTES, type ActeDeFoi } from "@/src/core/rules/foi";
import { zComposition } from "@/src/core/rules/composer";
import { HEURES_DE_RITUEL_AU_PLUS } from "@/src/core/rules/lieuxDeMagie";
import { PREFERENCES_D_ORDRE } from "@/src/core/rules/effetsSimultanes";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { zSpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { ABILITIES, HP_GAIN_CHOICES, SKILLS, type Ability, type Skill } from "@/src/core/rules/sheet";

const campaignIdField = z.string().uuid().nullable();

// V2-M11 (volet de lancer de des) : `dc` vide (pas de DD) -> null, jamais de
// mention reussite/echec (retour utilisateur). `hidden` est l'intention du
// client, toujours reclampee cote serveur a `isWorldAdmin` (checkRolls.ts).
const abilityField = z.enum(ABILITIES as [Ability, ...Ability[]]);
const skillField = z.enum(SKILLS as [Skill, ...Skill[]]);
const advantageField = z.enum(["normal", "advantage", "disadvantage"]);
const dcField = z.number().int().min(1).max(50).nullable();
/** V3.1-33 : DD que les joueurs ne lisent pas — honore pour le MJ seul (checkRolls.ts). */
const dcPrivateField = z.boolean().default(false);

export const abilityCheckSchema = z.object({
  campaignId: campaignIdField,
  ability: abilityField,
  advantage: advantageField,
  dc: dcField,
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
});

export const skillCheckSchema = z.object({
  campaignId: campaignIdField,
  skill: skillField,
  advantage: advantageField,
  dc: dcField,
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
  /**
   * V4-173 (esquisse 1A) : la créature cherchée ou pistée, une ligne du combat. V4-195 : ou, hors combat, l'entité
   * charmée visée par un test social (`entity:<id>`).
   */
  cible: z.string().regex(/^(participant|entity):[0-9a-f-]{36}$/).optional(),
});

/** V5-27 : le jet d'une compétence d'un jeu de règles sans classes, par sa clé ; le serveur vérifie qu'elle existe. */
const competenceField = z.string().min(1).max(240);
export const competenceCheckSchema = z.object({
  campaignId: campaignIdField,
  competence: competenceField,
  advantage: advantageField,
  dc: dcField,
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
});

export const savingThrowSchema = z.object({
  campaignId: campaignIdField,
  ability: abilityField,
  advantage: advantageField,
  dc: dcField,
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
});

export const initiativeCheckSchema = z.object({
  campaignId: campaignIdField,
  advantage: advantageField,
  dc: dcField,
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
});

/**
 * V3.1-33 — bande d'apres-jet : relancer un test rate en depensant
 * l'Inspiration heroique. Le serveur retire le point et lance le nouveau
 * jet ; le client ne decrit que le test a refaire. Le DD est requis : une
 * relance n'a de sens que contre un DD manque.
 */
export const heroicRerollSchema = z.object({
  campaignId: z.string().uuid(),
  check: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("ability"), ability: abilityField }),
    z.object({ kind: z.literal("skill"), skill: skillField }),
    z.object({ kind: z.literal("save"), ability: abilityField }),
    z.object({ kind: z.literal("competence"), competence: competenceField }),
  ]),
  advantage: advantageField,
  dc: z.number().int().min(1).max(50),
  hidden: z.boolean(),
  dcPrivate: dcPrivateField,
});

export const weaponAttackSchema = z.object({
  campaignId: campaignIdField,
  itemId: z.string().min(1),
  advantage: z.enum(["normal", "advantage", "disadvantage"]),
});

export const weaponDamageSchema = z.object({
  campaignId: campaignIdField,
  itemId: z.string().min(1),
  critical: z.boolean(),
  versatile: z.boolean(),
  /** Combat à deux armes : l'attaque en plus d'une arme Légère (le modificateur ne s'ajoute pas, sauf don ou négatif). */
  lightExtra: z.boolean().default(false),
});

export const castSpellSchema = z.object({
  campaignId: campaignIdField,
  spellKey: z.string().min(1),
  // 0 = sort mineur (retour utilisateur, V2-G1 suite) : ne consomme jamais
  // d'emplacement (regle 2024), distinct des niveaux 1-9 qui en consomment un.
  slotLevel: z.number().int().min(0).max(9),
  // Vient du jet d'attaque de sort precedent (`spellAttackSchema` ci-dessous),
  // meme motif que `weaponDamageSchema.critical` — l'appelant le sait deja,
  // jamais recalcule ici.
  critical: z.boolean().default(false),
  // V4-197 (Sorts psychiques) : tous les dégâts du sort dans ce type ; le service vérifie qu'une aptitude le permet.
  convertTo: z.string().regex(/^[a-z]{1,20}$/).optional(),
  /** V5-42 : en rituel (magie du monde) : des heures, et qui prête ses points. */
  ritual: z.object({ hours: z.number().int().min(1).max(HEURES_DE_RITUEL_AU_PLUS), helpers: z.array(z.string().uuid()).max(12) }).strict().optional(),
});

export const spellAttackSchema = z.object({
  campaignId: campaignIdField,
  spellKey: z.string().min(1),
  advantage: z.enum(["normal", "advantage", "disadvantage"]),
});

export const shortRestSchema = z.object({
  campaignId: campaignIdField,
  hitDiceSpent: z.record(z.string().min(1), z.number().int().min(0)).default({}),
});

export const longRestSchema = z.object({
  campaignId: campaignIdField,
});

export const hpChangeSchema = z.object({
  campaignId: campaignIdField,
  delta: z.number().int(),
});

/** V3.1-32 — jet contre la mort : sans `natural`, le serveur lance ; avec, le joueur annonce son vrai d20. */
export const deathSaveSchema = z.object({
  campaignId: campaignIdField,
  natural: z.number().int().min(1).max(20).nullable().default(null),
});

/** `delta` accepte les deltas negatifs depuis V1-C4 suite (correction manuelle d'une erreur de saisie) — le clampage a 0 minimum reste cote serveur (`changeXp`, characterActions.ts), jamais de XP negative persistee. */
export const xpChangeSchema = z.object({
  campaignId: campaignIdField,
  delta: z.number().int(),
});

/** Clampe a [0, 6] cote serveur (`changeExhaustion`, characterActions.ts) — meme borne que `zRuntimeState.exhaustion`. */
export const exhaustionChangeSchema = z.object({
  campaignId: campaignIdField,
  delta: z.number().int(),
});

/** V3.1-34 : poser OU retirer un état (nom lisible), jamais les deux d'un coup. */
export const conditionChangeSchema = z
  .object({
    campaignId: campaignIdField,
    add: z.string().trim().min(1).max(80).optional(),
    remove: z.string().trim().min(1).max(80).optional(),
  })
  .refine((v) => (v.add === undefined) !== (v.remove === undefined), { message: "Poser ou retirer un état." });

/** V3.1-34 : rompre la concentration en cours. */
/** V5-34 : un geste de foi — le rite du jour, un acte noté, ou de la Faveur accordée par le MJ. */
export const faithActionSchema = z.object({
  campaignId: campaignIdField,
  geste: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("rite"), place: z.enum(["elsewhere", "temple", "sacred"]).optional() }).strict(),
    z.object({ kind: z.literal("act"), act: z.enum(CLES_D_ACTES as [ActeDeFoi, ...ActeDeFoi[]]) }).strict(),
    z.object({ kind: z.literal("grant"), points: z.number().int().min(-1_000).max(1_000) }).strict(),
  ]),
});
export type GesteDeFoiDemande = z.infer<typeof faithActionSchema>["geste"];

/** V5-35 : un geste de pacte. Une puissance du monde se cite par sa source ; le MJ peut aussi en nommer une. */
export const pactActionSchema = z.object({
  campaignId: campaignIdField,
  geste: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("seal"), power: z.union([z.object({ source: z.string().min(1).max(200) }).strict(), z.object({ name: z.string().trim().min(1).max(120), kind: z.enum(GENRES_DE_PUISSANCE) }).strict()]) }).strict(),
    z.object({ kind: z.literal("more") }).strict(),
    z.object({ kind: z.literal("served") }).strict(),
    z.object({ kind: z.literal("gone") }).strict(),
    z.object({ kind: z.literal("break") }).strict(),
  ]),
});
export type GesteDePacteDemande = z.infer<typeof pactActionSchema>["geste"];

export const breakConcentrationSchema = z.object({ campaignId: campaignIdField });

/** V3.1-34 : dés de vie restants ▲▼ — un dé (« d8 ») et un écart, borné côté serveur. */
export const hitDiceChangeSchema = z.object({
  campaignId: campaignIdField,
  die: z.enum(["d6", "d8", "d10", "d12"]),
  delta: z.number().int().min(-20).max(20),
});

/** V2.1-26 : meme forme que l'epuisement, clampe a [0, 5] cote serveur (`changeInspiration`). */
/** V4-183 (choix A) : l'ordre des effets simultanés posé d'avance pour le personnage. */
export const effectOrderSchema = z.object({
  campaignId: z.string().uuid(),
  preference: z.enum(PREFERENCES_D_ORDRE),
});

/** V4-187 (esquisse A) : allumer, éteindre une lumière du sac, ou baisser le capuchon d'une lanterne. */
export const lumiereSchema = z.object({
  campaignId: z.string().uuid(),
  ligneId: z.string().min(1).max(120),
  geste: z.enum(["allumer", "eteindre", "capuchon"]),
});

/** V4-187 (esquisse A) : tourner la lanterne sourde allumée vers un point du plan (mètres). */
export const lanterneSchema = z.object({
  campaignId: z.string().uuid(),
  vers: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }),
});

export const inspirationChangeSchema = z.object({
  campaignId: campaignIdField,
  delta: z.number().int(),
});

/** V3.1-24 : PV temporaires donnes. `choice` : garder les anciens, prendre les nouveaux, ou le plus grand (défaut de l'interface). */
export const tempHpChangeSchema = z.object({
  campaignId: campaignIdField,
  amount: z.number().int().min(0).max(1000),
  choice: z.enum(["keep", "replace", "largest"]).default("largest"),
});

const coinDeltaField = z.number().int().min(-1_000_000).max(1_000_000).optional();

/** V3.1-24 : variation du porte-monnaie, par pièce (positif = dépôt, négatif = dépense). Le serveur applique `depositCoins` / `spendCoins`. */
export const currencyChangeSchema = z.object({
  campaignId: campaignIdField,
  // V3.1-218 (ADR 0102) : les cinq pièces SRD ou une pièce maison (clé snake_case) ; le service refuse une clé hors du système.
  delta: z
    .record(z.string().regex(/^[a-z][a-z0-9_]*$/).max(40), coinDeltaField)
    .refine((d) => Object.keys(d).length <= 20, { message: "Trop de pièces à la fois." })
    .refine((d) => Object.values(d).some((v) => v !== undefined && v !== 0), { message: "Aucune pièce à ajouter ou à retirer." }),
});

/** V3.1-24 : équiper ou déséquiper un objet de l'inventaire. */
/** Équiper ou déséquiper, et (AG-19) lier ou délier un artéfact qui demande une harmonisation : au moins l'un des deux. */
/** V4-180 (esquisse C) : ramasser un objet lâché au sol, dans la partie solo. */
export const ramasserSchema = z
  .object({
    campaignId: z.string().uuid(),
    itemId: z.string().min(1),
  })
  .strict();

export const equipItemSchema = z
  .object({
    campaignId: campaignIdField,
    itemId: z.string().min(1),
    equipped: z.boolean().optional(),
    attuned: z.boolean().optional(),
  })
  .refine((b) => b.equipped !== undefined || b.attuned !== undefined, { message: "Rien à changer." });

export const resourceUsageSchema = z.object({
  campaignId: campaignIdField,
  trackerId: z.string().min(1),
  delta: z.number().int(),
});

/** ADR 0095 (V3.1-204) — regagner une utilisation en dépensant autre chose : une INTENTION, le serveur vérifie le coût et l'écrit. */
export const resourceRegainSchema = z.object({
  campaignId: campaignIdField,
  resourceKey: z.string().min(1).max(80),
  /** Le niveau d'emplacement choisi, pour un regain contre un emplacement ; absent : le plus petit qui convient. */
  slotLevel: z.number().int().min(1).max(9).optional(),
});

/**
 * V3.1-114 — dépenser (`delta` > 0) ou rendre (< 0) un emplacement à la main,
 * depuis l'égaliseur : un sort lancé hors de l'application, une erreur à
 * réparer. `slots` vise un niveau ; `pact`, la réserve de pacte (ADR 0045).
 */
export const spellSlotUsageSchema = z.discriminatedUnion("pool", [
  z.object({ campaignId: campaignIdField, pool: z.literal("slots"), level: z.number().int().min(1).max(9), delta: z.number().int().min(-9).max(9) }),
  z.object({ campaignId: campaignIdField, pool: z.literal("pact"), delta: z.number().int().min(-9).max(9) }),
]);

/** Montee de niveau accompagnee (V2-G1) — validation de forme seulement, les regles metier (niveaux qui ne peuvent que monter, plafond d'ASI, seuil de PX) vivent dans `applyLevelUp` (characterActions.ts), pas ici. */
export const applyLevelUpSchema = z.object({
  campaignId: campaignIdField,
  expectedVersion: z.number().int().nonnegative(),
  character: zCharacterBlockData,
  spellcasting: zSpellcastingBlockData.optional(),
  // Une INTENTION par nouveau niveau gagne, par classe (V2-G1) — jamais une
  // valeur de PV : le jet reel se fait cote serveur (CLAUDE.md regle 6).
  hpChoices: z.record(z.string(), z.array(z.enum(HP_GAIN_CHOICES))).default({}),
  // V3.1-115 : le MJ passe outre un prerequis de multiclassage non rempli. Une
  // INTENTION : le serveur la reclampe a `isWorldAdmin`, jamais fiee au client.
  overrideMulticlassPrerequisites: z.boolean().default(false),
});

/**
 * V3.1-119 — Répondre à un choix rouvert par un repos : `values` le rechoisit,
 * `null` garde l'ancienne réponse. Strict : rien d'autre ne passe.
 */
export const refreshChoiceSchema = z
  .object({
    campaignId: campaignIdField,
    key: z.string().min(1).max(200),
    values: z.array(z.string().min(1).max(200)).min(1).max(20).nullable(),
  })
  .strict();

/**
 * V3.2-219 — préparer ses sorts depuis le grimoire après un repos long : la
 * liste entière des sorts préparés du grimoire, et au plus un échange de sort
 * mineur. Le serveur contrôle le grimoire et le budget. Strict.
 */
export const prepareSpellsSchema = z
  .object({
    campaignId: campaignIdField,
    prepared: z.array(z.string().min(1).max(200)).max(40),
    cantripSwap: z.object({ from: z.string().min(1).max(200), to: z.string().min(1).max(200) }).strict().nullable(),
  })
  .strict();

/**
 * V3.1-130 (ADR 0060 §5) — jouer une règle : la fiche de règle (une aptitude
 * du personnage), l'activation, la variante, et les participants visés du
 * combat en cours (sans cible : sur soi). Une campagne est requise : les
 * usages et les effets vivent dans son état de jeu.
 */
/** V4-122 : les formes au choix d'une convocation (Appel de familier), lues pour le lancer. */
export const summonChoicesSchema = z.object({
  campaignId: z.string().uuid(),
  ruleKey: z.string().min(1).max(200),
});

/** V4-171 (esquisse 3A) — les sorts que l'Intervention divine du clerc peut lancer, pour la rangée de la table. Lecture seule. */
export const divineInterventionSpellsSchema = z.object({
  campaignId: z.string().uuid(),
});

/**
 * V4-167 (esquisses 1A et 2A) — la Forme sauvage à la table : lire les formes
 * connues (`permises` : aussi les Bêtes qu'on peut ajouter), en ajouter ou en
 * retirer une, ou redevenir soi-même.
 */
export const wildShapeSchema = z.discriminatedUnion("geste", [
  z.object({ geste: z.literal("lire"), campaignId: z.string().uuid(), permises: z.boolean().default(false) }),
  z.object({ geste: z.literal("ajouter"), campaignId: z.string().uuid(), cle: z.string().min(1).max(200) }),
  z.object({ geste: z.literal("retirer"), campaignId: z.string().uuid(), cle: z.string().min(1).max(200) }),
  z.object({ geste: z.literal("redevenir"), campaignId: z.string().uuid() }),
]);

/** V4-172 (esquisse 3A) : la Paume vibratoire à la table — lire les créatures qui vibrent, achever ou laisser. */
export const quiveringPalmSchema = z.discriminatedUnion("geste", [
  z.object({ geste: z.literal("lire"), campaignId: z.string().uuid() }),
  z.object({ geste: z.literal("achever"), campaignId: z.string().uuid(), participantId: z.string().uuid() }),
  z.object({ geste: z.literal("laisser"), campaignId: z.string().uuid(), participantId: z.string().uuid() }),
]);

/** V4-132 (modèle de V4-94) : enduire une arme tenue d'une dose de poison du sac. */
export const coatWeaponSchema = z
  .object({
    campaignId: z.string().uuid(),
    doseId: z.string().min(1).max(200),
    armeId: z.string().min(1).max(200),
  })
  .strict();

export const activateFeatureSchema = z.object({
  campaignId: z.string().uuid(),
  ruleKey: z.string().min(1).max(200),
  activationId: z.string().min(1).max(100),
  variantId: z.string().min(1).max(100).nullable().default(null),
  targetParticipantIds: z.array(z.string().uuid()).max(20).default([]),
  /** V4-108 : les participants qu'une zone épargne (Esprits gardiens), désignés au lancement ; le serveur les vérifie contre le combat. */
  sparedParticipantIds: z.array(z.string().uuid()).max(50).optional(),
  /** V4-197 (Châtiment d'exaltation, esquisse A) : le partage choisi après le jet, par participant visé ; absent ou vide, le jet seul. */
  partage: z.object({ parts: z.record(z.string().uuid(), z.number().int().min(0).max(1000)).optional() }).strict().optional(),
  /** V3.1-165 (ADR 0076) : `ruleKey` est un sort ; l'emplacement dépensé, et l'option de lancement d'une aptitude. */
  spell: z
    .object({
      slotLevel: z.number().int().min(0).max(9),
      castOption: z.object({ ruleKey: z.string().min(1).max(200), optionId: z.string().min(1).max(100) }).optional(),
    })
    .optional(),
  /** V3.1-183 (ADR 0078) : la quantité choisie (Imposition des mains) ; le serveur la borne par l'activation (0 seulement avec des états retirés). */
  amount: z.number().int().min(0).max(1000).optional(),
  /** V4-146 : les états que le geste retire aussi (Toucher réparateur) ; le serveur les vérifie contre l'activation. */
  retraits: z.array(z.string().min(1).max(40)).max(12).optional(),
  /** V4-122 : la forme choisie (Appel de familier) ; le serveur la vérifie contre le sort et la fiche de la créature. */
  creature: z.string().min(1).max(200).optional(),
  /** V3.1-169 (ADR 0077) : une zone posée sur le plan (mètres) — son point, et vers où vise un cône ou une ligne. */
  area: z
    .object({
      point: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }).strict().optional(),
      aim: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }).strict().optional(),
      /** V4-197 (esquisse A) : une zone qui part du lanceur part de son propre objet de sort (la réplique). */
      origin: z.literal("own_object").optional(),
    })
    .strict()
    .optional(),
  /** V4-113 (brique C12) : le point d'arrivée d'une téléportation sur le plan (mètres) ; le serveur vérifie portée, place libre et vue. */
  destination: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }).strict().optional(),
  /** V4-197 (Arme occulte) : la ligne du sac à lier ou à convoquer, et l'arme liée à laquelle on renonce ; le serveur vérifie le sac. */
  objetDuSac: z.string().min(1).max(64).optional(),
  /** V4-197 (Égide arcanique) : le niveau de l'emplacement dépensé par une aptitude (`any_slot`) ; le serveur vérifie qu'il reste. */
  emplacement: z.number().int().min(1).max(9).optional(),
  /** V4-197 (Égide arcanique) : la suite d'un sort, le niveau de l'emplacement que ce sort a dépensé (`slot.level`). */
  apresUnSort: z.object({ niveau: z.number().int().min(0).max(9) }).strict().optional(),
  renonce: z.string().min(1).max(64).optional(),
  /** V4-197 (Chaos maîtrisé) : le dé gardé d'un double tirage ; le serveur le vérifie parmi ceux qu'il a lancés. */
  tirageGarde: z.number().int().min(1).max(100).optional(),
});

/** V4-134 — Source de magie, depuis l'onglet Magie : convertir un emplacement en points, ou en créer un (niveau 5 au plus). */
export const fontOfMagicSchema = z.object({
  campaignId: campaignIdField,
  mode: z.enum(["convertir", "creer"]),
  niveau: z.number().int().min(1).max(9),
});

/**
 * V4-147 (esquisse A) — « Choisir sur le plan » après un sort de téléportation
 * lancé depuis la fiche : la portée signée par le serveur à l'annonce, et le
 * point choisi (vérifié au serveur : distance, espace libre, vue).
 */
export const teleportParJetonSchema = z
  .object({
    campaignId: z.string().uuid(),
    jeton: z.string().min(10).max(2000).regex(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/),
    destination: z.object({ x: z.number().finite().min(-1000).max(1000), y: z.number().finite().min(-1000).max(1000) }).strict(),
  })
  .strict();
export type TeleportParJetonInput = z.infer<typeof teleportParJetonSchema>;

/**
 * V4-137 (Pacte de la lame, carte « Arme de pacte ») : invoquer une arme du SRD
 * (`weaponKey`), lier une arme tenue (`itemId`), ou rompre le lien. Le type de
 * dégâts est l'une des trois variantes, `null` garde celui de l'arme.
 */
export const pactWeaponSchema = z.discriminatedUnion("geste", [
  z.object({ geste: z.literal("invoquer"), campaignId: z.string().uuid(), weaponKey: z.string().min(1).max(60), type: z.enum(["necrotic", "psychic", "radiant"]).nullable().default(null) }),
  z.object({ geste: z.literal("lier"), campaignId: z.string().uuid(), itemId: z.string().min(1).max(100), type: z.enum(["necrotic", "psychic", "radiant"]).nullable().default(null) }),
  z.object({ geste: z.literal("rompre"), campaignId: z.string().uuid() }),
]);

/** V4-138 (esquisse 2A) : la page des noms du Présent des sauveurs. */
export const namesPageSchema = z.discriminatedUnion("geste", [
  z.object({ geste: z.literal("lire"), campaignId: z.string().uuid() }).strict(),
  z.object({ geste: z.literal("inscrire"), campaignId: z.string().uuid(), nameEntityId: z.string().uuid() }).strict(),
  z.object({ geste: z.literal("effacer"), campaignId: z.string().uuid(), nameEntityId: z.string().uuid() }).strict(),
]);

/** V4-138 (esquisse 3A) : la créature liée par la Perception transférée (lecture). */
export const gazeLinkSchema = z.object({ campaignId: z.string().uuid() }).strict();

/** V4-95 : identifier un objet magique du sac — un Repos court passé à l'étudier, une gorgée (potion), le sort Identification. */
/** V4-196 (esquisse A) — « Ranger » (`contenantId` : le Sac sans fond) et « Sortir » (`contenantId` : `null`) depuis l'onglet Sac. */
export const rangerItemSchema = z
  .object({
    campaignId: campaignIdField,
    itemId: z.string().min(1).max(80),
    contenantId: z.string().min(1).max(80).nullable(),
    confirmer: z.boolean().default(false),
  })
  .strict();

export const identifyItemSchema = z
  .object({
    campaignId: campaignIdField,
    itemId: z.string().min(1).max(80),
    moyen: z.enum(["short_rest", "taste", "identify"]),
  })
  .strict();

/**
 * V4-118 (H4, esquisse table A) — « Infliger » : le jeton signé de la réserve de dégâts rendu au jet, et les parts
 * choisies par ligne du combat. Le serveur vérifie la signature, les cibles, le plafond, le total, et qu'il ne sert qu'une fois.
 */
export const infligerReserveSchema = z.object({
  campaignId: z.string().uuid(),
  jeton: z.string().min(1).max(40000),
  parts: z.record(z.string().uuid(), z.number().int().min(0).max(10000)).refine((p) => Object.keys(p).length <= 20, { message: "Trop de cibles." }),
});

/** V5-32 : chercher un sort nouveau ; la composition est bornée par le noyau, qui la refuse ensuite si elle ne tient pas. */
export const composeSpellSchema = z.object({ campaignId: z.string().uuid(), name: z.string().trim().min(1).max(80), composition: zComposition }).strict();

/** V5-20 : ce que le MJ accorde, par compétence : des heures (négatives, il en retire), ou un niveau. */
const zCompetence = z.string().min(1).max(120);
export const practiceGrantSchema = z
  .object({
  campaignId: campaignIdField,
  grants: z
    .array(z.union([z.object({ key: zCompetence, hours: z.number().finite().min(-1e12).max(1e12) }).strict(), z.object({ key: zCompetence, level: z.number().int().min(0).max(60) }).strict()]))
    .min(1)
    .max(100)
    .optional(),
  /** V5-28 : des années que le MJ fait passer ; le corps s'use, les heures accordées comptent d'abord. */
  years: z.number().int().min(1).max(1_000).optional(),
})
  .refine((b) => b.grants !== undefined || b.years !== undefined, "Rien à accorder.");
