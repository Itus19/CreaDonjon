# ☑ V4-89 — Fabriquer des objets : objets ordinaires, potions de guérison, parchemins de sort, objets magiques · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les règles de fabrication du SRD 5.2.1 ne sont aujourd'hui que du texte : aucun code, aucune donnée structurée, et `docs/couverture-srd.md` ne suit que les fiches (relevé du 9 décembre, `docs/couverture-regles-generales.md`). Une fois le ticket fait, un personnage qui a l'outil, la maîtrise, les matières et le temps fabrique un objet, en solo comme à la table, et le moteur tient seul les comptes : ce qu'il faut, ce que ça coûte, combien de jours il reste. Demande de l'auteur du 9 décembre, avec une contrainte : ne pas empiéter sur les tickets déjà écrits.

**Les règles visées** (texte : `data/srd/fr-source/srd-5.2.1-fr.txt`, « Fabrication d'objets non magiques », « Préparer des potions de guérison », « Écrire des parchemins de sort », « Fabrication d'objets magiques » ; en anglais `data/srd/en-source/srd-5.2.1-en.txt` l. 7154 à 7200 et 11697 à 11793) :

| Fabrication | Il faut | Coût des matières | Temps (jours de 8 heures) |
|---|---|---|---|
| Objet non magique | l'outil de la liste « Artisanat » de l'outil, et sa maîtrise | la moitié du prix d'achat, arrondie à l'inférieur | prix en po ÷ 10, arrondi au jour supérieur |
| Potion de guérison | le matériel d'herboriste et sa maîtrise | 25 po | 1 jour |
| Parchemin de sort | la maîtrise d'Arcanes **ou** du matériel de calligraphe ; le sort préparé chaque jour ; les composantes matérielles sous la main (consommées à la fin) | table « Coût des parchemins de sort », par niveau de sort | même table |
| Objet magique | la maîtrise d'Arcanes ; l'outil de la catégorie (table « Outils pour objets magiques ») et sa maîtrise ; chaque sort que l'objet lance, préparé chaque jour | table par rareté, divisé par deux pour un consommable ; plus l'objet de base, acheté ou fabriqué | même table, divisé par deux pour un consommable |

Dans tous les cas : les jours n'ont pas à se suivre ; une aide divise le temps par le nombre de personnes au travail, et chaque aide doit avoir les mêmes maîtrises ; une seule aide en temps normal.

**La frontière avec les autres tickets.** Ce ticket ajoute une **règle générale**, comme le repos ou le voyage. Il ne crée ni fiche, ni brique d'effet, ni éditeur, ni règle de prix.

| Ce sujet | appartient à | Ce que ce ticket en fait |
|---|---|---|
| La forme des fiches d'objets, d'outils et d'objets magiques | [V4-59](59-des-fiches-d-objets-standard.md) | Il les lit. Il n'ajoute qu'une chose à la fiche d'un outil : sa liste « Artisanat » (voir « À faire ») |
| Lancer un sort depuis un parchemin, la fiche unique « Parchemin de sort » qui reçoit son sort | V4-59 | Il **produit** un tel parchemin. Il ne touche pas à la façon de le lancer |
| La fiche de sort (niveau, composantes, préparation) | [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md) | Il la lit |
| Les briques et le vocabulaire d'effets | [V4-54](54-des-briques-communes-pour-toutes-les-mecaniques.md), [V4-61](61-un-seul-vocabulaire-d-effets.md) | Aucune brique, aucune primitive nouvelle : fabriquer n'est pas l'effet d'une fiche |
| Qui donne une maîtrise d'outil (historiques, dons, classes) | [V4-56](56-des-fiches-de-dons-et-d-aptitudes-standard.md), [V4-57](57-des-fiches-de-classes-et-sous-classes-standard.md), [V4-58](58-des-fiches-d-especes-et-d-historiques-standard.md) | Il lit les maîtrises dans `characterSheet()`, telles qu'elles sont |
| Créer ou modifier une fiche de règle | [V4-63](63-l-editeur-de-fiche-unique.md) | Aucun écran d'édition |
| L'action Utilisation d'un outil, les gestes d'un tour de combat | [V4-64](64-le-tour-solo-en-plusieurs-gestes.md) à V4-68 | Rien : fabriquer se fait hors combat, à l'échelle de la journée |
| Les aptitudes de classe qui touchent à la fabrication | le ticket de chaque classe ([V4-70](70-le-guerrier-complet.md) et suivants) | Rien |
| Cueillir des herbes, reconnaître une plante | V4-76 et V4-77 (thème « faune et flore », PR 265) | Les herbes `medicinal` de V4-77 pourront payer tout ou partie des 25 po de matières d'une potion ; la règle de fabrication, elle, vit ici |
| Le prix d'un objet selon le lieu, l'abondance, le commerce | V4-83 à V4-88 (thème « économie des denrées », PR 265) | Il lit le prix de base de la fiche. Quand V4-85 existera, c'est lui qui dira si le prix des matières suit le lieu |
| Acheter et vendre | ADR 0110, `src/core/rules/trade.ts` | L'objet fini se vend par le commerce existant, au prix normal |

