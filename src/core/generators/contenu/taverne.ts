import type { GeneratorData } from "../types";
import { table, tableDAdjectifs, tableParPalier } from "./ecrire";

/** V4-259 — Le contenu fourni de l'outil « Taverne ». Prix calés sur la fiche « Train de vie » du SRD 2024 (chope de bière 4 pc, repas de 1 pc à 6 pa, vin fin 10 po). */

const paliersDuMenu = (prefixe: string, tableKey: string) =>
  (
    [
      ["simple", "{wealth_below}"],
      ["moyen", "{wealth}"],
      ["cher", "{wealth_above}"],
    ] as const
  ).map(([suffixe, target]) => ({ key: `${prefixe}-${suffixe}`, table: tableKey, tier: { axis: "wealth", match: "exact" as const, target } }));

const boissons = (key: string, tableKey: string) => ({ key, table: tableKey, count: 4, tier: { axis: "wealth", match: "exact" as const, target: "{wealth}" } });

export const SECTIONS_TAVERNE: readonly GeneratorData[] = [
  {
    key: "taverne-nom",
    slots: [
      { key: "mot", table: "mots-tavernes" },
      { key: "adjectif", table: "adjectifs-tavernes", tier: { axis: "mot", match: "exact", fromSlot: true } },
    ],
    template: "{mot} {adjectif}",
  },
  {
    key: "taverne-etablissement",
    slots: [
      { key: "ambiance", table: "ambiance-taverne-{zone}" },
      { key: "patron", table: "patrons-taverne-{wealth}" },
    ],
    template: "{ambiance} {patron}",
  },
  {
    key: "taverne-apparence",
    slots: [
      { key: "exterieur", table: "exterieurs-tavernes" },
      { key: "detail", table: "details-tavernes" },
    ],
    template: "{exterieur} {detail}",
  },
  {
    key: "taverne-histoire",
    slots: [
      { key: "proprietaire", table: "proprietaires-tavernes" },
      { key: "quartier", table: "quartiers-tavernes" },
    ],
    template: "{proprietaire} {quartier}",
  },
  {
    key: "taverne-chambre",
    slots: [
      { key: "chambre", table: "chambres-taverne-{wealth}" },
      { key: "detail", table: "details-chambres" },
    ],
    template: "{chambre} {detail}",
  },
  {
    key: "taverne-menu",
    slots: [
      ...paliersDuMenu("entree", "entrees-tavernes"),
      ...paliersDuMenu("plat", "plats-tavernes"),
      ...paliersDuMenu("dessert", "desserts-tavernes"),
      boissons("boisson-alcool", "boissons-alcool-tavernes"),
      boissons("boisson-sans-alcool", "boissons-sans-alcool-tavernes"),
    ],
    template: [
      "Entrées\n{entree-simple}\n{entree-moyen}\n{entree-cher}",
      "Plats\n{plat-simple}\n{plat-moyen}\n{plat-cher}",
      "Desserts\n{dessert-simple}\n{dessert-moyen}\n{dessert-cher}",
      "Boissons avec alcool\n{boisson-alcool}",
      "Boissons sans alcool\n{boisson-sans-alcool}",
    ].join("\n\n"),
  },
];

