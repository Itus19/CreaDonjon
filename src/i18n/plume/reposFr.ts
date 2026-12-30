import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDuTempsLong } from "@/src/core/plume/symboles";

/**
 * V4-315 — Dormir, souffler, cueillir et chasser. Aucun chiffre : ce que le
 * repos rend et ce que le sac gagne sont dans les lignes du dessous. Un pays
 * vide et un jet raté se disent avec les mêmes mots : la règle les confond.
 * On ajoute à la FIN d'un lot (l'identifiant d'une tournure est son rang).
 */
export const REPOS: readonly Lot<SymboleDuTempsLong>[] = [
  // --- la nuit entière ---
  { lot: "nuit", symbole: "pc_nuit", textes: [
    "{sujet} [dors|dormez|dort] d'un trait.",
    "Le sommeil vient vite et ne lâche rien.",
    "{sujet} [rouvres|rouvrez|rouvre] les yeux, le corps enfin léger.",
    "Un vrai sommeil, sans rêve à raconter.",
    "La fatigue s'en va avec les heures.",
    "{sujet} [t'endors|vous endormez|s'endort] à peine la tête posée.",
    "Rien ne trouble le sommeil. Au réveil, les courbatures ont disparu.",
    "{sujet} [t'étires|vous étirez|s'étire]. Le repos a fait son œuvre.",
  ] },
  { lot: "nuit-matin", symbole: "pc_nuit", si: ["moment:matin"], textes: [
    "La nuit passe d'un trait. Le matin est déjà là.",
    "Quand {sujet} [ouvres|ouvrez|ouvre] les yeux, il fait jour.",
    "{sujet} [dors|dormez|dort] jusqu'au matin.",
    "La lumière du matin met fin au sommeil, sans hâte.",
    "Une nuit pleine, puis le jour.",
    "La nuit a tout remis en place. Dehors, le jour est levé.",
  ] },
  { lot: "nuit-aube", symbole: "pc_nuit", si: ["moment:aube"], textes: [
    "La nuit passe d'un trait. L'aube blanchit à peine.",
    "{sujet} [ouvres|ouvrez|ouvre] les yeux avec les premières lueurs.",
    "{sujet} [dors|dormez|dort] jusqu'à l'aube.",
    "Une nuit pleine. Le ciel pâlit quand le sommeil s'en va.",
    "Les premiers oiseaux donnent le signal du réveil.",
  ] },
  { lot: "nuit-soir", symbole: "pc_nuit", si: ["moment:soir"], textes: [
    "{sujet} [dors|dormez|dort] tout le jour. Au réveil, le soir tombe.",
    "Le jour a passé derrière des paupières closes. C'est déjà le soir.",
  ] },
  { lot: "nuit-nuit", symbole: "pc_nuit", si: ["moment:nuit"], textes: [
    "{sujet} [ouvres|ouvrez|ouvre] les yeux. Il fait nuit noire, mais le corps a son compte.",
    "Le sommeil s'en va avant le jour. La nuit est encore là.",
  ] },
  { lot: "nuit-dehors", symbole: "pc_nuit", si: ["dehors"], textes: [
    "{sujet} [dors|dormez|dort] à même la terre, et [dors|dormez|dort] bien quand même.",
    "Le campement passe la nuit sans une alerte.",
    "Un sac pour oreiller, le ciel pour plafond, et la nuit file.",
    "La terre est dure, le sommeil l'est autant.",
    "Au réveil, le feu n'est plus qu'un cercle de cendres.",
    "{sujet} [secoues|secouez|secoue] la rosée de la couverture. La nuit a été calme.",
    "La nuit passe sur le campement sans s'arrêter.",
  ] },

  // --- un repos qui n'en est pas un ---
  { lot: "nuit-courte", symbole: "pc_nuit_courte", textes: [
    "{sujet} [te réveilles|vous réveillez|se réveille] trop tôt, la fatigue encore sur les épaules.",
    "Le sommeil a été trop court pour servir à grand-chose.",
    "À peine le temps de fermer les yeux.",
    "{sujet} [te relèves|vous relevez|se relève], les paupières lourdes. Il en fallait davantage.",
    "Un somme, pas une nuit.",
    "Le corps réclamait plus que cela.",
  ] },
  { lot: "nuit-de-trop", symbole: "pc_nuit_de_trop", textes: [
    "{sujet} [dors|dormez|dort] sans en avoir besoin. Le corps n'y gagne rien.",
    "Le sommeil vient mal : le dernier est trop proche.",
    "{sujet} [te tournes|vous tournez|se tourne] et [te retournes|vous retournez|se retourne] sans trouver le sommeil.",
    "Des heures les yeux clos, et pas plus de forces au bout.",
  ] },

  // --- la nuit coupée ---
  { lot: "reveil", symbole: "pc_reveil", textes: [
    "{sujet} [te redresses|vous redressez|se redresse], le cœur battant.",
    "Le sommeil s'arrête net.",
    "{sujet} [ouvres|ouvrez|ouvre] les yeux d'un coup.",
    "Fini de dormir.",
    "{sujet} [es|êtes|est] debout avant d'avoir compris.",
    "La nuit s'arrête là.",
    "Le réveil est brutal.",
  ] },
  { lot: "reveil-dehors", symbole: "pc_reveil", si: ["dehors"], textes: [
    "{sujet} [cherches|cherchez|cherche] le bord du campement des yeux.",
    "{sujet} [rejettes|rejetez|rejette] la couverture d'un geste.",
    "Autour du campement, le noir ne dit rien.",
  ] },
  { lot: "nuit-hantee", symbole: "pc_nuit_hantee", textes: [
    "Un cauchemar tient jusqu'au bout de la nuit et ne rend rien.",
    "{sujet} [te réveilles|vous réveillez|se réveille] avec un cri coincé dans la gorge. Le repos n'est pas venu.",
    "Le rêve s'accroche. Au réveil, il a laissé des marques.",
    "La nuit a pris au lieu de donner.",
    "Quelque chose riait dans ce rêve. {sujet} [te lèves|vous levez|se lève] plus mal qu'au coucher.",
  ] },

  // --- souffler ---
  { lot: "pause", symbole: "pc_pause", textes: [
    "{sujet} [prends|prenez|prend] une heure pour souffler.",
    "Une heure sans rien faire, ou presque.",
    "{sujet} [t'assieds|vous asseyez|s'assied], [bois|buvez|boit] un peu et [laisses|laissez|laisse] passer l'heure.",
    "Une heure de calme, et les forces reviennent un peu.",
    "{sujet} [resserres|resserrez|resserre] une lanière, [vérifies|vérifiez|vérifie] le sac, [souffles|soufflez|souffle].",
    "Le temps d'une halte. Le souffle revient, puis l'envie de repartir.",
    "{sujet} [t'adosses|vous adossez|s'adosse] et [fermes|fermez|ferme] les yeux sans dormir.",
    "Une heure de pause, volée au reste.",
  ] },
  { lot: "pause-dehors", symbole: "pc_pause", si: ["dehors"], textes: [
    "{sujet} [poses|posez|pose] le sac au bord du chemin et [souffles|soufflez|souffle] une heure.",
    "Une pierre plate, une gorgée d'eau, une heure de repos.",
    "Le chemin peut attendre une heure.",
  ] },

  // --- cueillir, pêcher, poser des collets ---
  { lot: "cueillette", symbole: "pc_cueillette", si: ["issue:reussite"], textes: [
    "L'heure a payé : {trouvaille}.",
    "{sujet} [reviens|revenez|revient] avec de quoi remplir le sac : {trouvaille}.",
    "Il fallait regarder au bon endroit. {trouvaille} : la prise vaut le détour.",
    "{sujet} [cherches|cherchez|cherche], [te baisses|vous baissez|se baisse], [trouves|trouvez|trouve] : {trouvaille}.",
    "Le pays donne à qui sait demander. Dans le sac : {trouvaille}.",
    "Une heure de patience, et voilà : {trouvaille}.",
  ] },
  { lot: "cueillette-champignons", symbole: "pc_cueillette", si: ["issue:reussite", "visee:mushrooms"], textes: [
    "Sous les feuilles mortes, au pied d'un tronc : {trouvaille}.",
    "{sujet} [écartes|écartez|écarte] la mousse du bout des doigts. {trouvaille}.",
  ] },
  { lot: "cueillette-fruits", symbole: "pc_cueillette", si: ["issue:reussite", "visee:fruits"], textes: [
    "Les branches basses sont encore chargées : {trouvaille}.",
    "Quelques épines plus tard, {trouvaille}.",
  ] },
  { lot: "cueillette-racines", symbole: "pc_cueillette", si: ["issue:reussite", "visee:roots"], textes: [
    "{sujet} [creuses|creusez|creuse] avec un bâton, puis avec les mains : {trouvaille}.",
    "La terre cède. {trouvaille}, avec un peu de boue autour.",
  ] },
  { lot: "cueillette-herbes", symbole: "pc_cueillette", si: ["issue:reussite", "visee:herbs"], textes: [
    "{sujet} [froisses|froissez|froisse] une feuille, la [sens|sentez|sent], et [cueilles|cueillez|cueille] : {trouvaille}.",
    "L'odeur guide mieux que les yeux. {trouvaille}.",
  ] },
  { lot: "cueillette-bois", symbole: "pc_cueillette", si: ["issue:reussite", "visee:wood"], textes: [
    "{sujet} [ramasses|ramassez|ramasse] ce qui craque sous le pied. De quoi tenir un feu.",
    "Du bois sec, une brassée après l'autre.",
    "Le feu de ce soir est déjà dans les bras.",
    "{sujet} [casses|cassez|casse] les branches sur le genou et [noues|nouez|noue] le fagot.",
  ] },
  { lot: "cueillette-poisson", symbole: "pc_cueillette", si: ["issue:reussite", "visee:fish"], textes: [
    "La ligne se tend d'un coup sec. {trouvaille}.",
    "Longtemps rien, puis l'eau s'agite : {trouvaille}.",
    "{sujet} [restes|restez|reste] immobile assez longtemps pour que l'eau oublie. {trouvaille}.",
  ] },
  { lot: "cueillette-collets", symbole: "pc_cueillette", si: ["issue:reussite", "visee:small_game"], textes: [
    "Un des collets a serré. {trouvaille}.",
    "{sujet} [poses|posez|pose] les collets sur les passages et [attends|attendez|attend]. {trouvaille}.",
  ] },
  { lot: "cueillette-eau", symbole: "pc_cueillette", si: ["issue:reussite", "visee:eau"], textes: [
    "{sujet} [suis|suivez|suit] le creux du terrain jusqu'à l'eau.",
    "Un filet d'eau claire entre les pierres. Les outres se remplissent.",
    "D'abord le bruit, puis l'eau.",
    "{sujet} [bois|buvez|boit] dans le creux des mains, puis [remplis|remplissez|remplit] l'outre.",
  ] },
  { lot: "cueillette-etrange", symbole: "pc_cueillette_etrange", textes: [
    "Dans la prise, quelque chose ne porte pas de nom connu.",
    "{sujet} [tournes|tournez|tourne] entre les doigts une trouvaille sans savoir ce que c'est.",
    "Tout ne se reconnaît pas du premier coup d'œil. Mieux vaut ne pas y goûter tout de suite.",
    "Le sac contient aussi un inconnu.",
  ] },
  { lot: "cueillette-rien", symbole: "pc_cueillette", si: ["issue:echec"], textes: [
    "Une heure à chercher, et les mains vides.",
    "{sujet} [reviens|revenez|revient] sur [tes|vos|ses] pas sans rien au bout des doigts.",
    "Rien. Le pays garde ce qu'il a.",
    "{sujet} [cherches|cherchez|cherche] longtemps. Le sac reste plat.",
    "L'heure passe. Elle ne laisse rien.",
    "{sujet} [fouilles|fouillez|fouille] le même coin deux fois, pour rien.",
    "Pas la moindre prise. Il faudra manger autre chose.",
  ] },
  { lot: "cueillette-rien-bois", symbole: "pc_cueillette", si: ["issue:echec", "visee:wood"], textes: [
    "Pas de bois qui veuille brûler.",
    "Du bois vert, du bois mouillé, et rien à en faire.",
  ] },
  { lot: "cueillette-rien-poisson", symbole: "pc_cueillette", si: ["issue:echec", "visee:fish"], textes: [
    "La ligne n'a pas bougé.",
    "L'eau reste lisse. Rien ne mord.",
  ] },
  { lot: "cueillette-rien-eau", symbole: "pc_cueillette", si: ["issue:echec", "visee:eau"], textes: [
    "Des creux secs, l'un après l'autre. Pas d'eau.",
    "{sujet} [prêtes|prêtez|prête] l'oreille. Aucun ruisseau ne répond.",
  ] },

  // --- traquer ---
  { lot: "traque", symbole: "pc_traque", si: ["issue:reussite"], textes: [
    "{sujet} [suis|suivez|suit] la piste {de:bete} des heures durant, jusqu'à voir bouger quelque chose.",
    "Une empreinte, une touffe de poils, une autre empreinte. Au bout, la bête.",
    "{sujet} [perds|perdez|perd] la piste, la [retrouves|retrouvez|retrouve], ne la [lâches|lâchez|lâche] plus.",
    "La piste {de:bete} serpente, revient, repart. Elle finit par finir.",
    "Des heures le nez au sol. Puis un souffle, tout près.",
    "{sujet} [lis|lisez|lit] le sol comme une page : la piste {de:bete} est fraîche.",
  ] },
  { lot: "traque-rien", symbole: "pc_traque", si: ["issue:echec"], textes: [
    "Des heures à lire le sol. Il n'avait rien à dire.",
    "{sujet} [cherches|cherchez|cherche] une piste jusqu'à ne plus voir que des pierres. Rien.",
    "Pas une empreinte qui mène quelque part.",
    "La demi-journée y passe. Aucune bête ne s'est montrée.",
    "{sujet} [marches|marchez|marche] en silence des heures durant, pour personne.",
    "Quelques branches cassées, une vieille trace, et plus rien.",
  ] },
  { lot: "approche", symbole: "pc_approche", si: ["issue:reussite"], textes: [
    "Le vent est du bon côté. Elle n'a rien entendu.",
    "{sujet} [avances|avancez|avance] d'arbre en pierre, sans un bruit.",
    "Encore quelques pas. La bête n'a pas levé la tête.",
    "{sujet} [retiens|retenez|retient] [ton|votre|son] souffle. À cette distance, la surprise est acquise.",
  ] },
  { lot: "approche-face", symbole: "pc_approche_face", textes: [
    "Une branche craque. La bête se retourne et ne fuit pas.",
    "Elle a senti quelque chose. Elle fait face.",
    "Deux yeux se fixent sur la broussaille, et la bête ne recule pas.",
    "Trop de bruit. La bête baisse la tête et gronde.",
  ] },
  { lot: "approche-fuite", symbole: "pc_approche_fuite", textes: [
    "Un caillou roule. La bête détale, et la piste avec elle.",
    "La tête se lève, un bond, et plus rien que des branches qui bougent.",
    "{sujet} [arrives|arrivez|arrive] un pas trop tôt. Elle est déjà loin.",
    "Le vent tourne. La bête aussi.",
  ] },

  // --- dépecer ---
  { lot: "depecage", symbole: "pc_depecage", si: ["issue:reussite"], textes: [
    "{sujet} [retrousses|retroussez|retrousse] les manches. L'ouvrage est long et rouge.",
    "Une heure, une lame, et la carcasse {de:bete} a donné ce qu'elle pouvait.",
    "{sujet} [travailles|travaillez|travaille] vite, avant les mouches.",
    "La peau vient d'abord, le reste suit.",
    "Les mains poisseuses, le sac plus lourd.",
    "{sujet} [prends|prenez|prend] ce qui se mange et [laisses|laissez|laisse] le reste aux corbeaux.",
  ] },
  { lot: "depecage-rien", symbole: "pc_depecage", si: ["issue:echec"], textes: [
    "Le sac est déjà plein. La carcasse reste où elle est.",
    "{sujet} [soulèves|soulevez|soulève] le sac, puis [regardes|regardez|regarde] la carcasse. Impossible.",
  ] },
];
