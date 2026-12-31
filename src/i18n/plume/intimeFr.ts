import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDeLIntime } from "@/src/core/plume/symboles";

/**
 * V4-388 — L'intime raconté, entre adultes. Trois tons (`cran:`) : pudique (le seuil, puis le matin), romancé (le sentiment
 * et le geste), cru (dit sans détour). « [tu|vous|il] » : les trois personnes.
 *
 * Trois règles d'écriture :
 * - une tournure d'étape (`pc_intime_etape`) ne sort que d'un geste ACCORDÉ ; un refus n'a que ses propres mots ;
 * - ni genre, ni anatomie supposés : la fiche ne les donne pas à la plume ;
 * - on ajoute à la FIN d'un lot (l'identifiant d'une tournure est son rang). V4-389 les étoffe.
 */
export const INTIME: readonly Lot<SymboleDeLIntime>[] = [
  // --- demander -----------------------------------------------------------------------
  { lot: "avance-regard", symbole: "pc_intime_avance", si: ["avance:regard"], textes: [
    "{sujet} [poses|posez|pose] sur {nom:qui} un regard qui dure un peu trop.",
    "Un compliment, dit tout bas, pour {nom:qui} seulement.",
    "[Ton|Votre|Son] regard trouve celui {de:qui} et ne le lâche pas.",
    "{sujet} [dis|dites|dit] à voix basse ce que tout le monde peut voir : {nom:qui} plaît.",
  ] },
  { lot: "avance-cour", symbole: "pc_intime_avance", si: ["avance:cour"], textes: [
    "{sujet} [fais|faites|fait] la cour {a:qui}, sans se presser.",
    "Un sourire, un mot de trop, une révérence pour rire : {sujet} [fais|faites|fait] la cour {a:qui}.",
    "{sujet} [cherches|cherchez|cherche] à plaire, et {nom:qui} le voit bien.",
    "Les mots se font plus doux, et ils ne sont que pour {nom:qui}.",
  ] },
  { lot: "avance-contact", symbole: "pc_intime_avance", si: ["avance:contact"], textes: [
    "[Ta|Votre|Sa] main cherche celle {de:qui}.",
    "Du bout des doigts, {sujet} [effleures|effleurez|effleure] le bras {de:qui}.",
    "{sujet} [ouvres|ouvrez|ouvre] les bras, et {nom:qui} est tout près.",
    "Un pas de plus, et une main se tend vers {nom:qui}.",
  ] },
  { lot: "avance-baiser", symbole: "pc_intime_avance", si: ["avance:baiser"], textes: [
    "{sujet} [te penches|vous penchez|se penche] vers {nom:qui}, et [t'arrêtes|vous arrêtez|s'arrête] à un souffle.",
    "[Ton|Votre|Son] visage s'approche de celui {de:qui}, assez lentement pour qu'on puisse dire non.",
    "« Je peux ? » Le visage {de:qui} est tout près.",
    "Il ne reste qu'un souffle entre deux bouches. {sujet} [attends|attendez|attend].",
  ] },
  { lot: "avance-declaration", symbole: "pc_intime_avance", si: ["avance:declaration"], textes: [
    "{sujet} [dis|dites|dit] {a:qui} ce qui ne se reprend pas : l'amour, tout simplement.",
    "Les mots sortent enfin, un peu de travers, et ils parlent d'amour {a:qui}.",
    "{sujet} [avoues|avouez|avoue] tout {a:qui}, sans chercher de belle phrase.",
    "« C'est de l'amour. » Voilà, c'est dit, et {nom:qui} a entendu.",
  ] },
  { lot: "avance-invitation", symbole: "pc_intime_avance", si: ["avance:invitation"], textes: [
    "{sujet} [invites|invitez|invite] {nom:qui} à quitter la salle, vers une porte qui ferme.",
    "« Montons. » L'invitation est pour {nom:qui}, et elle est claire.",
    "Une clé, un escalier, une question : {nom:qui} a très bien compris.",
    "{sujet} [proposes|proposez|propose] {a:qui} un endroit plus tranquille.",
  ] },
  { lot: "avance-nuit", symbole: "pc_intime_avance", si: ["avance:nuit"], textes: [
    "{sujet} [demandes|demandez|demande] {a:qui} de rester jusqu'au matin.",
    "« Reste cette nuit. » {nom:qui} écoute, sans détourner les yeux.",
    "La question est simple : passer la nuit ensemble. {sujet} la [poses|posez|pose] {a:qui}.",
    "{sujet} ne [veux|voulez|veut] pas que {nom:qui} s'en aille, et le [dis|dites|dit].",
  ] },
  { lot: "avance-approche", symbole: "pc_intime_avance", si: ["avance:approche"], textes: [
    "« Viens plus près ? » {nom:qui} entend très bien.",
    "{sujet} [tends|tendez|tend] la main {a:qui}, et [attends|attendez|attend] une réponse.",
    "Un pas vers {nom:qui}, et une question dans les yeux.",
  ] },
  { lot: "avance-devetir", symbole: "pc_intime_avance", si: ["avance:devetir"], textes: [
    "« Je peux ? » Une main s'arrête au premier lacet {de:qui}.",
    "Les doigts trouvent un nœud, un bouton, et attendent un signe {de:qui}.",
    "{sujet} [demandes|demandez|demande] d'un regard si l'étoffe est de trop, et {nom:qui} comprend.",
  ] },
  { lot: "avance-caresses", symbole: "pc_intime_avance", si: ["avance:caresses"], textes: [
    "« Comme ça ? » La main s'arrête, le temps que {nom:qui} réponde.",
    "{sujet} [demandes|demandez|demande] tout bas {a:qui} où poser les mains.",
    "Une main hésite près de l'épaule {de:qui} : elle demande avant d'aller plus loin.",
  ] },
  { lot: "avance-actes", symbole: "pc_intime_avance", si: ["avance:actes"], textes: [
    "« On continue ? » La question est dite tout contre l'oreille {de:qui}.",
    "{sujet} [cherches|cherchez|cherche] les yeux {de:qui} : aller plus loin, oui ou non ?",
    "Tout s'arrête un instant. {sujet} [demandes|demandez|demande], et {nom:qui} a le temps de répondre.",
  ] },
  { lot: "avance-jouissance", symbole: "pc_intime_avance", si: ["avance:jouissance"], textes: [
    "« Encore. » On ne sait plus bien qui l'a dit, et {nom:qui} non plus.",
    "Le souffle s'emballe, et {sujet} le [dis|dites|dit] {a:qui}.",
  ] },
  { lot: "avance-apres", symbole: "pc_intime_avance", si: ["avance:apres"], textes: [
    "{sujet} ne [bouges|bougez|bouge] plus, tout près {de:qui}.",
    "« On reste comme ça ? » {nom:qui} n'a pas l'air de vouloir partir.",
  ] },

  // --- accueillir ---------------------------------------------------------------------
  { lot: "oui-regard", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:regard"], textes: [
    "{nom:qui} soutient le regard, et sourit.",
    "{nom:qui} baisse les yeux, puis les relève aussitôt.",
    "Un sourire répond, à peine, et reste là.",
    "{nom:qui} ne dit rien, mais ne regarde plus ailleurs.",
  ] },
  { lot: "oui-cour", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:cour"], textes: [
    "{nom:qui} rit, et se laisse faire la cour.",
    "{nom:qui} répond du tac au tac, un cran plus haut.",
    "« Continue, pour voir. » {nom:qui} s'amuse, et pas seulement.",
    "Le jeu plaît {a:qui}, cela se voit.",
  ] },
  { lot: "oui-contact", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:contact"], textes: [
    "{nom:qui} ne retire pas sa main.",
    "{nom:qui} se rapproche, et l'espace entre les deux disparaît.",
    "Les doigts {de:qui} se referment sur les [tiens|vôtres|siens].",
    "{nom:qui} se laisse aller contre [ton|votre|son] épaule.",
  ] },
  { lot: "oui-baiser-pudique", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:baiser", "cran:modest"], textes: [
    "{nom:qui} fait le dernier pas. Un baiser, bref, et un sourire après.",
    "Les lèvres se touchent. {nom:qui} rougit un peu, et n'en dit rien.",
    "Un baiser, et le monde attend poliment dehors.",
    "{nom:qui} accepte le baiser, les yeux fermés.",
  ] },
  { lot: "oui-baiser-romance", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:baiser", "cran:romantic"], textes: [
    "{nom:qui} vient à la rencontre du baiser, une main sur [ta|votre|sa] joue, et le temps se tient tranquille.",
    "Le baiser est doux d'abord, puis il ne l'est plus tout à fait. {nom:qui} respire plus vite.",
    "La bouche {de:qui} répond, lentement, comme on répond à une question attendue depuis longtemps.",
    "{nom:qui} s'accroche à [ton|votre|son] col, et le baiser dure.",
  ] },
  { lot: "oui-baiser-cru", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:baiser", "cran:raw"], textes: [
    "{nom:qui} [t'|vous |l']embrasse à pleine bouche, sans douceur inutile.",
    "Bouche contre bouche, corps contre corps : {nom:qui} en veut plus, et ne le cache pas.",
    "{nom:qui} mord un peu, recule, recommence. Ses mains cherchent déjà la peau sous l'étoffe.",
    "Le baiser a le goût du désir, franc et pressé. {nom:qui} [te|vous|lui] serre les hanches.",
  ] },
  { lot: "oui-declaration", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:declaration"], textes: [
    "{nom:qui} reste sans voix un instant, puis dit la même chose.",
    "« Moi aussi. » {nom:qui} n'a pas eu à chercher ses mots.",
    "{nom:qui} rit et pleure un peu, et c'est un oui.",
    "« Il était temps. » La voix {de:qui} tremble à peine.",
  ] },
  { lot: "oui-invitation", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:invitation"], textes: [
    "{nom:qui} se lève sans un mot, et passe devant.",
    "« Montre-moi le chemin. » {nom:qui} a déjà pris une bougie.",
    "{nom:qui} jette un œil à la salle, puis à l'escalier, et choisit l'escalier.",
    "Un oui, très bas, et {nom:qui} prend [ta|votre|sa] main.",
  ] },
  { lot: "oui-nuit-pudique", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:nuit", "cran:modest"], textes: [
    "{nom:qui} dit oui. La porte se referme, et la suite ne regarde personne.",
    "« Oui. » Une bougie s'éteint derrière la porte.",
    "{nom:qui} pousse la porte du pied. Le reste appartient à la nuit.",
    "Un oui, une porte close, et le silence du couloir.",
  ] },
  { lot: "oui-nuit-romance", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:nuit", "cran:romantic"], textes: [
    "« Oui. » {nom:qui} ferme la porte et reste là, le dos contre le bois, à sourire.",
    "{nom:qui} dit oui sans baisser les yeux. La chambre est petite, et la nuit est longue.",
    "La bougie tremble quand {nom:qui} s'approche. Personne n'ira nulle part avant l'aube.",
    "{nom:qui} pose son front contre le [tien|vôtre|sien]. C'est oui.",
  ] },
  { lot: "oui-nuit-cru", symbole: "pc_intime_reponse", si: ["issue:reussite", "avance:nuit", "cran:raw"], textes: [
    "« Oui. » {nom:qui} pousse le verrou et regarde le lit, puis l'endroit où tomberont les vêtements.",
    "{nom:qui} en a envie, et le dit comme ça.",
    "{nom:qui} ferme la porte et tire déjà sur [ta|votre|sa] ceinture.",
    "« Toute la nuit. » {nom:qui} ne plaisante pas.",
  ] },

  // --- remettre à plus tard -------------------------------------------------------------
  { lot: "plus-tard-tot", symbole: "pc_intime_reponse", si: ["issue:partielle", "motif:not_yet"], textes: [
    "« Pas encore. » {nom:qui} le dit avec un sourire, et c'est un vrai sourire.",
    "{nom:qui} recule d'un demi-pas, pas davantage. C'est un peu tôt.",
    "{nom:qui} secoue la tête, doucement. Une autre fois, peut-être.",
    "« Doucement. » {nom:qui} n'est pas loin de dire oui, mais ce n'est pas oui.",
  ] },
  { lot: "plus-tard-ici", symbole: "pc_intime_reponse", si: ["issue:partielle", "motif:not_here"], textes: [
    "« Pas ici. » {nom:qui} montre les autres, du menton.",
    "{nom:qui} jette un regard autour. Pas devant tout ce monde.",
    "« On nous voit. » {nom:qui} remet cela à une porte fermée.",
    "{nom:qui} pose un doigt sur ses lèvres : plus tard, ailleurs.",
  ] },
  { lot: "plus-tard-lentement", symbole: "pc_intime_reponse", si: ["issue:partielle", "motif:slows"], textes: [
    "« Attends. » {nom:qui} souffle la bougie d'abord.",
    "{nom:qui} retient [ta|votre|sa] main. Plus lentement.",
    "« Pas si vite. » {nom:qui} garde sa chemise, pour l'instant.",
    "{nom:qui} demande un moment, et le prend.",
  ] },
  { lot: "plus-tard-autrement", symbole: "pc_intime_reponse", si: ["issue:partielle", "motif:offers_else"], textes: [
    "{nom:qui} secoue la tête, et ramène [ta|votre|sa] main contre sa joue. Ceci, plutôt.",
    "« Pas ça. Reste, et embrasse-moi. » {nom:qui} sait ce qui lui plaît.",
    "{nom:qui} propose autre chose, à mi-voix : rester ainsi, l'un contre l'autre.",
  ] },

  // --- refuser --------------------------------------------------------------------------
  { lot: "non-lien", symbole: "pc_intime_reponse", si: ["issue:echec", "motif:not_enough"], textes: [
    "« Non. » {nom:qui} le dit sans méchanceté, et c'est non.",
    "{nom:qui} recule. L'envie n'y est pas.",
    "{nom:qui} détourne la tête. La réponse est claire, et le silence qui suit aussi.",
    "« Restons-en là. » {nom:qui} reprend ses distances.",
  ] },
  { lot: "non-coeur", symbole: "pc_intime_reponse", si: ["issue:echec", "motif:not_attracted"], textes: [
    "« Ce n'est pas de ce côté que va mon cœur. » {nom:qui} le dit gentiment.",
    "{nom:qui} sourit, un peu triste, et fait non de la tête. Rien n'y changera.",
    "{nom:qui} pose une main sur [ton|votre|son] bras, par amitié, et rien d'autre.",
    "« Non, et ce n'est la faute de personne. » {nom:qui} en reste là.",
  ] },
  { lot: "non-uni", symbole: "pc_intime_reponse", si: ["issue:echec", "motif:taken"], textes: [
    "{nom:qui} recule. Il y a déjà quelqu'un dans sa vie.",
    "« On m'attend ailleurs. » {nom:qui} refuse, et le pense.",
    "{nom:qui} fait tourner un anneau à son doigt. C'est non.",
    "« J'ai déjà donné ma parole. » {nom:qui} ne la reprendra pas.",
  ] },
  { lot: "non-seul", symbole: "pc_intime_reponse", si: ["issue:echec", "motif:solitary"], textes: [
    "{nom:qui} secoue la tête : ces mots-là ne sont pas pour sa vie.",
    "« Je ne sais pas aimer comme ça. » {nom:qui} le dit franchement.",
    "{nom:qui} écoute jusqu'au bout, puis refuse. Sa vie se mène sans personne.",
  ] },

  // --- s'offenser -----------------------------------------------------------------------
  { lot: "offense-insiste", symbole: "pc_intime_reponse", si: ["issue:fumble", "motif:insists"], textes: [
    "« J'ai dit non. » Cette fois, la voix {de:qui} coupe.",
    "{nom:qui} se dégage d'un geste sec. Le premier refus aurait dû suffire.",
    "{nom:qui} recule, le visage fermé. Il y avait déjà eu un non.",
    "« Arrête. » {nom:qui} ne le redira pas deux fois.",
  ] },
  { lot: "offense-rancune", symbole: "pc_intime_reponse", si: ["issue:fumble", "motif:hostile"], textes: [
    "{nom:qui} rit, et ce n'est pas un rire aimable.",
    "« Après ce qu'il y a eu ? » {nom:qui} a l'air de chercher où cracher.",
    "Le regard {de:qui} se fait glacial. Le moment est très mal choisi.",
    "{nom:qui} recule comme devant une insulte.",
  ] },

  // --- la nuit, étape par étape : seulement ce qui a été accordé -----------------------------
  { lot: "etape-approche", symbole: "pc_intime_etape", si: ["avance:approche", "cran:romantic"], textes: [
    "{nom:qui} vient, et deux respirations se cherchent dans le noir.",
    "{nom:qui} s'approche jusqu'à ce qu'il n'y ait plus de place pour le doute.",
    "Il y a un silence, puis les bras {de:qui}.",
  ] },
  { lot: "etape-approche-cru", symbole: "pc_intime_etape", si: ["avance:approche", "cran:raw"], textes: [
    "{nom:qui} [te|vous|lui] saisit la nuque et colle son corps au [tien|vôtre|sien].",
    "{nom:qui} vient tout contre, et son souffle est déjà court.",
    "{nom:qui} ne laisse pas un doigt d'air entre les deux corps.",
  ] },
  { lot: "etape-devetir", symbole: "pc_intime_etape", si: ["avance:devetir", "cran:romantic"], textes: [
    "{nom:qui} fait oui de la tête. L'étoffe glisse, et la lumière de la bougie fait le reste.",
    "Un lacet, puis un autre. {nom:qui} frissonne, et ce n'est pas le froid.",
    "Les vêtements tombent un à un, sans hâte. {nom:qui} regarde et se laisse regarder.",
  ] },
  { lot: "etape-devetir-cru", symbole: "pc_intime_etape", si: ["avance:devetir", "cran:raw"], textes: [
    "{nom:qui} aide, s'impatiente, fait sauter un bouton. Il ne reste bientôt que la peau.",
    "« Oui. Tout. » {nom:qui} se met à nu et n'en a aucune honte.",
    "Les vêtements finissent par terre. {nom:qui} regarde longuement le corps nu qui lui fait face.",
  ] },
  { lot: "etape-caresses", symbole: "pc_intime_etape", si: ["avance:caresses", "cran:romantic"], textes: [
    "{nom:qui} ferme les yeux. Les mains apprennent, lentement, ce qui fait soupirer.",
    "« Là. » {nom:qui} guide [ta|votre|sa] main, et son souffle change.",
    "Une épaule, un dos, le creux d'une taille : {nom:qui} frémit sous les doigts.",
  ] },
  { lot: "etape-caresses-cru", symbole: "pc_intime_etape", si: ["avance:caresses", "cran:raw"], textes: [
    "{nom:qui} se cambre sous les mains, et demande plus sans faire de phrase.",
    "Les mains vont où elles veulent, et {nom:qui} dit oui à chaque fois, la voix rauque.",
    "{nom:qui} gémit, et rend chaque caresse avec la même faim.",
  ] },
  { lot: "etape-actes", symbole: "pc_intime_etape", si: ["avance:actes", "cran:romantic"], textes: [
    "« Oui. » Les corps se trouvent, et la nuit se referme sur eux comme une eau tiède.",
    "{nom:qui} dit oui, et il n'y a plus que deux souffles qui apprennent le même rythme.",
    "{nom:qui} murmure un nom, et l'étreinte emporte le reste.",
  ] },
  { lot: "etape-actes-cru", symbole: "pc_intime_etape", si: ["avance:actes", "cran:raw"], textes: [
    "« Oui. » Les deux corps nus s'unissent, en sueur, sans se quitter des yeux.",
    "{nom:qui} [t'|vous |l']attire sur le lit. On fait l'amour, et le bois grince à chaque élan.",
    "{nom:qui} noue ses jambes autour des [tiennes|vôtres|siennes]. Les corps cognent, cherchent, trouvent.",
  ] },
  { lot: "etape-jouissance", symbole: "pc_intime_etape", si: ["avance:jouissance", "cran:romantic"], textes: [
    "Le plaisir monte, déborde, et {nom:qui} rit tout bas dans le noir.",
    "Il y a un instant où plus rien n'existe, et {nom:qui} y est aussi.",
    "{nom:qui} retient son souffle, puis le rend d'un coup, contre [ton|votre|son] épaule.",
  ] },
  { lot: "etape-jouissance-cru", symbole: "pc_intime_etape", si: ["avance:jouissance", "cran:raw"], textes: [
    "{nom:qui} crie, et ne fait rien pour l'étouffer. Le plaisir prend les deux corps à la suite.",
    "{nom:qui} se tend, tremble, et jouit en enfonçant ses doigts dans [ton|votre|son] dos.",
    "Tout se serre, puis tout lâche. {nom:qui} retombe, à bout de souffle.",
  ] },
  { lot: "etape-apres", symbole: "pc_intime_etape", si: ["avance:apres", "cran:romantic"], textes: [
    "{nom:qui} se blottit, et le silence est bon.",
    "La bougie s'est noyée dans sa cire. {nom:qui} dessine des riens sur [ton|votre|son] bras.",
    "{nom:qui} parle un peu, de choses sans importance, puis plus du tout.",
  ] },
  { lot: "etape-apres-cru", symbole: "pc_intime_etape", si: ["avance:apres", "cran:raw"], textes: [
    "Les draps sont trempés. {nom:qui} rit, la peau brûlante contre [ton|votre|son] flanc.",
    "{nom:qui} reprend son souffle, une jambe jetée en travers des [tiennes|vôtres|siennes].",
    "Il fait trop chaud pour une couverture. {nom:qui} s'étire, sans rien cacher.",
  ] },

  // --- plus de deux personnes, et ce qui sert de jeu --------------------------------------------
  { lot: "a-plusieurs", symbole: "pc_intime_a_plusieurs", textes: [
    "{nom:qui} tend une main {a:autre}, et chacun trouve sa place.",
    "{nom:autre} regarde {nom:qui}, puis sourit : personne ne reste à l'écart.",
    "{nom:qui} et {nom:autre} ont dit oui, chacun pour soi.",
  ] },
  { lot: "objet", symbole: "pc_intime_objet", textes: [
    "Il y a aussi {objet}, et {nom:qui} a une idée.",
    "« Et ça ? » {nom:qui} a vu : {objet}.",
    "On s'amuse avec ce qu'on a : {objet}, ce soir.",
  ] },

  // --- quand l'autre fait le premier pas ----------------------------------------------------
  { lot: "recue-regard", symbole: "pc_intime_recue", si: ["avance:regard"], textes: [
    "{nom:qui} [te|vous|lui] lance un regard qui n'a rien de distrait.",
    "Les yeux {de:qui} reviennent, encore, et ne s'en cachent plus.",
    "{nom:qui} glisse un compliment, l'air de rien.",
  ] },
  { lot: "recue-cour", symbole: "pc_intime_recue", si: ["avance:cour"], textes: [
    "{nom:qui} [te|vous|lui] fait la cour, et y prend goût.",
    "{nom:qui} parle plus bas, sourit plus longtemps. Le jeu est clair.",
    "{nom:qui} cherche à plaire, et n'a pas peur que cela se voie.",
  ] },
  { lot: "recue-contact", symbole: "pc_intime_recue", si: ["avance:contact"], textes: [
    "La main {de:qui} se pose sur la [tienne|vôtre|sienne], et attend.",
    "{nom:qui} [te|vous|lui] frôle le bras. Ce n'est pas un hasard.",
    "{nom:qui} s'approche, et laisse sa main ouverte.",
  ] },
  { lot: "recue-baiser", symbole: "pc_intime_recue", si: ["avance:baiser"], textes: [
    "{nom:qui} se penche, tout près, et s'arrête là. La question est dans ses yeux.",
    "« Je peux ? » Le visage {de:qui} est à un souffle.",
    "{nom:qui} regarde [ta|votre|sa] bouche, puis [tes|vos|ses] yeux, et attend.",
  ] },
  { lot: "recue-declaration", symbole: "pc_intime_recue", si: ["avance:declaration"], textes: [
    "{nom:qui} prend une grande inspiration, et parle d'amour.",
    "« Il faut que ça sorte. » Et {nom:qui} dit tout, sans détour.",
    "{nom:qui} avoue ce que ses yeux disaient déjà.",
  ] },
  { lot: "recue-invitation", symbole: "pc_intime_recue", si: ["avance:invitation"], textes: [
    "« Ma porte n'est pas fermée, ce soir. » {nom:qui} n'en dit pas plus.",
    "{nom:qui} montre l'escalier du regard, et sourit.",
    "{nom:qui} propose un endroit plus tranquille, et laisse le temps de répondre.",
  ] },
  { lot: "accord", symbole: "pc_intime_accord", textes: [
    "{sujet} [dis|dites|dit] oui, et {nom:qui} sourit.",
    "C'est oui. {nom:qui} n'osait pas tout à fait y croire.",
    "{sujet} [réponds|répondez|répond] {a:qui} sans un mot, et la réponse est oui.",
  ] },
  { lot: "accord-baiser-pudique", symbole: "pc_intime_accord", si: ["avance:baiser", "cran:modest"], textes: [
    "{sujet} [fais|faites|fait] le dernier pas. Un baiser, bref et clair.",
    "Un baiser répond à la question {de:qui}.",
  ] },
  { lot: "accord-baiser-romance", symbole: "pc_intime_accord", si: ["avance:baiser", "cran:romantic"], textes: [
    "{sujet} [accueilles|accueillez|accueille] le baiser, et la main {de:qui} tremble un peu.",
    "Le baiser {de:qui} est timide, puis il cesse de l'être.",
  ] },
  { lot: "accord-baiser-cru", symbole: "pc_intime_accord", si: ["avance:baiser", "cran:raw"], textes: [
    "{sujet} [attrapes|attrapez|attrape] {nom:qui} par le col et [embrasses|embrassez|embrasse] à pleine bouche.",
    "Le baiser {de:qui} est chaud, goulu, et {sujet} n'en [perds|perdez|perd] rien.",
  ] },
  { lot: "declin", symbole: "pc_intime_declin", textes: [
    "{sujet} [fais|faites|fait] non de la tête. {nom:qui} recule aussitôt, sans rancune.",
    "« Non. » {nom:qui} l'entend, et n'insiste pas.",
    "{sujet} [refuses|refusez|refuse] doucement. {nom:qui} sourit quand même, et parle d'autre chose.",
  ] },
  { lot: "arret", symbole: "pc_intime_arret", textes: [
    "{sujet} [t'arrêtes|vous arrêtez|s'arrête] là. {nom:qui} hoche la tête, et rien n'est gâché.",
    "On s'arrête. {nom:qui} remonte la couverture, et la nuit reste douce.",
    "« Pas plus loin. » {nom:qui} dit que c'est très bien comme ça.",
  ] },
  { lot: "matin", symbole: "pc_intime_matin", textes: [
    "Au matin, {nom:qui} dort encore, un bras en travers du lit.",
    "Le jour entre par le volet. {nom:qui} grogne, et ramène la couverture.",
    "{nom:qui} a déjà ouvert les yeux, et regarde le plafond en souriant.",
    "Le matin est là. {nom:qui} aussi.",
  ] },
  { lot: "matin-seul", symbole: "pc_intime_matin_seul", textes: [
    "Au matin, la place {de:qui} est vide, et encore tiède.",
    "{nom:qui} n'a pas fait de bruit en partant. Il reste un creux dans l'oreiller.",
    "Le lit est grand, d'un coup : {nom:qui} n'y est plus.",
  ] },
  { lot: "jalousie", symbole: "pc_intime_jalousie", textes: [
    "{nom:temoin} a tout vu. Son visage se ferme d'un coup.",
    "Un verre se pose trop fort : {nom:temoin} partage la vie {de:qui}, et était là.",
    "{nom:temoin} regarde {nom:qui}, puis la porte, et ne dit rien. C'est pire.",
  ] },

  // --- le réglage éteint : une phrase, rien de plus ----------------------------------------------
  { lot: "bref-oui", symbole: "pc_intime_bref", si: ["issue:reussite"], textes: ["{nom:qui} est d'accord.", "{nom:qui} dit oui.", "La réponse {de:qui} est oui."] },
  { lot: "bref-attend", symbole: "pc_intime_bref", si: ["issue:partielle"], textes: ["{nom:qui} préfère attendre.", "Pas maintenant, répond {nom:qui}.", "{nom:qui} remet cela à plus tard."] },
  { lot: "bref-non", symbole: "pc_intime_bref", si: ["issue:echec"], textes: ["{nom:qui} refuse, et cela en reste là.", "La réponse {de:qui} est non.", "{nom:qui} dit non, sans dureté."] },
  { lot: "bref-offense", symbole: "pc_intime_bref", si: ["issue:fumble"], textes: ["{nom:qui} le prend très mal.", "Cela blesse {nom:qui}.", "{nom:qui} recule, en colère."] },
];
