import type { GeneratorData } from "../types";
import { table, tableDAdjectifs, tableParPalier } from "./ecrire";

/** V4-259 — Le contenu fourni de l'outil « Échoppe ». Les objets portent le palier de richesse à partir duquel on les trouve (plafond) et leur prix. */

export const SECTIONS_ECHOPPE: readonly GeneratorData[] = [
  {
    key: "echoppe-nom",
    slots: [
      { key: "mot", table: "mots-echoppes-{type}" },
      { key: "adjectif", table: "adjectifs-echoppes", tier: { axis: "mot", match: "exact", fromSlot: true } },
    ],
    template: "{mot} {adjectif}",
  },
  {
    key: "echoppe-boutique",
    slots: [
      { key: "ambiance", table: "ambiance-echoppe-{zone}" },
      { key: "marchand", table: "marchands-{wealth}" },
    ],
    template: "{type}. {ambiance} {marchand}",
  },
  {
    key: "echoppe-apparence",
    slots: [
      { key: "exterieur", table: "exterieurs-echoppes" },
      { key: "detail", table: "details-echoppes" },
    ],
    template: "{exterieur} {detail}",
  },
  {
    key: "echoppe-histoire",
    slots: [
      { key: "proprietaire", table: "proprietaires-echoppes" },
      { key: "quartier", table: "quartiers-echoppes" },
    ],
    template: "{proprietaire} {quartier}",
  },
  {
    key: "echoppe-objet",
    slots: [{ key: "objets", table: "objets-{type}", count: 4, tier: { axis: "wealth", match: "ceiling" } }],
    template: "{objets}",
  },
];

