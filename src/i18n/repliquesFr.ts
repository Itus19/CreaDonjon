import type { SorteDeReplique } from "@/src/core/rules/conversation";
import type { Maniere, Ton } from "@/src/core/rules/repliques";

/**
 * V4-229 — Ce que disent les présents, par sorte de réplique et par manière de
 * parler (`specs/module-joueur-et-solo.md` §B4.12). Des données, lues par
 * `repliques.ts`.
 *
 * Règles d'écriture, vérifiées par `repliques.test.ts` :
 * - ni la personne qui parle ni celle qui écoute ne sont accordées en genre ;
 * - la manière `familier` tutoie, les autres vouvoient ou s'en passent ;
 * - `{dit}` est une phrase entière, `{vers}` un nom : jamais de préposition
 *   devant, elle s'éliderait ou se contracterait mal ;
 * - une tournure n'ajoute aucun fait, et ne laisse pas entendre qu'elle ment.
 */

/** La façon de parler écrite sur la fiche est un texte libre : ces racines disent sa manière, la première trouvée l'emporte. */
export const MOTS_DES_MANIERES_FR: readonly (readonly [Maniere, readonly string[]])[] = [
  ["hesitant", ["hesit", "cherchant ses mots", "chevrot", "silences", "timide", "begai", "balbuti", "humble", "craintif", "essouffle"]],
  ["bavard", ["volubile", "bavard", "digression", "enjoleur", "foire", "coupant la parole", "theatral", "trop fort", "exuberan", "intarissable", "sonore", "image"]],
  ["pose", ["poli", "precis", "solennel", "pose", "recherche", "distant", "doux", "soutenu", "elegant", "pieuse", "courtois", "mesure"]],
  ["bref", ["sec", "bref", "bourru", "las", "voix basse", "du bout des levres", "droit au fait", "sans detour", "court", "froid", "laconique", "taciturne"]],
  ["familier", ["familier", "chaleureux", "simple", "tout a trac", "vif", "argot", "direct", "franc", "marchandeur", "populaire", "enjoue"]],
];

/** Ce qui introduit la réplique dans le fait : « Bran refuse : « … » ». */
export const VERBES_DES_REPLIQUES_FR: Readonly<Record<SorteDeReplique, string>> = {
  se_presenter: "se présente",
  renseigner: "répond",
  nouvelle: "raconte",
  oui_dire: "rapporte un ouï-dire",
  se_confier: "se confie",
  offrir_travail: "propose du travail",
  montrer_carte: "montre ce qu'on trouve ici",
  refuser: "refuse de répondre",
  eluder: "élude",
  ignorer: "ne sait pas",
  renvoyer: "ne sait pas, et dit où demander",
  rien_de_plus: "n'a rien de plus à dire",
  deja_dit: "se répète",
  prendre_conge: "prend congé",
  saluer: "salue",
  hesiter: "hésite",
};

