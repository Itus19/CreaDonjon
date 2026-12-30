import type { GeneratorData } from "../types";
import { table } from "./ecrire";

/**
 * V4-259 — Le contenu fourni de l'outil « PNJ ». Aucune phrase ne dit le genre
 * de la personne : l'outil n'a pas de sélecteur de genre. La personnalité et la
 * quête se lisent emplacement par emplacement dans la fiche créée : chaque
 * entrée tient seule, sans majuscule ni point quand elle suit un « : ».
 */

export const SECTIONS_PNJ: readonly GeneratorData[] = [
  {
    key: "pnj-nom",
    slots: [
      { key: "prenom", table: "prenoms-pnj" },
      { key: "famille", table: "familles-pnj" },
    ],
    template: "{prenom} {famille}",
  },
  {
    key: "pnj-apparence",
    slots: [
      { key: "silhouette", table: "silhouettes-pnj" },
      { key: "particularite", table: "particularites-pnj" },
    ],
    template: "{silhouette} {particularite}",
  },
  {
    key: "pnj-histoire",
    slots: [
      { key: "origine", table: "origines-pnj" },
      { key: "tournant", table: "tournants-pnj" },
    ],
    template: "{origine} {tournant}",
  },
  {
    key: "pnj-personnalite",
    slots: [
      { key: "registre", table: "registres-pnj" },
      { key: "tic", table: "tics-pnj" },
      { key: "aspiration", table: "aspirations-pnj" },
      { key: "ligne-rouge", table: "lignes-rouges-pnj" },
      { key: "limite", table: "limites-pnj" },
    ],
    template: "Ton : {registre}.\nManie : {tic}.\nAspiration : {aspiration}.\nLigne rouge : {ligne-rouge}.\nPoint faible : {limite}.",
  },
  {
    key: "pnj-quete",
    slots: [
      { key: "objectif", table: "objectifs-pnj" },
      { key: "recompense", table: "recompenses-pnj" },
    ],
    template: "{objectif}\nRécompense : {recompense}.",
  },
];

const mots = (liste: string) => liste.split(/\s+/).filter(Boolean).join("\n");

