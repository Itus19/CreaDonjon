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
    ],
  },

  // ── Une créature : sa sorte, et rien que ce qui est vrai de toute la sorte.
  { lot: "vue-creature-beast", symbole: "vue.creature", si: ["genre:beast"], textes: ["{nom} est une bête, rien de plus et rien de moins.", "Une bête, {nom} : cela se voit tout de suite.", "{nom} appartient au monde des bêtes, sans rien qui trompe.", "On a devant soi un animal : {nom}."] },
  { lot: "vue-creature-undead", symbole: "vue.creature", si: ["genre:undead"], textes: ["La mort se lit sur {nom}.", "{nom} a déjà cessé de vivre, et cela se voit.", "La mort a déjà eu lieu, pour {nom}, et rien ne le cache.", "On ne s'y trompe pas : {nom} est du côté des morts."] },
  { lot: "vue-creature-dragon", symbole: "vue.creature", si: ["genre:dragon"], textes: ["{nom} tient du dragon, sans aucun doute possible.", "Un être de la lignée des dragons : {nom}.", "On reconnaît le sang des dragons : {nom}.", "{nom} appartient aux dragons, cela se voit avant tout le reste."] },
  { lot: "vue-creature-giant", symbole: "vue.creature", si: ["genre:giant"], textes: ["Une forme de personne, mais à une autre échelle : {nom}.", "{nom} est du peuple des géants, cela se voit dès le premier regard.", "{nom} a la silhouette des gens, agrandie.", "On reconnaît un être de la famille des géants : {nom}."] },
  { lot: "vue-creature-fiend", symbole: "vue.creature", si: ["genre:fiend"], textes: ["{nom} est un fiélon, une créature des plans inférieurs.", "Rien de ce monde ici : {nom} vient des plans inférieurs.", "On reconnaît une créature des plans inférieurs : {nom}.", "{nom} porte la marque des plans inférieurs, visible au premier regard."] },
  { lot: "vue-creature-fey", symbole: "vue.creature", si: ["genre:fey"], textes: ["{nom} est une créature féerique, cela se voit tout de suite.", "Quelque chose de la Féerie est arrivé jusqu'ici : {nom}.", "On reconnaît un être féerique : {nom}.", "{nom} n'est pas tout à fait de ce monde, mais du monde voisin, celui des fées."] },
  { lot: "vue-creature-celestial", symbole: "vue.creature", si: ["genre:celestial"], textes: ["{nom} est une créature céleste.", "Un être des plans supérieurs : {nom}.", "On reconnaît ce qui vient des cieux : {nom}.", "{nom} n'est pas de ce monde, mais de plus haut, et cela se voit."] },
  { lot: "vue-creature-construct", symbole: "vue.creature", si: ["genre:construct"], textes: ["{nom} est une chose assemblée, pas née.", "Quelqu'un a fabriqué cela : {nom}.", "On voit un ouvrage, pas un être né : {nom}.", "{nom} sort d'un atelier, pas d'un ventre."] },
  { lot: "vue-creature-elemental", symbole: "vue.creature", si: ["genre:elemental"], textes: ["{nom} est un élémentaire : la matière brute, qui a pris corps.", "Un élément a pris forme : {nom}.", "On reconnaît un être des plans élémentaires : {nom}.", "{nom} tient moins de la créature que de l'élément lui-même."] },
  { lot: "vue-creature-monstrosity", symbole: "vue.creature", si: ["genre:monstrosity"], textes: ["{nom} ne ressemble à aucune bête ordinaire.", "Un monstre, au sens propre : {nom}.", "On ne range {nom} parmi aucune bête ordinaire.", "{nom} est de ces créatures que la nature seule n'explique pas."] },
  { lot: "vue-creature-ooze", symbole: "vue.creature", si: ["genre:ooze"], textes: ["{nom} n'a pas de forme arrêtée.", "Une masse sans contour fixe : {nom}.", "On cherche une tête, un dos, un ventre : {nom} n'en a pas.", "{nom} est une vase, une matière molle qui vit."] },
  { lot: "vue-creature-plant", symbole: "vue.creature", si: ["genre:plant"], textes: ["{nom} est une plante, et pourtant une créature.", "Du végétal, mais qui vit à la façon des bêtes : {nom}.", "On reconnaît une créature végétale : {nom}.", "{nom} tient de la plante bien plus que de la bête."] },
  { lot: "vue-creature-aberration", symbole: "vue.creature", si: ["genre:aberration"], textes: ["{nom} ne ressemble à rien de connu.", "Rien ici ne suit l'ordre habituel des corps : {nom}.", "On cherche en vain une ressemblance : {nom} n'est d'aucune famille connue.", "{nom} est une aberration, une chose étrangère à ce monde."] },
  { lot: "vue-creature-humanoid", symbole: "vue.creature", si: ["genre:humanoid"], textes: ["{nom} a figure de personne.", "Une personne, et non une bête : {nom}.", "On a devant soi quelqu'un, pas quelque chose : {nom}.", "{nom} appartient aux peuples, pas aux bêtes."] },

  // ── Sa taille, par comparaison.
  { lot: "vue-gabarit-tiny", symbole: "vue.gabarit", si: ["gabarit:tiny"], textes: ["{nom} tiendrait dans deux mains.", "Deux mains en coupe suffiraient pour contenir {nom}.", "{nom} ne dépasse pas la taille d'une miche de pain.", "Pour la taille, {nom} logerait dans un panier.", "On pourrait enjamber {nom} sans allonger le pas."] },
  { lot: "vue-gabarit-small", symbole: "vue.gabarit", si: ["gabarit:small"], textes: ["{nom} arrive à la hauteur de la taille.", "Pour la hauteur, {nom} s'arrête à la ceinture d'une personne.", "Il faut baisser les yeux pour regarder {nom}.", "{nom} a la taille d'un enfant.", "{nom} ne dépasse guère le plateau d'une table."] },
  { lot: "vue-gabarit-medium", symbole: "vue.gabarit", si: ["gabarit:medium"], textes: ["{nom} est à hauteur humaine.", "Pour la taille, {nom} vaut une personne.", "{nom} occupe la place d'une personne, ni plus ni moins.", "On regarde {nom} à hauteur humaine, sans lever ni baisser les yeux.", "{nom} passerait une porte ordinaire sans peine."] },
  { lot: "vue-gabarit-large", symbole: "vue.gabarit", si: ["gabarit:large"], textes: ["{nom} dépasse un cheval.", "Pour la taille, {nom} l'emporte sur un cheval de trait.", "Il faut lever les yeux : {nom} domine un cheval.", "{nom} ne passerait pas une porte ordinaire sans peine.", "Un cheval paraîtrait mince à côté : {nom} a plus de masse."] },
  { lot: "vue-gabarit-huge", symbole: "vue.gabarit", si: ["gabarit:huge"], textes: ["{nom} a la taille d'une maison.", "Pour la taille, il faut penser à une maison : {nom}.", "{nom} monterait jusqu'aux fenêtres de l'étage.", "À côté, un cheval aurait l'air d'un poulain : {nom} a la masse d'une maison.", "On ne mesure plus {nom} en hauteur humaine, mais en étages."] },
  { lot: "vue-gabarit-gargantuan", symbole: "vue.gabarit", si: ["gabarit:gargantuan"], textes: ["{nom} dépasse tout ce qu'on bâtit pour y vivre.", "{nom} est au-delà de toute mesure commode : une maison n'y suffit plus.", "Pour la taille, {nom} se compare aux tours et aux collines, pas aux maisons.", "Le regard ne prend pas {nom} en une fois.", "Une maison paraîtrait petite à côté : {nom} a la mesure d'une tour."] },

  // ── Ce que son corps laisse deviner.
  { lot: "vue-distinction-vole", symbole: "vue.distinction", si: ["vole"], textes: ["{nom} a de quoi quitter le sol, on le devine.", "On devine, à regarder {nom}, de quoi quitter le sol.", "Le sol ne doit pas retenir {nom} longtemps, à ce qu'on devine.", "{nom} semble pouvoir tenir en l'air."] },
  { lot: "vue-distinction-nage", symbole: "vue.distinction", si: ["nage"], textes: ["{nom} doit être à l'aise dans l'eau, on le devine.", "On devine un corps qui sait nager : {nom}.", "L'eau ne doit pas arrêter {nom}, à ce qu'on voit.", "{nom} a tout l'air de savoir nager."] },
  { lot: "vue-distinction-fouit", symbole: "vue.distinction", si: ["fouit"], textes: ["{nom} a de quoi creuser, cela se devine.", "À regarder {nom}, on devine un corps qui sait ouvrir la terre.", "La terre ne doit guère résister, on le devine, devant {nom}.", "{nom} semble pouvoir disparaître sous le sol en creusant."] },
  { lot: "vue-distinction-grimpe", symbole: "vue.distinction", si: ["grimpe"], textes: ["{nom} a de quoi s'accrocher aux parois, on le devine.", "On devine, rien qu'à voir {nom}, un corps qui sait grimper.", "Un mur ne doit pas arrêter {nom}, à ce qu'il semble.", "{nom} semble pouvoir monter là où d'autres chercheraient une échelle."] },
  { lot: "vue-distinction-cuirasse", symbole: "vue.distinction", si: ["cuirasse"], textes: ["{nom} a le dehors dur, peau ou carapace, on le devine.", "On devine, à regarder {nom}, une enveloppe difficile à entamer.", "Une lame ne doit pas mordre facilement sur {nom}, à ce qu'on voit.", "Le dehors paraît dur : {nom} semble avoir de quoi encaisser les coups."] },

  // ── Un lieu : sa sorte, vraie quel que soit son rang ; ni meuble, ni gens.
  { lot: "vue-lieu-inn", symbole: "vue.lieu", si: ["lieu:inn"], textes: ["C'est une auberge : on y dort, on y mange.", "Une auberge, où l'on trouve le gîte et le couvert.", "L'endroit loge qui fait route : c'est une auberge.", "Ici, on prend une chambre et un repas."] },
  { lot: "vue-lieu-tavern", symbole: "vue.lieu", si: ["lieu:tavern"], textes: ["C'est une taverne : on y vient boire.", "Une taverne, où l'on sert à boire.", "L'endroit est fait pour boire et pour parler.", "Ici, on boit, et l'on reste le temps qu'on veut."] },
  { lot: "vue-lieu-temple", symbole: "vue.lieu", si: ["lieu:temple"], textes: ["C'est un temple : on y prie.", "Un temple, lieu de prière et d'offrande.", "L'endroit est voué au culte.", "Ici, on s'adresse aux dieux."] },
  { lot: "vue-lieu-market", symbole: "vue.lieu", si: ["lieu:market"], textes: ["C'est un marché : on y vend, on y achète.", "Un marché, où tout a un prix et où tout se discute.", "L'endroit est fait pour l'échange.", "Ici, on marchande, du premier prix au dernier."] },
  { lot: "vue-lieu-barracks", symbole: "vue.lieu", si: ["lieu:barracks"], textes: ["C'est une caserne : on y loge la troupe.", "Une caserne, où vivent les gens d'armes.", "L'endroit est tenu à la règle militaire.", "Ici, on obéit aux ordres et l'on dort à heure fixe."] },
  { lot: "vue-lieu-workshop", symbole: "vue.lieu", si: ["lieu:workshop"], textes: ["C'est un atelier : on y travaille de ses mains.", "Un atelier, où l'on fabrique et où l'on répare.", "L'endroit est voué à l'ouvrage.", "Ici, on façonne, on ajuste, on recommence."] },
  { lot: "vue-lieu-hermitage", symbole: "vue.lieu", si: ["lieu:hermitage"], textes: ["C'est un ermitage : on y vit à l'écart.", "Un ermitage, loin du monde par choix.", "L'endroit est fait pour la solitude.", "Ici, on se retire, et l'on ne reçoit guère."] },
  { lot: "vue-lieu-smoking_den", symbole: "vue.lieu", si: ["lieu:smoking_den"], textes: ["C'est une fumerie : on y vient fumer et oublier.", "Une fumerie, où l'heure ne compte plus.", "L'endroit ne sert qu'à fumer, longtemps.", "Ici, on fume, et l'on ne pose pas de questions."] },
  { lot: "vue-lieu-gambling_house", symbole: "vue.lieu", si: ["lieu:gambling_house"], textes: ["C'est une maison de jeu : on y mise.", "Une maison de jeu, où l'argent change de main.", "L'endroit est voué au hasard et aux paris.", "Ici, on joue pour de l'argent."] },
  { lot: "vue-lieu-brothel", symbole: "vue.lieu", si: ["lieu:brothel"], textes: ["C'est une maison close.", "Une maison close, où la compagnie se paie.", "L'endroit est un bordel, pour le dire sans détour.", "Ici, on paie pour de la compagnie."] },
  { lot: "vue-lieu-fighting_pit", symbole: "vue.lieu", si: ["lieu:fighting_pit"], textes: ["C'est une fosse de combat : on s'y bat pour un public.", "Une fosse de combat, où l'on parie sur les coups.", "L'endroit est fait pour les combats, et pour qui vient les regarder.", "Ici, on se bat devant témoins."] },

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
  { lot: "vue-grandeur-petit", symbole: "vue.grandeur", si: ["grandeur:petit"], textes: ["L'endroit est petit : on en fait le tour d'un regard.", "Il y a peu de place ici.", "Tout tient dans quelques pas.", "L'espace est compté, d'un bord à l'autre.", "On est vite au bout de l'endroit."] },
  { lot: "vue-grandeur-grand", symbole: "vue.grandeur", si: ["grandeur:grand"], textes: ["L'endroit est vaste : un regard n'en fait pas le tour.", "La place ne manque pas ici.", "Il faudrait bien des pas pour traverser l'endroit.", "L'espace s'étend loin, d'un bord à l'autre.", "On pourrait s'y perdre de vue."] },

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
    ],
  },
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
    ],
  },
  { lot: "revoir-saison-winter", symbole: "revoir.saison", si: ["saison:winter"], textes: ["L'hiver est venu depuis la dernière fois : le lieu n'a plus la même lumière.", "C'est l'hiver à présent, et l'endroit a changé d'air.", "L'année a tourné jusqu'à l'hiver : les jours sont courts sur ce lieu.", "Le même endroit, en hiver : le jour est plus bref, l'air n'est plus celui d'avant."] },
  { lot: "revoir-saison-spring", symbole: "revoir.saison", si: ["saison:spring"], textes: ["Le printemps est là, et le lieu ne se ressemble plus tout à fait.", "L'année a tourné : c'est le printemps, et le jour dure davantage ici.", "On retrouve l'endroit au printemps, sous une autre lumière.", "Le même lieu, une saison plus loin : les jours rallongent, l'air a changé."] },
  { lot: "revoir-saison-summer", symbole: "revoir.saison", si: ["saison:summer"], textes: ["L'été a pris la place : le jour s'attarde sur ce lieu.", "Depuis la dernière fois, l'année a tourné jusqu'à l'été.", "L'endroit, revu en été, n'a plus le même air.", "Les jours sont longs à présent : c'est le même lieu, en été."] },
  { lot: "revoir-saison-autumn", symbole: "revoir.saison", si: ["saison:autumn"], textes: ["L'automne est passé par ici : le jour raccourcit sur ce lieu.", "L'année penche vers sa fin : c'est l'automne, et l'air a changé.", "On reconnaît l'endroit, mais la lumière du jour n'est plus la même : c'est l'automne.", "Le lieu a suivi l'année : le voici en automne, sous des jours plus courts."] },
];

