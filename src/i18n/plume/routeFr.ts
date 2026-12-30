import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDuTempsLong } from "@/src/core/plume/symboles";

/**
 * V4-315 — La route racontée. Aucun chiffre : la distance, l'heure et les jets
 * sont dans les lignes du dessous. « [tu|vous|il] » : les trois personnes.
 * On ajoute à la FIN d'un lot (l'identifiant d'une tournure est son rang).
 */
export const ROUTE: readonly Lot<SymboleDuTempsLong>[] = [
  // --- partir ---
  { lot: "route-depart", symbole: "pc_route_depart", textes: [
    "{sujet} [prends|prenez|prend] la route, vers {nom:lieu}.",
    "Les dernières maisons passent. Devant, il y a {nom:lieu}.",
    "{sujet} [laisses|laissez|laisse] les murs derrière, et le chemin s'ouvre vers {nom:lieu}.",
    "Un sac, un chemin, et {nom:lieu} au bout.",
    "{sujet} [pars|partez|part]. {nom:lieu} n'est pas si loin.",
    "Le bruit des rues s'éteint pas à pas. Cap sur {nom:lieu}.",
  ] },
  { lot: "route-depart-longue", symbole: "pc_route_depart", si: ["longue"], textes: [
    "{sujet} [prends|prenez|prend] la route. {jours} de voyage, dit-on, jusqu'à voir {nom:lieu}.",
    "{jours} de voyage, si tout va bien, et {nom:lieu} au bout.",
    "{sujet} [laisses|laissez|laisse] les murs derrière. Avant {nom:lieu}, il faut compter {jours}.",
    "La route sera longue : {jours} avant {nom:lieu}.",
    "{sujet} [pars|partez|part] pour {jours} de chemin. Au bout, {nom:lieu}.",
    "Les dernières maisons passent. Les prochaines seront celles {de:lieu}, {jours} plus loin.",
  ] },
  { lot: "route-depart-mer", symbole: "pc_route_depart", si: ["mer"], textes: [
    "Les amarres tombent. Cap sur {nom:lieu}.",
    "{sujet} [embarques|embarquez|embarque] pour {nom:lieu}.",
    "Le quai s'éloigne, puis la côte. De l'autre côté de l'eau, {nom:lieu}.",
    "La voile prend le vent et le port rapetisse. Prochaine terre : {nom:lieu}.",
  ] },

  // --- marcher ---
  { lot: "marche", symbole: "pc_route_marche", textes: [
    "{duree} de route.",
    "Un pas après l'autre, {duree} durant.",
    "{sujet} [avances|avancez|avance] {duree} durant.",
    "Le chemin prend {duree} et n'en rend aucune.",
    "{duree} de chemin, sans compter les pierres.",
    "La route se déroule pendant {duree}.",
    "{sujet} [tiens|tenez|tient] l'allure pendant {duree}.",
  ] },
  { lot: "marche-foret", symbole: "pc_route_marche", si: ["terrain:forest"], textes: [
    "{duree} sous les arbres.",
    "La forêt accompagne la route pendant {duree}.",
    "{duree} entre les troncs, le ciel en morceaux au-dessus.",
    "Le chemin s'enfonce dans les bois : {duree} sans en sortir.",
    "{sujet} [suis|suivez|suit] le chemin sous les branches {duree} durant.",
    "Des arbres, encore des arbres : {duree} à les voir défiler.",
    "La forêt ne finit pas. {duree} plus tard, elle est encore là.",
  ] },
  { lot: "marche-plaine", symbole: "pc_route_marche", si: ["terrain:grassland"], textes: [
    "{duree} de plaine, l'horizon toujours à la même place.",
    "L'herbe à gauche, l'herbe à droite, et {duree} de chemin au milieu.",
    "{duree} à plat, le vent pour seule compagnie.",
    "La plaine s'étire pendant {duree}.",
    "{sujet} [traverses|traversez|traverse] {duree} de terrain découvert.",
    "On voit loin, et on avance peu : {duree} de plaine.",
    "Le chemin file droit dans l'herbe pendant {duree}.",
  ] },
  { lot: "marche-collines", symbole: "pc_route_marche", si: ["terrain:hill"], textes: [
    "{duree} à monter pour redescendre.",
    "Les collines se suivent : {duree}, et une autre derrière la dernière.",
    "La route tourne entre les collines pendant {duree}.",
    "Une côte, une descente, une côte : {duree} ainsi.",
    "{sujet} [montes|montez|monte] et [descends|descendez|descend] {duree} durant.",
    "{duree} de collines. Les mollets s'en souviendront.",
    "De crête en creux, {duree} de route.",
  ] },
  { lot: "marche-montagne", symbole: "pc_route_marche", si: ["terrain:mountain"], textes: [
    "{duree} de montagne, le souffle court.",
    "Le chemin s'accroche à la pente pendant {duree}.",
    "La pierre partout, et {duree} pour en gagner un peu.",
    "{sujet} [grimpes|grimpez|grimpe] {duree} durant, le vide d'un côté.",
    "{duree} de lacets, et le bas ne s'éloigne qu'à regret.",
    "La montagne ne laisse passer qu'au pas : {duree} de pente.",
    "Les cailloux roulent sous les bottes pendant {duree}.",
  ] },
  { lot: "marche-marais", symbole: "pc_route_marche", si: ["terrain:swamp"], textes: [
    "{duree} de marais, la boue jusqu'aux chevilles.",
    "Le sol cède sous les bottes pendant {duree}.",
    "{duree} à chercher où poser le pied.",
    "L'eau dort des deux côtés du chemin, {duree} durant.",
    "{sujet} [patauges|pataugez|patauge] {duree} durant.",
    "Des roseaux, de la vase, et {duree} pour en venir à bout.",
    "Le marais garde ses distances et la boue, non : {duree} de peine.",
  ] },
  { lot: "marche-desert", symbole: "pc_route_marche", si: ["terrain:desert"], textes: [
    "{duree} de désert, sans une ombre où s'arrêter.",
    "Le sable efface les pas à mesure, {duree} durant.",
    "{duree} de sable et de pierre.",
    "Rien ne bouge à l'horizon pendant {duree}.",
    "{sujet} [marches|marchez|marche] {duree} dans le sec.",
    "Le désert tient {duree}, et n'a pas l'air d'en finir.",
    "Une dune, puis la même : {duree} de chemin.",
  ] },
  { lot: "marche-cote", symbole: "pc_route_marche", si: ["terrain:coastal"], textes: [
    "{duree} le long de la côte.",
    "La mer reste du même côté pendant {duree}.",
    "{duree} de chemin, le sel dans l'air.",
    "{sujet} [longes|longez|longe] la côte {duree} durant.",
    "Les vagues battent la mesure : {duree} de route.",
    "Le chemin suit le rivage pendant {duree}.",
    "Des criques, des rochers, et {duree} pour les passer.",
  ] },
  { lot: "marche-glace", symbole: "pc_route_marche", si: ["terrain:arctic"], textes: [
    "{duree} dans le blanc.",
    "Le froid marche du même pas pendant {duree}.",
    "{duree} de terres gelées, sans un arbre.",
    "La glace craque sous les bottes, {duree} durant.",
    "{sujet} [avances|avancez|avance] {duree} contre le froid.",
    "Tout est blanc, tout est pareil : {duree} de route.",
    "Il faut {duree} pour passer ce bout de terre gelée.",
  ] },
  { lot: "marche-mer", symbole: "pc_route_marche", si: ["mer"], textes: [
    "{duree} de mer.",
    "Le navire taille sa route pendant {duree}.",
    "{duree} à voir l'eau partout.",
    "Le pont monte et descend, {duree} durant.",
    "{sujet} [apprends|apprenez|apprend] le bruit de la coque par cœur : {duree} en mer.",
    "La mer ne change pas, les heures si : {duree} de traversée.",
    "Du vent, de l'eau, des cordages : {duree} ainsi.",
  ] },

  // --- qui passe là ---
  { lot: "trafic-desert", symbole: "pc_route_trafic", si: ["trafic:desert"], textes: ["L'herbe a repris la chaussée : presque personne ne vient par ici.", "Les ornières sont vieilles, et aucune trace n'est fraîche.", "Personne devant, personne derrière.", "Le chemin a l'air oublié."] },
  { lot: "trafic-peu", symbole: "pc_route_trafic", si: ["trafic:peu_frequente"], textes: ["Peu de monde passe par ici.", "Une charrette de loin en loin, et c'est tout.", "Quelques traces de pas, sans personne au bout.", "On ne se bouscule pas sur ce chemin."] },
  { lot: "trafic-ordinaire", symbole: "pc_route_trafic", si: ["trafic:ordinaire"], textes: ["On croise des gens du pays, on se salue, on passe.", "Un colporteur, une charrette de foin : la route vit.", "Il passe du monde, sans foule.", "Des saluts brefs, d'un bord du chemin à l'autre."] },
  { lot: "trafic-frequente", symbole: "pc_route_trafic", si: ["trafic:frequente"], textes: ["Il faut se ranger souvent : chariots et troupeaux ont la priorité.", "Il y a toujours quelqu'un en vue, devant ou derrière.", "La route est pleine de gens à pied et de bêtes.", "Des chariots, encore des chariots, et leur poussière."] },
  { lot: "trafic-axe", symbole: "pc_route_trafic", si: ["trafic:grand_axe"], textes: ["Les convois se suivent sans laisser de trou.", "On entend sur cette route les accents de tout le pays.", "C'est un grand axe : le silence n'y existe pas.", "Du matin au soir, la route ne désemplit pas."] },
  { lot: "trafic", symbole: "pc_route_trafic", textes: ["Le chemin appartient à qui le prend.", "La route est ce qu'elle est.", "Rien à signaler sur le chemin."] },

  // --- passer, forcer, s'arrêter ---
  { lot: "traverse", symbole: "pc_route_traverse", textes: [
    "{nom:lieu} passe, le temps de quelques rues.",
    "La route traverse {nom:lieu} et repart de l'autre côté.",
    "{sujet} [traverses|traversez|traverse] {nom:lieu} sans [t'y|vous y|s'y] arrêter.",
    "Des toits, des chiens, des regards : c'est {nom:lieu}, et c'est déjà derrière.",
    "On entre dans {nom:lieu} par un bout, on en sort par l'autre.",
    "Un puits, quelques visages aux fenêtres : {nom:lieu} reste derrière.",
  ] },
  { lot: "force-tient", symbole: "pc_route_force", si: ["issue:reussite"], textes: [
    "Il aurait fallu s'arrêter plus tôt, et les jambes tiennent quand même.",
    "{sujet} [forces|forcez|force] l'allure, et le corps suit.",
    "La marche forcée passe, au prix de quelques jurons.",
    "Encore un effort, puis un autre : {sujet} [tiens|tenez|tient].",
  ] },
  { lot: "force-cede", symbole: "pc_route_force", si: ["issue:echec"], textes: [
    "C'était une heure de trop, et le corps le fait savoir.",
    "{sujet} [forces|forcez|force] la marche plus loin que de raison.",
    "La marche forcée laisse les jambes en plomb.",
    "{sujet} [avances|avancez|avance] encore, et chaque pas coûte plus que le précédent.",
  ] },
  { lot: "force", symbole: "pc_route_force", textes: ["La marche continue bien après l'heure.", "Le jour est fini, la marche non.", "Il n'est plus l'heure de marcher, et pourtant."] },
  { lot: "halte", symbole: "pc_route_halte", textes: [
    "Un campement au bord du chemin fera l'affaire.",
    "{sujet} [trouves|trouvez|trouve] un coin à l'écart du chemin et [poses|posez|pose] le sac.",
    "Le sac tombe au bord de la route : ce sera ici.",
    "Pas de toit ce soir : un bout de terrain sec suffira.",
    "{sujet} [t'arrêtes|vous arrêtez|s'arrête] là où le sol est à peu près plat.",
    "On ne marchera pas plus aujourd'hui.",
    "Quelques pierres écartées, et le campement est prêt.",
    "Le bord du chemin servira de lit.",
    "La marche s'arrête, le campement commence.",
    "{sujet} [choisis|choisissez|choisit] un creux à l'abri du vent.",
  ] },
  { lot: "relais", symbole: "pc_route_relais", textes: [
    "Une lumière au bord du chemin : {nom:lieu}.",
    "{sujet} [t'arrêtes|vous arrêtez|s'arrête] : {nom:lieu} a de la place.",
    "Ce soir, il y aura un toit. L'enseigne annonce {nom:lieu}.",
    "{nom:lieu} tombe bien : le jour baisse.",
    "De la fumée, une enseigne, des voix : {nom:lieu}.",
  ] },
  { lot: "reste", symbole: "pc_route_reste", textes: [
    "{nom:lieu} n'est pas pour tout de suite : encore {reste}.",
    "Il reste {reste} avant {nom:lieu}.",
    "Encore {reste}, et ce sera {nom:lieu}.",
    "D'ici {nom:lieu}, il faut compter {reste}.",
    "{reste} encore, à cette allure, avant de voir {nom:lieu}.",
    "{nom:lieu} attendra : il reste {reste}.",
    "Devant, {reste} de chemin, puis {nom:lieu}.",
  ] },
  { lot: "demi-tour", symbole: "pc_route_demi_tour", textes: ["{sujet} [fais|faites|fait] demi-tour, vers {nom:lieu}.", "Retour sur [tes|vos|ses] pas : {nom:lieu}, de nouveau.", "Le chemin se reprend à l'envers, jusqu'à revoir {nom:lieu}."] },
  { lot: "cap", symbole: "pc_route_cap", textes: ["{sujet} [changes|changez|change] d'avis : ce sera {nom:lieu}.", "Nouveau cap : {nom:lieu}.", "La route tourne court. Désormais, {nom:lieu}."] },

  // --- tout un voyage ---
  { lot: "bilan", symbole: "pc_route_bilan", textes: [
    "{jours} de voyage, et {nom:lieu} enfin.",
    "Il aura fallu {jours} pour voir {nom:lieu}.",
    "{jours} ont passé sur la route. Voilà {nom:lieu}.",
    "{jours} plus tard, les premiers toits : {nom:lieu}.",
    "{sujet} [as|avez|a] mis {jours}. Devant, {nom:lieu}.",
    "Le voyage prend fin après {jours} : {nom:lieu}.",
  ] },
  { lot: "bilan-mer", symbole: "pc_route_bilan", si: ["mer"], textes: ["{jours} de voyage, et la terre enfin : {nom:lieu}.", "Après {jours}, le quai ne bouge plus : {nom:lieu}.", "Il aura fallu {jours} et bien de l'eau pour voir {nom:lieu}."] },
  { lot: "temps-beau", symbole: "pc_route_temps", si: ["temps_du_voyage:beau"], textes: ["Le ciel a été clément presque tout du long.", "Le beau temps a tenu.", "Il a fait beau, ou presque, d'un bout à l'autre.", "La pluie a eu la bonté d'attendre."] },
  { lot: "temps-gris", symbole: "pc_route_temps", si: ["temps_du_voyage:gris"], textes: ["Le ciel est resté gris, sans se décider.", "Des nuages, du début à la fin.", "Le temps n'a été ni bon ni mauvais, il a été gris."] },
  { lot: "temps-pluie", symbole: "pc_route_temps", si: ["temps_du_voyage:pluie"], textes: ["Il a plu plus souvent qu'à son tour.", "La pluie a fait le voyage aussi.", "Rien n'a vraiment séché depuis le départ.", "Du voyage, les bottes gardent surtout la pluie."] },
  { lot: "temps-neige", symbole: "pc_route_temps", si: ["temps_du_voyage:neige"], textes: ["La neige a ralenti chaque pas.", "Il a neigé, puis encore neigé.", "La neige a effacé le chemin plus d'une fois."] },
  { lot: "temps", symbole: "pc_route_temps", textes: ["Le temps a changé plus d'une fois en chemin.", "Le ciel a fait à sa tête.", "Il a fait tous les temps, ou presque."] },
  { lot: "marquant", symbole: "pc_route_marquant", textes: [
    "Du chemin, il restera surtout ceci, {quand} : {marquant}.",
    "Un souvenir se détache, {quand} : {marquant}.",
    "Les journées se confondent, sauf une. C'était {quand} : {marquant}.",
    "{quand} a compté plus que les autres : {marquant}.",
    "Il y a eu {marquant}, {quand}. Le reste tient en peu de mots.",
  ] },
];

