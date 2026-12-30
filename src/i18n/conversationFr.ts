import type { SujetFixe } from "@/src/core/rules/conversation";

/**
 * V4-228 — Les mots de la conversation par sujets
 * (`specs/module-joueur-et-solo.md` §B4) : le nom des sujets fixes, et les
 * tournures par lesquelles la personne qui joue les demande. Des données, lues
 * par `phraseDeConversation.ts`, `savoirDesSujets.ts` et `conversation.ts`.
 *
 * Les tournures s'écrivent sans accents ni majuscules, comme la phrase est lue.
 */

/** Ce que l'écran montre dans la liste. */
export const SUJETS_FIXES_FR: Readonly<Record<SujetFixe, string>> = {
  self: "Qui es-tu",
  job: "Ton métier",
  place: "Ce lieu",
  news: "Les nouvelles",
  trade: "Le commerce",
  quest: "Du travail",
  me: "Ce qu'on dit de moi",
  family: "Ta famille",
  offer: "J'ai quelque chose pour toi",
  ask: "Demander une faveur",
};

/** « … répond au personnage … » : de quoi l'on parle, avec son mot de liaison. */
export const AU_SUJET_FR: Readonly<Record<SujetFixe, string>> = {
  self: "au sujet de sa personne",
  job: "au sujet de son métier",
  place: "au sujet de ce lieu",
  news: "au sujet des nouvelles",
  trade: "au sujet du commerce",
  quest: "au sujet du travail",
  me: "au sujet de ce qu'on raconte du personnage",
  family: "au sujet de sa famille",
  offer: "au sujet de ce que le personnage sait",
  ask: "au sujet d'une faveur",
};

/** Les verbes par lesquels on ouvre une conversation, « à » ou « avec » quelqu'un. */
export const VERBES_POUR_PARLER_FR: readonly string[] = ["parle", "parler", "discute", "discuter", "bavarde", "bavarder", "aborde", "aborder", "converse", "conversons", "parlons", "entame la conversation", "engage la conversation"];

/** Les verbes qui demandent de savoir. */
export const VERBES_POUR_SAVOIR_FR: readonly string[] = ["interroge", "interroger", "questionne", "questionner", "me renseigne", "me renseigner", "prends des nouvelles", "demande des nouvelles", "demander des nouvelles"];

/** Après « je demande (à Bran) », ce qui montre qu'on veut savoir, et pas obtenir. */
export const VEUT_SAVOIR_FR: readonly string[] = ["ou", "qui", "quand", "comment", "pourquoi", "combien", "quel", "quelle", "quels", "quelles", "quoi", "ce que", "ce qu", "ce qui", "des nouvelles", "s il", "s ils", "si"];

/** V4-275 : proposer ce qu'on sait, sans verbe de question. */
export const OFFRIR_UN_SAVOIR_FR: readonly string[] = ["j ai quelque chose pour toi", "j ai quelque chose pour vous", "j ai une information", "j ai des informations", "j ai un secret", "vends un secret", "vendre un secret", "vends ce que je sais", "vendre ce que je sais", "vends une information", "vendre une information", "ce que je sais"];

/**
 * Les mots-clés de chaque sujet fixe, du plus précis au plus vague. L'ordre des
 * sujets compte : « du travail » se lit avant « son travail ».
 */
export const MOTS_DES_SUJETS_FR: readonly { cle: SujetFixe; mots: readonly string[] }[] = [
  { cle: "offer", mots: OFFRIR_UN_SAVOIR_FR },
  { cle: "ask", mots: ["une faveur", "demander un service", "demande un service", "mon renom"] },
  { cle: "me", mots: ["dit de moi", "dit sur moi", "dit on de moi", "dit on sur moi", "raconte t on de moi", "raconte t on sur moi", "pense t on de moi", "disent de moi", "disent sur moi", "racontent sur moi", "raconte de moi", "raconte sur moi", "parle de moi", "pense de moi", "entendu parler de moi", "ma reputation", "bruits sur moi", "rumeurs sur moi", "sait de moi"] },
  { cle: "family", mots: ["sa famille", "ta famille", "votre famille", "de famille", "ses proches", "tes proches", "vos proches", "ses parents", "tes parents", "vos parents", "ses enfants", "tes enfants", "vos enfants"] },
  { cle: "quest", mots: ["du travail", "un travail", "de l ouvrage", "une mission", "une quete", "une tache", "besoin d aide", "besoin de bras", "besoin d un coup de main", "un coup de main"] },
  { cle: "job", mots: ["son metier", "ton metier", "votre metier", "son travail", "ton travail", "votre travail", "de quoi il vit", "de quoi elle vit", "de quoi iel vit", "que fais tu dans la vie", "que faites vous dans la vie", "ce qu il fait dans la vie", "ce qu elle fait dans la vie", "ce qu iel fait dans la vie", "son metier"] },
  { cle: "trade", mots: ["la carte", "le menu", "les prix", "ses prix", "tes prix", "vos prix", "ses tarifs", "tes tarifs", "vos tarifs", "les tarifs", "ce qu il vend", "ce qu elle vend", "ce qu iel vend", "que vends tu", "que vendez vous", "a vendre", "le commerce"] },
  { cle: "self", mots: ["qui es tu", "qui etes vous", "qui il est", "qui elle est", "qui iel est", "son nom", "ton nom", "votre nom", "comment tu t appelles", "comment t appelles tu", "comment vous appelez vous", "comment il s appelle", "comment elle s appelle", "comment iel s appelle", "se presenter", "te presenter", "vous presenter", "sa vie", "ta vie", "votre vie"] },
  { cle: "place", mots: ["cet endroit", "ce lieu", "cet etablissement", "cette maison", "cette auberge", "cette taverne", "cette boutique", "ce temple", "les lieux", "l endroit", "ou sommes nous", "ou je suis", "ou nous sommes"] },
  { cle: "news", mots: ["les nouvelles", "des nouvelles", "quelles nouvelles", "quoi de neuf", "les rumeurs", "des rumeurs", "les ragots", "ce qui se passe", "ce qui se dit", "ce qui se raconte", "ce qu on raconte", "que se passe t il", "les bruits qui courent"] },
];