export const TABLES_PNJ = [
  table(
    "prenoms-pnj",
    mots(`
      Adalric Aline Ambre Anselme Armelle Aubin Aurèle Basile Béatrix Bertille Blanche Brunehaut Camille Candide Casimir
      Céleste Clarence Clovis Colombe Constance Cyprien Damien Delphine Doriane Edmée Élias Éloi Emeric Ermeline Estève
      Eudes Fanélie Faustin Firmin Flore Gaspard Gautier Gisèle Godefroy Guenièvre Hector Héloïse Hilaire Hugon Isaure
      Isidore Jacinthe Josse Judith Lambert Léandre Léonie Lison Lothaire Loup Lucien Mahaut Malo Marceline Maxence
      Mélisande Merlin Milo Morgane Nestor Ninon Noé Octave Odile Olympe Oriane Orso Pénélope Perrin Philippa Prosper
      Quentin Raoul Régine Roch Rosalie Sidonie Sixte Solange Sylvain Tancrède Théa Thibault Tristan Urbain Ursule
      Valentine Victoire Vivien Wandrille Yolande Yvain Zélie Zéphyr`),
  ),
  table(
    "familles-pnj",
    `
      Aigremont
      Bellerive
      Boitard
      Brasdor
      Brindille
      Cailloux
      Cendrelin
      Chaudeau
      Corbières
      Couteau-Tiré
      Crèvecœur
      Dent-de-Loup
      Dubosquet
      Écharde
      Fier-à-Bras
      Foulque
      Gagne-Petit
      Garde-Clos
      Grelot
      Hurlevent
      Jeteclair
      La Ficelle
      Lagarde
      Larivière
      Longuemain
      Malemort
      Marchandot
      Merle
      Mille-Tours
      Moulinet
      Noirétable
      Ormeval
      Paillard
      Pasquier
      Peau-d'Ours
      Pince-sans-Rire
      Quatre-Vents
      Quincaille
      Ravenel
      Rougemont
      Sabot
      Sans-Terre
      Tapedur
      Tranchemer
      Trébuchet
      Va-nu-Pieds
      Verdier
      Vieuxpont`,
  ),
  table(
    "silhouettes-pnj",
    `
      Une grande silhouette voûtée, comme par habitude des portes basses.
      Une carrure de portefaix et des mains d'une délicatesse inattendue.
      Une personne menue, vive, toujours sur la pointe des pieds.
      Une corpulence confortable et une démarche de navire.
      Une minceur d'échalas, noyée dans un manteau trop large.
      Un corps noueux, tanné par trente ans de grand air.
      Une allure de statue : le dos droit, le menton haut, rien qui dépasse.
      Une petite taille et une voix qui remplit la pièce.
      Une silhouette ordinaire, de celles qu'on oublie en se retournant.
      Des épaules larges, un pas léger, l'habitude de se battre.
      Un âge avancé que tout dément, sauf les mains.
      Une jeunesse évidente, cachée sous des vêtements d'adulte.
      Une élégance usée : belle coupe, coudes lustrés, bottes ressemelées.
      Une masse impressionnante, posée sur deux jambes prudentes.
      Des membres trop longs, qui semblent toujours chercher où se ranger.
      Une tenue de travail tachée, retroussée jusqu'aux coudes.
      Une armure dépareillée, entretenue avec amour.
      Des couches et des couches de châles, d'où sortent deux yeux perçants.
      Une robe de voyage couverte de poussière et de poches.
      Une mise impeccable, sauf un détail boutonné de travers.
      Une allure de fouine, qui longe les murs même dans un champ.
      Une rondeur joviale et des pas de danse.
      Un visage taillé à la serpe, sur un corps de roseau.
      Une posture de garde, les pouces dans le ceinturon.
      Un corps couvert de vieux tatouages délavés.
      Des habits de fête, un jour ordinaire.
      Une silhouette encapuchonnée, dont on voit d'abord le sourire.
      Une musculature de forge et un tablier brodé de marguerites.`,
  ),
  table(
    "particularites-pnj",
    `
      Un œil bleu, un œil brun, et l'habitude qu'on lui en parle.
      Une cicatrice barre un sourcil et disparaît dans les cheveux.
      Il lui manque un doigt, jamais perdu de la même façon selon l'histoire racontée.
      Ses cheveux sont tressés de petites clochettes muettes.
      Une odeur de clou de girofle précède chacun de ses pas.
      Ses mains sont tachées d'encre jusqu'aux poignets.
      Une dent en or brille à chaque mensonge, dit-on.
      Un tatouage dépasse du col, et se cache dès qu'on le regarde.
      Ses bottes valent plus que tout le reste de sa tenue.
      Un rat apprivoisé dort dans une de ses poches.
      Sa voix semble venir de quelqu'un d'autre.
      Une brûlure ancienne dessine presque une carte sur son avant-bras.
      Des lunettes rafistolées avec du fil de cuivre tiennent sur son nez par miracle.
      Son rire part dans les aigus et refuse de redescendre.
      Une médaille militaire pend à l'envers sur sa poitrine.
      Ses sourcils ont une vie propre.
      Un foulard rouge ne quitte jamais son cou, même par grande chaleur.
      Son ombre paraît parfois en retard d'un instant.
      Des taches de rousseur couvrent jusqu'à ses oreilles.
      Une canne sculptée l'accompagne, sans que sa jambe en ait besoin.
      Ses poches cliquettent : clefs, billes, ou les deux.
      Une mèche blanche tranche sur le reste de sa chevelure.
      Son nez a été cassé au moins trois fois, dans trois directions.
      Un gant unique couvre toujours sa main gauche.
      Ses yeux ne clignent presque jamais.
      Il y a toujours une plume, une feuille ou une miette dans ses cheveux.
      Un anneau de mariage pend à une chaîne, bien caché.
      Une manche a été refaite dans un tissu d'une autre couleur.
      Une marque de naissance en forme de croissant orne sa joue.
      Un de ses vêtements est à l'envers, et le lui dire serait une erreur.`,
  ),
  table(
    "origines-pnj",
    `
      A grandi sur une péniche, entre deux écluses et trois langues.
      Vient d'une famille de fossoyeurs où l'on plaisantait beaucoup à table.
      A passé son enfance dans les cuisines d'un château, sous les tables.
      A huit frères et sœurs, et fut la seule tête de la maison à apprendre à lire.
      A suivi une troupe de théâtre, un soir de pluie, à l'âge de sept ans.
      Vient d'un village que les cartes récentes ne montrent plus.
      A étudié trois ans dans une académie de magie, sans jamais allumer une bougie.
      A gardé des chèvres jusqu'à vingt ans, et les regrette parfois.
      A vu le jour pendant un siège, dans une cave pleine de pommes.
      A grandi dans un temple, avec plus de règles que de repas.
      Descend d'une noblesse ruinée, qui a gardé les manières et vendu les couverts.
      A servi dix ans dans une armée qui n'existe plus.
      A appris le métier chez un oncle qui n'en était pas un.
      Vient d'une île où tout le monde est cousin, et fâché.
      A grandi dans la rue, et sait encore où dormir au sec.
      Vient d'une longue lignée de contrebande, honnête à sa façon.
      A traversé le désert avec une caravane, à l'âge de six ans.
      A vécu chez une tante apothicaire, qui testait ses remèdes en famille.
      Vient d'une ferme isolée, où l'on parlait surtout au chien.
      A passé sa jeunesse à recopier des livres interdits, donc à les lire.
      A grandi au pied d'un gibet, dont ses parents tenaient l'auberge.
      Vient d'un clan nain par adoption, et en a gardé l'accent.
      A servi de page à une dame célèbre, et n'en dit que du bien, trop vite.
      A connu la mer avant la terre ferme, et marche encore comme sur un pont.
      Ses parents chassaient les primes, plus souvent absents que riches.
      A grandi dans une mine, et trouve toujours le soleil un peu excessif.`,
  ),
  table(
    "tournants-pnj",
    `
      A tout quitté le jour où une lettre est arrivée, quinze ans trop tard.
      A perdu sa maison dans un incendie dont la cause reste discutée.
      A sauvé une inconnue de la noyade, et n'a plus jamais payé d'impôts.
      A témoigné contre une guilde, puis a changé de nom.
      A gagné une fortune aux dés, et l'a reperdue avant l'aube.
      A vu un dragon de près, et en parle comme d'un premier amour.
      A pris la place de quelqu'un lors d'un appel, et n'a jamais corrigé l'erreur.
      A aimé quelqu'un du mauvais camp, pendant toute une guerre.
      A trouvé dans un mur un coffret qu'il aurait mieux valu laisser fermé.
      A passé deux ans en prison pour le crime d'un frère.
      A enterré un compagnon de route, et porte encore son sac.
      A fait une promesse à une mourante, et n'a toujours pas pu la tenir.
      A dénoncé un ami par peur, et cherche depuis à se racheter.
      A survécu à une épidémie, et n'aime pas qu'on parle de miracle.
      A battu un noble en duel, à la surprise générale, la sienne comprise.
      A perdu la foi un matin, sans bruit, et continue d'aller au temple.
      A reçu une dette en héritage, avec les intérêts.
      A guidé une expédition dont personne d'autre n'est revenu.
      A passé une nuit entière parmi les morts d'un champ de bataille, et en est sorti d'assez mauvaise humeur.
      A volé une relique, l'a rendue, puis a regretté les deux.
      A rencontré une fée dans un bois, et a oublié ce qui fut convenu.
      A refusé un pot-de-vin, et sa carrière s'est arrêtée là.
      A eu un enfant, et tout le reste a changé de place.
      A mis au point une invention, que quelqu'un d'autre a signée.
      A mené une grève, l'a gagnée, et ne trouve plus d'embauche.
      A prédit une catastrophe ; personne n'a écouté, puis tout le monde a accusé.`,
  ),
  table(
    "registres-pnj",
    `
      familier
      soutenu
      bourru
      onctueux
      militaire
      rêveur
      sec
      enjoué
      sentencieux
      murmuré
      moqueur
      maternel
      pompeux
      hésitant
      chantant
      laconique
      théâtral
      savant
      méfiant
      cru
      cérémonieux
      las
      pressé
      candide
      fleuri
      grinçant
      paternaliste
      complice
      solennel
      plaintif`,
  ),
  table(
    "tics-pnj",
    `
      finit toujours par « et voilà tout »
      fait craquer ses doigts avant de répondre
      parle de soi à la troisième personne quand la colère monte
      compte les gens dans la pièce, à mi-voix
      cite des proverbes qui n'existent pas
      tapote trois fois le bois avant de promettre
      renifle avant de mentir
      répète le dernier mot de ses phrases, ses phrases
      caresse une moustache absente
      donne un surnom à tout le monde, et s'y tient
      regarde par-dessus l'épaule de qui lui parle
      ramasse les miettes en discutant
      baisse la voix pour les choses sans importance
      s'excuse auprès des meubles
      fait tourner une pièce entre ses doigts
      rit avant la fin de ses propres blagues
      nettoie ses ongles avec la pointe d'un couteau
      invoque une grand-mère à l'appui de chaque argument
      ferme un œil pour réfléchir
      traduit ses phrases dans une langue que personne n'a demandée
      sifflote quand la situation devient grave
      note tout dans un minuscule carnet
      goûte les choses avant de les identifier
      frissonne quand on prononce un chiffre impair
      jure par des divinités oubliées
      arrange les objets par taille pendant qu'on lui parle
      ne prononce jamais le nom d'une certaine ville
      claque la langue pour marquer son accord
      répond à chaque question par une autre
      salue les chats, jamais les chiens`,
  ),
  table(
    "aspirations-pnj",
    `
      retrouver une sœur partie il y a dix ans
      racheter la maison de famille
      voir la mer une fois avant la fin
      faire reconnaître une vieille injustice
      ouvrir une école pour les enfants du quartier
      écrire un livre que quelqu'un lira
      cuisiner un jour pour une reine
      quitter le métier sans quitter ses amis
      reposer un jour sous son vrai nom
      gagner le concours de tartes, enfin
      apprendre à lire avant l'hiver
      rembourser jusqu'à la dernière pièce
      prouver que la légende du village est vraie
      prendre la tête de la guilde
      planter une forêt là où il y en avait une
      vivre une aventure, une seule, et rentrer dîner
      marier ses enfants loin de la guerre
      composer une chanson que les gens fredonneront
      retrouver la recette de sa grand-mère
      obtenir le pardon d'un ami
      parler un jour avec un dragon, poliment
      faire tomber un homme puissant
      dormir une nuit entière
      revoir le pays natal sans s'y faire arrêter
      découvrir qui étaient ses parents
      posséder un cheval à soi
      devenir célèbre, peu importe pourquoi
      finir la tour commencée par son père
      ne plus jamais avoir faim
      transmettre son métier à quelqu'un de confiance`,
  ),
  table(
    "lignes-rouges-pnj",
    `
      ne jamais livrer quelqu'un au guet
      ne jamais lever la main sur un enfant
      ne jamais revenir sur une parole donnée
      ne jamais voler plus pauvre que soi
      ne jamais prêter d'argent à la famille
      ne jamais abandonner une bête blessée
      ne jamais toucher à la magie des morts
      ne jamais trahir le secret d'une confession
      ne jamais servir de nouveau sous un drapeau
      ne jamais mentir à sa mère
      ne jamais laisser une dette de sang sans réponse
      ne jamais boire avec un ennemi
      ne jamais brûler un livre
      ne jamais refuser le gîte à qui le demande
      ne jamais vendre la terre des ancêtres
      ne jamais empoisonner qui que ce soit
      ne jamais laisser accuser quelqu'un à sa place
      ne jamais travailler pour des esclavagistes
      ne jamais profaner une tombe
      ne jamais frapper dans le dos
      ne jamais couper le vin
      ne jamais dire à qui l'on doit la vie
      ne jamais rompre le pain avec un parjure
      ne jamais abandonner son équipe
      ne jamais négocier avec les démons, même pour rire
      ne jamais séparer une famille`,
  ),
  table(
    "limites-pnj",
    `
      la vue du sang
      les espaces clos
      les flatteries, qui marchent à tous les coups
      le bruit des chaînes
      les araignées, même petites
      un verre de trop, dès le deuxième
      les enfants qui pleurent
      le jeu, dès qu'on sort des cartes
      l'eau profonde
      les questions sur son passé
      les beaux parleurs
      la solitude, passé la nuit tombée
      les chiens
      l'autorité, surtout en uniforme
      une curiosité qui l'emporte toujours
      le feu
      une fierté mal placée
      les pâtisseries
      le silence prolongé
      les larmes d'autrui
      le vide et les échelles
      les défis lancés en public
      le moindre éclat de magie
      les adieux
      l'odeur des infirmeries
      un prénom, qu'il vaut mieux ne pas prononcer`,
  ),
  table(
    "objectifs-pnj",
    `
      Retrouver un frère parti vendre une mule et jamais revenu.
      Rattraper une lettre avant qu'elle n'arrive à destination.
      Escorter une charrette dont il ne faut pas demander le contenu.
      Découvrir qui empoisonne le puits, une nuit sur trois.
      Récupérer un anneau de mariage gagé dans un tripot.
      Convaincre un vieux dragon de déplacer sa sieste.
      Trouver une remplaçante pour un duel, demain à l'aube.
      Débarrasser la cave de quelque chose qui chante.
      Prouver l'innocence d'une apprentie accusée de vol.
      Ramener une cloche volée au clocher, sans la faire sonner.
      Cueillir une fleur qui ne pousse que sur une tombe précise.
      Suivre un époux qui sort chaque nuit, et n'en rien dire au quartier.
      Livrer un gâteau intact, de l'autre côté d'un champ de bataille.
      Retrouver le propriétaire d'un bras, encore gantelé.
      Négocier la trêve de deux familles avant un mariage.
      Voler un portrait compromettant pendant un bal.
      Accompagner un pèlerinage dont les trois derniers guides ont disparu.
      Découvrir pourquoi les bêtes refusent de traverser le pont.
      Retrouver une enfant partie « vivre avec les fées ».
      Démasquer le fantôme du théâtre, ou l'engager.
      Rendre un livre à une bibliothèque, avec quatre-vingts ans de retard.
      Traquer la bête qui ne tue que les moutons noirs.
      Obtenir la signature d'un seigneur qui ne reçoit personne.
      Mettre la main sur la recette d'une brasserie rivale.
      Délivrer une prisonnière avant qu'on ne découvre son vrai nom.
      Remonter une épave avant l'autre équipage.
      Faire avouer à un juge un verdict acheté.
      Enterrer un ami là où il l'avait demandé, au sommet du col.
      Garder une maison pendant trois nuits, sans ouvrir à personne.
      Retrouver une chanson dont il ne reste qu'un couplet.
      Capturer vivante une poule très rapide, et peut-être maudite.
      Percer le secret de la nouvelle taxe sur les fenêtres.`,
  ),
  table(
    "recompenses-pnj",
    `
      une bourse de pièces d'argent, comptées deux fois
      le gîte et le couvert à vie, ou presque
      une carte ancienne dont un coin a été arraché
      un service, à réclamer n'importe quand
      une lame de famille, qui n'a pas servi depuis deux guerres
      le nom d'une personne bien placée
      un cheval solide, au caractère discutable
      une potion à l'étiquette effacée
      une part dans une affaire presque honnête
      un secret sur quelqu'un du conseil
      un bijou de valeur moyenne et de grande importance
      une lettre de recommandation, sincère
      l'accès à une bibliothèque fermée au public
      un tonneau de la meilleure cuvée
      l'effacement d'une dette
      un passage gratuit vers n'importe quel port
      une clef, sans la serrure
      un parchemin que personne au village ne sait lire
      un chiot de très bonne lignée
      la reconnaissance éternelle, et un jambon
      une place d'honneur au prochain banquet
      un manteau de voyage doublé de fourrure
      une petite maison au bord de la rivière, à retaper
      un titre honorifique, valable dans deux rues
      les outils d'un maître artisan
      le droit de chasse sur un domaine
      un chapeau remarquable
      une pierre qui reste tiède en toute saison`,
  ),
];