export const TABLES_ECHOPPE = [
  tableParPalier("mots-echoppes-apothicaire", {
    m: "Le Mortier\nLe Pilon\nLe Flacon\nL'Alambic\nLe Remède\nLe Bocal\nL'Élixir\nLe Crapaud",
    f: "La Fiole\nLa Pilule\nLa Couleuvre\nLa Potion\nLa Cornue\nLa Sangsue\nLa Pommade\nLa Balance",
  }),
  tableParPalier("mots-echoppes-forgeron", {
    m: "Le Marteau\nLe Soufflet\nLe Fer\nLe Brasier\nLe Clou\nLe Tison\nLe Fourneau\nL'Étau",
    f: "L'Enclume\nLa Forge\nLa Braise\nLa Tenaille\nLa Masse\nLa Lame\nL'Étincelle\nLa Fournaise",
  }),
  tableParPalier("mots-echoppes-armurier", {
    m: "Le Bouclier\nLe Heaume\nLe Haubert\nLe Gantelet\nL'Écu\nLe Rempart\nLe Plastron\nLe Fourreau",
    f: "L'Armure\nLa Cuirasse\nLa Lame\nLa Hallebarde\nLa Masse\nLa Visière\nLa Rapière\nLa Cotte",
  }),
  tableParPalier("mots-echoppes-herboriste", {
    m: "Le Trèfle\nLe Chardon\nLe Sureau\nLe Jardin\nLe Pissenlit\nLe Bouquet\nLe Thym\nLe Gui",
    f: "La Mandragore\nL'Ortie\nLa Sauge\nLa Racine\nLa Feuille\nLa Verveine\nLa Fougère\nLa Serre",
  }),
  tableParPalier("mots-echoppes-bazar", {
    m: "Le Coffre\nLe Grenier\nLe Bric-à-brac\nLe Tiroir\nLe Comptoir\nLe Balluchon\nLe Trésor\nLe Débarras",
    f: "La Malle\nLa Trouvaille\nLa Pagaille\nLa Caverne\nLa Besace\nL'Aubaine\nLa Brocante\nL'Étagère",
  }),
  tableParPalier("mots-echoppes-tailleur", {
    m: "Le Dé\nLe Ciseau\nLe Fil\nLe Ruban\nLe Pourpoint\nLe Bouton\nLe Rouet\nL'Ourlet",
    f: "L'Aiguille\nLa Bobine\nLa Cape\nLa Dentelle\nLa Manche\nLa Doublure\nLa Quenouille\nLa Boutonnière",
  }),
  tableParPalier("mots-echoppes-librairie", {
    m: "Le Grimoire\nLe Signet\nLe Parchemin\nL'Encrier\nLe Chapitre\nLe Codex\nLe Lutrin\nLe Hibou",
    f: "La Plume\nLa Page\nLa Reliure\nLa Virgule\nLa Majuscule\nLa Lettrine\nLa Fable\nLa Coquille",
  }),
  tableParPalier("mots-echoppes-joaillier", {
    m: "Le Rubis\nLe Saphir\nLe Diadème\nLe Joyau\nLe Carat\nL'Écrin\nLe Camée\nL'Anneau",
    f: "L'Émeraude\nLa Perle\nLa Couronne\nLa Bague\nLa Pie\nL'Opale\nLa Parure\nLa Loupe",
  }),
  tableParPalier("mots-echoppes-maison-close", {
    m: "Le Boudoir\nLe Velours\nLe Paravent\nLe Jasmin\nLe Baldaquin\nLe Masque\nLe Soupir\nLe Coussin",
    f: "La Rose\nLa Lanterne\nLa Jarretière\nL'Alcôve\nLa Soierie\nLa Pivoine\nLa Clef\nLa Chandelle",
  }),
  tableDAdjectifs(
    "adjectifs-echoppes",
    `
      ardent / ardente
      poli / polie
      doré / dorée
      noir / noire
      écarlate
      bleu / bleue
      audacieux / audacieuse
      discret / discrète
      fidèle
      honnête
      presque neuf / presque neuve
      patient / patiente
      zélé / zélée
      insolent / insolente
      bienveillant / bienveillante
      secret / secrète
      tordu / tordue
      étincelant / étincelante
      infaillible
      de la Veuve
      du Coin de la rue
      des Quatre Saisons
      d'Occasion
      de Père en Fille
      sans Rancune
      du Roi, dit l'enseigne
      ancien / ancienne
      bavard / bavarde
      intrépide
      magnifique
      voyageur / voyageuse
      pointilleux / pointilleuse`,
  ),

  table(
    "ambiance-echoppe-bourg",
    `
      Une seule pièce, où l'on vend, où l'on mange et où l'on berce le petit dernier.
      On y entre pour un clou, on en sort une heure plus tard avec des nouvelles de tout le monde.
      Rien n'est étiqueté : le prix dépend de votre famille.
      La boutique ouvre quand on frappe assez fort.
      Un chat dort sur la marchandise la plus chère.
      L'arrière-boutique donne sur le potager, et le potager sur la boutique.
      On paie souvent en œufs, en heures de travail ou en promesses.
      Trois anciens occupent le banc et commentent chaque achat.
      Tout est rangé selon une logique que seule la maison connaît.
      La clochette de la porte est une vraie cloche de vache.
      On y trouve peu de choses, mais toutes servent.
      Un enfant très sérieux tient la caisse.`,
  ),
  table(
    "ambiance-echoppe-ville",
    `
      La vitrine est soignée, et la rue passante fait le reste.
      Des apprentis s'affairent, se bousculent et disent tous « tout de suite ».
      On fait la queue, avec des tickets et des soupirs.
      Un panneau prévient : « Le crédit est mort, le mauvais payeur l'a tué ».
      Les commandes s'empilent au fond, chacune avec son étiquette et son retard.
      Une odeur tenace d'huile, de bois ciré et de nouveauté.
      Deux clientes se disputent le dernier article, avec beaucoup de politesse.
      La réserve est trois fois plus grande que la boutique, et deux fois mieux gardée.
      Tout est présenté par taille, par couleur et par marge.
      Un porteur attend dehors, un autre râle dedans.
      On essaie, on compare, et l'on revient demain : la maison a l'habitude.
      Un tableau noir annonce la promotion du jour, la même qu'hier.`,
  ),
  table(
    "ambiance-echoppe-capitale",
    `
      On n'entre que sur rendez-vous, ou avec le bon manteau.
      Aucun prix n'est affiché : si l'on demande, on n'est pas la bonne clientèle.
      Trois salons se suivent, du plus beau au plus cher.
      Un portier ouvre, un second annonce, un troisième soupèse.
      Les pièces sont exposées seules, sous un globe, avec leur propre lampe.
      La clientèle chuchote, comme au temple, et dépense comme à la foire.
      On y offre une boisson chaude avant de parler d'argent, puis une autre après.
      Une galerie entière est réservée aux commandes des ambassades.
      Des sceaux de fournisseur officiel couvrent la porte, dont deux de pays en guerre entre eux.
      La mode de la saison prochaine s'y décide à voix basse.
      Un miroir enchanté complimente la clientèle, avec un tact inégal.
      On y croise des gens connus qui font semblant de ne pas l'être.`,
  ),
  table(
    "marchands-modeste",
    `
      La boutique est tenue par une personne qui bricole tout et ne jette rien.
      Une marchande au franc-parler déconseille elle-même la moitié de son étal.
      Un vieux nain y travaille seul, et parle à ses outils.
      Une gnome enthousiaste vous montre d'abord ce qui n'est pas à vendre.
      Un jeune homme débordé tient l'affaire « en attendant le retour du patron ».
      Une veuve énergique marchande par principe, même quand vous acceptez.
      Un ancien voleur garde sa boutique, et sait exactement où vous regardez.
      Une orque très myope reconnaît sa clientèle au pas.
      Un couple d'halfelins finit les phrases l'un de l'autre, et les prix aussi.
      Une personne taciturne pose l'article sur le comptoir avant que vous ayez parlé.
      Une marchande superstitieuse refuse de vendre par trois.
      Un bavard intarissable offre l'emballage et l'histoire de sa vie.`,
  ),
  table(
    "marchands-correcte",
    `
      Une artisane reconnue y signe chaque pièce, en tout petit.
      Un demi-elfe charmeur trouve que tout vous va, et parfois c'est vrai.
      Une comptable née tient la boutique, et vous rend toujours la monnaie exacte.
      Un maître exigeant refuse de vendre à qui ne saura pas s'en servir.
      Une tieffeline à l'humour sec garantit ses articles « jusqu'à la porte ».
      Deux associés aux goûts opposés tiennent chacun leur moitié de vitrine.
      Une ancienne aventurière sait ce qui casse, quand, et devant quel monstre.
      Un drakéide méticuleux emballe tout trois fois.
      Une héritière efficace a doublé l'affaire et mis son père à la caisse.
      Un érudit distrait vend mal, mais conseille admirablement.
      Une marchande de caravane s'est posée là, avec un accent et mille contacts.
      Un membre du conseil de guilde y tient boutique et salon politique.`,
  ),
  table(
    "marchands-reputee",
    `
      Un maître artisan célèbre daigne parfois quitter son atelier pour saluer.
      Une elfe hautaine se souvient d'avoir servi votre arrière-grand-mère, mieux habillée.
      Une directrice en gants gris ne touche jamais l'argent : quelqu'un le fait pour elle.
      Un expert à monocle date tout au premier regard, y compris la clientèle.
      Une ancienne ambassadrice y vend surtout sa discrétion.
      Un gnome génial et insupportable prend chaque question pour une insulte.
      Une fratrie se partage la maison : l'une crée, l'autre vend, le troisième menace.
      Un marchand au sourire parfait connaît le contenu de votre bourse.
      Une créatrice en vogue n'accepte que les commandes qui l'amusent.
      Un vieux drakéide veille sur la marchandise comme sur un trésor, et c'en est un.
      Une femme d'affaires possède la boutique, la rue et la dette du voisin.
      Un majordome automate assure la vente, avec une courtoisie sans faille ni remise.`,
  ),
  table(
    "exterieurs-echoppes",
    `
      Une devanture étroite, coincée entre deux maisons qui semblent la pousser.
      Une vitrine à petits carreaux, dont un seul est propre.
      Une façade peinte de frais, dans une couleur que la rue n'a pas encore pardonnée.
      Un auvent de toile rayée, rapiécé de toutes les époques.
      Une boutique en contrebas : trois marches à descendre, une poutre à éviter.
      Une ancienne écurie, dont les stalles servent de rayons.
      Un kiosque de bois qui déborde un peu plus chaque année sur la chaussée.
      Une grande porte cochère, et derrière elle une cour pleine d'établis.
      Une maison de pierre aux volets ferrés, qui ressemble à un coffre.
      Un premier étage, où l'on monte par un escalier extérieur branlant.
      Une arcade sous les remparts, toujours à l'ombre.
      Une façade couverte de carreaux émaillés, assez beaux pour qu'on en vole.
      Une roulotte à demeure, dont les roues ont pris racine.
      Un immeuble respectable, avec une plaque de cuivre et rien d'autre.
      Une devanture noire de suie, chaude au toucher même en hiver.
      Une boutique d'angle, avec deux portes et deux noms.`,
  ),
  table(
    "details-echoppes",
    `
      L'enseigne tourne sur elle-même, sans qu'il y ait de vent.
      Un article invendable trône en vitrine depuis des années, avec une bougie devant.
      La porte sonne deux fois quand quelqu'un ment en entrant.
      Une liste de noms interdits d'achat est clouée au montant.
      Une trappe au sol porte un cadenas flambant neuf.
      Des enfants collent leur nez à la vitre, toujours au même endroit.
      Une main de bronze sert de heurtoir, et serre parfois.
      Une corbeille annonce : « Servez-vous, payez ce que vous pouvez ».
      Une seconde enseigne, plus ancienne, se devine sous la peinture.
      Un perroquet annonce les prix, à la baisse.
      Une horloge indique l'heure d'une autre ville.
      Le paillasson dit « Encore vous ? ».
      Une vitre étoilée n'a jamais été réparée, « pour qu'on se souvienne ».
      Une lampe rouge s'allume quand l'arrière-boutique est occupée.
      Une odeur entêtante arrête les passants, qui ne savent pas pourquoi.
      Un registre de réclamations est exposé, vierge et poussiéreux.`,
  ),
  table(
    "proprietaires-echoppes",
    `
      L'affaire a commencé sur une couverture, au coin du marché.
      La boutique a été reprise à un maître parti sans un mot, ni ses outils.
      Le fonds a été payé par une cliente dont on tait le nom.
      Trois générations y ont travaillé, et la quatrième dort sous le comptoir.
      Le local était maudit, donc bon marché ; la malédiction n'est jamais venue.
      Tout a été perdu une fois au jeu, puis regagné la nuit suivante.
      La licence est au nom d'un cousin que personne n'a rencontré.
      Une commande royale a lancé la maison ; elle n'a jamais été payée.
      Le métier a été appris en prison, et fort bien.
      Deux anciens rivaux ont réuni leurs boutiques, après vingt ans de guerre des prix.
      Une guilde a refusé son adhésion, puis l'a suppliée d'entrer.
      La maison a été fondée pour en cacher une autre, qui a fermé depuis.
      Un voyage de six mois a rempli les rayons et vidé la caisse.
      Le bail court pour quatre-vingt-dix-neuf ans, et c'est la quatre-vingt-dix-huitième année.
      L'enseigne a survécu à deux incendies, et les clous d'origine aussi.
      On a hérité du lieu à condition de ne jamais changer la vitrine.`,
  ),
  table(
    "quartiers-echoppes",
    `
      Le voisinage y fait crédit, dans les deux sens.
      La boutique d'en face vend la même chose, en moins bien, assure-t-on.
      Le guet y achète, et ne pose donc pas de questions.
      On y laisse ses clefs quand on part en voyage.
      Les gens du quartier y envoient les touristes, contre une petite commission.
      Une bande du coin y perçoit sa part, sans jamais rien casser.
      Le temple voisin bénit la vitrine une fois l'an, en échange d'une ristourne.
      Les enfants du quartier y apprennent à compter, et à marchander.
      Depuis la dernière taxe, on y vend surtout par la porte de derrière.
      La rue porte désormais le nom de la boutique, au grand dépit du héros local.
      Un procès oppose la maison à sa voisine, à propos d'une gouttière.
      Les riches viennent le matin, les pauvres le soir, et les prix suivent.
      On soupçonne la maison d'avoir un passage vers les égouts.
      C'est la première porte où l'on frappe quand il y a un malheur.
      La corporation surveille ses poids, et n'a encore rien trouvé.
      Les jours de marché, la file bloque toute la rue.`,
  ),

  tableParPalier("objets-apothicaire", {
    modeste: `
      Sirop contre la toux, au goût punitif | 3 pa
      Baume pour les engelures | 5 pa
      Sachet de poudre contre les puces | 2 pa
      Emplâtre à la moutarde | 4 pa
      Pastilles pour l'haleine du matin | 1 pa
      Fiole vide, propre, avec bouchon | 6 pa`,
    correcte: `
      Trousse de soins | 5 po
      Sels de réveil, très convaincants | 2 po
      Fiole d'huile de massage camphrée | 3 po
      Purge de grand voyage | 1 po
      Bocal de sangsues en pleine forme | 4 po
      Mortier de pierre et son pilon | 7 po`,
    reputee: `
      Antidote | 50 po
      Matériel d'herboriste complet | 30 po
      Crème de beauté à la poussière de perle | 45 po
      Coffret de voyage, vingt-quatre fioles | 60 po
      Élixir de sommeil sans rêves, une dose | 40 po
      Parfum sur mesure, d'après une goutte de sang | 80 po`,
  }),
  tableParPalier("objets-forgeron", {
    modeste: `
      Livre de clous | 5 pa
      Fer à cheval porte-bonheur | 2 pa
      Pied-de-biche | 2 po
      Marmite en fonte, à vie | 1 po
      Hachette de bois | 4 po
      Crochet, anneau et chaînette | 6 pa`,
    correcte: `
      Marteau d'artisan équilibré | 3 po
      Chaîne de trois mètres | 5 po
      Grappin | 6 po
      Serrure solide et ses deux clefs | 10 po
      Hache d'armes sans fioriture | 12 po
      Piège à mâchoires | 7 po`,
    reputee: `
      Outils de forge, jeu complet | 20 po
      Grille ouvragée à vos initiales | 90 po
      Coffre-fort de voyage, trois verrous | 75 po
      Épée longue damassée, garde ciselée | 65 po
      Automate casse-noix en acier | 40 po
      Porte blindée, pose comprise | 150 po`,
  }),
  tableParPalier("objets-armurier", {
    modeste: `
      Dague d'occasion, encore volontaire | 2 po
      Gourdin clouté | 5 pa
      Bouclier de bois bosselé | 6 po
      Lance de milice | 1 po
      Lot de vingt carreaux | 3 po
      Pierre à aiguiser et son huile | 4 pa`,
    correcte: `
      Armure de cuir, trois tailles | 10 po
      Épée courte à fourreau neuf | 13 po
      Arbalète légère | 25 po
      Bouclier d'acier, à peindre | 11 po
      Chemise de mailles, un anneau à refaire | 48 po
      Épée longue de garnison | 15 po`,
    reputee: `
      Harnois d'apparat, gravé main | 1500 po
      Cuirasse polie comme un miroir | 400 po
      Rapière de duel et sa jumelle | 60 po
      Arc long en if centenaire | 55 po
      Heaume à cimier de dragon | 85 po
      Hallebarde de garde royale | 35 po`,
  }),
  tableParPalier("objets-herboriste", {
    modeste: `
      Tisane du soir, un sachet | 1 pa
      Bouquet de sauge à brûler | 2 pa
      Cataplasme de consoude | 4 pa
      Mélange à fumer « Vieux Talus » | 3 pa
      Graines potagères assorties | 5 pa
      Miel de bruyère, petit pot | 6 pa`,
    correcte: `
      Onguent contre les brûlures | 2 po
      Bourse d'épices des quatre vents | 3 po
      Racine de mandragore, muette | 8 po
      Encens de concentration | 1 po
      Plant de gui de chêne | 5 po
      Huile essentielle de pin des neiges | 4 po`,
    reputee: `
      Safran d'outre-mer, une pincée pesée | 15 po
      Orchidée de lune en pot, fleurit la nuit | 70 po
      Herbier relié de trois cents planches | 50 po
      Truffe noire, sous clef | 25 po
      Rosier qui ne fane pas en hiver | 45 po
      Thé fermenté de quarante ans | 30 po`,
  }),
  tableParPalier("objets-bazar", {
    modeste: `
      Sac de couchage qui a voyagé | 1 po
      Corde de chanvre, quinze mètres | 9 pa
      Lot de cinq torches | 5 pc
      Botte gauche, pointure moyenne | 2 pa
      Boîte à briquet | 5 pa
      Jeu de dés, un peu trop chanceux | 3 pa`,
    correcte: `
      Lanterne à capote | 5 po
      Miroir d'acier | 4 po
      Tente pour deux personnes | 2 po
      Longue-vue sans sa lentille | 6 po
      Boîte à musique qui joue faux | 3 po
      Chat empaillé, expression surprise | 8 po`,
    reputee: `
      Longue-vue de marine | 1000 po
      Horloge à eau démontable | 120 po
      Cabinet de curiosités, clef perdue | 90 po
      Globe terrestre avec un continent en trop | 65 po
      Automate joueur de flûte | 150 po
      Tapis qui a volé, d'après la vendeuse | 40 po`,
  }),
  tableParPalier("objets-tailleur", {
    modeste: `
      Chemise de lin écru | 5 pa
      Tenue de voyage, solide et moche | 2 po
      Chaussettes de laine, la paire | 1 pa
      Tablier à grandes poches | 4 pa
      Bonnet qui gratte | 3 pa
      Couverture de laine | 6 pa`,
    correcte: `
      Costume de spectacle | 5 po
      Cape doublée, capuche profonde | 4 po
      Gants de chevreau | 3 po
      Pourpoint brodé, taille à reprendre | 8 po
      Robe de marché, sept poches cachées | 7 po
      Manteau de pluie ciré | 6 po`,
    reputee: `
      Beaux habits, coupés sur vous | 15 po
      Robe de bal en soie changeante | 120 po
      Manteau d'hermine | 200 po
      Masque de carnaval à plumes de paon | 35 po
      Tenue de deuil, d'une élégance troublante | 50 po
      Gilet à doublure secrète | 40 po`,
  }),
  tableParPalier("objets-librairie", {
    modeste: `
      Almanach de l'année passée | 3 pa
      Dix feuilles de papier | 2 po
      Bouteille d'encre qui tache | 1 po
      Recueil de chansons à boire | 5 pa
      Plume d'oie taillée | 2 pc
      Roman d'amour, dernière page arrachée | 4 pa`,
    correcte: `
      Carte de la région | 12 po
      Traité des bonnes manières chez les orcs | 6 po
      Étui à cartes en cuir | 5 po
      Guide des auberges, annoté à la main | 3 po
      Journal vierge à fermoir | 7 po
      Bestiaire illustré, avec des erreurs | 14 po`,
    reputee: `
      Livre d'érudition, un seul sujet, tout dessus | 25 po
      Grimoire vierge, relié de cuir | 50 po
      Atlas d'un empire disparu | 180 po
      Manuscrit enluminé d'un ordre éteint | 250 po
      Édition interdite, sous une fausse couverture | 90 po
      Mémoires d'un dragon, dictées par l'auteur | 400 po`,
  }),
  tableParPalier("objets-joaillier", {
    modeste: `
      Anneau de cuivre | 5 pa
      Pendentif de verre coloré | 3 pa
      Bracelet de perles de bois | 2 pa
      Broche en étain, forme de canard | 6 pa
      Boucles d'oreilles en os sculpté | 4 pa
      Réparation d'un fermoir | 1 pa`,
    correcte: `
      Chaîne d'argent fine | 10 po
      Bague sertie d'un quartz | 25 po
      Médaillon à portrait, vide | 15 po
      Boutons de manchette en ambre | 18 po
      Paire d'alliances gravées | 30 po
      Camée d'une inconnue très digne | 22 po`,
    reputee: `
      Collier de perles, trois rangs | 500 po
      Diadème d'argent et de saphirs | 1200 po
      Rubis non monté, avec son certificat | 1000 po
      Chevalière à compartiment | 150 po
      Montre de gousset gnome | 250 po
      Œuf d'orfèvre à surprise | 750 po`,
  }),
  tableParPalier("objets-maison-close", {
    modeste: `
      Bain chaud et savon | 2 pa
      Pichet de vin au salon | 3 pa
      Partie de cartes en bonne compagnie | 5 pa
      Éventail de papier peint | 4 pa
      Bougie parfumée à la rose | 1 pa
      Une heure à être écouté·e | 6 pa`,
    correcte: `
      Soirée au salon, musique et souper | 3 po
      Massage aux huiles tièdes | 2 po
      Masque de velours, à garder | 4 po
      Numéro de danse, au premier rang | 1 po
      Flacon du parfum de la maison | 5 po
      Portrait au fusain, flatteur | 6 po`,
    reputee: `
      Suite privée pour la nuit, champagne nain compris | 50 po
      Carte de membre, valable un an | 200 po
      Bal masqué, une invitation | 25 po
      Conversation avec la personne la mieux informée de la ville | 75 po
      Le silence de la maison, sur un sujet précis | 100 po
      Souper servi dans le noir complet | 30 po`,
  }),
];