Une couture à régler à la fusion de la PR 265 : V4-77 écrit que la potion de guérison se fabrique « telle que V4-59 la rend jouable ». V4-59 ne porte pas la fabrication ; V4-77 doit dépendre de **V4-89**. Corriger la ligne dans celui des deux qui fusionne en second.

**À faire.**

*Les données (SRD, CC BY 4.0 : elles peuvent vivre dans Git).*
- Un fichier de données dans `data/srd/`, sur le modèle de `character-rules.json` : la table « Coût des parchemins de sort », la table temps et coût par rareté, la table « Outils pour objets magiques » par catégorie, et les constantes (8 heures, ÷ 10, moitié du prix, 25 po, 75 % et 25 %, 7 jours). Aucun de ces chiffres n'est écrit en dur dans le code.
- La liste « Artisanat » de chaque outil est déjà dans `data/srd/srd-2024.json` (champ `craft` de l'équipement), mais l'import ne la lit pas. L'import la pose sur la fiche de l'outil, dans la forme fixée par V4-59 : un champ de la fiche d'équipement, pas un bloc nouveau (`specs/editeur-de-fiche.md` §3 et §4).
- Un objet non magique absent de toute liste « Artisanat » : le SRD laisse le MJ choisir l'outil. Le moteur ne demande pas à l'IA (règle 8) : une table fermée par catégorie d'équipement donne l'outil, et à la table le MJ peut le changer.
- Les objets personnels (Guide du Maître 2024, V4-53) se fabriquent par leur rareté et leur catégorie, sans qu'aucun texte hors SRD n'entre dans Git.

*Le noyau (`src/core/rules/`, tests d'abord).*
- Une fonction pure qui répond à « ce personnage peut-il fabriquer cet objet ? » : l'outil requis et s'il est possédé, les maîtrises, le coût des matières, le nombre de jours, et **la raison en mots** de chaque refus (« il te manque la maîtrise des outils de forgeron »).
- Une fonction pure qui joue une journée de travail : elle vérifie les conditions du jour (outil sous la main, sort préparé ce jour-là pour un parchemin ou un objet qui lance des sorts, aides présentes), avance l'ouvrage, et le termine au dernier jour : l'objet entre dans l'inventaire, les composantes consommées par le sort partent à ce moment-là.
- Les arrondis : matières à l'inférieur, jours au supérieur ; avec une aide, on divise puis on arrondit au jour supérieur.
- L'objet magique bâti sur un objet de base (une armure +1) demande cet objet : déjà dans l'inventaire, acheté, ou fabriqué d'abord par la règle des objets ordinaires.
- Le parchemin écrit garde le DD de sauvegarde et le bonus d'attaque de la personne qui l'a écrit, et pour un sort mineur son niveau. La fiche unique « Parchemin de sort » de V4-59 reçoit donc, en plus du sort, ces valeurs facultatives ; sans elles, le tableau de V4-59 s'applique. Si V4-59 est déjà fusionné, on ajoute ces champs à l'exemplaire, pas une seconde fiche.
- Les artefacts n'ont pas de ligne dans la table : ils ne se fabriquent pas.
- **Rien de dérivé n'est stocké** (règle 16) : le coût et le nombre de jours se recalculent. Ce qui se garde est l'état de l'ouvrage : l'objet visé, les jours faits, les matières payées, les aides.

*Où garder l'ouvrage en cours.* Choix retenu : un champ facultatif sur le bloc `inventory` du personnage (une liste d'ouvrages en cours), sans migration, comme les autres champs facultatifs de bloc (`docs/SCHEMA.md` §7). Relire la section avant de coder ; si une table ou une colonne s'avère nécessaire, s'arrêter et demander (CLAUDE.md, « Quand t'arrêter »).

*Les matières premières.*
- Elles se paient en pièces, au départ de l'ouvrage, auprès d'un commerce du lieu (ADR 0110). Pas de marchand, pas de matières : le moteur le dit.
- Pour un objet magique, le SRD donne la chance de les trouver : 75 % dans une ville, 25 % dans une autre localité, nouvel essai après 7 jours. Tirage du serveur, à graine fixe (partie, lieu, objet, semaine), pour que redemander le même jour donne la même réponse.
- Tant que V4-85 n'existe pas, le prix est celui de la fiche.

*En solo.*
- Le lexique lit l'intention (« je forge une épée longue », « je prépare une potion de guérison », « je recopie Projectile magique sur un parchemin », « je continue mon armure ») ; une phrase qu'il ne lit pas suit la règle commune (V4-25). Le moteur choisit seul l'outil et vérifie tout (ADR 0104).
- Une journée de travail avance l'horloge de 8 heures, comme le sommeil ou une journée de route (ADR 0139). Plusieurs jours demandés : le moteur les enchaîne jour après jour et s'arrête au premier imprévu ; le monde vit pendant ce temps. Une journée interrompue avant ses 8 heures ne compte pas. L'ellipse reste le choix de la personne qui joue.
- Les aides : un compagnon ou un PNJ présent qui accepte, et dont la fiche porte les maîtrises requises. Une seule aide, sauf réglage de partie.
- Les faits du tour disent en mots ce qui s'est passé (« troisième jour sur cinq, l'arbalète prend forme ») ; l'IA raconte et n'invente ni durée ni résultat (ADR 0148).

*À la table.*
- La joueuse ou le joueur déclare un ouvrage depuis sa fiche ; les jours de travail s'ajoutent entre deux séances ou pendant un temps mort, par elle ou lui ou par le MJ. Le MJ peut changer l'outil requis d'un objet hors liste et le nombre d'aides. Toute entrée passe par Zod (règle 4), l'écriture par `canEditEntity` (règle 22).

*L'écran.* Esquisses d'abord (consigne de l'auteur du 7 décembre) : la liste de ce qu'on peut fabriquer avec ses outils, l'ouvrage en cours avec ses jours restants, et les raisons d'un refus. Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9).

*Le relevé.* La ligne « Fabriquer » de `docs/couverture-regles-generales.md` est mise à jour.

**Choix retenus** (recommandations présentées à l'auteur le 9 décembre, acceptées avec son « go » sur la PR 266 ; il peut revenir sur l'un d'eux avant le code) :
1. **L'ouvrage en cours** se garde dans le bloc `inventory` du personnage (recommandé), plutôt que dans une table nouvelle.
2. **Une journée interrompue ne compte pas** (recommandé, plus simple et fidèle aux « 8 heures par jour »), plutôt que des heures qui se cumulent.
3. **Tout objet magique du ruleset peut se fabriquer** dès que les conditions sont remplies, comme le dit le SRD (recommandé), plutôt qu'exiger de connaître d'abord une recette.

**Sous-tâches Haiku** : libellés dans `messages/` ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Une arbalète lourde (50 po) demande 25 po de matières et 5 jours ; un harnois (1 500 po), 750 po et 150 jours ; avec une aide qui a la maîtrise, 75 jours (tests).
- [ ] Sans l'outil ou sans sa maîtrise, la fabrication est refusée, avec la raison en mots ; une aide sans la maîtrise ne compte pas (tests).
- [ ] Une potion de guérison : matériel d'herboriste, 25 po, 1 jour (test).
- [ ] Un parchemin d'un sort de niveau 3 : 150 po et 5 jours ; refusé le jour où le sort n'est pas préparé ; les composantes consommées ne partent qu'à la fin ; le parchemin fini porte le DD et le bonus d'attaque de la personne qui l'a écrit, et se lance par le chemin de V4-59 (tests).
- [ ] Un objet magique rare : 2 000 po et 50 jours, la moitié pour un consommable ; refusé sans Arcanes ; une armure +1 demande en plus l'armure de base (tests).
- [ ] La disponibilité des matières d'un objet magique est tirée par le serveur ; redemander le même jour rend la même réponse, et un nouvel essai n'est possible qu'après 7 jours (test).
- [ ] Les jours n'ont pas à se suivre : un ouvrage repris après un voyage garde ses jours faits ; « Annuler ce tour » retire la journée (test).
- [ ] Aucun chiffre de règle n'est écrit en dur hors du fichier de données ; aucun coût ni durée n'est stocké (test ou relecture).
- [ ] En solo, « je forge une épée longue » dans une ville, avec l'outil et les pièces : l'horloge avance de 8 heures, les pièces partent, les faits du tour disent le jour atteint ; au dernier jour l'épée est dans l'inventaire.
- [ ] À la table, une joueuse ou un joueur déclare un ouvrage et y ajoute des jours ; le MJ voit l'ouvrage et peut le corriger.
- [ ] Aucun fichier de V4-54 à V4-63 n'est réécrit au-delà du champ « Artisanat » de l'outil et des valeurs facultatives du parchemin ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-59 (les fiches d'objets et d'outils, le parchemin de sort), donc de V4-55, V4-54 et V4-61. Ne dépend pas de l'économie des denrées (V4-83 à V4-88) ni de la faune et de la flore ; V4-77 dépend de ce ticket pour la potion. V4-25 pour une phrase non lue, s'il est fait ; sinon le comportement actuel.

**Ce qui a été fait** (20 décembre 2026, sans migration ; l'écran part en [V4-212](212-l-ecran-de-l-atelier.md), esquisses montrées à l'auteur)
- **Données** : `data/srd/fabrication-2024.json` (tables des parchemins et des raretés, outils pour objets magiques, constantes, et la table fermée `outilHorsListe` pour un objet absent des listes, choix de l'auteur du ticket), lues et validées par `src/core/rules/fabricationSrd.ts`. Aucun chiffre de règle dans le code. Le SRD oubliait un outil dans `actions-2024.json` : les outils de souffleur de verre y entrent.
- **Fiche d'outil** : `item_properties.crafts`, la liste « Artisanat », posée par l'import (`scripts/ingest-srd.ts`, champ `craft` du SRD). À ré-importer en ligne (`--only Equipment`) pour que les fiches la portent ; d'ici là, chaque objet prend l'outil de la table hors liste.
- **Noyau** (`src/core/rules/fabrication.ts`, tests `fabrication.test.ts`) : `planDOuvrage` (outil, maîtrises, matières, jours, sorts, composante, base, refus en mots : artefact, rareté variable, sans prix, monture), `conditionsDuJour` (outil sous la main et maîtrisé, Arcanes, Arcanes OU matériel de calligraphe pour un parchemin, chaque sort préparé ce jour-là, composante sous la main, aides qui ont les mêmes maîtrises, une seule sauf réglage), `jourDeTravail` (le travail compte en journées-personnes : diviser puis arrondir au jour supérieur), `livrerLOuvrage` (l'objet entre dans le sac et s'empile ; une base du sac devient l'objet magique ; un parchemin porte son sort et `scroll` : DD, attaque et, pour un sort mineur, niveau de qui l'a écrit ; la composante consumée part à la fin seulement), `matieresDisponibles` (75 % / 25 %, graine fixe partie-lieu-objet-jour, essai raté gardé, nouvel essai après 7 jours), le lexique `lireFabrication` et `trouverParLeNom`.
- **L'ouvrage** se garde dans le bloc `inventory` (`crafting.works`, `src/core/rules/fabricationOuvrage.ts`) : des faits seulement ; ni coût ni durée stockés (règle 16). « Annuler ce tour » le rend avec le sac relevé.
- **Parchemin** : `preparerLancerDObjet` (`objetsQuiLancent.ts`) lit `scroll.dc` et `scroll.attack_bonus` avant le tableau de V4-59 ; même chemin de lancer.
- **Solo** (`src/server/services/fabrication.ts`, branché dans `turnLoop.ts`) : la phrase est lue sans jet ni modèle (`decideClassement` rend `fabrication`) ; le moteur choisit l'outil, paie les matières auprès d'un commerce du lieu (pas de localité, pas de matières), puis joue les journées une à une jusqu'au premier imprévu, 30 au plus par tour : 8 heures pour une journée, et les nuits entre deux journées (plusieurs journées valent un repos long à la fin) ; le monde vit pendant ce temps. Moins de 8 heures écrites : la journée ne compte pas. Les aides : une personne engagée pour « aider à fabriquer » (V4-97), qualifiée pour l'outil mais sans Arcanes, et un compagnon à fiche ami du personnage, avec les maîtrises de sa fiche. « Je forge une épée longue +1 » pose la fiche Arme +1 sur l'épée longue.
- **Table** : `POST /api/entities/[id]/actions/fabrication` (Zod, porte commune `canEditEntity`) : voir, déclarer (matières payées de la bourse ; le MJ juge la disponibilité, aucun tirage), ajouter des journées avec des aides de la table (leurs fiches), abandonner ; « corriger » (outil, nombre d'aides, travail fait) réservé au MJ de la campagne.
- **Critères** : les chiffres (arbalète, harnois, potion, parchemin, objet rare, consommable, armure +1), les refus en mots, les aides, la composante, le parchemin et ses valeurs, le tirage et l'attente de 7 jours, les jours non consécutifs, l'absence de valeur stockée : tests du noyau. « Annuler ce tour » : le sac relevé au début du tour (mécanisme existant). Le tour solo complet et la table : relecture du code, à vérifier à l'écran en fin de V4. L'écran : V4-212.
- **Limites connues** : le niveau du lanceur d'un parchemin de sort mineur est gardé (`scroll.caster_level`) mais le lancer par objet monte encore le sort mineur comme avant ; les fiches personnelles sans entrée de ruleset (surcharges seules) ne sont pas trouvées par la phrase ; un objet magique comme l'Armure naine, bâti sur une armure sans le dire (`receives` absent), ne demande pas sa base.
