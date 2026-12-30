import type { Lot } from "@/src/core/plume/grammaire";

/**
 * V4-229, passées sur la grammaire de tournures par V4-304 — Ce que disent les
 * présents, par sorte de réplique et par manière de parler
 * (`specs/module-joueur-et-solo.md` §B4.12). Des données, lues par
 * `src/core/rules/repliques.ts`.
 *
 * Règles d'écriture, vérifiées par `repliques.test.ts` :
 * - ni la personne qui parle ni celle qui écoute ne sont accordées en genre ;
 * - la manière `familier` tutoie, les autres vouvoient ou s'en passent ;
 * - `{dit}` est une phrase entière, `{vers}` un nom : jamais de préposition
 *   devant, elle s'éliderait ou se contracterait mal ;
 * - une tournure n'ajoute aucun fait, et ne laisse pas entendre qu'elle ment.
 */
export const REPLIQUES: readonly Lot[] = [
  { lot: "se_presenter:bref", symbole: "replique.se_presenter", si: ["maniere:bref"], textes: ["{dit}", "Si vous y tenez. {dit}", "{dit} Voilà."] },
  { lot: "se_presenter:familier", symbole: "replique.se_presenter", si: ["maniere:familier"], textes: ["Moi ? {dit}", "{dit} Et toi ?", "Tu veux savoir ? {dit}"] },
  { lot: "se_presenter:bavard", symbole: "replique.se_presenter", si: ["maniere:bavard"], textes: ["Ah, enfin quelqu'un qui demande ! {dit}", "Asseyez-vous, que je vous raconte. {dit}", "{dit} Et encore, je vous fais la version courte !"] },
  { lot: "se_presenter:pose", symbole: "replique.se_presenter", si: ["maniere:pose"], textes: ["Permettez que je me présente. {dit}", "{dit} À votre service.", "Il est juste que vous le sachiez. {dit}"] },
  { lot: "se_presenter:hesitant", symbole: "replique.se_presenter", si: ["maniere:hesitant"], textes: ["Oh… moi ? {dit}", "Eh bien… {dit}", "{dit} Enfin… voilà."] },
  { lot: "renseigner:bref", symbole: "replique.renseigner", si: ["maniere:bref"], textes: ["{dit}", "{dit} Voilà.", "Bon. {dit}"] },
  { lot: "renseigner:familier", symbole: "replique.renseigner", si: ["maniere:familier"], textes: ["{dit} Tu vois ?", "Ça, je peux te le dire. {dit}", "Écoute. {dit}"] },
  { lot: "renseigner:bavard", symbole: "replique.renseigner", si: ["maniere:bavard"], textes: ["Vous tombez bien, je sais ça ! {dit}", "{dit} Vous auriez pu demander à n'importe qui, mais c'est moi que vous avez !", "Alors là, ouvrez vos oreilles. {dit}"] },
  { lot: "renseigner:pose", symbole: "replique.renseigner", si: ["maniere:pose"], textes: ["Je peux vous éclairer. {dit}", "{dit} J'espère que cela vous aidera.", "Volontiers. {dit}"] },
  { lot: "renseigner:hesitant", symbole: "replique.renseigner", si: ["maniere:hesitant"], textes: ["Attendez… {dit}", "{dit} Je crois bien… oui.", "Euh… {dit}"] },
  { lot: "nouvelle:bref", symbole: "replique.nouvelle", si: ["maniere:bref"], textes: ["{dit}", "Ceci. {dit}", "{dit} Voilà les nouvelles."] },
  { lot: "nouvelle:familier", symbole: "replique.nouvelle", si: ["maniere:familier"], textes: ["Tu connais la dernière ? {dit}", "{dit} Dingue, non ?", "Ah, il y a eu ça. {dit}"] },
  { lot: "nouvelle:bavard", symbole: "replique.nouvelle", si: ["maniere:bavard"], textes: ["Vous n'êtes pas au courant ? {dit}", "Tout le monde ne parle que de ça ! {dit}", "{dit} Et ce n'est pas moi qui l'invente !"] },
  { lot: "nouvelle:pose", symbole: "replique.nouvelle", si: ["maniere:pose"], textes: ["Voici ce qui est arrivé. {dit}", "{dit} C'est ce qu'il y a de plus récent.", "Il y a en effet du nouveau. {dit}"] },
  { lot: "nouvelle:hesitant", symbole: "replique.nouvelle", si: ["maniere:hesitant"], textes: ["Il s'est passé quelque chose… {dit}", "{dit} C'est… c'est tout frais.", "Vous n'avez pas su ? {dit}"] },
  { lot: "oui_dire:bref", symbole: "replique.oui_dire", si: ["maniere:bref"], textes: ["On dit ceci. {dit}", "{dit} À ce qu'on dit.", "Des bruits. {dit}"] },
  { lot: "oui_dire:familier", symbole: "replique.oui_dire", si: ["maniere:familier"], textes: ["Moi, je te répète ce qu'on m'a dit. {dit}", "{dit} Enfin, c'est ce qui se raconte, hein.", "Paraît que oui. {dit}"] },
  { lot: "oui_dire:bavard", symbole: "replique.oui_dire", si: ["maniere:bavard"], textes: ["On raconte, et on raconte beaucoup ! {dit}", "{dit} Je le tiens de quelqu'un qui le tenait de quelqu'un !", "Je n'y étais pas, mais écoutez plutôt. {dit}"] },
  { lot: "oui_dire:pose", symbole: "replique.oui_dire", si: ["maniere:pose"], textes: ["Je ne fais que rapporter. {dit}", "{dit} Je vous le donne pour ce que cela vaut.", "À en croire ce qui se raconte… {dit}"] },
  { lot: "oui_dire:hesitant", symbole: "replique.oui_dire", si: ["maniere:hesitant"], textes: ["Je ne sais pas si c'est vrai… {dit}", "{dit} Enfin… on le dit.", "Il paraît… {dit}"] },
  { lot: "se_confier:bref", symbole: "replique.se_confier", si: ["maniere:bref"], textes: ["Entre nous. {dit}", "{dit} Gardez ça pour vous.", "Pas un mot. {dit}"] },
  { lot: "se_confier:familier", symbole: "replique.se_confier", si: ["maniere:familier"], textes: ["Ça reste entre nous, d'accord ? {dit}", "{dit} Va pas le répéter.", "Bon, à toi je peux le dire. {dit}"] },
  { lot: "se_confier:bavard", symbole: "replique.se_confier", si: ["maniere:bavard"], textes: ["Approchez, que ça ne sorte pas d'ici ! {dit}", "{dit} Vous n'imaginez pas comme ça me démangeait de le dire !", "Je ne devrais pas, mais tant pis ! {dit}"] },
  { lot: "se_confier:pose", symbole: "replique.se_confier", si: ["maniere:pose"], textes: ["Je compte sur votre discrétion. {dit}", "{dit} Que cela reste entre nous.", "Ce que je vais dire ne doit pas s'ébruiter. {dit}"] },
  { lot: "se_confier:hesitant", symbole: "replique.se_confier", si: ["maniere:hesitant"], textes: ["Je ne devrais pas… {dit}", "{dit} Oh… n'en parlez à personne.", "Vous garderez ça pour vous ? {dit}"] },
  { lot: "offrir_travail:bref", symbole: "replique.offrir_travail", si: ["maniere:bref"], textes: ["J'ai une tâche. {dit}", "{dit} À prendre ou à laisser.", "Du travail ? {dit}"] },
  { lot: "offrir_travail:familier", symbole: "replique.offrir_travail", si: ["maniere:familier"], textes: ["Tu tombes bien. {dit}", "{dit} Ça te dit ?", "Si tu cherches à t'occuper… {dit}"] },
  { lot: "offrir_travail:bavard", symbole: "replique.offrir_travail", si: ["maniere:bavard"], textes: ["C'est votre jour de chance ! {dit}", "{dit} Avouez que ça ne se refuse pas !", "Du travail ? J'en ai, et du beau ! {dit}"] },
  { lot: "offrir_travail:pose", symbole: "replique.offrir_travail", si: ["maniere:pose"], textes: ["J'aurais peut-être quelque chose pour vous. {dit}", "{dit} Réfléchissez-y.", "Votre aide serait la bienvenue. {dit}"] },
  { lot: "offrir_travail:hesitant", symbole: "replique.offrir_travail", si: ["maniere:hesitant"], textes: ["Il y aurait bien quelque chose… {dit}", "{dit} Si… si cela vous convient.", "Je n'osais pas demander… {dit}"] },
  { lot: "montrer_carte:bref", symbole: "replique.montrer_carte", si: ["maniere:bref"], textes: ["{dit}", "{dit} Choisissez.", "Voilà. {dit}"] },
  { lot: "montrer_carte:familier", symbole: "replique.montrer_carte", si: ["maniere:familier"], textes: ["Regarde un peu. {dit}", "{dit} Tu prends quoi ?", "On a ce qu'il faut. {dit}"] },
  { lot: "montrer_carte:bavard", symbole: "replique.montrer_carte", si: ["maniere:bavard"], textes: ["Vous ne trouverez pas mieux ailleurs ! {dit}", "{dit} Et tout est bon, je vous le garantis !", "Faites-vous plaisir ! {dit}"] },
  { lot: "montrer_carte:pose", symbole: "replique.montrer_carte", si: ["maniere:pose"], textes: ["Voici ce que nous proposons. {dit}", "{dit} Prenez le temps de choisir.", "Je vous en prie. {dit}"] },
  { lot: "montrer_carte:hesitant", symbole: "replique.montrer_carte", si: ["maniere:hesitant"], textes: ["Il y a… voyons… {dit}", "{dit} Je crois que je n'oublie rien…", "Alors… {dit}"] },
  { lot: "refuser:bref", symbole: "replique.refuser", si: ["maniere:bref"], textes: ["Non.", "Pas à vous.", "Ça ne vous regarde pas."] },
  { lot: "refuser:familier", symbole: "replique.refuser", si: ["maniere:familier"], textes: ["Laisse tomber.", "Tu peux toujours courir.", "J'ai rien à te dire."] },
  { lot: "refuser:bavard", symbole: "replique.refuser", si: ["maniere:bavard"], textes: ["Ah non, ça, n'y comptez pas !", "Vous pouvez demander cent fois, ce sera cent fois non !", "Parler de ça ? Avec vous ? Jamais de la vie !"] },
  { lot: "refuser:pose", symbole: "replique.refuser", si: ["maniere:pose"], textes: ["Je ne vous répondrai pas.", "Vous comprendrez que je garde le silence.", "Cette question restera sans réponse."] },
  { lot: "refuser:hesitant", symbole: "replique.refuser", si: ["maniere:hesitant"], textes: ["Non… je préfère pas.", "Je… non. Laissez-moi.", "Je n'ai pas envie d'en parler… pas avec vous."] },
  { lot: "eluder:bref", symbole: "replique.eluder", si: ["maniere:bref"], textes: ["Je n'en dirai pas plus.", "Parlons d'autre chose.", "Passons."] },
  { lot: "eluder:familier", symbole: "replique.eluder", si: ["maniere:familier"], textes: ["Oh, tu sais… on verra ça une autre fois.", "Change de disque, va.", "Bah. Parle-moi plutôt d'autre chose."] },
  { lot: "eluder:bavard", symbole: "replique.eluder", si: ["maniere:bavard"], textes: ["Oh, si on commence là-dessus, on y est encore demain !", "Tiens, et le temps qu'il fait, vous en dites quoi ?", "Ça, c'est une longue histoire, et je n'ai pas le temps !"] },
  { lot: "eluder:pose", symbole: "replique.eluder", si: ["maniere:pose"], textes: ["Je préfère ne pas m'étendre.", "Restons-en là sur ce point, voulez-vous.", "Vous me permettrez de changer de sujet."] },
  { lot: "eluder:hesitant", symbole: "replique.eluder", si: ["maniere:hesitant"], textes: ["C'est… c'est compliqué.", "Je ne sais pas si je peux… non, oubliez.", "Euh… on pourrait parler d'autre chose ?"] },
  { lot: "ignorer:bref", symbole: "replique.ignorer", si: ["maniere:bref"], textes: ["Sais pas.", "Aucune idée.", "Je ne peux pas vous aider."] },
  { lot: "ignorer:familier", symbole: "replique.ignorer", si: ["maniere:familier"], textes: ["Là, tu me poses une colle.", "Aucune idée. Vraiment aucune.", "Ça, j'en sais rien du tout."] },
  { lot: "ignorer:bavard", symbole: "replique.ignorer", si: ["maniere:bavard"], textes: ["Moi qui sais tout sur tout, là, je sèche !", "Vous me croirez si vous voulez, mais je n'en sais rien !", "Alors ça, si je le savais, je vous le dirais !"] },
  { lot: "ignorer:pose", symbole: "replique.ignorer", si: ["maniere:pose"], textes: ["Je l'ignore, je le regrette.", "Je n'ai pas la réponse.", "Cela dépasse ce que je sais."] },
  { lot: "ignorer:hesitant", symbole: "replique.ignorer", si: ["maniere:hesitant"], textes: ["Je… non, je ne vois pas.", "Attendez… non. Ça ne me dit rien.", "Je ne sais pas trop… enfin, non, je ne sais pas."] },
  { lot: "renvoyer:bref", symbole: "replique.renvoyer", si: ["maniere:bref"], textes: ["Sais pas. Essayez plutôt ici : {vers}.", "Pas moi. Voyez là : {vers}.", "Aucune idée. Une piste : {vers}."] },
  { lot: "renvoyer:familier", symbole: "replique.renvoyer", si: ["maniere:familier"], textes: ["J'en sais rien, moi. À ta place, j'irais voir là : {vers}.", "Alors là… Tente ta chance ici : {vers}.", "Aucune idée. Tu sais qui doit savoir ? Cherche par là : {vers}."] },
  { lot: "renvoyer:bavard", symbole: "replique.renvoyer", si: ["maniere:bavard"], textes: ["Moi, non, mais je connais la bonne adresse ! La voici : {vers}.", "Vous perdez votre temps avec moi ! Filez plutôt là : {vers}.", "Je ne sais pas, et ça m'ennuie ! Mais il y a mieux que moi : {vers}."] },
  { lot: "renvoyer:pose", symbole: "replique.renvoyer", si: ["maniere:pose"], textes: ["Je l'ignore, mais voici où l'on vous répondra : {vers}.", "Je ne saurais vous répondre. Je vous conseille ceci : {vers}.", "Une autre source vous sera plus utile : {vers}."] },
  { lot: "renvoyer:hesitant", symbole: "replique.renvoyer", si: ["maniere:hesitant"], textes: ["Je ne sais pas… Peut-être là : {vers}.", "Non… Enfin, il y aurait bien ceci : {vers}.", "Je ne vois pas… Essayez ici, peut-être : {vers}."] },
  { lot: "rien_de_plus:bref", symbole: "replique.rien_de_plus", si: ["maniere:bref"], textes: ["C'est tout ce que je sais.", "Rien de plus.", "J'ai tout dit."] },
  { lot: "rien_de_plus:familier", symbole: "replique.rien_de_plus", si: ["maniere:familier"], textes: ["Là, tu sais tout ce que je sais.", "J'ai plus rien en réserve.", "T'as fait le tour, là."] },
  { lot: "rien_de_plus:bavard", symbole: "replique.rien_de_plus", si: ["maniere:bavard"], textes: ["Incroyable, mais je n'ai plus rien à raconter là-dessus !", "Vous m'avez tout pris, il ne me reste pas une miette !", "Même en cherchant bien, je n'ai rien à ajouter !"] },
  { lot: "rien_de_plus:pose", symbole: "replique.rien_de_plus", si: ["maniere:pose"], textes: ["Je n'ai rien à ajouter.", "Vous en savez désormais autant que moi.", "Je vous ai dit ce que je savais."] },
  { lot: "rien_de_plus:hesitant", symbole: "replique.rien_de_plus", si: ["maniere:hesitant"], textes: ["Je crois que… c'est tout.", "Non… je ne vois rien d'autre.", "Il n'y a pas… non, rien de plus."] },
  { lot: "deja_dit:bref", symbole: "replique.deja_dit", si: ["maniere:bref"], textes: ["Déjà dit. {dit}", "Je l'ai dit. {dit}", "Encore ? {dit}"] },
  { lot: "deja_dit:familier", symbole: "replique.deja_dit", si: ["maniere:familier"], textes: ["Je te l'ai déjà dit. {dit}", "Tu m'écoutes, des fois ? {dit}", "Comme je te disais. {dit}"] },
  { lot: "deja_dit:bavard", symbole: "replique.deja_dit", si: ["maniere:bavard"], textes: ["Mais je viens de vous le dire ! {dit}", "Je me répète, mais j'adore ça ! {dit}", "Je recommence, et ouvrez grand les oreilles ! {dit}"] },
  { lot: "deja_dit:pose", symbole: "replique.deja_dit", si: ["maniere:pose"], textes: ["Je vous l'ai dit. {dit}", "Comme je vous le disais. {dit}", "Je le répète volontiers. {dit}"] },
  { lot: "deja_dit:hesitant", symbole: "replique.deja_dit", si: ["maniere:hesitant"], textes: ["Je… je vous l'ai dit, non ? {dit}", "Il me semblait l'avoir dit… {dit}", "Encore ? Bon… {dit}"] },
  { lot: "prendre_conge:bref", symbole: "replique.prendre_conge", si: ["maniere:bref"], textes: ["J'ai à faire.", "On a assez parlé.", "Ça suffit. À plus tard."] },
  { lot: "prendre_conge:familier", symbole: "replique.prendre_conge", si: ["maniere:familier"], textes: ["Bon, j'y retourne, moi.", "Allez, on se reparle plus tard.", "C'est pas tout ça, mais j'ai à faire."] },
  { lot: "prendre_conge:bavard", symbole: "replique.prendre_conge", si: ["maniere:bavard"], textes: ["Oh là là, avec tout ça, je n'avance pas ! On reprendra !", "Je resterais des heures, mais non, il faut que je file !", "Vous me faites parler, vous ! Allez, à plus tard !"] },
  { lot: "prendre_conge:pose", symbole: "replique.prendre_conge", si: ["maniere:pose"], textes: ["Vous voudrez bien m'excuser. Nous reprendrons plus tard.", "Je dois vous laisser.", "Restons-en là pour l'instant."] },
  { lot: "prendre_conge:hesitant", symbole: "replique.prendre_conge", si: ["maniere:hesitant"], textes: ["Il faudrait que… j'y aille.", "Je… excusez-moi. Une autre fois.", "On m'attend, je crois… À plus tard."] },
  { lot: "saluer:bref", symbole: "replique.saluer", si: ["maniere:bref"], textes: ["Oui ?", "Bonjour.", "Quoi ?"] },
  { lot: "saluer:familier", symbole: "replique.saluer", si: ["maniere:familier"], textes: ["Salut, toi.", "Tiens, salut !", "Oui, dis-moi ?"] },
  { lot: "saluer:bavard", symbole: "replique.saluer", si: ["maniere:bavard"], textes: ["Ah, de la compagnie !", "Bonjour, bonjour !", "Vous voilà ! Approchez, approchez !"] },
  { lot: "saluer:pose", symbole: "replique.saluer", si: ["maniere:pose"], textes: ["Je vous salue.", "Bonjour à vous.", "Que puis-je pour vous ?"] },
  { lot: "saluer:hesitant", symbole: "replique.saluer", si: ["maniere:hesitant"], textes: ["Oh… bonjour.", "Euh… oui ?", "Bonjour… C'est à moi que vous parlez ?"] },
  { lot: "hesiter:bref", symbole: "replique.hesiter", si: ["maniere:bref"], textes: ["Hm. Pourquoi ?", "Ça dépend.", "Qui demande ?"] },
  { lot: "hesiter:familier", symbole: "replique.hesiter", si: ["maniere:familier"], textes: ["Hé, qu'est-ce que ça peut te faire ?", "Mouais… et pourquoi je te le dirais ?", "Attends, tu veux en faire quoi ?"] },
  { lot: "hesiter:bavard", symbole: "replique.hesiter", si: ["maniere:bavard"], textes: ["Oh, vous touchez là à quelque chose ! Je ne sais pas si je dois…", "Ça, il faudrait me donner envie d'en parler !", "J'en aurais, des choses à dire ! Mais pourquoi à vous ?"] },
  { lot: "hesiter:pose", symbole: "replique.hesiter", si: ["maniere:pose"], textes: ["C'est une question délicate.", "Avant de répondre, j'aimerais savoir pourquoi vous demandez.", "Je doute que ce soit à moi de le dire."] },
  { lot: "hesiter:hesitant", symbole: "replique.hesiter", si: ["maniere:hesitant"], textes: ["Je… je ne sais pas si je devrais.", "C'est que… on m'a appris à me taire.", "Oh… vous voulez vraiment le savoir ?"] },
];

/** L'attitude montrée, en un mot de plus, selon que la personne donne quelque chose ou non. Neutre : rien. */
export const ATTITUDES: readonly Lot[] = [
  { lot: "attitude-froid-donne", symbole: "attitude.donne", si: ["ton:froid"], textes: ["Et maintenant, du vent.", "Et ce n'est pas par sympathie.", "Ce sera tout ?"] },
  { lot: "attitude-froid-garde", symbole: "attitude.garde", si: ["ton:froid"], textes: ["Et pas la peine d'insister.", "Autre chose ?", "La conversation s'arrête là."] },
  { lot: "attitude-chaleureux-donne", symbole: "attitude.donne", si: ["ton:chaleureux"], textes: ["C'est toujours un plaisir.", "Voilà, et de bon cœur.", "Ça fait du bien de parler."] },
  { lot: "attitude-chaleureux-garde", symbole: "attitude.garde", si: ["ton:chaleureux"], textes: ["Sans rancune.", "Mais le cœur y est.", "Une autre fois, avec plaisir."] },
];