/** Ce qu'on retient d'un imprévu, une fois arrivé (`TypeImprevu.key`). Absent : il ne se retient pas. */
export const MARQUES_DU_VOYAGE: Readonly<Record<string, string>> = {
  marchands: "des marchands et leur charrette, à contresens",
  pelerins: "un groupe de pèlerins en chemin",
  patrouille: "une patrouille et ses questions",
  refugies: "des gens en fuite, chargés de ce qu'ils avaient pu sauver",
  brigands: "des brigands en travers du chemin",
  bete: "une bête surgie près du chemin",
  ruine: "des ruines à l'écart du chemin",
  campement_abandonne: "un campement vide aux cendres tièdes",
  corps: "un corps dans le fossé",
  eboulement: "un éboulement à contourner",
  gue_en_crue: "un gué en crue",
  pont_emporte: "un pont emporté",
  intemperie: "une averse à ne pas mettre un chien dehors",
  egarement: "un sentier perdu, puis retrouvé",
  menace: "ce qui rôdait sur le chemin",
  troupeau: "un troupeau plein la route",
  saisonniers: "des gens partis louer leurs bras",
  mercenaires: "des mercenaires sans contrat",
  voile_en_vue: "une voile à l'horizon",
  pirates: "un navire pirate, grappins parés",
  epave: "les débris d'une épave",
  tempete: "une tempête en pleine mer",
  calme_plat: "un calme plat et des voiles pendantes",
};
export const TEMPS_DU_VOYAGE_FR = { beau: "beau temps", gris: "ciel gris", pluie: "pluie", neige: "neige" } as const;
/** « le sixième jour ». Au-delà, un jour ne se compte plus sur les doigts. */
export const RANGS = ["", "premier", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième", "onzième", "douzième", "treizième", "quatorzième", "quinzième"];
