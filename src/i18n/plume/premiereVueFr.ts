import type { Lot } from "@/src/core/plume/grammaire";
import type { ValeurDe } from "@/src/core/worldgen/traits";

/**
 * V4-320 — Les tournures de la première vue : ce que le moteur dit d'une
 * personne, d'une créature ou d'un lieu la première fois qu'on les voit, et ce
 * qui a changé quand on les revoit. Des données, jamais du code.
 *
 * Les règles d'écriture :
 * - sans « tu » ni « vous », sans « il » ni « elle » : `{nom}` n'a ni genre ni
 *   nombre connus, et ne reçoit ni accord ni préposition qui s'élide ou se
 *   contracte (« de », « à », « le », « que »…) ; de même devant toute case ;
 * - `{trait}` et `{autre}` sont des groupes nominaux avec leur article (« des
 *   yeux verts », « le nez cassé, mal remis ») : jamais sujets d'un verbe ;
 * - `{allure}` est un groupe verbal (« se tient très droit ») ; `{porte}` une
 *   liste sans article (« cotte de mailles et épée courte »), après deux-points ;
 * - une tournure ne dit que ce que la fiche sait : ni vêtement, ni geste, ni
 *   bruit, ni odeur, ni lumière, ni jugement.
 */
export const PREMIERE_VUE: readonly Lot[] = [
  {
    lot: "vue-gris",
    symbole: "vue.gris",
    si: [],
    textes: [
      "Dans le noir, le regard perce, mais tout est gris.",
      "Aucune couleur ici : le noir ne rend que des gris.",
      "L'obscurité se laisse lire, en gris et sans une couleur.",
      "Sans lumière, les formes viennent quand même, grises sur gris.",
      "Le noir s'ouvre en nuances de gris.",
      "Tout se devine en gris, du plus pâle au plus sombre.",
      "Le noir n'arrête pas le regard ; il lui prend seulement les couleurs.",
      "Des gris, rien que des gris : c'est ainsi que le noir se montre.",
      "Le regard traverse le noir, et n'y trouve que du gris.",
      "Pas une couleur : dans le noir, tout vient en gris.",
      "On voit, malgré le noir, un monde tout en gris.",
      "Le noir laisse voir, mais en gris seulement.",
    ],
  },
  // ── Une personne : un trait, puis deux.
  {
    lot: "vue-personne-un",
    symbole: "vue.personne",
    si: [],
    textes: [
      "{nom} a {trait}.",
      "Voici {nom} : {trait}.",
      "Au premier regard, {nom} montre {trait}.",
      "{nom}, à première vue : {trait}.",
      "Le regard s'arrête sur {nom}, et retient {trait}.",
      "C'est {nom} ; on lui voit {trait}.",
      "Ce qui reste d'abord, devant {nom} : {trait}.",
      "Pour reconnaître {nom}, un détail suffit : {trait}.",
      "L'œil se pose sur {nom} et note {trait}.",
      "On retiendra {trait} pour reconnaître {nom}.",
      "{nom} est là, et l'on remarque {trait}.",
      "{nom} a ceci de reconnaissable : {trait}.",
      "Regarder {nom}, c'est voir {trait}.",
      "Devant {nom}, on voit surtout {trait}.",
    ],
  },
  {
    lot: "vue-personne-deux",
    symbole: "vue.personne",
    si: ["deux_traits"],
    textes: [
      "{nom} a {trait} et {autre}.",
      "{nom} : {trait}, {autre}.",
      "Au premier regard, {nom} a {trait} ; ensuite seulement, on remarque {autre}.",
      "On remarque {trait}, puis {autre} : voici {nom}.",
      "Voici {nom} : {trait}, et aussi {autre}.",
      "Le regard retient {trait}, puis {autre} ; c'est {nom}.",
      "{nom} a {trait}, et l'on note aussi {autre}.",
      "Devant {nom}, l'œil accroche {trait}, puis {autre}.",
      "Ce qui reste d'abord, devant {nom} : {trait} ; ensuite, {autre}.",
      "Deux choses à retenir pour reconnaître {nom} : {trait}, puis {autre}.",
      "On lui voit {trait}, on lui voit {autre} : {nom} se reconnaît sans peine.",
      "{nom} montre {trait} ; un second regard trouve {autre}.",
      "Un coup d'œil sur {nom} donne {trait} ; un autre, {autre}.",
      "Regarder {nom}, c'est noter {trait}, puis {autre}.",
      "{trait}, {autre} : c'est ainsi qu'on reconnaît {nom}.",
      "{nom} a {trait} ; pour le reste, on note {autre}.",
      "Pour reconnaître {nom}, on a {trait}, et encore {autre}.",
      "L'œil se pose sur {nom}, note {trait}, revient et trouve {autre}.",
      "{nom} est là : d'abord {trait}, ensuite {autre}.",
      "D'abord {trait}, ensuite {autre} : ainsi se présente {nom}.",
      "{nom} a {trait}, cela se voit tout de suite ; {autre}, cela se voit après.",
      "Qui cherche {nom} cherchera {trait} et {autre}.",
      "Au premier regard, {trait} ; au second, {autre} ; c'est {nom}.",
      "{nom}, à première vue : {trait}, puis {autre}.",
      "{nom} a ceci de reconnaissable : {trait}, sans oublier {autre}.",
      "Le premier détail, devant {nom} : {trait} ; le second : {autre}.",
      "Il y a {trait}, il y a {autre}, et cela fait {nom}.",
      "Voir {nom}, c'est voir {trait} ; regarder mieux, c'est trouver {autre}.",
      "On note {trait}, on note {autre} : {nom} sera facile à reconnaître.",
      "{nom} a {trait} ; l'œil s'attarde, et trouve {autre}.",
    ],
  },
  // `{allure}` : « se tient très droit », « ne tient pas en place ».
  {
    lot: "vue-allure",
    symbole: "vue.allure",
    textes: [
      "C'est quelqu'un qui {allure}.",
      "{nom} {allure}.",
      "On remarque vite ceci : {nom} {allure}.",
      "{nom}, on le voit vite, {allure}.",
      "Au premier regard, {nom} {allure}.",
      "Voici {nom}, qui {allure}.",
      "À y regarder un instant, {nom} {allure}.",
      "Le regard s'attarde sur {nom}, qui {allure}.",
      "D'emblée, {nom} {allure}.",
      "Cela se voit sans chercher : {nom} {allure}.",
      "{nom}, cela se remarque, {allure}.",
      "Un regard suffit : {nom} {allure}.",
    ],
  },
  // `{porte}` : « cotte de mailles et épée courte », « tablier ».
  {
    lot: "vue-porte",
    symbole: "vue.porte",
    textes: [
      "À la vue de tous : {porte}.",
      "{nom} porte, bien en vue : {porte}.",
      "Sur {nom}, à découvert : {porte}.",
      "Ce qui se voit sur {nom} : {porte}.",
      "En évidence : {porte}.",
      "{nom} garde à découvert : {porte}.",
      "On voit sans chercher ce qui est porté : {porte}.",
      "Inventaire de ce qui se voit sur {nom} : {porte}.",
      "{nom} ne cache pas ceci : {porte}.",
      "Le regard fait le compte : {porte}.",
      "Bien visible sur {nom} : {porte}.",
      "Rien de caché ici : {porte}.",
    ],
  },

  // ── Une créature : sa sorte, et rien que ce qui est vrai de toute la sorte.
  { lot: "vue-creature-beast", symbole: "vue.creature", si: ["genre:beast"], textes: ["{nom} est une bête, rien de plus et rien de moins.", "Une bête, {nom} : cela se voit tout de suite.", "{nom} appartient au monde des bêtes, sans rien qui trompe.", "On a devant soi un animal : {nom}.", "Rien que de naturel ici : {nom} est une bête.", "On a devant soi une bête : {nom}.", "{nom} appartient au monde des bêtes.", "Un animal, tout simplement : {nom}.", "Voici une bête, et l'on n'a pas à chercher plus loin : {nom}.", "{nom} relève du règne des bêtes.", "Devant {nom}, on reconnaît une bête.", "Voici {nom}, une bête parmi les bêtes."] },
  { lot: "vue-creature-undead", symbole: "vue.creature", si: ["genre:undead"], textes: ["La mort se lit sur {nom}.", "{nom} a déjà cessé de vivre, et cela se voit.", "La mort a déjà eu lieu, pour {nom}, et rien ne le cache.", "On ne s'y trompe pas : {nom} est du côté des morts.", "{nom} ne vit plus, et se tient là pourtant.", "Un mort qui ne repose pas : {nom}.", "On a devant soi un mort-vivant : {nom}.", "{nom} appartient aux morts, non aux vivants.", "Devant {nom}, on reconnaît la mort en marche.", "La vie a quitté {nom}, sans tout emporter.", "Voici {nom} : la mort, et pourtant une présence.", "{nom} est de ceux que la mort n'a pas arrêtés."] },
  { lot: "vue-creature-dragon", symbole: "vue.creature", si: ["genre:dragon"], textes: ["{nom} tient du dragon, sans aucun doute possible.", "Un être de la lignée des dragons : {nom}.", "On reconnaît le sang des dragons : {nom}.", "{nom} appartient aux dragons, cela se voit avant tout le reste.", "{nom} est de la race des dragons.", "Du dragon, à n'en pas douter : {nom}.", "On a devant soi un être draconique : {nom}.", "{nom} porte la marque des dragons.", "Devant {nom}, on reconnaît le sang des dragons.", "Voici {nom}, de la famille des dragons.", "La lignée des dragons a donné ceci : {nom}.", "{nom} appartient aux dragons et à leur parenté."] },
  { lot: "vue-creature-giant", symbole: "vue.creature", si: ["genre:giant"], textes: ["Une forme de personne, mais à une autre échelle : {nom}.", "{nom} est du peuple des géants, cela se voit dès le premier regard.", "{nom} a la silhouette des gens, agrandie.", "On reconnaît un être de la famille des géants : {nom}.", "{nom} est un géant, bâti comme une personne en plus grand.", "Du peuple des géants : {nom}.", "On a devant soi un géant : {nom}.", "{nom} a forme humaine, et la mesure des géants.", "Devant {nom}, on reconnaît le peuple des géants.", "Voici {nom}, de la race des géants.", "Tout y est comme chez une personne, en bien plus grand : {nom}.", "{nom} appartient aux géants."] },
  { lot: "vue-creature-fiend", symbole: "vue.creature", si: ["genre:fiend"], textes: ["{nom} est un fiélon, une créature des plans inférieurs.", "Rien de ce monde ici : {nom} vient des plans inférieurs.", "On reconnaît une créature des plans inférieurs : {nom}.", "{nom} porte la marque des plans inférieurs, visible au premier regard.", "{nom} appartient aux plans inférieurs.", "Un fiélon : {nom}.", "On a devant soi un être des plans inférieurs : {nom}.", "Devant {nom}, on reconnaît un fiélon.", "Voici {nom}, qui n'est pas de ce monde, mais d'en bas.", "Les plans inférieurs ont produit ceci : {nom}.", "{nom} est de l'engeance des plans inférieurs.", "Ce monde n'a pas fait {nom} : les plans inférieurs, si."] },
  { lot: "vue-creature-fey", symbole: "vue.creature", si: ["genre:fey"], textes: ["{nom} est une créature féerique, cela se voit tout de suite.", "Quelque chose de la Féerie est arrivé jusqu'ici : {nom}.", "On reconnaît un être féerique : {nom}.", "{nom} n'est pas tout à fait de ce monde, mais du monde voisin, celui des fées.", "{nom} appartient à la Féerie.", "Un être de la Féerie : {nom}.", "On a devant soi une créature féerique : {nom}.", "Devant {nom}, on reconnaît la Féerie.", "Voici {nom}, qui vient du monde des fées.", "La Féerie a laissé passer ceci : {nom}.", "{nom} porte la marque de la Féerie.", "Ce monde n'a pas fait {nom} : celui des fées, si."] },
  { lot: "vue-creature-celestial", symbole: "vue.creature", si: ["genre:celestial"], textes: ["{nom} est une créature céleste.", "Un être des plans supérieurs : {nom}.", "On reconnaît ce qui vient des cieux : {nom}.", "{nom} n'est pas de ce monde, mais de plus haut, et cela se voit.", "{nom} appartient aux plans supérieurs.", "Un être céleste : {nom}.", "On a devant soi une créature des plans supérieurs : {nom}.", "Devant {nom}, on reconnaît ce qui vient d'en haut.", "Voici {nom}, qui n'est pas de ce monde, mais d'en haut.", "{nom} porte la marque des plans supérieurs.", "Les plans supérieurs ont produit ceci : {nom}.", "Ce monde n'a pas fait {nom} : les plans supérieurs, si."] },
  { lot: "vue-creature-construct", symbole: "vue.creature", si: ["genre:construct"], textes: ["{nom} est une chose assemblée, pas née.", "Quelqu'un a fabriqué cela : {nom}.", "On voit un ouvrage, pas un être né : {nom}.", "{nom} sort d'un atelier, pas d'un ventre.", "Un ouvrage qui bouge : {nom}.", "On a devant soi une chose construite : {nom}.", "{nom} n'a pas de naissance, mais une fabrication.", "Devant {nom}, on reconnaît le travail d'un artisan ou d'un mage.", "Voici {nom}, une créature artificielle.", "{nom} est une construction, non un être né.", "Rien de vivant au sens ordinaire : {nom} est un assemblage.", "{nom} doit son existence à qui l'a bâti."] },
  { lot: "vue-creature-elemental", symbole: "vue.creature", si: ["genre:elemental"], textes: ["{nom} est un élémentaire : la matière brute, qui a pris corps.", "Un élément a pris forme : {nom}.", "On reconnaît un être des plans élémentaires : {nom}.", "{nom} tient moins de la créature que de l'élément lui-même.", "{nom} est un élément qui se meut.", "De la matière brute, animée : {nom}.", "On a devant soi un élémentaire : {nom}.", "Devant {nom}, on reconnaît un élément à l'état pur.", "Voici {nom}, un élément qui a pris vie.", "{nom} appartient aux éléments, pas aux êtres de chair.", "Ni chair ni os : {nom} est un élément pur.", "Un élémentaire, venu des plans des éléments : {nom}."] },
  { lot: "vue-creature-monstrosity", symbole: "vue.creature", si: ["genre:monstrosity"], textes: ["{nom} ne ressemble à aucune bête ordinaire.", "Un monstre, au sens propre : {nom}.", "On ne range {nom} parmi aucune bête ordinaire.", "{nom} est de ces créatures que la nature seule n'explique pas.", "{nom} est un monstre, hors de l'ordre des bêtes.", "Une créature monstrueuse : {nom}.", "On a devant soi un monstre : {nom}.", "Devant {nom}, on ne reconnaît aucune bête connue.", "Voici {nom}, que la nature seule n'explique pas.", "{nom} tient de la bête, sans en être une.", "La nature ordinaire n'a pas produit cela : {nom}.", "{nom} appartient aux monstres, non aux bêtes."] },
  { lot: "vue-creature-ooze", symbole: "vue.creature", si: ["genre:ooze"], textes: ["{nom} n'a pas de forme arrêtée.", "Une masse sans contour fixe : {nom}.", "On cherche une tête, un dos, un ventre : {nom} n'en a pas.", "{nom} est une vase, une matière molle qui vit.", "{nom} est une masse molle et vivante.", "Une vase : {nom}.", "On a devant soi une matière informe qui vit : {nom}.", "Devant {nom}, on ne distingue ni membres ni visage.", "Voici {nom}, sans os ni contour.", "{nom} n'a ni haut ni bas bien marqués.", "De la matière molle, animée : {nom}.", "{nom} appartient aux vases, ces masses vivantes sans forme."] },
  { lot: "vue-creature-plant", symbole: "vue.creature", si: ["genre:plant"], textes: ["{nom} est une plante, et pourtant une créature.", "Du végétal, mais qui vit à la façon des bêtes : {nom}.", "On reconnaît une créature végétale : {nom}.", "{nom} tient de la plante bien plus que de la bête.", "{nom} est un végétal qui se comporte en créature.", "Une plante vivante à la façon des bêtes : {nom}.", "On a devant soi une créature végétale : {nom}.", "Devant {nom}, on reconnaît du végétal, et de la vie animée.", "Voici {nom}, plante et créature à la fois.", "{nom} tient du règne végétal.", "Du végétal, sans conteste : {nom}.", "{nom} appartient aux plantes, de celles qui ne se contentent pas de pousser."] },
  { lot: "vue-creature-aberration", symbole: "vue.creature", si: ["genre:aberration"], textes: ["{nom} ne ressemble à rien de connu.", "Rien ici ne suit l'ordre habituel des corps : {nom}.", "On cherche en vain une ressemblance : {nom} n'est d'aucune famille connue.", "{nom} est une aberration, une chose étrangère à ce monde.", "{nom} échappe à tout ce qu'on connaît.", "Une aberration : {nom}.", "On a devant soi un être étranger à ce monde : {nom}.", "Devant {nom}, les repères habituels manquent.", "Voici {nom}, que rien de familier n'aide à décrire.", "{nom} ne suit pas l'ordre ordinaire des corps.", "Rien de connu ne sert de comparaison : {nom}.", "{nom} appartient à ce qui vient d'ailleurs, très loin de ce monde."] },
  { lot: "vue-creature-humanoid", symbole: "vue.creature", si: ["genre:humanoid"], textes: ["{nom} a figure de personne.", "Une personne, et non une bête : {nom}.", "On a devant soi quelqu'un, pas quelque chose : {nom}.", "{nom} appartient aux peuples, pas aux bêtes.", "{nom} est une personne.", "Quelqu'un, et non une créature sauvage : {nom}.", "On a devant soi un membre des peuples : {nom}.", "Devant {nom}, on reconnaît une personne.", "Voici {nom}, une personne comme on en croise.", "{nom} est des peuples, non des bêtes.", "Une personne : {nom}.", "{nom} a tout d'une personne."] },

  // ── Sa taille, par comparaison.
  { lot: "vue-gabarit-tiny", symbole: "vue.gabarit", si: ["gabarit:tiny"], textes: ["{nom} tiendrait dans deux mains.", "Deux mains en coupe suffiraient pour contenir {nom}.", "{nom} ne dépasse pas la taille d'une miche de pain.", "Pour la taille, {nom} logerait dans un panier.", "On pourrait enjamber {nom} sans allonger le pas.", "{nom} tiendrait sur une étagère.", "Pour la taille, {nom} se porterait d'une main.", "{nom} se cacherait derrière un seau.", "Un panier renversé couvrirait {nom}.", "{nom} tiendrait sous un tabouret.", "Il faut chercher {nom} du regard, tant la taille est petite.", "{nom} passerait par une chatière."] },
  { lot: "vue-gabarit-small", symbole: "vue.gabarit", si: ["gabarit:small"], textes: ["{nom} arrive à la hauteur de la taille.", "Pour la hauteur, {nom} s'arrête à la ceinture d'une personne.", "Il faut baisser les yeux pour regarder {nom}.", "{nom} a la taille d'un enfant.", "{nom} ne dépasse guère le plateau d'une table.", "{nom} a la hauteur d'un tonneau.", "Pour la taille, {nom} vaut un enfant.", "{nom} passerait sous une table en se baissant à peine.", "Debout, une personne dépasse {nom} de la tête et des épaules.", "{nom} n'arrive pas à l'épaule d'une personne.", "On regarde {nom} de haut, sans y penser.", "Pour la hauteur, {nom} tient entre le genou et l'épaule d'une personne."] },
  { lot: "vue-gabarit-medium", symbole: "vue.gabarit", si: ["gabarit:medium"], textes: ["{nom} est à hauteur humaine.", "Pour la taille, {nom} vaut une personne.", "{nom} occupe la place d'une personne, ni plus ni moins.", "On regarde {nom} à hauteur humaine, sans lever ni baisser les yeux.", "{nom} passerait une porte ordinaire sans peine.", "{nom} a la taille d'une personne.", "On regarde {nom} en face, à hauteur d'yeux.", "{nom} tiendrait dans un lit ordinaire.", "La taille est celle d'une personne : {nom}.", "{nom} tient sur une chaise ordinaire.", "Pour la taille, {nom} ne surprend pas : celle des gens.", "{nom} se mesure à l'échelle des personnes."] },
  { lot: "vue-gabarit-large", symbole: "vue.gabarit", si: ["gabarit:large"], textes: ["{nom} dépasse un cheval.", "Pour la taille, {nom} l'emporte sur un cheval de trait.", "Il faut lever les yeux : {nom} domine un cheval.", "{nom} ne passerait pas une porte ordinaire sans peine.", "Un cheval paraîtrait mince à côté : {nom} a plus de masse.", "{nom} a la masse d'un cheval, et davantage.", "Pour la taille, {nom} tient du bœuf ou de l'ours.", "Une personne arrive à mi-hauteur : {nom} domine.", "{nom} remplirait une stalle d'écurie.", "On lève les yeux pour regarder {nom}.", "Pour la taille, {nom} vaut un chariot.", "{nom} occupe la place de quatre personnes."] },
  { lot: "vue-gabarit-huge", symbole: "vue.gabarit", si: ["gabarit:huge"], textes: ["{nom} a la taille d'une maison.", "Pour la taille, il faut penser à une maison : {nom}.", "{nom} monterait jusqu'aux fenêtres de l'étage.", "À côté, un cheval aurait l'air d'un poulain : {nom} a la masse d'une maison.", "On ne mesure plus {nom} en hauteur humaine, mais en étages.", "{nom} dépasse un toit de chaumière.", "Pour la taille, {nom} vaut une grange.", "Une personne paraît toute petite à côté : {nom} domine tout.", "{nom} ne tiendrait dans aucune pièce ordinaire.", "On lève la tête, et encore : {nom} monte plus haut.", "{nom} se mesure en toises, pas en pieds.", "Un chariot attelé paraîtrait petit à côté : {nom}."] },
  { lot: "vue-gabarit-gargantuan", symbole: "vue.gabarit", si: ["gabarit:gargantuan"], textes: ["{nom} dépasse tout ce qu'on bâtit pour y vivre.", "{nom} est au-delà de toute mesure commode : une maison n'y suffit plus.", "Pour la taille, {nom} se compare aux tours et aux collines, pas aux maisons.", "Le regard ne prend pas {nom} en une fois.", "Une maison paraîtrait petite à côté : {nom} a la mesure d'une tour.", "{nom} a la mesure d'un rempart.", "Pour la taille, {nom} vaut un navire.", "Une maison se perdrait à côté : {nom} dépasse tout.", "{nom} ne se compare qu'aux bâtiments les plus hauts.", "On recule pour voir {nom} en entier.", "{nom} occupe plus de place qu'une maison.", "Les mesures humaines ne servent plus devant {nom}."] },

  // ── Ce que son corps laisse deviner.
  { lot: "vue-distinction-vole", symbole: "vue.distinction", si: ["vole"], textes: ["{nom} a de quoi quitter le sol, on le devine.", "On devine, à regarder {nom}, de quoi quitter le sol.", "Le sol ne doit pas retenir {nom} longtemps, à ce qu'on devine.", "{nom} semble pouvoir tenir en l'air.", "{nom} a ce qu'il faut pour voler, semble-t-il.", "À voir {nom}, l'air doit être un chemin comme un autre.", "{nom} paraît capable de s'élever.", "Voler ne doit pas être un problème : {nom} en a les moyens, on le devine.", "On devine un corps qui sait voler : {nom}.", "{nom} doit pouvoir prendre de la hauteur, à ce qu'on voit.", "Rien n'oblige {nom} à rester à terre, semble-t-il.", "{nom} a tout l'air de savoir voler."] },
  { lot: "vue-distinction-nage", symbole: "vue.distinction", si: ["nage"], textes: ["{nom} doit être à l'aise dans l'eau, on le devine.", "On devine un corps qui sait nager : {nom}.", "L'eau ne doit pas arrêter {nom}, à ce qu'on voit.", "{nom} a tout l'air de savoir nager.", "{nom} a ce qu'il faut pour nager, semble-t-il.", "À voir {nom}, l'eau doit être un chemin comme un autre.", "{nom} paraît à l'aise dans l'eau.", "Nager ne doit pas être un problème : {nom} en a les moyens, on le devine.", "{nom} doit se déplacer dans l'eau sans peine, à ce qu'on voit.", "Une rivière ne doit pas arrêter {nom}, semble-t-il.", "On devine un corps fait pour l'eau : {nom}.", "{nom} semble tenir l'eau pour un terrain familier."] },
  { lot: "vue-distinction-fouit", symbole: "vue.distinction", si: ["fouit"], textes: ["{nom} a de quoi creuser, cela se devine.", "À regarder {nom}, on devine un corps qui sait ouvrir la terre.", "La terre ne doit guère résister, on le devine, devant {nom}.", "{nom} semble pouvoir disparaître sous le sol en creusant.", "{nom} a ce qu'il faut pour creuser, semble-t-il.", "À voir {nom}, le sol doit être un chemin comme un autre.", "{nom} paraît capable de s'enfouir.", "Creuser ne doit pas être un problème : {nom} en a les moyens, on le devine.", "{nom} doit pouvoir passer sous terre, à ce qu'on voit.", "On devine un corps fait pour fouir : {nom}.", "Le sol ne doit pas arrêter {nom}, semble-t-il.", "{nom} a tout l'air de savoir creuser."] },
  { lot: "vue-distinction-grimpe", symbole: "vue.distinction", si: ["grimpe"], textes: ["{nom} a de quoi s'accrocher aux parois, on le devine.", "On devine, rien qu'à voir {nom}, un corps qui sait grimper.", "Un mur ne doit pas arrêter {nom}, à ce qu'il semble.", "{nom} semble pouvoir monter là où d'autres chercheraient une échelle.", "{nom} a ce qu'il faut pour grimper, semble-t-il.", "À voir {nom}, une paroi doit être un chemin comme un autre.", "{nom} paraît capable d'escalader sans peine.", "Grimper ne doit pas être un problème : {nom} en a les moyens, on le devine.", "{nom} doit tenir aux murs comme au sol, à ce qu'on voit.", "On devine un corps fait pour l'escalade : {nom}.", "Une paroi ne doit pas arrêter {nom}, semble-t-il.", "{nom} a tout l'air de savoir grimper."] },
  { lot: "vue-distinction-cuirasse", symbole: "vue.distinction", si: ["cuirasse"], textes: ["{nom} a le dehors dur, peau ou carapace, on le devine.", "On devine, à regarder {nom}, une enveloppe difficile à entamer.", "Une lame ne doit pas mordre facilement sur {nom}, à ce qu'on voit.", "Le dehors paraît dur : {nom} semble avoir de quoi encaisser les coups.", "{nom} a une enveloppe épaisse, cela se devine.", "À voir {nom}, les coups doivent mal entrer.", "{nom} paraît avoir une protection naturelle.", "On devine une peau ou une carapace solide : {nom}.", "{nom} doit résister aux coups, à ce qu'on voit.", "Le dehors a l'air d'une armure : {nom}.", "Une pointe ne doit pas entrer facilement, semble-t-il, dans le cuir que montre {nom}.", "{nom} a tout l'air d'être difficile à entamer."] },

  // ── Un lieu : sa sorte, vraie quel que soit son rang ; ni meuble, ni gens.
  { lot: "vue-lieu-inn", symbole: "vue.lieu", si: ["lieu:inn"], textes: ["C'est une auberge : on y dort, on y mange.", "Une auberge, où l'on trouve le gîte et le couvert.", "L'endroit loge qui fait route : c'est une auberge.", "Ici, on prend une chambre et un repas.", "Une auberge : de quoi dormir et de quoi manger.", "On est dans une auberge, faite pour qui passe.", "L'endroit offre le lit et la table : une auberge.", "Voici une auberge, où l'on s'arrête pour la nuit.", "C'est ici qu'on dort quand on voyage : une auberge.", "Gîte et couvert : l'endroit est une auberge.", "On vient ici pour une nuit ou pour un repas : c'est une auberge.", "Une maison qui loge et qui nourrit : une auberge."] },
  { lot: "vue-lieu-tavern", symbole: "vue.lieu", si: ["lieu:tavern"], textes: ["C'est une taverne : on y vient boire.", "Une taverne, où l'on sert à boire.", "L'endroit est fait pour boire et pour parler.", "Ici, on boit, et l'on reste le temps qu'on veut.", "Une taverne : on y boit, on y cause.", "On est dans une taverne, faite pour boire en compagnie.", "L'endroit sert à boire : une taverne.", "Voici une taverne, où l'on vient vider un verre.", "C'est ici qu'on boit : une taverne.", "De quoi boire, et de quoi parler : l'endroit est une taverne.", "On vient ici pour un verre : c'est une taverne.", "Une maison où l'on boit : une taverne."] },
  { lot: "vue-lieu-temple", symbole: "vue.lieu", si: ["lieu:temple"], textes: ["C'est un temple : on y prie.", "Un temple, lieu de prière et d'offrande.", "L'endroit est voué au culte.", "Ici, on s'adresse aux dieux.", "Un temple : on y vient prier.", "On est dans un temple, voué aux dieux.", "L'endroit sert au culte : un temple.", "Voici un temple, où l'on prie et où l'on offre.", "C'est ici qu'on prie : un temple.", "Prière et offrande : l'endroit est un temple.", "On vient ici pour les dieux : c'est un temple.", "Une maison des dieux : un temple."] },
  { lot: "vue-lieu-market", symbole: "vue.lieu", si: ["lieu:market"], textes: ["C'est un marché : on y vend, on y achète.", "Un marché, où tout a un prix et où tout se discute.", "L'endroit est fait pour l'échange.", "Ici, on marchande, du premier prix au dernier.", "Un marché : on y vend et on y achète.", "On est sur un marché, fait pour le commerce.", "L'endroit sert à l'échange : un marché.", "Voici un marché, où l'on vient vendre et acheter.", "C'est ici qu'on commerce : un marché.", "Vendre, acheter, discuter le prix : l'endroit est un marché.", "On vient ici pour acheter ou pour vendre : c'est un marché.", "Un lieu de commerce : un marché."] },
  { lot: "vue-lieu-barracks", symbole: "vue.lieu", si: ["lieu:barracks"], textes: ["C'est une caserne : on y loge la troupe.", "Une caserne, où vivent les gens d'armes.", "L'endroit est tenu à la règle militaire.", "Ici, on obéit aux ordres et l'on dort à heure fixe.", "Une caserne : la troupe y loge.", "On est dans une caserne, faite pour les gens d'armes.", "L'endroit sert à loger des soldats : une caserne.", "Voici une caserne, où la troupe a ses quartiers.", "C'est ici que loge la troupe : une caserne.", "Discipline et logement des gens d'armes : l'endroit est une caserne.", "On vient ici pour servir sous les armes : c'est une caserne.", "Un logis de soldats : une caserne."] },
  { lot: "vue-lieu-workshop", symbole: "vue.lieu", si: ["lieu:workshop"], textes: ["C'est un atelier : on y travaille de ses mains.", "Un atelier, où l'on fabrique et où l'on répare.", "L'endroit est voué à l'ouvrage.", "Ici, on façonne, on ajuste, on recommence.", "Un atelier : on y fabrique, on y répare.", "On est dans un atelier, fait pour le travail des mains.", "L'endroit sert à l'ouvrage : un atelier.", "Voici un atelier, où l'on travaille la matière.", "C'est ici qu'on fabrique : un atelier.", "Fabriquer, réparer : l'endroit est un atelier.", "On vient ici pour faire faire ou pour faire : c'est un atelier.", "Un lieu de travail manuel : un atelier."] },
  { lot: "vue-lieu-hermitage", symbole: "vue.lieu", si: ["lieu:hermitage"], textes: ["C'est un ermitage : on y vit à l'écart.", "Un ermitage, loin du monde par choix.", "L'endroit est fait pour la solitude.", "Ici, on se retire, et l'on ne reçoit guère.", "Un ermitage : on y vit loin des autres.", "On est dans un ermitage, fait pour la solitude.", "L'endroit sert à se retirer : un ermitage.", "Voici un ermitage, où l'on vit à l'écart du monde.", "C'est ici qu'on se retire : un ermitage.", "Solitude et retrait : l'endroit est un ermitage.", "On vient ici pour être loin de tout : c'est un ermitage.", "Un lieu de retraite : un ermitage."] },
  { lot: "vue-lieu-smoking_den", symbole: "vue.lieu", si: ["lieu:smoking_den"], textes: ["C'est une fumerie : on y vient fumer et oublier.", "Une fumerie, où l'heure ne compte plus.", "L'endroit ne sert qu'à fumer, longtemps.", "Ici, on fume, et l'on ne pose pas de questions.", "Une fumerie : on y vient fumer.", "On est dans une fumerie, faite pour fumer et s'oublier.", "L'endroit sert à fumer : une fumerie.", "Voici une fumerie, où l'on vient chercher l'oubli.", "C'est ici qu'on fume : une fumerie.", "Fumer, s'absenter du monde : l'endroit est une fumerie.", "On vient ici pour fumer : c'est une fumerie.", "Une maison où l'on fume : une fumerie."] },
  { lot: "vue-lieu-gambling_house", symbole: "vue.lieu", si: ["lieu:gambling_house"], textes: ["C'est une maison de jeu : on y mise.", "Une maison de jeu, où l'argent change de main.", "L'endroit est voué au hasard et aux paris.", "Ici, on joue pour de l'argent.", "Une maison de jeu : on y joue de l'argent.", "On est dans une maison de jeu, faite pour miser.", "L'endroit sert au jeu : une maison de jeu.", "Voici une maison de jeu, où l'on gagne et où l'on perd.", "C'est ici qu'on joue : une maison de jeu.", "Miser, gagner, perdre : l'endroit est une maison de jeu.", "On vient ici pour tenter sa chance : c'est une maison de jeu.", "Un lieu où l'argent se joue : une maison de jeu."] },
  { lot: "vue-lieu-brothel", symbole: "vue.lieu", si: ["lieu:brothel"], textes: ["C'est une maison close.", "Une maison close, où la compagnie se paie.", "L'endroit est un bordel, pour le dire sans détour.", "Ici, on paie pour de la compagnie.", "Une maison close : la compagnie s'y paie.", "On est dans une maison close.", "L'endroit vend de la compagnie : une maison close.", "Voici une maison close, où le plaisir a un prix.", "C'est ici que la compagnie se paie : une maison close.", "Plaisir contre argent : l'endroit est une maison close.", "On vient ici pour une compagnie payée : c'est une maison close.", "Un bordel, pour appeler l'endroit par son nom."] },
  { lot: "vue-lieu-fighting_pit", symbole: "vue.lieu", si: ["lieu:fighting_pit"], textes: ["C'est une fosse de combat : on s'y bat pour un public.", "Une fosse de combat, où l'on parie sur les coups.", "L'endroit est fait pour les combats, et pour qui vient les regarder.", "Ici, on se bat devant témoins.", "Une fosse de combat : on s'y bat devant un public.", "On est dans une fosse de combat, faite pour le spectacle des coups.", "L'endroit sert aux combats : une fosse.", "Voici une fosse de combat, où l'on se bat et où l'on parie.", "C'est ici qu'on se bat devant des parieurs : une fosse de combat.", "Combats et paris : l'endroit est une fosse de combat.", "On vient ici pour se battre ou pour regarder : c'est une fosse de combat.", "Un lieu de combats et de paris : une fosse."] },
  { lot: "vue-lieu-embassy", symbole: "vue.lieu", si: ["lieu:embassy"], textes: ["C'est une ambassade : on y parle au nom d'un autre pays.", "Une ambassade, où l'on reçoit et où l'on écrit beaucoup.", "L'endroit appartient à un autre pays, ou tout comme.", "Ici, on parle pour quelqu'un qui est loin.", "Une ambassade : on y pèse ses mots.", "On est dans une ambassade, faite pour recevoir et pour écouter.", "L'endroit sert à s'entendre avec un autre pays : une ambassade.", "Voici une ambassade, où l'on scelle et où l'on attend des réponses.", "C'est ici que deux pays se parlent : une ambassade.", "Lettres et sceaux : l'endroit est une ambassade.", "On vient ici pour traiter avec un autre pays : c'est une ambassade.", "Un lieu de paroles mesurées : une ambassade."] },

  // ── Le même lieu, selon son rang.
  { lot: "vue-lieu-inn-modeste", symbole: "vue.lieu", si: ["lieu:inn", "rang:modeste"], textes: ["Une auberge modeste, où l'on ne paie pas pour le superflu.", "L'auberge est simple : le nécessaire, sans plus.", "Rien de cossu ici : une auberge de petite bourse."] },
  { lot: "vue-lieu-inn-correct", symbole: "vue.lieu", si: ["lieu:inn", "rang:correct"], textes: ["Une auberge correcte, tenue comme il faut.", "L'auberge est honnête : ni luxe, ni misère.", "La maison est une auberge tenue proprement, sans chercher à briller."] },
  { lot: "vue-lieu-inn-repute", symbole: "vue.lieu", si: ["lieu:inn", "rang:repute"], textes: ["Une auberge de renom, et cela se voit au soin de chaque chose.", "L'auberge a une réputation, et l'entretient.", "Rien n'est laissé au hasard : cette auberge est connue loin à la ronde."] },
  { lot: "vue-lieu-tavern-modeste", symbole: "vue.lieu", si: ["lieu:tavern", "rang:modeste"], textes: ["Une taverne modeste, sans apprêt.", "La taverne est de celles où l'on boit pour peu.", "Rien de soigné dans cette taverne : on y vient pour le prix."] },
  { lot: "vue-lieu-tavern-correct", symbole: "vue.lieu", si: ["lieu:tavern", "rang:correct"], textes: ["Une taverne correcte, tenue avec ordre.", "La taverne est honnête, sans luxe et sans crasse.", "Une taverne tenue comme il faut, rien de plus, rien de moins."] },
  { lot: "vue-lieu-tavern-repute", symbole: "vue.lieu", si: ["lieu:tavern", "rang:repute"], textes: ["Une taverne réputée, tenue avec soin.", "La taverne a un nom, et s'en montre digne.", "Le soin se voit partout : cette taverne est connue."] },
  { lot: "vue-lieu-temple-modeste", symbole: "vue.lieu", si: ["lieu:temple", "rang:modeste"], textes: ["Un temple modeste, bâti avec peu de moyens.", "Le temple est pauvre, et ne s'en cache pas.", "Rien de riche dans ce temple : la foi s'y passe d'ornement."] },
  { lot: "vue-lieu-temple-correct", symbole: "vue.lieu", si: ["lieu:temple", "rang:correct"], textes: ["Un temple convenable, entretenu avec régularité.", "Le temple est tenu comme il se doit, sans faste.", "Ni pauvre ni riche : un temple à la mesure de ses fidèles."] },
  { lot: "vue-lieu-temple-repute", symbole: "vue.lieu", si: ["lieu:temple", "rang:repute"], textes: ["Un temple de renom, où rien n'a été épargné.", "Le temple est riche, et le montre.", "Le culte a des moyens ici : on vient de loin jusqu'à ce temple."] },
  { lot: "vue-lieu-market-modeste", symbole: "vue.lieu", si: ["lieu:market", "rang:modeste"], textes: ["Un marché modeste, où l'on trouve l'ordinaire et guère plus.", "Le marché est pauvre : le nécessaire, à bas prix.", "Rien de rare ici : un marché de tous les jours."] },
  { lot: "vue-lieu-market-correct", symbole: "vue.lieu", si: ["lieu:market", "rang:correct"], textes: ["Un marché correct, où l'on trouve ce qu'on cherche d'ordinaire.", "Le marché est honnête, approvisionné sans excès.", "Ni misère ni abondance : un marché comme il en faut un."] },
  { lot: "vue-lieu-market-repute", symbole: "vue.lieu", si: ["lieu:market", "rang:repute"], textes: ["Un marché réputé, où l'on vient de loin.", "Le marché a un nom : on y trouve ce qui manque ailleurs.", "Le choix ne manque pas : ce marché est connu loin à la ronde."] },
  { lot: "vue-lieu-workshop-modeste", symbole: "vue.lieu", si: ["lieu:workshop", "rang:modeste"], textes: ["Un atelier modeste, monté avec peu.", "L'atelier est pauvre : on y fait avec ce qu'on a.", "Rien de neuf ici : un atelier de petite pratique."] },
  { lot: "vue-lieu-workshop-correct", symbole: "vue.lieu", si: ["lieu:workshop", "rang:correct"], textes: ["Un atelier correct, tenu en ordre.", "L'atelier est honnête : de quoi faire du bon ouvrage.", "Ni riche ni démuni : un atelier qui fait son métier."] },
  { lot: "vue-lieu-workshop-repute", symbole: "vue.lieu", si: ["lieu:workshop", "rang:repute"], textes: ["Un atelier réputé, où le soin se voit partout.", "L'atelier a un nom, et l'ouvrage qui en sort le porte.", "On travaille ici pour une clientèle exigeante : l'atelier est connu."] },

  // ── La place qu'il y a, dedans comme dehors.
  { lot: "vue-grandeur-petit", symbole: "vue.grandeur", si: ["grandeur:petit"], textes: ["L'endroit est petit : on en fait le tour d'un regard.", "Il y a peu de place ici.", "Tout tient dans quelques pas.", "L'espace est compté, d'un bord à l'autre.", "On est vite au bout de l'endroit.", "L'endroit est étroit.", "Peu d'espace ici.", "On touche vite aux limites de l'endroit.", "L'endroit ne compte que quelques pas de large.", "Il n'y a guère de place pour se tenir à l'écart.", "Tout est proche ici, faute de place.", "L'endroit est de petite taille."] },
  { lot: "vue-grandeur-grand", symbole: "vue.grandeur", si: ["grandeur:grand"], textes: ["L'endroit est vaste : un regard n'en fait pas le tour.", "La place ne manque pas ici.", "Il faudrait bien des pas pour traverser l'endroit.", "L'espace s'étend loin, d'un bord à l'autre.", "On pourrait s'y perdre de vue.", "L'endroit est grand.", "Beaucoup d'espace ici.", "On ne touche pas vite aux limites de l'endroit.", "L'endroit compte bien des pas de large.", "Il y a largement la place de se tenir à l'écart.", "Tout est loin ici, tant la place abonde.", "L'endroit est de grande taille."] },

  // ── Revoir : ce qui a changé depuis la dernière fois.
  {
    lot: "revoir-blesse",
    symbole: "revoir.blesse",
    textes: [
      "{nom} porte maintenant une blessure sérieuse.",
      "Depuis la dernière fois, {nom} a pris une blessure sérieuse.",
      "Quelque chose a changé : {nom} est mal en point.",
      "On ne peut pas ne pas le voir : {nom} souffre d'une blessure grave.",
      "{nom} n'est plus en aussi bon état : une blessure sérieuse se voit.",
      "Une blessure, et pas une petite : {nom} a souffert depuis la dernière rencontre.",
      "Le regard retrouve {nom}, et trouve aussi une blessure grave.",
      "Ce n'était pas là avant : {nom} porte une blessure qui compte.",
      "Une blessure grave marque maintenant {nom}.",
      "On retrouve {nom} avec une blessure sérieuse.",
      "{nom} a reçu, depuis, une blessure qui se voit.",
      "Le temps a passé, et {nom} en porte la trace : une blessure sérieuse.",
    ],
  },
  { lot: "revoir-blesse-plaie", symbole: "revoir.blesse", si: ["crue"], textes: ["{nom} porte une blessure grave : {plaie}.", "On ne peut pas ne pas le voir, sur {nom} : {plaie}.", "{nom} souffre : {plaie}.", "{nom} ne peut rien cacher de sa blessure : {plaie}.", "{nom} tient mal debout, {plaie}.", "Le combat a laissé sa trace sur {nom} : {plaie}."] },
  // ── Un corps que l'on trouve (V4-390) : ce qui l'a tué, et depuis quand.
  { lot: "vue-corps", symbole: "vue.corps", textes: [
    "Le corps {de_qui} est là, sans vie.", "On trouve ici le corps {de_qui}.", "Le corps {de_qui} n'a pas bougé.", "À terre, le corps {de_qui}.",
    "Le corps {de_qui} gît là, immobile.",
    "On reconnaît le corps {de_qui}, étendu au sol.",
    "Personne n'a déplacé le corps {de_qui}.",
    "Au sol, sans un mouvement, le corps {de_qui}.",
    "Il y a un corps ici, et c'est le corps {de_qui}.",
    "Le corps {de_qui} attend encore qu'on s'en occupe.",
    "Le regard tombe sur le corps {de_qui}.",
    "Là, étendu, le corps {de_qui}.",
  ] },
  { lot: "vue-corps-vieux", symbole: "vue.corps", si: ["depuis:longtemps"], textes: [
    "Le corps {de_qui} est là depuis longtemps.", "Il reste ici ce qui fut le corps {de_qui}.", "Le corps {de_qui} se défait lentement au sol.",
    "Le temps a fait son travail sur le corps {de_qui}.",
    "On a fini par oublier ici le corps {de_qui}.",
  ] },
  { lot: "vue-corps-plaie", symbole: "vue.corps", si: ["crue"], textes: [
    "Le corps {de_qui} gît là, {plaie}.", "On remarque le corps {de_qui}, {plaie}.", "À terre, le corps {de_qui} : {plaie}.", "Le corps {de_qui} n'a pas bougé, {plaie}.",
    "Au sol, le corps {de_qui}, {plaie}.",
    "Le regard tombe sur le corps {de_qui} : {plaie}.",
    "Le corps {de_qui} dit assez comment tout a fini : {plaie}.",
    "Personne n'a déplacé le corps {de_qui}, {plaie}.",
  ] },
  { lot: "vue-corps-plaie-frais", symbole: "vue.corps", si: ["crue", "depuis:frais"], textes: [
    "Le corps {de_qui} est encore tiède, {plaie}.", "La mort est récente : le corps {de_qui} gît là, {plaie}.",
    "La vie vient à peine de quitter le corps {de_qui}, {plaie}.",
    "Rien n'a encore eu le temps de changer : le corps {de_qui} est là, {plaie}.",
  ] },
  { lot: "vue-corps-plaie-jours", symbole: "vue.corps", si: ["crue", "depuis:jours"], textes: [
    "Depuis quelques jours déjà, le corps {de_qui} gît là, {plaie}.", "Le corps {de_qui} commence à sentir, {plaie}.",
    "Voilà des jours que le corps {de_qui} attend là, {plaie}.",
    "L'odeur annonce le corps {de_qui}, {plaie}.",
  ] },
  { lot: "vue-corps-plaie-vieux", symbole: "vue.corps", si: ["crue", "depuis:longtemps"], textes: [
    "Le corps {de_qui} se défait au sol ; on voit encore de quoi il est mort : {plaie}.", "Des semaines ont passé sur le corps {de_qui}, {plaie}.",
    "Il ne reste plus grand-chose du corps {de_qui}, mais on voit encore ce qui l'a tué : {plaie}.",
    "Oublié là depuis longtemps, le corps {de_qui}, {plaie}.",
  ] },
  { lot: "vue-corps-plaie-sang", symbole: "vue.corps", si: ["crue", "brut", "sanglant", "depuis:frais"], textes: [
    "Le corps {de_qui} gît dans son sang, {plaie}.", "Le sang a coulé loin du corps {de_qui}, {plaie}.",
    "Autour du corps {de_qui}, {plaie}, le sang n'a pas fini de sécher.",
    "Une flaque rouge s'étend sous le corps {de_qui}, {plaie}.",
  ] },
  { lot: "vue-corps-plaie-sang-sec", symbole: "vue.corps", si: ["crue", "brut", "sanglant", "depuis:jours"], textes: [
    "Le corps {de_qui} gît dans son sang séché, {plaie}.", "Des mouches tournent autour du corps {de_qui}, {plaie}.",
    "Une grande tache brune entoure le corps {de_qui}, {plaie}.",
    "Le sang a noirci sous le corps {de_qui}, {plaie}.",
  ] },
  { lot: "vue-mort-sans-nom", symbole: "vue.corps", si: ["sans_nom"], textes: [
    "Un corps est là, sans vie, que personne n'est venu chercher.", "Quelqu'un est mort ici.", "On trouve un mort, seul, au sol.", "Un corps sans nom gît à terre.",
    "Il y a un mort ici, et personne pour dire son nom.",
    "Un corps est étendu là. On ne sait pas de qui il s'agit.",
    "Quelqu'un gît au sol et ne se relèvera pas.",
    "Un corps inconnu, immobile, à même le sol.",
    "La mort est passée ici : il reste un corps.",
    "On ne reconnaît pas ce mort.",
    "Un corps, là, sans rien pour dire à qui il était.",
    "Quelqu'un a fini ici, et personne n'a encore rien fait du corps.",
  ] },
  { lot: "vue-mort-sans-nom-plaie", symbole: "vue.corps", si: ["sans_nom", "crue"], textes: [
    "Un corps gît là, {plaie}.", "On remarque un cadavre, {plaie}.", "Quelqu'un est mort ici, {plaie}.", "Un cadavre barre le passage, {plaie}.",
    "Un mort que l'on ne connaît pas, {plaie}.",
    "Au sol, un corps sans nom, {plaie}.",
    "On ne sait pas qui c'était ; on voit de quoi il est mort : {plaie}.",
    "Un corps inconnu gît là, {plaie}.",
  ] },
  { lot: "vue-mort-sans-nom-plaie-brut", symbole: "vue.corps", si: ["sans_nom", "crue", "brut"], textes: [
    "L'odeur d'abord, puis le cadavre, {plaie}.", "Un cadavre pourrit au sol, {plaie}.",
    "Un cadavre, et l'on voudrait regarder ailleurs : {plaie}.",
    "Ce qui reste d'un inconnu gît au sol, {plaie}.",
  ] },
  {
    lot: "revoir-porte",
    symbole: "revoir.porte",
    textes: [
      "Du nouveau sur {nom} : {porte}.",
      "{nom} porte quelque chose qu'on ne lui avait pas vu : {porte}.",
      "On ne lui connaissait pas cela : {porte}.",
      "Depuis la dernière fois, {nom} a ajouté ceci : {porte}.",
      "Le regard retrouve {nom}, avec du nouveau : {porte}.",
      "Ce n'était pas là avant, sur {nom} : {porte}.",
      "{nom} a changé quelque chose à ce qui se porte en vue : {porte}.",
      "Un détail a changé depuis la dernière rencontre : {porte}.",
      "{nom} porte du nouveau : {porte}.",
      "Voilà qui est nouveau sur {nom} : {porte}.",
      "On note un changement sur {nom} : {porte}.",
      "Depuis la dernière rencontre, ceci s'est ajouté : {porte}.",
    ],
  },
  { lot: "revoir-saison-winter", symbole: "revoir.saison", si: ["saison:winter"], textes: ["L'hiver est venu depuis la dernière fois : le lieu n'a plus la même lumière.", "C'est l'hiver à présent, et l'endroit a changé d'air.", "L'année a tourné jusqu'à l'hiver : les jours sont courts sur ce lieu.", "Le même endroit, en hiver : le jour est plus bref, l'air n'est plus celui d'avant.", "Revoici le lieu, en hiver cette fois.", "L'hiver a changé le jour sur cet endroit.", "On retrouve l'endroit sous les jours courts de l'hiver.", "Depuis la dernière fois, l'hiver est arrivé.", "Le lieu est le même ; la saison, non : c'est l'hiver.", "C'est en hiver qu'on revoit l'endroit.", "L'année a avancé : le lieu est entré dans l'hiver.", "Même endroit, autre saison : l'hiver."] },
  { lot: "revoir-saison-spring", symbole: "revoir.saison", si: ["saison:spring"], textes: ["Le printemps est là, et le lieu ne se ressemble plus tout à fait.", "L'année a tourné : c'est le printemps, et le jour dure davantage ici.", "On retrouve l'endroit au printemps, sous une autre lumière.", "Le même lieu, une saison plus loin : les jours rallongent, l'air a changé.", "Revoici le lieu, au printemps cette fois.", "Le printemps a changé le jour sur cet endroit.", "On retrouve l'endroit sous les jours plus longs du printemps.", "Depuis la dernière fois, le printemps est arrivé.", "Le lieu est le même ; la saison, non : c'est le printemps.", "C'est au printemps qu'on revoit l'endroit.", "L'année a avancé : le lieu est entré dans le printemps.", "Même endroit, autre saison : le printemps."] },
  { lot: "revoir-saison-summer", symbole: "revoir.saison", si: ["saison:summer"], textes: ["L'été a pris la place : le jour s'attarde sur ce lieu.", "Depuis la dernière fois, l'année a tourné jusqu'à l'été.", "L'endroit, revu en été, n'a plus le même air.", "Les jours sont longs à présent : c'est le même lieu, en été.", "Revoici le lieu, en été cette fois.", "L'été a changé le jour sur cet endroit.", "On retrouve l'endroit sous les longs jours de l'été.", "Depuis la dernière fois, l'été est arrivé.", "Le lieu est le même ; la saison, non : c'est l'été.", "C'est en été qu'on revoit l'endroit.", "L'année a avancé : le lieu est entré dans l'été.", "Même endroit, autre saison : l'été."] },
  { lot: "revoir-saison-autumn", symbole: "revoir.saison", si: ["saison:autumn"], textes: ["L'automne est passé par ici : le jour raccourcit sur ce lieu.", "L'année penche vers sa fin : c'est l'automne, et l'air a changé.", "On reconnaît l'endroit, mais la lumière du jour n'est plus la même : c'est l'automne.", "Le lieu a suivi l'année : le voici en automne, sous des jours plus courts.", "Revoici le lieu, en automne cette fois.", "L'automne a changé le jour sur cet endroit.", "On retrouve l'endroit sous les jours raccourcis de l'automne.", "Depuis la dernière fois, l'automne est arrivé.", "Le lieu est le même ; la saison, non : c'est l'automne.", "C'est en automne qu'on revoit l'endroit.", "L'année a avancé : le lieu est entré dans l'automne.", "Même endroit, autre saison : l'automne."] },
];