export const REPLIQUES_FR: Readonly<Record<SorteDeReplique, Readonly<Record<Maniere, readonly string[]>>>> = {
  se_presenter: {
    bref: ["{dit}", "Si vous y tenez. {dit}", "{dit} Voilà."],
    familier: ["Moi ? {dit}", "{dit} Et toi ?", "Tu veux savoir ? {dit}"],
    bavard: ["Ah, enfin quelqu'un qui demande ! {dit}", "Asseyez-vous, que je vous raconte. {dit}", "{dit} Et encore, je vous fais la version courte !"],
    pose: ["Permettez que je me présente. {dit}", "{dit} À votre service.", "Il est juste que vous le sachiez. {dit}"],
    hesitant: ["Oh… moi ? {dit}", "Eh bien… {dit}", "{dit} Enfin… voilà."],
  },
  renseigner: {
    bref: ["{dit}", "{dit} Voilà.", "Bon. {dit}"],
    familier: ["{dit} Tu vois ?", "Ça, je peux te le dire. {dit}", "Écoute. {dit}"],
    bavard: ["Vous tombez bien, je sais ça ! {dit}", "{dit} Vous auriez pu demander à n'importe qui, mais c'est moi que vous avez !", "Alors là, ouvrez vos oreilles. {dit}"],
    pose: ["Je peux vous éclairer. {dit}", "{dit} J'espère que cela vous aidera.", "Volontiers. {dit}"],
    hesitant: ["Attendez… {dit}", "{dit} Je crois bien… oui.", "Euh… {dit}"],
  },
  nouvelle: {
    bref: ["{dit}", "Ceci. {dit}", "{dit} Voilà les nouvelles."],
    familier: ["Tu connais la dernière ? {dit}", "{dit} Dingue, non ?", "Ah, il y a eu ça. {dit}"],
    bavard: ["Vous n'êtes pas au courant ? {dit}", "Tout le monde ne parle que de ça ! {dit}", "{dit} Et ce n'est pas moi qui l'invente !"],
    pose: ["Voici ce qui est arrivé. {dit}", "{dit} C'est ce qu'il y a de plus récent.", "Il y a en effet du nouveau. {dit}"],
    hesitant: ["Il s'est passé quelque chose… {dit}", "{dit} C'est… c'est tout frais.", "Vous n'avez pas su ? {dit}"],
  },
  oui_dire: {
    bref: ["On dit ceci. {dit}", "{dit} À ce qu'on dit.", "Des bruits. {dit}"],
    familier: ["Moi, je te répète ce qu'on m'a dit. {dit}", "{dit} Enfin, c'est ce qui se raconte, hein.", "Paraît que oui. {dit}"],
    bavard: ["On raconte, et on raconte beaucoup ! {dit}", "{dit} Je le tiens de quelqu'un qui le tenait de quelqu'un !", "Je n'y étais pas, mais écoutez plutôt. {dit}"],
    pose: ["Je ne fais que rapporter. {dit}", "{dit} Je vous le donne pour ce que cela vaut.", "À en croire ce qui se raconte… {dit}"],
    hesitant: ["Je ne sais pas si c'est vrai… {dit}", "{dit} Enfin… on le dit.", "Il paraît… {dit}"],
  },
  se_confier: {
    bref: ["Entre nous. {dit}", "{dit} Gardez ça pour vous.", "Pas un mot. {dit}"],
    familier: ["Ça reste entre nous, d'accord ? {dit}", "{dit} Va pas le répéter.", "Bon, à toi je peux le dire. {dit}"],
    bavard: ["Approchez, que ça ne sorte pas d'ici ! {dit}", "{dit} Vous n'imaginez pas comme ça me démangeait de le dire !", "Je ne devrais pas, mais tant pis ! {dit}"],
    pose: ["Je compte sur votre discrétion. {dit}", "{dit} Que cela reste entre nous.", "Ce que je vais dire ne doit pas s'ébruiter. {dit}"],
    hesitant: ["Je ne devrais pas… {dit}", "{dit} Oh… n'en parlez à personne.", "Vous garderez ça pour vous ? {dit}"],
  },
  offrir_travail: {
    bref: ["J'ai une tâche. {dit}", "{dit} À prendre ou à laisser.", "Du travail ? {dit}"],
    familier: ["Tu tombes bien. {dit}", "{dit} Ça te dit ?", "Si tu cherches à t'occuper… {dit}"],
    bavard: ["C'est votre jour de chance ! {dit}", "{dit} Avouez que ça ne se refuse pas !", "Du travail ? J'en ai, et du beau ! {dit}"],
    pose: ["J'aurais peut-être quelque chose pour vous. {dit}", "{dit} Réfléchissez-y.", "Votre aide serait la bienvenue. {dit}"],
    hesitant: ["Il y aurait bien quelque chose… {dit}", "{dit} Si… si cela vous convient.", "Je n'osais pas demander… {dit}"],
  },
  montrer_carte: {
    bref: ["{dit}", "{dit} Choisissez.", "Voilà. {dit}"],
    familier: ["Regarde un peu. {dit}", "{dit} Tu prends quoi ?", "On a ce qu'il faut. {dit}"],
    bavard: ["Vous ne trouverez pas mieux ailleurs ! {dit}", "{dit} Et tout est bon, je vous le garantis !", "Faites-vous plaisir ! {dit}"],
    pose: ["Voici ce que nous proposons. {dit}", "{dit} Prenez le temps de choisir.", "Je vous en prie. {dit}"],
    hesitant: ["Il y a… voyons… {dit}", "{dit} Je crois que je n'oublie rien…", "Alors… {dit}"],
  },
  refuser: {
    bref: ["Non.", "Pas à vous.", "Ça ne vous regarde pas."],
    familier: ["Laisse tomber.", "Tu peux toujours courir.", "J'ai rien à te dire."],
    bavard: ["Ah non, ça, n'y comptez pas !", "Vous pouvez demander cent fois, ce sera cent fois non !", "Parler de ça ? Avec vous ? Jamais de la vie !"],
    pose: ["Je ne vous répondrai pas.", "Vous comprendrez que je garde le silence.", "Cette question restera sans réponse."],
    hesitant: ["Non… je préfère pas.", "Je… non. Laissez-moi.", "Je n'ai pas envie d'en parler… pas avec vous."],
  },
  eluder: {
    bref: ["Je n'en dirai pas plus.", "Parlons d'autre chose.", "Passons."],
    familier: ["Oh, tu sais… on verra ça une autre fois.", "Change de disque, va.", "Bah. Parle-moi plutôt d'autre chose."],
    bavard: ["Oh, si on commence là-dessus, on y est encore demain !", "Tiens, et le temps qu'il fait, vous en dites quoi ?", "Ça, c'est une longue histoire, et je n'ai pas le temps !"],
    pose: ["Je préfère ne pas m'étendre.", "Restons-en là sur ce point, voulez-vous.", "Vous me permettrez de changer de sujet."],
    hesitant: ["C'est… c'est compliqué.", "Je ne sais pas si je peux… non, oubliez.", "Euh… on pourrait parler d'autre chose ?"],
  },
  ignorer: {
    bref: ["Sais pas.", "Aucune idée.", "Je ne peux pas vous aider."],
    familier: ["Là, tu me poses une colle.", "Aucune idée. Vraiment aucune.", "Ça, j'en sais rien du tout."],
    bavard: ["Moi qui sais tout sur tout, là, je sèche !", "Vous me croirez si vous voulez, mais je n'en sais rien !", "Alors ça, si je le savais, je vous le dirais !"],
    pose: ["Je l'ignore, je le regrette.", "Je n'ai pas la réponse.", "Cela dépasse ce que je sais."],
    hesitant: ["Je… non, je ne vois pas.", "Attendez… non. Ça ne me dit rien.", "Je ne sais pas trop… enfin, non, je ne sais pas."],
  },
  renvoyer: {
    bref: ["Sais pas. Essayez plutôt ici : {vers}.", "Pas moi. Voyez là : {vers}.", "Aucune idée. Une piste : {vers}."],
    familier: ["J'en sais rien, moi. À ta place, j'irais voir là : {vers}.", "Alors là… Tente ta chance ici : {vers}.", "Aucune idée. Tu sais qui doit savoir ? Cherche par là : {vers}."],
    bavard: ["Moi, non, mais je connais la bonne adresse ! La voici : {vers}.", "Vous perdez votre temps avec moi ! Filez plutôt là : {vers}.", "Je ne sais pas, et ça m'ennuie ! Mais il y a mieux que moi : {vers}."],
    pose: ["Je l'ignore, mais voici où l'on vous répondra : {vers}.", "Je ne saurais vous répondre. Je vous conseille ceci : {vers}.", "Une autre source vous sera plus utile : {vers}."],
    hesitant: ["Je ne sais pas… Peut-être là : {vers}.", "Non… Enfin, il y aurait bien ceci : {vers}.", "Je ne vois pas… Essayez ici, peut-être : {vers}."],
  },
  rien_de_plus: {
    bref: ["C'est tout ce que je sais.", "Rien de plus.", "J'ai tout dit."],
    familier: ["Là, tu sais tout ce que je sais.", "J'ai plus rien en réserve.", "T'as fait le tour, là."],
    bavard: ["Incroyable, mais je n'ai plus rien à raconter là-dessus !", "Vous m'avez tout pris, il ne me reste pas une miette !", "Même en cherchant bien, je n'ai rien à ajouter !"],
    pose: ["Je n'ai rien à ajouter.", "Vous en savez désormais autant que moi.", "Je vous ai dit ce que je savais."],
    hesitant: ["Je crois que… c'est tout.", "Non… je ne vois rien d'autre.", "Il n'y a pas… non, rien de plus."],
  },
  deja_dit: {
    bref: ["Déjà dit. {dit}", "Je l'ai dit. {dit}", "Encore ? {dit}"],
    familier: ["Je te l'ai déjà dit. {dit}", "Tu m'écoutes, des fois ? {dit}", "Comme je te disais. {dit}"],
    bavard: ["Mais je viens de vous le dire ! {dit}", "Je me répète, mais j'adore ça ! {dit}", "Je recommence, et ouvrez grand les oreilles ! {dit}"],
    pose: ["Je vous l'ai dit. {dit}", "Comme je vous le disais. {dit}", "Je le répète volontiers. {dit}"],
    hesitant: ["Je… je vous l'ai dit, non ? {dit}", "Il me semblait l'avoir dit… {dit}", "Encore ? Bon… {dit}"],
  },
  prendre_conge: {
    bref: ["J'ai à faire.", "On a assez parlé.", "Ça suffit. À plus tard."],
    familier: ["Bon, j'y retourne, moi.", "Allez, on se reparle plus tard.", "C'est pas tout ça, mais j'ai à faire."],
    bavard: ["Oh là là, avec tout ça, je n'avance pas ! On reprendra !", "Je resterais des heures, mais non, il faut que je file !", "Vous me faites parler, vous ! Allez, à plus tard !"],
    pose: ["Vous voudrez bien m'excuser. Nous reprendrons plus tard.", "Je dois vous laisser.", "Restons-en là pour l'instant."],
    hesitant: ["Il faudrait que… j'y aille.", "Je… excusez-moi. Une autre fois.", "On m'attend, je crois… À plus tard."],
  },
  saluer: {
    bref: ["Oui ?", "Bonjour.", "Quoi ?"],
    familier: ["Salut, toi.", "Tiens, salut !", "Oui, dis-moi ?"],
    bavard: ["Ah, de la compagnie !", "Bonjour, bonjour !", "Vous voilà ! Approchez, approchez !"],
    pose: ["Je vous salue.", "Bonjour à vous.", "Que puis-je pour vous ?"],
    hesitant: ["Oh… bonjour.", "Euh… oui ?", "Bonjour… C'est à moi que vous parlez ?"],
  },
  hesiter: {
    bref: ["Hm. Pourquoi ?", "Ça dépend.", "Qui demande ?"],
    familier: ["Hé, qu'est-ce que ça peut te faire ?", "Mouais… et pourquoi je te le dirais ?", "Attends, tu veux en faire quoi ?"],
    bavard: ["Oh, vous touchez là à quelque chose ! Je ne sais pas si je dois…", "Ça, il faudrait me donner envie d'en parler !", "J'en aurais, des choses à dire ! Mais pourquoi à vous ?"],
    pose: ["C'est une question délicate.", "Avant de répondre, j'aimerais savoir pourquoi vous demandez.", "Je doute que ce soit à moi de le dire."],
    hesitant: ["Je… je ne sais pas si je devrais.", "C'est que… on m'a appris à me taire.", "Oh… vous voulez vraiment le savoir ?"],
  },
};

/** L'attitude montrée, en un mot de plus, selon que la personne donne quelque chose ou non. Neutre : rien. */
export const TONS_FR: Readonly<Record<Exclude<Ton, "neutre">, Readonly<Record<"donne" | "garde", readonly string[]>>>> = {
  froid: {
    donne: ["Et maintenant, du vent.", "Et ce n'est pas par sympathie.", "Ce sera tout ?"],
    garde: ["Et pas la peine d'insister.", "Autre chose ?", "La conversation s'arrête là."],
  },
  chaleureux: {
    donne: ["C'est toujours un plaisir.", "Voilà, et de bon cœur.", "Ça fait du bien de parler."],
    garde: ["Sans rancune.", "Mais le cœur y est.", "Une autre fois, avec plaisir."],
  },
};