export const TABLES_TAVERNE = [
  tableParPalier("mots-tavernes", {
    m: `
      Le Cerf
      Le Sanglier
      Le Renard
      Le Corbeau
      Le Dragon
      Le Griffon
      Le Hibou
      Le Poney
      Le Chaudron
      Le Tonneau
      Le Bouclier
      Le Fanal
      Le Tabouret
      Le Gobelin
      Le Blaireau
      Le Crapaud
      Le Coq
      Le Marteau
      Le Cochon
      L'Ours
      L'Âne
      Le Jambon
      Le Chapeau
      Le Basilic`,
    f: `
      La Barrique
      La Chope
      La Licorne
      La Sirène
      La Chouette
      La Louve
      La Marmite
      La Lanterne
      La Couronne
      La Hache
      La Vouivre
      La Truie
      La Carpe
      La Mule
      La Cheminée
      La Pipe
      La Cuillère
      La Vache
      La Belette
      La Mimique
      La Tourte
      L'Oie
      L'Étoile
      L'Enclume`,
  }),
  tableDAdjectifs(
    "adjectifs-tavernes",
    `
      écarlate
      vert / verte
      noir / noire
      doré / dorée
      argenté / argentée
      rouge
      borgne
      boiteux / boiteuse
      hilare
      tranquille
      assoiffé / assoiffée
      chaleureux / chaleureuse
      endormi / endormie
      insomniaque
      percé / percée
      cabossé / cabossée
      généreux / généreuse
      têtu / têtue
      bavard / bavarde
      muet / muette
      dansant / dansante
      joyeux / joyeuse
      grincheux / grincheuse
      errant / errante
      volant / volante
      fumant / fumante
      sans tête
      du voyage
      des Trois Routes
      à deux queues
      en goguette
      en colère
      de minuit
      du Bout du monde
      qui louche
      qui doit de l'argent
      presque honnête
      au repos
      ivre
      enchanté / enchantée`,
  ),

  table(
    "ambiance-taverne-bourg",
    `
      Quelques tables de bois brut, un feu qui tire mal et des habitudes vieilles de trente ans.
      Tout le bourg s'y retrouve à la tombée du jour, et tout le bourg se tait quand une tête nouvelle entre.
      On y joue aux dés pour des haricots, avec le sérieux d'un tribunal.
      Un chien énorme dort en travers du seuil : on l'enjambe, on ne le réveille pas.
      La salle sent la soupe, la laine mouillée et le fromage de quelqu'un.
      Les nouvelles du monde y arrivent avec trois semaines de retard et beaucoup d'embellissements.
      Une seule grande table, où l'on s'assoit à côté de qui l'on peut.
      Des outils attendent près de la porte : ici, on vient droit des champs.
      Une vielle passe de main en main, et chaque main sait la même chanson.
      Le comptoir sert aussi de relais de poste, de tribunal et, le jour du marché, de table à découper.
      Les poules entrent, font le tour et ressortent, comme tout le monde.
      Une ardoise liste les dettes de chacun, bien en vue, pour encourager.
      Le silence y est confortable, seulement coupé par le tic-tac d'une horloge fausse.
      On y fête ce soir une naissance, ou peut-être une vache : personne n'est sûr.
      Deux familles fâchées occupent chacune son mur et se passent le sel par un tiers.
      Le feu est au centre, les bancs autour, et les histoires font le reste.
      Un concours de tartes vient de finir, et le résultat est contesté.
      Il y fait sombre, chaud et un peu collant.`,
  ),
  table(
    "ambiance-taverne-ville",
    `
      Des gens de métier y finissent la journée, chaque corporation à sa table.
      Ça parle fort, ça parle vite, et surtout de ce que coûte le pain.
      Une troupe de passage a poussé trois tables pour se faire une scène.
      Le guet y boit gratis, ce qui explique le calme et la mauvaise humeur du comptoir.
      On s'y presse coude à coude, et une bourse mal fermée n'y passe pas la soirée.
      Des alcôves à rideaux longent le mur du fond : on y signe plus de contrats qu'au tribunal.
      Un tableau d'annonces couvre tout un mur, entre offres d'emploi et chats perdus.
      Les paris sur la course de rats du soir sont ouverts jusqu'à la cloche.
      Quelqu'un gratte un luth près de l'escalier, sans jamais finir un morceau.
      La salle est bruyante, bien éclairée, et l'on y mange mieux qu'elle n'en a l'air.
      Des clercs de notaire jouent aux cartes avec des porteurs de charbon, et perdent.
      Un débat politique occupe la moitié de la salle ; l'autre moitié prend les paris.
      On y vient pour les ragots, et la bière sert d'excuse.
      Des caravanes font halte dans la cour, et quatre langues se mélangent au comptoir.
      Tout le monde semble attendre quelqu'un, et regarde la porte à chaque courant d'air.
      Les soirs d'énigmes, on n'entend plus que les plumes et les accusations de tricherie.
      Une fresque de bataille orne le plafond ; la clientèle y a ajouté des moustaches.
      La maison coupe la bière, mais avec une si belle franchise qu'on lui pardonne.`,
  ),
  table(
    "ambiance-taverne-capitale",
    `
      On y croise dans la même heure une ambassade, une voleuse à la tire et leur avocat commun.
      Le service glisse entre les tables sans un bruit et retient tous les visages.
      Trois étages de galeries donnent sur une salle où l'on vient surtout pour être vu.
      Un quatuor joue derrière un paravent, au cas où l'on voudrait parler sans être entendu.
      Des portraits de têtes célèbres couvrent les murs, presque tous signés, quelques-uns authentiques.
      On y parle six langues, et la monnaie de onze pays y a cours, à un taux scandaleux.
      Le moindre tabouret s'y réserve trois jours à l'avance.
      Des gens de cour y jouent aux gens simples, et paient le double pour l'illusion.
      Les espions y ont leurs habitudes, et même leur table, marquée « réservé aux espions ».
      Une verrière laisse tomber la lumière des lampes de la rue jusque dans les verres.
      Ici, la mode change toutes les semaines ; cette semaine, on boit debout.
      On y lit les gazettes du matin à voix haute, avec les corrections de la salle.
      La jeunesse des académies refait le monde au fond ; le monde, à l'entrée, demande une table.
      Un héraut annonce les plats, et l'on applaudit les sauces.
      La foule y est si dense qu'on s'y perd, ce qui arrange bien du monde.
      Un magicien de salle rallume les bougies d'un claquement de doigts, contre pourboire.
      Le décor imite une caverne de dragon ; les prix aussi.
      On y ferme les yeux sur beaucoup de choses, et l'on compte ces choses sur la note.`,
  ),

  table(
    "patrons-taverne-modeste",
    `
      Au comptoir, une personne bourrue aux avant-bras de forge, qui sert sans un mot et n'oublie rien.
      La maison est tenue par un couple qui se dispute en rimes.
      Derrière le comptoir, une matriarche halfeline juchée sur une caisse règle tout d'un regard.
      Qui tient la maison a perdu l'ouïe d'un côté, et choisit lequel selon la question.
      Un ancien soldat tient le comptoir et compte encore les gens qui entrent.
      Une aubergiste au rire énorme tutoie tout le monde, y compris le clergé.
      Le service est assuré par cinq enfants d'une même famille, dont une seule sait compter.
      Un orc très doux essuie la même chope depuis le début de la soirée.
      Une vieille personne fait crédit à tout le monde et tient ses comptes avec des nœuds sur une corde.
      La maison appartient à une veuve qui parle de feu son mari au présent.
      Un nain y brasse lui-même, et prend toute critique pour une déclaration de guerre.
      Une ex-pirate repentie sert à boire ; son perroquet, lui, ne s'est pas repenti.
      On paie d'avance : la tenancière a trop vu partir de gens par la fenêtre.
      Un cuisinier sans salaire paie ici une dette de jeu, une soupe après l'autre.
      Une gnome inventive a remplacé le personnel par un système de poulies, qui marche parfois.
      L'aubergiste écoute tout, répète tout, et s'étonne qu'on ne lui dise plus rien.`,
  ),
  table(
    "patrons-taverne-correcte",
    `
      Une hôtesse affable retient votre prénom, votre plat et ce que vous n'avez pas voulu dire.
      Le patron, tiré à quatre épingles, présente chaque plat comme un parent proche.
      Deux sœurs tiennent la maison : l'une accueille, l'autre met dehors.
      Une tieffeline au tablier impeccable surveille la salle dans le reflet des verres.
      Le comptoir est à un ancien barde, qui offre un verre contre une histoire inédite.
      Une cheffe de cuisine sort parfois de ses fourneaux pour regarder qui n'a pas fini.
      La maison est tenue par une coopérative : chaque décision passe au vote, même le sel.
      Un elfe y travaille « en attendant autre chose », depuis cent quarante ans.
      Une ancienne aventurière tient les lieux, et ses trophées servent de portemanteaux.
      La gérance est naine, exacte à la pièce près, et généreuse une fois les comptes justes.
      Un aubergiste philosophe pose une question avec chaque addition.
      Une femme à la voix basse mène la salle ; quand elle se tait, tout le monde se tait.
      Le patron goûte tout ce qui sort de cuisine, et sa ceinture en témoigne.
      Une jeune personne vient d'hériter du lieu et fait semblant de savoir comment il marche.
      Une drakéide à la patience légendaire garde les bagages et les secrets, au même tarif.
      Le personnel porte un uniforme, sauf la patronne, qu'on prend toujours pour une cliente.`,
  ),
  table(
    "patrons-taverne-reputee",
    `
      Un maître d'hôtel glacial évalue vos bottes avant de vous trouver une table.
      La propriétaire ne descend que pour saluer les têtes couronnées, et les cuisiniers.
      Une sommelière aveugle reconnaît un cru au bruit qu'il fait dans le verre.
      Le chef, célèbre dans trois royaumes, a refusé de servir deux de leurs rois.
      Une elfe élégante tient le registre des réservations, plus disputé qu'un trône.
      La direction est inconnue : on laisse ses remarques dans une boîte d'argent, et l'on reçoit des réponses.
      Un ancien espion dirige le service ; personne n'a jamais attendu son manteau.
      Une dynastie tient la maison depuis neuf générations, et le rappelle à la première occasion.
      Un gnome en gants blancs prépare les mélanges comme on désamorce un piège.
      La patronne connaît le secret de chaque table, et n'en a jamais vendu un seul.
      Un concierge à qui rien n'est impossible demande seulement « pour quelle heure ? ».
      Une ancienne duchesse ruinée tient la maison, plus duchesse que jamais.
      Une cheffe tieffeline flambe les desserts du bout des doigts, sous les bravos.
      Un génie lié à la cave conseille les vins, avec un parti pris pour les années de liberté.
      Une armée de serveurs identiques fait le service ; des jumeaux, assure la maison.
      Le propriétaire dîne chaque soir dans sa propre salle, et paie sa note en grognant.`,
  ),

  table(
    "exterieurs-tavernes",
    `
      Une bâtisse à colombages qui penche vers la rue, comme pour écouter.
      Une longue maison basse au toit de chaume, piquée de fleurs folles.
      Un ancien moulin dont la roue tourne encore, sans rien moudre.
      Trois maisons réunies en une, dont aucun plancher n'est à la même hauteur.
      Une façade de pierre grise mangée par le lierre jusqu'aux fenêtres.
      Une coque de navire retournée, calée sur des murs de galets.
      Une vieille tour de guet, à laquelle on a ajouté des balcons sans demander à personne.
      Une grange immense, repeinte d'un rouge qui a bavé sur les pavés.
      Une cave voûtée, où l'on descend par un escalier que la pluie connaît bien.
      Une maison étroite de quatre étages, chacun un peu plus large que celui du dessous.
      Une ancienne chapelle, dont les vitraux montrent maintenant des buveurs heureux.
      Un pont couvert, avec la rivière sous le plancher et des trappes pour la pêche.
      Un bâtiment tout neuf qui sent encore la résine et la dette.
      Une bâtisse noircie par un incendie, réparée avec du bois d'une autre couleur.
      Une maison bâtie autour d'un chêne, qui traverse la salle et le toit.
      Une cour pavée entourée de galeries, avec un puits au milieu.
      Un relais trapu, aux murs épais, qui a tenu deux sièges et le raconte.
      Une roulotte géante qui a perdu ses roues, et s'est fait une raison.
      Une façade fraîchement chaulée, déjà décorée par la jeunesse du coin.
      Une demeure de maître trop grande, dont la moitié des volets reste fermée.
      Une cabane sur pilotis, reliée à la route par une passerelle qui grince.
      Une maison troglodyte, où seule la cheminée dépasse de la colline.`,
  ),
  table(
    "details-tavernes",
    `
      L'enseigne a été volée si souvent qu'on l'a peinte à même le mur.
      Une hache est plantée dans la porte ; chacun a sa version de l'histoire.
      Une lanterne bleue brûle à toute heure à l'étage, et personne n'en parle.
      Le perron est usé en son milieu par des générations de sorties difficiles.
      Une rangée de bottes dépareillées sert de pots de fleurs.
      Un corbeau perché sur l'enseigne salue la clientèle fidèle par son nom.
      On a gravé sur le linteau : « Laissez vos querelles, prenez une chaise ».
      Un anneau de fer trop grand pour un cheval est scellé près de l'entrée.
      Des marques de griffes montent jusqu'au premier étage.
      Un banc de pierre porte une plaque au nom d'une personne « presque héroïque ».
      Une girouette en forme de dragon indique le nord, toujours le nord.
      Des dizaines de clefs pendent à l'auvent et tintent au vent.
      La porte est énorme, et une seconde, minuscule, s'ouvre dans la première.
      Un abreuvoir fume doucement, même en plein hiver.
      Un chat à trois pattes garde l'entrée et prélève sa part.
      Une fenêtre murée porte encore, à la craie, un compte de jours.
      Une cloche de navire annonce les plats, les bagarres et les naissances.
      Les volets sont peints de scènes de bataille où tout le monde sourit.
      Un nain de jardin monte la garde ; à y regarder de près, c'est un nain, qui fait la sieste.
      Une affiche « Recherché » a été soigneusement découpée autour du visage.
      Une échelle va de la gouttière à la lucarne, bien pratique pour qui sait.
      Une odeur de pain chaud se sent jusqu'au bout de la rue.`,
  ),

  table(
    "proprietaires-tavernes",
    `
      La maison a été gagnée aux cartes, et la personne qui l'a perdue y prend toujours son petit déjeuner.
      Elle a été achetée avec le butin d'une unique et très mauvaise aventure.
      Le lieu passe d'aînée en aînée depuis six générations, et la septième veut devenir barde.
      Les murs appartiennent à un temple, qui réclame son loyer en bière.
      Tout a été reconstruit après un incendie, payé par une main anonyme.
      La tenue de la maison est une peine de justice : encore onze ans à servir.
      Le titre de propriété a deux signatures, et la deuxième vient d'arriver en ville.
      L'endroit a longtemps servi de cache à une bande ; on jure aujourd'hui n'en rien savoir.
      On a ouvert ici par amour, on a continué par habitude, et l'on ne s'en plaint pas.
      Une prêteuse sur gages en possède la moitié, celle où se trouve la porte.
      Le lieu fut une école ; on y corrige encore la grammaire des chansons.
      La maison a été léguée par une cliente reconnaissante, à la surprise de ses enfants.
      Trois compagnons d'armes l'ont fondée ; un seul est encore là, les deux autres ont leur chope au mur.
      Elle a changé de nom quatre fois, toujours juste avant une visite du guet.
      Une recette secrète a fait sa fortune, et une rivale en offre le double chaque année.
      Un fantôme figure au contrat de vente, à la ligne « meubles ».
      Le fonds a été payé en une fois, en pièces d'un royaume qui n'existe plus.
      La propriétaire d'avant est partie chercher du vin à la cave, il y a sept ans.
      La maison a été le quartier d'une compagnie mercenaire, qui y garde une ardoise célèbre.
      Une guilde a tenté de la racheter trois fois ; la troisième, les fenêtres ont cassé.`,
  ),
  table(
    "quartiers-tavernes",
    `
      Le voisinage la défendrait contre une armée, et l'a d'ailleurs déjà fait.
      Le temple d'en face prie pour sa fermeture, et envoie y chercher son vin.
      On y règle les disputes du quartier avant que le guet ne s'en mêle.
      La boulangerie d'à côté lui livre son pain, et ne lui adresse plus la parole.
      C'est là qu'on apporte les lettres à qui n'a pas d'adresse.
      Les enfants du coin sont persuadés que la cave mène ailleurs.
      Une taverne rivale, de l'autre côté de la place, recopie sa carte chaque semaine.
      On y a caché des gens pendant les troubles, et personne n'a oublié lesquels.
      Le guet y passe deux fois par nuit, et reste longtemps la deuxième.
      Le marché s'y prolonge jusqu'au soir, et les prix y sont plus honnêtes qu'à l'étal.
      Les mariages du quartier y finissent tous, y compris ceux qu'on n'aurait pas dû célébrer.
      Une collecte y circule chaque mois pour une famille du quartier, sans qu'on la nomme.
      Les gens bien changent de trottoir, puis reviennent par la cour.
      On murmure que la moitié des rumeurs de la région y sont fabriquées sur commande.
      Le lavoir est derrière : tout s'y sait avant même d'arriver au comptoir.
      Une corporation y tient ses assemblées, et ses banquets, qui durent plus longtemps.
      Le quartier se plaint du bruit, sauf les soirs où il en fait partie.
      Depuis l'affaire du puits, on n'y boit plus que de la bière.
      Les marchands de passage la recommandent, contre une petite remise.
      Elle est la seule du coin à servir sans demander d'où l'on vient.`,
  ),

  table(
    "chambres-taverne-modeste",
    `
      Un dortoir de huit paillasses, séparées par des draps et beaucoup de discrétion.
      Une soupente où l'on ne tient debout qu'au milieu.
      Un lit de sangles, une couverture qui gratte et un clou pour le manteau.
      Une chambre sans fenêtre, juste au-dessus de la cuisine : on y dort au chaud et au chou.
      Un coin de grenier à foin, avec une échelle qu'on retire la nuit.
      Une couchette à trois étages, dont celui du milieu est le moins mauvais.
      Une pièce minuscule dont la porte ne ferme qu'avec une chaise.
      Un matelas de paille propre, posé sur des caisses marquées « fragile ».
      Une chambre partagée avec quelqu'un qui dort déjà, tout habillé.
      Un ancien cellier blanchi à la chaux, frais l'été, glacial le reste du temps.
      Un lit trop court et un oreiller qui a visiblement une histoire.
      Un hamac tendu entre deux poutres, avec vue sur la salle commune.`,
  ),
  table(
    "chambres-taverne-correcte",
    `
      Une chambre claire, un lit ferme, des draps propres et une cruche d'eau tiède.
      Un grand lit à deux places, un coffre à cadenas et un tapis usé mais franc.
      Une pièce mansardée, avec une lucarne d'où l'on voit toute la rue.
      Un lit à couette de plumes, un petit poêle et du bois compté.
      Deux lits jumeaux, une table pour écrire et une lampe pleine.
      Une chambre lambrissée qui sent la cire, au bout d'un couloir calme.
      Un lit clos à portes coulissantes, bien chaud, un peu étroit pour deux.
      Une chambre d'angle, avec deux fenêtres et deux façons de partir.
      Un baquet derrière un paravent, et l'eau chaude comprise jusqu'à la cloche du soir.
      Une pièce simple où chaque objet a son crochet, et son étiquette.
      Une chambre au plafond bas, fleurs séchées et courtepointe cousue main.
      Un lit solide, une vraie serrure et un pot de chambre d'un goût discutable.`,
  ),
  table(
    "chambres-taverne-reputee",
    `
      Une suite tendue de soie, avec un salon, une cheminée et du vin déjà débouché.
      Un lit à baldaquin si haut qu'on y monte par un marchepied.
      Une chambre dont le plafond peint montre les étoiles à leur place exacte de ce soir.
      Une alcôve, un bain de marbre et de l'eau chaude à toute heure, par un procédé gnome.
      Un appartement entier, avec une antichambre pour les gardes et une autre pour les excuses.
      Une chambre rendue muette par un charme : on n'y entend que son propre cœur.
      Un lit de plumes d'eider, trois sortes d'oreillers et une carte pour les choisir.
      Un balcon privé au-dessus des jardins, et le petit déjeuner qui y apparaît.
      Une pièce lambrissée d'ébène, un bureau garni, de la cire et un sceau neutre.
      Une chambre où les bougies s'allument à votre entrée et baissent quand vous bâillez.
      Un lit rond, des miroirs partout et un livre d'or très embarrassant.
      La chambre où une reine a dormi, dit la plaque ; le mobilier n'a pas bougé depuis.`,
  ),
  table(
    "details-chambres",
    `
      Sous le lit, quelqu'un a gravé une date et deux initiales.
      Une latte du plancher sonne creux.
      Le toit voisin est facile à rejoindre.
      On entend chaque mot dit dans la pièce d'à côté.
      Un livre oublié a des passages soulignés.
      La clef ouvre aussi une autre porte de l'étage.
      Un tableau suit du regard, mais seulement quand on ment.
      Une odeur de lavande couvre à peine autre chose.
      Un message plié cale un pied de meuble.
      Le chat de la maison a ses habitudes sur l'oreiller, et n'en changera pas.
      Une tache sombre a été cachée sous une descente de lit.
      Un petit miroir est tourné contre le mur ; mieux vaut demander avant de le retourner.
      Une bougie neuve attend au chevet, avec un briquet et une prière.
      Quelqu'un a laissé une chaussette, une seule, et très belle.
      Le verrou est tout neuf, l'encadrement a été réparé.
      Une petite cloche porte l'étiquette « ne pas sonner ».
      Des enfants ont dessiné un monstre sur le mur, avec beaucoup de détails.
      Au moindre mouvement, tout grince une mélodie que l'on finit par reconnaître.
      Une bassinoire encore chaude attend sous les couvertures.
      Un courant d'air vient d'un mur plein.`,
  ),

  tableParPalier("entrees-tavernes", {
    modeste: `
      Quignon de pain frotté à l'ail | 1 pc
      Bouillon d'os de la veille | 2 pc
      Soupe aux orties | 3 pc
      Oignons confits au vinaigre | 4 pc
      Tartine de saindoux et gros sel | 5 pc
      Harengs marinés de la barrique | 6 pc
      Radis, beurre et courage | 7 pc
      Œufs durs à la saumure | 8 pc
      Soupe du jour, sans préciser lequel | 9 pc`,
    correcte: `
      Velouté de potiron aux châtaignes | 12 pc
      Salade de lentilles aux lardons | 13 pc
      Tarte fine aux poireaux | 14 pc
      Fromage de chèvre chaud au miel | 15 pc
      Terrine de lapin aux pruneaux | 16 pc
      Champignons farcis aux noix | 17 pc
      Saucisson de sanglier et cornichons | 18 pc
      Friture de petits poissons | 19 pc
      Omelette aux cèpes | 2 pa`,
    reputee: `
      Asperges blanches, sauce mousseline | 6 pa
      Saumon fumé au bois de cerisier | 7 pa
      Carpaccio de cerf aux baies de genièvre | 8 pa
      Huîtres sur lit de glace magique | 9 pa
      Œuf de caille en nid de truffe | 11 pa
      Foie gras poêlé aux figues | 12 pa
      Bisque de homard au safran | 14 pa
      Consommé de faisan à la feuille d'or | 15 pa
      Œufs d'esturgeon et blinis tièdes | 3 po`,
  }),
  tableParPalier("plats-tavernes", {
    modeste: `
      Gruau d'orge aux fèves | 3 pc
      Hachis de la semaine | 4 pc
      Potée de choux et de navets | 5 pc
      Ragoût « de viande » | 6 pc
      Galette de seigle au fromage | 7 pc
      Tripes à la mode du voisin | 8 pc
      Boudin noir aux pommes | 9 pc
      Saucisse grillée, moutarde qui réveille | 1 pa
      Morue salée et pommes de terre | 11 pc
      Pois au lard, la marmite du fond | 12 pc`,
    correcte: `
      Ragoût de mouton aux navets | 2 pa
      Pâtes fraîches aux champignons des bois | 22 pc
      Boulettes de bœuf façon halfeline | 23 pc
      Poulet rôti aux herbes | 24 pc
      Truite aux amandes | 26 pc
      Lapin à la moutarde | 27 pc
      Tourte au gibier | 28 pc
      Gratin de poisson du port | 29 pc
      Jarret de porc à la bière | 3 pa
      Côtelettes d'agneau au romarin | 35 pc`,
    reputee: `
      Risotto au safran et à la moelle | 9 pa
      Pavé de saumon en croûte de sel | 1 po
      Cailles farcies aux raisins | 11 pa
      Canard laqué au miel de montagne | 12 pa
      Cochon de lait à la broche | 14 pa
      Filet de bœuf en croûte | 15 pa
      Poularde truffée sous la peau | 17 pa
      Selle de chevreuil, sauce au vin noir | 18 pa
      Homard flambé, servi dans sa colère | 2 po
      Esturgeon entier pour deux | 3 po`,
  }),
  tableParPalier("desserts-tavernes", {
    modeste: `
      Biscuit sec, à tremper longtemps | 1 pc
      Pomme au four | 2 pc
      Bouillie de millet sucrée | 3 pc
      Pain perdu, puis retrouvé | 4 pc
      Compote de prunes | 5 pc
      Fromage blanc au miel | 6 pc
      Galette aux noisettes | 7 pc
      Poire tapée au vin | 8 pc`,
    correcte: `
      Crêpe au beurre et au sucre roux | 8 pc
      Tarte aux myrtilles | 9 pc
      Riz au lait, comme chez soi mais meilleur | 1 pa
      Beignets de pomme brûlants | 11 pc
      Flan à la vanille des îles | 12 pc
      Gâteau aux noix et à la crème | 13 pc
      Clafoutis aux cerises, avec les noyaux | 14 pc
      Pain d'épices de la guilde | 15 pc`,
    reputee: `
      Poire pochée au vin d'épices | 5 pa
      Soufflé à la fleur d'oranger | 6 pa
      Sorbet de baies au givre éternel | 7 pa
      Crème brûlée au souffle de dragonnet | 8 pa
      Mille-feuille à la pistache | 9 pa
      Fondant au cacao d'outre-mer | 1 po
      Plateau de fromages affinés chez les nains | 11 pa
      Pièce montée en forme de donjon | 2 po`,
  }),
  tableParPalier("boissons-alcool-tavernes", {
    modeste: `
      Fond de tonneau, sans réclamation possible | 1 pc
      Petite bière | 2 pc
      Cidre trouble | 3 pc
      Bière brune de la maison | 4 pc
      Piquette du coteau nord | 5 pc
      Hydromel coupé | 6 pc
      Gnôle de betterave | 7 pc
      Vin chaud à la cannelle, surtout chaud | 8 pc`,
    correcte: `
      Bière ambrée de garde | 6 pc
      Cidre bouché | 8 pc
      Poiré pétillant | 9 pc
      Hydromel de bruyère | 1 pa
      Stout nain, se mâche | 12 pc
      Liqueur de prune | 15 pc
      Pichet de vin blanc | 18 pc
      Pichet de vin rouge | 2 pa`,
    reputee: `
      Hydromel impérial au safran, le verre | 5 pa
      Liqueur de roses, le verre | 6 pa
      Vin de glace, le verre | 7 pa
      « La Boule de feu », flambée à table | 8 pa
      Eau-de-vie de vingt ans d'âge, le verre | 1 po
      Whisky nain, tiré d'un fût de siège, le verre | 12 pa
      Vin elfique, la bouteille | 10 po
      Grand cru de la cave royale, la bouteille | 15 po`,
  }),
  tableParPalier("boissons-sans-alcool-tavernes", {
    modeste: `
      Eau du puits, bouillie | 1 pc
      Infusion d'orties | 2 pc
      Lait de chèvre | 3 pc
      Tisane de thym | 4 pc
      Jus de pomme trouble | 5 pc
      Bouillon à boire | 6 pc`,
    correcte: `
      Infusion de menthe et de miel | 4 pc
      Lait chaud aux épices | 5 pc
      Limonade au gingembre | 6 pc
      Jus de raisin noir | 7 pc
      Sirop de sureau à l'eau fraîche | 8 pc
      Thé noir des caravanes | 9 pc`,
    reputee: `
      Eau de source elfique | 3 pa
      Thé blanc de haute montagne | 4 pa
      Café des terres du sud | 5 pa
      Chocolat chaud épicé | 6 pa
      Nectar de fleurs de nuit | 7 pa
      Élixir de grenade pétillant, sans aucun effet magique | 8 pa`,
  }),
];