/** Ce qu'une vue en gris ne peut pas dire : un nom de couleur dans un trait ou un objet se retire. */
export const COULEURS_DITES =
  /\s(?:d['’]un )?(?:rouges?|bleue?s?|verte?s?|verdâtres?|jaunes?|oranges?|violets?|violettes?|roses?|pourpres?|écarlates?|dorée?s?|argentée?s?|bruns?|brunes?|noire?s?|blancs?|blanches?|grise?s?|ocres?|cramoisie?s?|azur|(?:en|de) cuivre)(?!\p{L})/giu;

/** L'article qu'une phrase met devant un trait de la page (« une petite taille ») ; un trait banal, sans article ici, ne se remarque pas. */
export const ARTICLES_DES_TRAITS: {
  readonly stature: Readonly<Partial<Record<ValeurDe<"stature">, string>>>;
  readonly build: Readonly<Partial<Record<ValeurDe<"build">, string>>>;
  readonly skin: Readonly<Partial<Record<ValeurDe<"skin">, string>>>;
  readonly face: Readonly<Partial<Record<ValeurDe<"face">, string>>>;
  readonly nose: Readonly<Partial<Record<ValeurDe<"nose">, string>>>;
  readonly jaw: Readonly<Partial<Record<ValeurDe<"jaw">, string>>>;
  readonly brows: Readonly<Partial<Record<ValeurDe<"brows">, string>>>;
  readonly mouth: Readonly<Partial<Record<ValeurDe<"mouth">, string>>>;
} = {
  stature: { short: "une ", below_average: "une ", tall: "une ", very_tall: "une " },
  build: { thin: "une ", lean: "une ", sturdy: "une ", broad: "de ", round: "une " },
  skin: { pale: "un ", fair: "un ", tan: "un ", olive: "un ", brown: "une ", dark: "une ", grey: "une ", green: "une ", red: "une ", scaled: "des " },
  // Un visage ovale, un nez droit : rien qu'on remarque.
  face: { round: "un ", long: "un ", square: "un ", heart: "un ", angular: "un " },
  nose: { small: "un ", broad: "un ", long: "un ", hooked: "un ", upturned: "un ", bumpy: "un " },
  jaw: { strong: "une ", narrow: "une ", pointed: "un ", receding: "un ", cleft: "un " },
  brows: { thick: "des ", thin: "des ", arched: "des ", joined: "des " },
  mouth: { thin: "des ", full: "des ", wide: "une ", small: "une " },
};