/** « Des nouvelles de la guilde » porte sur la guilde ; « des nouvelles de la ville » reste les nouvelles. */
export const NOUVELLES_DU_COIN_FR: readonly string[] = ["la ville", "la region", "la rue", "ce lieu", "cet endroit", "coin", "pays", "monde", "quartier", "village", "jour", "dehors", "ici"];


/** Un lien que l'on raconte de deux personnes, dans le sens où il est écrit ; épicène. */
export const LIENS_DITS_FR: Readonly<Record<string, (a: string, b: string) => string>> = {
  parent_of: (a, b) => `${a} est parent de ${b}.`,
  sibling_of: (a, b) => `${a} et ${b} sont de la même fratrie.`,
  half_sibling_of: (a, b) => `${a} et ${b} ont un parent en commun.`,
  married_to: (a, b) => `${a} partage la vie de ${b}.`,
  partner_of: (a, b) => `${a} partage la vie de ${b}.`,
  ex_partner_of: (a, b) => `${a} et ${b} ont vécu ensemble, dans le temps.`,
  adopted_by: (a, b) => `${a} a grandi dans la famille de ${b}.`,
  step_parent_of: (a, b) => `${a} élève ${b} comme son enfant.`,
  ancestor_of: (a, b) => `${b} descend de ${a}.`,
  friend_of: (a, b) => `Entre ${a} et ${b}, l'amitié est solide.`,
  rival_of: (a, b) => `Entre ${a} et ${b}, c'est la rivalité.`,
  mentor_of: (a, b) => `${a} a tout appris à ${b}.`,
  serves: (a, b) => `${a} est au service de ${b}.`,
  member_of: (a, b) => `${a} fait partie de ce groupe : ${b}.`,
  leads: (a, b) => `${a} est à la tête de ce groupe : ${b}.`,
  works_at: (a, b) => `${a} travaille à cet endroit : ${b}.`,
  owns: (a, b) => `${b} appartient à ${a}.`,
  created: (a, b) => `${b} est l'œuvre de ${a}.`,
  carries: (a, b) => `${a} a sur soi ceci : ${b}.`,
  knows: (a, b) => `${a} et ${b} se connaissent.`,
  loves: (a, b) => `${a} a le cœur pris par ${b}.`,
  hates: (a, b) => `${a} déteste ${b}.`,
  origin_of: (a, b) => `${b} vient de là : ${a}.`,
  participated_in: (a, b) => `${a} a pris part à ceci : ${b}.`,
  witnessed: (a, b) => `${a} a vu ceci de ses yeux : ${b}.`,
};

/** Ce qu'on répond de faux sur autre chose qu'une personne. */
export const MENSONGES_FR = {
  soi: "Je n'ai rien à cacher.",
  chose: ["Il n'y a rien à en dire.", "Ce sont des histoires, rien de plus.", "Tout cela est fini depuis longtemps.", "Cela n'intéresse plus personne."],
} as const;

/**
 * Comment une personne dit ce qu'elle fait quand sa fiche n'écrit aucun
 * métier, par façon de vivre (`archetypes.ts`). Une phrase entière, sans genre ;
 * personne n'avoue vivre de rapines.
 */
export const VIE_DITE_FR: Readonly<Record<string, string>> = {
  personnel_de_lieu: "Je sers les gens de passage.",
  artisan: "Je vis du travail de mes mains.",
  journalier: "Je me loue à la journée, là où il y a de l'ouvrage.",
  marchand_etabli: "Je tiens boutique.",
  garde: "Je monte la garde.",
  pretre: "Je sers mon culte.",
  pilier_de_bar: "Je passe mes journées devant un verre.",
  joueur: "Je vis des dés et des cartes.",
  enfant: "J'aide un peu, je joue beaucoup.",
  vieillard: "J'ai assez travaillé dans ma vie.",
  voyageur: "Je voyage.",
  marchand_ambulant: "Je vends de ville en ville.",
  messager: "Je porte les messages des autres.",
  pelerin: "Je marche vers un lieu saint.",
  malfrat: "Je me débrouille.",
  // V4-217 : jamais ce qu'il vend.
  revendeur: "Je rends service aux gens.",
  saltimbanque: "Je fais rire et pleurer, de place en place.",
  mercenaire: "Je loue mon épée à qui la paie.",
  refugie: "J'ai tout laissé derrière moi, et je cherche où recommencer.",
  noble: "Je vis de mes terres et de mon nom.",
};