/** Ce qu'une vue en gris ne peut pas dire : un nom de couleur dans un trait ou un objet se retire. */
export const COULEURS_DITES =
  /\s(?:d['’]un )?(?:rouges?|bleue?s?|verte?s?|verdâtres?|jaunes?|oranges?|violets?|violettes?|roses?|pourpres?|écarlates?|dorée?s?|argentée?s?|bruns?|brunes?|noire?s?|blancs?|blanches?|grise?s?|ocres?|cramoisie?s?|azur|(?:en|de) cuivre)(?!\p{L})/giu;

/** L'article qu'une phrase met devant un trait de la page (« une petite taille ») ; un trait banal, sans article ici, ne se remarque pas. */
export const ARTICLES_DES_TRAITS: {
  readonly stature: Readonly<Partial<Record<ValeurDe<"stature">, string>>>;
  readonly build: Readonly<Partial<Record<ValeurDe<"build">, string>>>;
  readonly skin: Readonly<Partial<Record<ValeurDe<"skin">, string>>>;
} = {
  stature: { short: "une ", below_average: "une ", tall: "une ", very_tall: "une " },
  build: { thin: "une ", lean: "une ", sturdy: "une ", broad: "de ", round: "une " },
  skin: { pale: "un ", fair: "un ", tan: "un ", olive: "un ", brown: "une ", dark: "une ", grey: "une ", green: "une ", red: "une ", scaled: "des " },
};
