# Les règles sans classes (« Règles CreaDonjon »)

**Nom** : « Règles CreaDonjon » (choix de l'auteur du 1er janvier 2027). **État** : conception validée par l'auteur entre le 21 et le 31 décembre 2026 (fil « Concevoir mes règles sans classes »). **Décision** : ADR 0221. **Tickets** : `docs/backlog-v5/04-les-regles-sans-classes/`. **Voisins** : `specs/debut-de-partie.md` (profil `sans_classes`, domaines, registre), `specs/butin-procedural.md` (objets), `specs/histoire-du-monde.md` §25 à §26 (fois, puissances, magie des villes), `specs/societes.md` §8 (savoirs).

Ce document dit **les mécaniques**. Les listes (compétences, paliers, dons, tares, origines, mélanges, prières) sont **des données du ruleset** de l'auteur, jamais des tables du code ni des fichiers suivis par Git : le moteur lit le ruleset de la partie (ADR 0219). Leur premier jet, validé dans ses grandes lignes, est dans le document de conception du fil ; V5-23 les saisit.

Tous les chiffres marqués *(à régler)* sont un point de départ accepté par l'auteur, à ajuster par les bancs (V5-24 pour le combat, le banc de cohérence pour l'histoire).

---

## 1. Ce qui reste de D&D 2024, et ce qui change

| Reste tel quel | Change |
|---|---|
| Les dés (d20, dés de dégâts), avantage et désavantage | Plus de classe, de sous-classe ni de niveau de personnage |
| Les actions, le budget du tour, les réactions | Plus de caractéristiques (Force, Dextérité…) ni de bonus de maîtrise |
| Les états, les dégâts typés, les défenses | Plus de liste de sorts fermée ni d'emplacements, quand la magie vient du monde |
| Les blocs de monstres et les objets du SRD | Les historiques deviennent des origines ; les dons deviennent des dons de naissance ou des paliers |
| Le vocabulaire d'effets (ADR 0152) et ses briques | La progression vient des heures de pratique |

Le ruleset reste une **variante héritée** (règle 18) : `personal_reference`, sans aucune fiche de classe, ce qui lui donne le profil `sans_classes`.

## 2. La compétence

### 2.1 Une seule sorte de valeur

Tout ce qu'une personne sait faire est une **compétence** avec un niveau entier, sans plafond dans la règle. Un jet est `d20 + niveau`. Une compétence de niveau 7 donne +7.

**Règle 16** : on garde **les heures** par compétence (un fait), jamais le niveau. Niveau, bonus, points de vie, CA, réserves : recalculés par `characterSheet()`.

### 2.2 Le coût

Le niveau `n` coûte `10 × 1,5ⁿ` heures. Cumul pour atteindre le niveau `N` : `30 × (1,5ᴺ − 1)` heures, arrondi à deux chiffres significatifs.

| Niveau | 1 | 3 | 5 | 7 | 10 | 12 | 15 | 18 | 20 | 25 | 27 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Heures cumulées | 15 | 71 | 200 | 480 | 1 700 | 3 900 | 13 000 | 44 000 | 100 000 | 760 000 | 1 700 000 |

Conséquence voulue : aucun plafond écrit, mais une vie humaine s'arrête vers le niveau 20 dans un seul art. Les espèces à longue vie montent plus haut, **sans correction**. Les dieux ont des niveaux fixés à la main (40 et plus).

L'échelle des DD se prolonge : 10, 15, 20, 25, 30, puis 35 (exploit de légende) et 40 et plus (ce que seuls les dieux réussissent).

### 2.3 Les familles et la compétence voisine

Les compétences sont rangées en familles (donnée du ruleset). Sans la compétence demandée, on lance avec **la moitié** de la meilleure compétence de la même famille, arrondie en dessous.

Familles du premier jet : Fond (4), Armes de mêlée (9, par groupe d'armes), Armes à distance (4), Corps (9), Sens et terrain (6), Parole (7), Langues (une par langue du monde), Savoirs (7), Métiers (12), Magie (Canalisation, 10 éléments, 12 intentions), Liens (une Ferveur par foi, un Pacte par puissance).

Les armes vont **par groupe** (Lames longues, Haches…), pas une par une : décision de l'auteur.

### 2.4 Les quatre compétences de fond

Elles remplacent les caractéristiques et les sauvegardes.

| Fond | Couvre | Remplace |
|---|---|---|
| Vigueur | points de vie, poison, maladie, fatigue | Constitution |
| Réflexes | initiative, esquiver une zone | Dextérité (sauvegarde) |
| Volonté | peur, charme, concentration | Sagesse, Intelligence, Charisme (sauvegardes) |
| Puissance | soulever, pousser, lutter, porter | Force |

Une action crédite ses heures à sa compétence principale, et **un quart** à la compétence de fond que la fiche de la compétence désigne.

### 2.5 Les langues

Chaque langue du monde est une compétence. Paliers : 1 quelques mots, 3 se débrouiller, 4 lire et écrire, 6 couramment, 9 comme quelqu'un du pays, 12 textes anciens. La langue maternelle commence à 9. **Parler une langue étrangère plafonne la parole** : une compétence de Parole ne compte pas plus haut que le niveau de la langue employée. Langues de même souche : moitié du meilleur niveau dans la souche. 

**Dans le code** (V5-48, `src/core/rules/langues.ts`) :

- Les heures d'une langue sont dans la pratique, sous `language:<clé>`. La scène en garde une copie, relue à chaque tour, comme elle le fait déjà des langues de la fiche. Sans cette copie (un jeu de règles à classes), une langue se parle ou non, comme avant.
- Sans heures comptées, la langue maternelle vaut 9, une langue de la fiche ou du commerce 6, une langue apprise en ville 4 *(à régler)*.
- On se comprend à demi dès le niveau 3, tout à fait au niveau 6 ; on lit dès le niveau 4.
- Le plafond de la parole remplace le désavantage de V4-375, sauf quand on ne sait pas un mot. Un compagnon qui traduit le lève ; un interprète payé le porte à 5 *(à régler)*.
- Une journée de leçon de langue vaut huit heures auprès de quelqu'un du pays (niveau 9). On s'y entraîne aussi, là où on l'entend (§3.3).

### 2.6 Les paliers de techniques

À certains niveaux, une compétence débloque une **technique** : une aptitude du ruleset rattachée à `(compétence, niveau)` au lieu de `(classe, niveau)`. Les aptitudes de classe déjà jouables se redistribuent ainsi (bottes d'armes au niveau 3 de l'arme, deuxième attaque au niveau 7, attaque sournoise sur Discrétion, second souffle sur Vigueur…).

- Une technique ne sert qu'avec sa compétence : l'attaque supplémentaire des Haches ne vaut pas à l'arc.
- Niveau 10 de toute compétence : **Talent fiable** (le dé ne compte jamais moins de 10 sur une tâche courante).

## 3. La pratique

### 3.1 Les sources d'heures

| Source | Crédit par heure passée | Limite |
|---|---|---|
| Leçon auprès d'un maître ou d'une maîtresse | 2 | jusqu'au niveau de qui enseigne |
| Étude dans un livre | 1,5 | jusqu'au niveau du livre ; lire sa langue (niveau 4, 6 pour un traité) ; pas au-delà du niveau 3 pour les armes et le corps |
| Usage réel, avec un enjeu | 1 ; 2 quand le jet se joue à 2 points près | aucune |
| Entraînement en solitaire | 0,5 | jusqu'au niveau 5 |

Les multiplicateurs **ne se cumulent pas** : le plus fort l'emporte. Ceux des dons s'appliquent ensuite, une seule fois.

**Un jet vaut une heure** d'usage réel *(à régler)*. **8 heures de pratique comptent par jour** *(à régler)*. Pas de rouille : une compétence délaissée ne baisse pas (sauf la tare Mémoire courte).

L'apprentissage par un rite auprès d'une personne de renom (V4-275) est une cinquième source, décrite dans son ticket.

### 3.2 Deux entrées au journal de pratique

| Style de jeu | Qui écrit |
|---|---|
| Solo | le moteur, à chaque jet et à chaque activité |
| Table avec MJ humain, jeu à distance | l'app pour les jets faits dans ses écrans ; le MJ accorde le reste à la fin de la séance, pour toute la table ou par personne (outil Table, V5-42) |

Une seule fiche pour tous les styles. Le MJ peut toujours accorder des heures, un niveau ou une recette, comme il corrige déjà un jet.

### 3.3 S'entraîner comme activité longue

Un geste : quoi, auprès de qui ou dans quel livre, combien de jours. Le moteur avance le calendrier, crédite, prélève le train de vie (V4-97) et les gages, et rattrape le monde comme après un voyage. Un événement proche peut interrompre. Les études de V4-345 (`rules/etudes.ts`) gardent leurs jours fixes avec les règles de 2024 ; sans classes, elles servent aux savoirs du monde, et les langues suivent V5-48.

**Dans le code** (V5-29, `src/core/rules/entrainement.ts`, `src/server/services/entrainement.ts`) :

- « Je m'entraîne à l'arc avec Odile pendant dix jours » : la phrase dit quoi, avec qui ou dans quel livre, et combien de temps. Un tour fait 90 jours au plus, 30 avec la faim et la soif.
- **Une personne présente** enseigne jusqu'à son niveau, qui est celui de ses heures. Elle demande le prix d'une journée de vie modeste ; une amie ne demande rien ; une ennemie refuse, sauf si du renom dépensé a ouvert sa porte (V4-275).
- **« Un maître »** sans nom se trouve en ville, jusqu'au niveau que permet sa taille : 2 à cent personnes, 4 à mille, 6 à dix mille, 9 au plus *(à régler)*.
- **Un livre** est un objet du sac (`manual` : compétence, niveau, langue), ou les rayons d'une ville qui a une école, au même niveau que ses maîtres. À partir du niveau 7, c'est un traité *(à régler)*. Il s'achète au marché d'une ville de 800 personnes ou plus (`livresQuiEnseignent.ts` : un à trois livres par mois, 25 po par niveau, au plus le niveau des maîtres de la ville, jamais de magie), et un trésor sur huit en garde un, dans la langue du lieu *(chiffres maison)*.
- L'entraînement s'arrête quand la source n'a plus rien à apprendre, quand la bourse ne paie plus, ou la veille d'une échéance : un impôt, un appel aux armes, un prêt.

## 4. Le temps et la vieillesse

Les âges sont des **parts de la longévité de l'espèce** (réglée au début de partie, domaine `longevite`, V4-419).

| Âge | Part de la vie | Effet |
|---|---|---|
| Enfance | 0 à 15 % | langues et corps ×1,5 ; pas de palier de combat |
| Force de l'âge | 15 à 45 % | aucun |
| Maturité | 45 à 70 % | un jet de vieillesse tous les cinq ans |
| Vieillesse | 70 à 100 % | un jet par an ; le corps s'apprend ×0,5 |
| Grand âge | au-delà | un jet par an, DD +2 par année ; à Vigueur 0, la mort |

**Jet de vieillesse** : `d20 + Vigueur` contre DD 10, +1 par tranche d'âge franchie. Échec : **un niveau perdu** dans une compétence du corps tirée au sort (fond hors Volonté, armes, Corps). On retire des heures, on ne garde pas un malus. Savoirs, parole, magie et Volonté ne baissent jamais.

**Espèce « sans âge »** (demande de l'auteur, monde à la Frieren) : aucun jet, aucune mort naturelle. La courbe suffit à la borner : mille ans de pratique à plein temps donnent le niveau 28, dix mille ans le niveau 34.

**Dans le code** (V5-28, `src/core/rules/vieillir.ts`) :

- Le corps, c'est Vigueur, Réflexes, Puissance, et toute compétence qu'un livre n'enseigne pas loin (`book_max` sur sa fiche).
- Les tranches franchies ajoutent 1 (maturité), 2 (vieillesse) ou 3 (grand âge) au DD ; un échec ramène la compétence au niveau d'en dessous.
- Le jour de la première journée jouée fixe l'âge ; ensuite l'horloge de la scène compte les années pleines (`practice.aged`). Une entité pétrifiée ne s'use pas.
- À la table, le MJ fait passer les années (`years`, sur la même route que les heures) ; le calendrier du monde n'use personne, et la mort reste sa décision.
- Belle vieillesse, Vieillesse précoce (une tranche plus tôt, sans avancer la mort) et Mémoire courte sont le champ `aging` d'un don.
- Pendant les années d'absence avant une relève, tous les PNJ qui ont une fiche travaillent et vieillissent ainsi (§5.4) ; les autres gardent le risque de leur âge.
- **La vieillesse se coupe** (demande de l'auteur, 1er janvier 2027) : le réglage de table `aging`, allumé par défaut, se choisit au début de partie et se change ensuite. Coupée, l'âge se compte toujours mais ne lance aucun jet, n'ôte rien, ne ralentit pas l'apprentissage et n'emporte personne, PNJ compris ; l'enfance apprend toujours vite, la maladie et l'accident tuent toujours. Les années vécues ainsi ne se rattrapent pas quand on la rallume. Un sort qui dessèche use quand même : c'est le sort qui agit, pas l'âge. Les personnes sans nom et les lignées de l'histoire du monde suivent toujours leurs générations.

## 5. Naître : dons, tares, origine, foyer

### 5.1 Dons et tares

Un **budget** de points (3 par défaut, réglage de 0 à 6) : un don coûte, une tare rend. Cinq dons au plus, quatre tares au plus, les tares ne rendent jamais plus de 6 points.

- Un don ou une tare **ne donne jamais de niveau** : il change un multiplicateur d'apprentissage ou une règle précise (un avantage, un plafond, une réserve).
- Les **espèces** sont des lots tout faits de dons et de tares, hors budget.
- Certains dons sont **de lignée** (hérités par le sang) : ils s'accordent avec l'hérédité des traits (thème 06).
- **Prodige** (×2 sur une seule compétence) ne s'achète pas : tiré pour une personne sur dix mille environ, PNJ compris.
- Les dons de D&D se répartissent : ceux de naissance deviennent des dons, ceux qui s'apprennent des paliers.

Premier jet : 41 dons et 39 tares (apprendre, corps, esprit et présence, liens et passé, magie).

### 5.2 L'origine et le foyer

L'**origine** remplace l'historique : le milieu et le métier de **qui vous a élevé**. Elle fixe environ un tiers des heures de départ, la langue maternelle, lire ou non, un train de vie, des biens, des liens.

Le **foyer** dit qui a élevé : deux parents, un seul, grands-parents, oncle ou tante, famille d'adoption sans lien de sang, maître d'apprentissage, institution, personne. **L'origine s'hérite du foyer, pas du sang** ; le sang ne transmet que l'espèce et les dons de lignée. Deux foyers successifs : moitié des heures de chacun.

La création va en trois temps : l'enfance (origine), la jeunesse (un apprentissage choisi, un deuxième tiers), puis les heures libres. Les heures de départ viennent de l'âge choisi.

**Ce que le monde fournit** (le catalogue est une donnée du ruleset, le monde décide de ce qui est offert) : en choisissant un lieu et une année de naissance, la création lit les métiers réellement présents dans la ville, la langue du peuple, la foi première et ses rites, le régime et la servitude, la place de la magie, les guerres et épidémies de ces années (la cause d'un orphelinat), les familles (des parents qui sont de vraies pages).

Les PNJ suivent la même règle : âge × métier × origine donnent leurs heures, tirées une fois à la création de leur page.

### 5.3 Les chiffres du noyau *(à régler)*

Posés par V5-25 (`src/core/rules/naitre.ts`, `src/core/rules/dons.ts`, `src/core/worldgen/terreDeNaissance.ts`).

- **Les heures de départ** : rien avant 5 ans, 4 000 à 20 ans, puis 1 300 par année ; pour une autre espèce, les mêmes seuils rapportés à son âge adulte. Une partie peut fixer un total.
- **Les trois temps** se partagent les 4 000 premières heures : un tiers pour l'origine, un tiers pour l'apprentissage, le reste libre avec tout ce que l'âge adulte a donné. Vieillir n'agrandit donc pas l'enfance.
- **Les niveaux d'une origine sont des proportions** : « Forge 5, Puissance 3, Marchandage 2 » partage le tiers de l'enfance selon ce que ces niveaux coûtent. Une forgeronne de 20 ans part ainsi à Forge 8, une enfant de 10 ans plus bas.
- **Les dons valent aussi avant le jeu** : multiplicateurs et plafonds s'appliquent aux heures de départ, et un quart va au fond comme en jeu.
- **Deux dons qui accélèrent la même compétence** ne se cumulent pas : le meilleur don et la pire tare comptent, une fois chacun.
- **Un don de lignée** passe une fois sur deux d'un parent à l'enfant, hors budget ; il ne s'achète pas quand on connaît les deux parents et qu'aucun ne le porte.
- **Une école de magie se prouve** (l'histoire l'a fondée, ou une école vit là où la magie a ses praticiens) ; sur le reste, une page de ville muette laisse la table décider.

### 5.4 Les PNJ *(à régler)*

Posé par V5-47 (`src/core/rules/pnjSansClasse.ts`, `src/server/services/viesDesPnj.ts`, ADR 0226).

- **Une seule fiche** : la fiche allégée garde la vie (âge, heures, dons, métier) et tous ses chiffres en sont recalculés, par les règles du §6. Aucun niveau n'existe sans heures.
- **Une année de PNJ** : 65 % au métier, 10 % au corps, le reste dans trois autres compétences ordinaires. Une fiche de compétence dit les métiers qui en vivent (`trades`) ; à défaut, l'origine du même nom.
- **Origine** : deux PNJ sur trois ont grandi dans leur métier. Une école de magie ne se tire jamais au hasard. Un PNJ sur deux n'a aucun don acheté.
- **Les plafonds de la routine** : hors du métier, une vie ordinaire ne mène pas au-delà de 5 ; le fond s'arrête à 3, à 6 pour qui vit des armes ; les armes et armures d'une garde, à 9. Sans eux, une boutiquière de 50 ans aurait 80 points de vie. Les gens aguerris (vétérans, chevaliers, mages, prêtres…) n'ont pas de plafond.
- **Ce que cela donne** : civils de 22 à 58 points de vie et attaque de 0 à 3 ; garde vers 50 points de vie, CA 19, attaque +9 ; forgeronne de 50 ans Forge 16, apprenti de 16 ans Forge 9.
- **Le temps** : les années passées depuis la dernière visite se rattrapent quand on revoit la personne ; pendant l'absence d'une relève, l'âge peut aussi l'emporter.
- **Enseigner** : un PNJ enseigne jusqu'au niveau que disent les heures de sa fiche.
- **Les sorts** : la fiche garde ceux de son gabarit, avec un DD et une attaque lus sur le métier, jusqu'à V5-32.

## 6. Le combat

- **Attaque** : `d20 + compétence de l'arme`. **DD d'un sort** : `8 + niveau de l'élément` (ou du Lien). **Attaque de sort** : `d20 + niveau de l'intention` (ou du Lien).
- **Classe d'armure** : `10 + bonus d'armure et de bouclier + moitié de la meilleure compétence parmi Réflexes, Bouclier, arme en main`. Décision de l'auteur : la CA de D&D, qui suit l'entraînement.
- **Points de vie** : `10 + 6 × Vigueur`.
- **Dégâts d'une arme** : ses dés, plus la moitié de Puissance (ou de Réflexes, pour une arme à distance ou de finesse).
- **Réglé au banc** (V5-24, `docs/audit/2026-12-31-banc-de-combats.md`) : entre égaux en armes, 45 à 59 % des coups touchent et un duel dure 4 à 6 rounds. Une personne sans armure est touchée bien plus souvent.
- **Armure magique** (choix de l'auteur, 1er janvier 2027) : tant qu'on ne porte pas d'armure, la base passe de 10 à 13 et le niveau de Protéger compte parmi les défenses ci-dessus (la meilleure seule). Au banc : touché·e 49 % du temps au niveau 3, 60 % au 7, 71 % au 12. Armure du mage, le sort rangé, donne la base de 13 seule ; Réflexes n'y compte qu'une fois, par sa moitié.
- **Sauvegardes** : `d20 + compétence de fond`.
- **Port d'armure** : paliers 2, 5, 8 pour porter sans malus l'armure légère, intermédiaire, lourde.
- **Le niveau auquel on se compare** *(choix maison, V5-50, `niveauDePersonnage`)* : la moyenne de sa meilleure façon de se battre (arme, mains nues, Canalisation) et de sa Vigueur, de 1 à 20. Il dose les rencontres, les points d'une quête, le chapitre d'une intrigue, et sert de niveau et de maîtrise aux règles du SRD qui en lisent un sans venir d'une technique : trait d'espèce, objet, sort gratuit. Il ne débloque rien et ne s'affiche pas.
- **Les outils** (V5-50) : une compétence dit les outils qu'elle apprend (`tools`) ; son niveau fait seul le test, sans caractéristique ni maîtrise. Dès le **niveau 3** vraiment pratiqué, on compte comme formé là où une règle demande d'être « maître » d'une compétence ou d'un outil.
- **Les prérequis d'un objet** (facture, arme lourde, charges, classe réservée) se lisent sur les compétences : `butin-procedural.md` §13.

**Les monstres du SRD servent tels quels.** Leurs sauvegardes se rabattent à la lecture : Force sur Puissance, Dextérité sur Réflexes, Constitution sur Vigueur, la meilleure d'Intelligence, Sagesse, Charisme sur Volonté.

## 7. La magie composée

Vaut quand le domaine `magie` a la source `monde`. Avec la source `regles`, la partie joue les sorts et les emplacements du ruleset, sans rien de ce chapitre. Un monde déjà né qui passe à des règles sans classes prend la source `monde` de lui-même (V5-50, `changerDeRegles`) : sans classe il n'y a pas d'emplacements, personne n'y lancerait rien.

### 7.1 Deux puits

| | Puits intérieur | Puits extérieur |
|---|---|---|
| D'où | de soi | d'un protecteur : un dieu, une puissance, un esprit |
| Compétence | Canalisation | un Lien par protecteur : Ferveur (foi), Pacte (puissance) |
| Réserve | 6 points par niveau *(à régler)*, refaite au repos long ; au repos court, autant de points que le niveau | la Faveur, 4 points par niveau du Lien *(à régler)*, une par protecteur |
| Plafond d'un sort | la plus faible compétence engagée (élément, intention) | le niveau du Lien |
| Ce qu'on lance | tout ce qu'on sait composer | les prières du protecteur, recettes fixes de ses domaines |
| Prix | des années d'étude | des obligations ; les rompre ferme le puits |

**Dans le code** (V5-30, `src/core/rules/magie.ts`) : le puits intérieur est une ressource ordinaire (brique A2), écrite dans le bloc `resources` de la compétence qui a le rôle `channeling` ; ses formules lisent le niveau de cette compétence (`class.level`). `short_rest_amount` dit ce qu'un repos court rend d'une ressource du repos long. Un don change les points par niveau (`channeling_points`), une tare ferme le puits (`caps` à 0). Rien n'apparaît tant que la source du domaine `magie` n'est pas `monde`.

### 7.2 Composer

Un sort = une **intention** × un **élément** × des **réglages**. Le moteur en tire une charge d'effets du vocabulaire commun et la joue par l'exécuteur unique : l'IA ne décide de rien (règle 8).

- **Dix éléments** (compétences) : Feu, Eau, Air, Terre, Lumière, Ombre, Vie, Esprit, Espace, Temps. Chacun donne un type de dégâts et la sauvegarde demandée.
- **Douze intentions** (compétences) : Blesser, Soigner, Protéger, Entraver, Déplacer, Percevoir, Tromper, Contraindre, Transformer, Créer, Défaire, Renforcer. Chacune correspond à des briques du catalogue.
- **Mélanges** : deux éléments donnent un mélange (vapeur, foudre, lave, plantes, illusion…), au niveau du plus faible des deux. Table fermée, donnée du ruleset, **cachée** tant que la personne n'a pas essayé.

**Les pouvoirs** (V5-31, `src/core/rules/pouvoirsMagiques.ts`). Entre l'intention et l'effet, une table fermée de pouvoirs, chacun traduit en briques. L'élément dit lesquels il ouvre, et sur quels états il agit : ce sont des données de sa fiche (`skill.magic`). Un pouvoir en italique n'a pas encore sa brique et se refuse en mots.

| Intention | Pouvoirs | Coût de départ | Briques |
|---|---|---|---|
| Blesser | un coup, qui peut porter en plus un état ou une poussée | la force | dégâts, sauvegarde ou attaque |
| Soigner | rendre des points de vie ; lever un état ; relever qui vient de mourir | la force ; l'état ; 5 | soin, fin d'effet, relever |
| Protéger | des points de vie temporaires ; résister à un type de dégâts ; +2 à la CA ; une armure magique, sur soi ; verrouiller | la force ; 3 ; 1 ; 1 ; 3 | PV temporaires, effet qui dure, objet |
| Entraver | un état ; ralentir de moitié | l'état ; 1 | effet qui dure |
| Déplacer | pousser ou attirer (3 m par point) ; voler ; se téléporter à 10 m, à 150 m, vers un lieu connu, sur un autre plan | — ; 3 ; 2, 5, 9, 10 | déplacement forcé, téléportation, voyage |
| Percevoir | la magie à 9 m ; le noir ; l'invisible ; *à travers* ; *les pensées* | 1 ; 1 ; 3 | révéler, effet qui dure |
| Tromper | rendre invisible ; une image ; *effacer un souvenir* | 3 ; 3 | effet qui dure, illusion |
| Contraindre | charmer, effrayer ou pire ; donner un ordre d'un tour | l'état ; 2 | effet qui dure, conduite |
| Transformer | agrandir, rapetisser ; réparer ; *changer la matière* ; *vieillir* | 1 ; 1 | effet qui dure, objet |
| Créer | de la lumière ; *le temps qu'il fait* | 1 | effet qui dure |
| Défaire | dissiper un sort d'un niveau donné ; lever une malédiction ; ouvrir ; briser ; *remonter le temps* | celui d'un sort de ce niveau ; 5 ; 3 ; 3 | fin d'effet, objet |
| Renforcer | +1d4 aux attaques et aux sauvegardes, ou −1d4 à qui s'y oppose ; hâter | 1 ; 3 | effet qui dure |

**États** : léger, À terre, Assourdi, Empoisonné, Charmé, Effrayé, Empoigné ; lourd, Aveuglé, Entravé, Neutralisé ; extrême, Paralysé, Étourdi, Inconscient, Pétrifié. Un état lourd ou extrême tenu par la concentration se combat à la fin de chaque tour.

**Sorts de référence**, tenus par les tests : Boule de feu 5 (la charge exacte du SRD), Trait de feu 2, Vague qui repousse 2, Soins 2, Bouclier 2, Armure magique d'une heure 3, Cécité 4, Paralysie 8, Saut dans la brume 3, Bénédiction sur trois personnes 4, Hâte 4, Invisibilité d'une heure 4, Détection de la magie 1, Dissipation d'un sort de niveau 3 : 5.

Un sort composé est une **fiche de sort ordinaire** (`spell_casting` et `effects`) : son niveau, pour qui le contre ou le dissipe, est celui du sort que son coût égale.

### 7.3 Le coût

Somme des réglages, minimum 1. Échelle calée sur les points de sort du Guide du maître (niveaux 1 à 9 : 2, 3, 5, 6, 7, 9, 10, 11, 13).

| Réglage | Coût |
|---|---|
| Force : dégâts ou soins | 1 par tranche de 2d6 |
| Force : état léger, lourd, extrême | 1, 3, 7 |
| Cible : soi ou contact ; une créature à vue ; chaque doublement du nombre | −1 ; 0 ; +1 |
| Zone : cône ou ligne de 5 m ; rayon de 6 m ; chaque doublement du rayon | 0 ; +1 ; +2 |
| Portée : 500 m ; l'horizon ; un lieu connu hors de vue | +1 ; +2 ; +4 |
| Durée : instantané ; 1 minute avec concentration ; 1 heure ; 1 jour ; permanent | 0 ; +1 ; +2 ; +3 ; +6 |
| Garantie (touche sans jet, pas de sauvegarde) ; vitesse (action bonus, réaction) | +1 ; +1 |
| Téléportation : 10 m ; 150 m ; lieu connu ; autre plan | 2 ; 5 ; 9 ; 10 |

Précisé au code (V5-31) : « à vue » vaut 45 m ; un doublement entamé se paie ; 1 minute se tient par la concentration, les durées plus longues non ; ce qui ne se fait que sur soi ne coûte pas moins d'y rester ; un cône ou une ligne qui double coûte +2, comme un rayon.

Un sort à 1 point est **gratuit** quand ses deux compétences atteignent 5.

### 7.4 Le plafond, forcer, le rituel

- **Plafond** : le coût ne dépasse pas le niveau de la plus faible compétence engagée.
- Seul un niveau **vraiment pratiqué** compte ici, jamais la moitié d'une voisine : un élément neuf a un plafond de 0, et se tente en forçant.
- **Forcer** : jusqu'à 5 points au-dessus, sur un jet de Volonté contre `10 + coût`. Échec : un **contrecoup** tiré sur une table (brique G4), écrite sur la fiche de la Canalisation ; ses dégâts lisent le dépassement (`overcast`).
- **Rituel** : plusieurs personnes mettent leurs points en commun ; le plafond de qui mène monte de 1 à chaque doublement du nombre de participants ou d'heures. En solo, il se dit dans la phrase ; à la table, il se mène depuis la carte du sort, hors combat, avec les fiches que l'on tient (V5-42).

**En réaction** (V5-50, *choix maison*) : un sort lancé en réaction (Bouclier, Contresort) ou par une aptitude se paie en points comme les autres, mais ne se force pas : la fenêtre ne s'ouvre que si le plafond et la réserve suffisent.

### 7.5 Les recettes

- Une **recette** est une composition réussie une fois. Elle se lance ensuite sans jet.
- **Première fois** : jet de découverte, `d20 + Arcanes` contre `10 + coût`. Échec : points perdus et contrecoup. L'essai prend une heure par point de coût, huit au plus *(chiffre maison)*. En solo, « je compose un sort pour… » dans le fil le tente aussi, par le lexique de l'atelier.
- Une recette réussie devient **une page du wiki de la partie** (une fiche de sort du ruleset de la partie), au nom de qui l'a découverte. Elle s'enseigne, se vend, se lit dans un livre.
- **Apprendre et affiner** : 4 heures d'étude par point de coût pour savoir la lancer, 12 pour la payer un point de moins, 36 pour deux *(chiffres maison)*. Une personne qui la sait enseigne deux fois plus vite, jusqu'où elle l'a elle-même étudiée ; un parchemin, une fois et demie, jusqu'à savoir la lancer ; seul·e, on affine ce qu'on sait déjà.
- **Enchanter** un objet est une recette à durée permanente : voir `specs/butin-procedural.md` et V4-412.
- **Parchemin** : une recette et ses points, usage unique ; lire sa langue ; si le coût dépasse l'Arcanes de qui lit, un jet décide.

**Dans le code** (V5-32, `src/core/rules/recettes.ts`) : la fiche du sort porte `recipe` (coût, compétences engagées, qui l'a trouvée) dans son bloc `spell_casting` ; sans `recipe`, un sort coûte son niveau, et `rangerUnSort` (V5-39) lit son intention et son élément dans sa charge d'effets. Quand la lecture hésite, la fiche de la compétence tranche : `spells` y nomme les sorts qui lui reviennent, et `apart`, sur la Canalisation, ceux qui n'engagent qu'elle, avec la raison. Les heures d'étude vivent dans la pratique de chacun·e, sous `recipe:<clé du sort>`, et les mélanges déjà essayés dans `practice.mixes`. Un état que laisse le contrecoup tient une minute au plus et se combat à chaque tour (Volonté contre 10 + le dépassement).

### 7.6 Ce qui rend un sort possible

**Un sort ne peut changer que ce que le moteur suit.** Aucun effet libre, aucun « le MJ improvise ». Chaque système simulé peut recevoir une poignée magique ; celles qui manquent sont des briques à créer, une par ticket.

| Système suivi | Sorts ouverts | État |
|---|---|---|
| Points de vie, états, positions, zones | le combat | existe |
| Objets, portes, serrures | réparer, ouvrir, verrouiller, briser | existe |
| Lieux, voyages, plans | téléportation, portails | existe |
| Ce qu'une personne porte, passages dissimulés | voir à travers, trouver ce qui est caché | existe (V5-40) |
| Attitude, psyché, secrets des PNJ | charmer, apaiser existent ; lire les pensées | existe (V5-40) |
| Ce que chaque PNJ sait du personnage | effacer un souvenir | existe (V5-40) |
| Météo | dégager, pluie, brouillard, orage | existe (V5-40) |
| Horloge et calendrier | figer, vieillir, remonter d'un round (fait, V5-41) ; au-delà, des points de retour du monde | existe pour un round ; au-delà, à créer, lourd |
| Prix et denrées | transmuter (fait, V5-41), faire pousser | transmuter existe ; faire pousser, à créer |
| Population et lieux d'une région | catastrophe (V5-41) | existe |

### 7.7 La foi, le pacte, les lieux

**La foi** s'appuie sur la doctrine de V4-384 (dieux, domaines, valeurs, ce que la foi condamne et admet, heure de la prière, offrande).

- La **Ferveur** est la compétence du Lien. Elle monte avec les heures passées en rites et en actes que la foi valorise, hors des 8 heures de pratique. Elle fixe la puissance d'une prière et la taille de la réserve (4 points par niveau).
- **La Faveur se gagne par les actes, jamais par le repos** (décision de l'auteur du 1er janvier 2027). Un rite de la foi ou un acte qu'elle valorise en donne ; un acte qu'elle condamne en retire. La doctrine de chaque foi dit déjà lesquels : pèlerinage, don, soin donné, jeûne, abstinence, ou au contraire meurtre, sacrifice, fête. Rien n'est écrit par religion dans le code.
- **Barème de départ** *(à régler)* : le rite du jour 1 point ; un acte valorisé 2 à 5 selon son poids ; un grand acte (un pèlerinage) 10. Une faute retire ce qu'un acte du même poids aurait donné ; une faute grave vide la réserve.
- **Trois garde-fous**, validés par l'auteur : un même acte ne rapporte qu'une fois par jour, un pèlerinage une fois par lieu et par an ; la réserve ne dépasse jamais 4 points par niveau de Ferveur ; **tout acte qui compte est reconnu par le moteur**, dans une liste fermée de genres d'actes. Ceux que le jeu ne constate pas de lui-même (une abstinence, un service rendu sans jet) passent par un geste déclaré, que le moteur date et borne. À la table, le MJ accorde ou retire.
- On ne lance que les **prières** de la foi : des recettes fixes, tirées des domaines de ses dieux (chaque domaine ouvre des éléments et des intentions, donnée du ruleset). Ni composition libre ni découverte.
- Une foi qui tient la magie pour une faute interdit la Canalisation à ses fidèles. Une foi sans dieu qui réponde ne prête rien ; sa Ferveur vaut Volonté contre la peur et le charme.

**Ce que V5-34 a tranché en codant** :

- **L'aumône se paie** : « je donne 5 pa aux pauvres », « je laisse 2 po au temple » ou « je fais l'aumône » (une pièce d'argent sans somme dite) sortent l'argent de la bourse, dans toute partie solo, et comptent comme aumône pour la foi suivie. Prier sans suivre aucune foi se dit, avec où en écrire une.
- La foi commence au premier rite. Avant lui, rien n'est gagné ni perdu. Chaque rite relit la doctrine de la foi écrite sur la fiche ; si la foi a changé depuis, c'est une **conversion** : la Faveur tombe à zéro et la moitié des heures de Ferveur est perdue.
- Ce qu'une foi pense d'un acte se calcule de ses domaines, de ses valeurs et de ses écarts ; les trois actes dont elle est la plus proche comptent toujours pour honorés, pour que personne ne soit sans moyen de regagner sa Faveur.
- Une foi écrite à la main, absente de l'histoire du monde, prend les domaines que son texte nomme.
- Une prière se paie en Faveur ou ne se lance pas : elle ne se force jamais, ne se lance pas en réaction et ne profite pas d'un rituel. Une prière plus haute que la Ferveur attend.
- À la table, des dieux `lointains` sont tenus pour présents : le MJ sait où l'on est et note un acte ou retire de la Faveur à la main.

Équilibre voulu par l'auteur : qui canalise a payé des années d'étude et retrouve ses points en dormant ; qui croit n'étudie rien, mais doit agir pour chaque point et peut les perdre par une faute.

**Le monde répond à la foi, pas la règle de magie.** Une foi qui valorise la violence rapporte beaucoup à un personnage violent ; ce qui la borne est ailleurs : la loi de la ville punit l'acte, la réputation suit, et l'histoire sait déjà mépriser ou persécuter une foi (`specs/histoire-du-monde.md` §25 : lieu de culte caché, conversions forcées, guerre de foi), jusqu'à la faire disparaître. Cela joue dans les deux sens et dépend du lieu : un pays belliqueux accueille une foi qui partage ses valeurs et se méfie d'une foi de paix (V5-80).

**Le pacte** suit les mêmes règles avec une puissance du monde (§26 de l'histoire) : le Lien relève le plafond dans la nature de la puissance ; le prix est une **dette**, que le générateur d'intrigues réclame comme un service. Refuser rompt le pacte.

**Ce que V5-35 a tranché en codant** *(chiffres maison)* :

- **Signer prête tout de suite** : le Lien commence au niveau 3, le crédit est plein (4 points par niveau) et la dette naît avec lui. Le crédit ne revient pas au repos : on demande davantage, et la dette s'alourdit d'un cran (cinq au plus), ou l'on rend le service, qui le refait et fait monter le Lien (40 heures par cran).
- **En solo, on signe avec la puissance qui tient la contrée où l'on est**, par la phrase. À la table, le MJ choisit une puissance du monde ou en nomme une, et tient lui-même le service pour rendu : rien ne se réclame seul.
- **La dette se réclame entre 60 et 240 jours** après la signature, par une intrigue « La dette du pacte » qui offre une quête : parler à quelqu'un, faire taire quelqu'un, ou tenir une garde. Elle ne promet pas d'argent. Un pacte rompu par un refus garde sa dette : la puissance vient la réclamer autrement.
- **Une puissance disparue** (sortie de l'histoire, ou vaincue en jeu) ferme le pacte : ni crédit, ni sorts, ni dette.
- **Les sorts prêtés** sont des recettes fixes, communes à tous les pactes ou propres à la nature de la puissance (donnée du ruleset). Ils se paient en crédit, ne se forcent pas et attendent que le Lien suffise. Un seul pacte à la fois ; la foi et le pacte peuvent se porter ensemble.

**Les lieux** : une source naturelle refait la réserve au repos court et donne +2 au plafond sur place ; une terre sacrée refait la Faveur ; une terre maudite donne +2 à l'Ombre et aggrave les contrecoups.

**Dans le code** (V5-36, `src/core/rules/lieuxDeMagie.ts`) : seule compte la contrée où l'on se trouve. L'élément que nourrit une terre maudite est écrit sur sa fiche (`thrives`) ; le dépassement lu par le contrecoup y monte de 2 *(chiffre maison)*. Un rituel dure de une à vingt-quatre heures ; un doublement entamé ne compte pas, et les points se paient à parts égales.

## 8. Les réglages au début de partie

Ils s'inscrivent au **registre** de V4-417, dans les domaines de `specs/debut-de-partie.md`. Aucun écran à part.

| Réglage | Domaine | Valeurs | Fixé à la création |
|---|---|---|---|
| Longévité de chaque espèce | `longevite` | des années, ou sans âge (V4-419) | oui |
| La vieillesse | `progression` | allumée (défaut) ou coupée (§4) | non |
| Qui canalise | `magie` | `aucune`, `reservee` (don Étincelle, une personne sur mille), `savante` (2 % au plus, le monde d'aujourd'hui), `courante` (20 % au plus) | oui |
| Les dieux | `fois` | `repondent`, `lointains` (seulement en terre sacrée ou lieu de culte), `muets` | non |
| Budget de dons et de tares | `progression` | 0 à 6, défaut 3 | oui |
| Heures de départ | `progression` | d'après l'âge, ou un total fixé | oui |

**Où ils vivent** (V5-37) : « qui canalise » dans les réglages du monde (`canalisation` : `none`, `reserved`, `learned`, `common`), que l'histoire lit, et recopié avec le budget et les heures dans `table_settings.birth`, que la fiche et la naissance lisent. Ce que le monde ferme à quelqu'un se lit comme une tare qui plafonne la Canalisation à zéro ; un don la rouvre s'il porte `opens_channeling`. « Les dieux » (V5-34) vivent dans `table_settings.gods` (`answer`, `distant`, `silent`) et se changent en cours de partie.

**Les sorts connus au départ suivent la source de la magie** (décision de l'auteur) : avec `regles`, tout le grimoire du ruleset est connu ; avec `monde`, les recettes **naissent de l'histoire**. Pas de cran « aucun sort » : qui a canalisé avant la partie naît avec autant de sorts que son niveau, parmi ceux que sa ville natale enseigne, sinon ceux qu'on enseigne quelque part.

### 8.1 Les recettes naissent de l'histoire

- Chaque année simulée, une ville peut voir naître une recette, avec une chance proportionnelle au nombre de gens qui y pratiquent la magie (`state.puissances.magie` et le réglage « qui canalise »).
- Les recettes simples d'abord : une découverte demande une personne dont le niveau atteint le coût.
- Les sorts du ruleset servent de **catalogue** où l'histoire puise ; chacun reçoit le nom de qui l'a trouvé, dans la langue du peuple.
- Une recette vit comme un **savoir** de V4-344 (elle passe, se perd et dort dans des ruines), mais dans sa propre couche : une ville ne garde que huit traces, et le catalogue compte des centaines de sorts (ADR 0229).
- Attendu *(à régler au banc de cohérence)* : après 100 ans, une poignée de recettes simples ; après 500 ans, les sorts courants jusqu'à 5 ou 6 points ; après 2 500 ans, presque tout le catalogue et beaucoup de recettes perdues.

**Ce qui est fait (V5-38)**, tous les chiffres étant des choix maison (`sim/recettes.ts`) :

- **Le catalogue** se recopie dans le monde à sa création (`world.sorts` : clé, nom, coût), quand la magie vient du monde. Sans lui, l'histoire est celle d'avant, à l'octet près.
- **Un pas tous les dix ans.** Une ville trouve un sort avec une chance proportionnelle à ses praticiens (un sur dix mille par pas), multipliée par ce qu'elle sait déjà (quinze fois de plus par sort) : un monde jeune en a peu, une école en trouve beaucoup. Elle cherche parmi les soixante plus simples qui restent, les premiers le plus souvent, au plus deux points au-dessus de ce qu'elle sait faire et dans la portée de sa meilleure tête (`3 + 1,5 × log2(praticiens)`).
- **Elle en apprend** un de ses voisines par route une fois sur deux, et ceux de sa ruine quand on la rebâtit. **Elle en retient** `3 × √praticiens`, soixante au plus ; ce qui dépasse s'oublie par moitié. Un ban de la magie fait donc oublier en quelques décennies.
- **Une ruine** garde trois sorts. Un sort qu'aucune ville en vie ne tient est perdu ; une ville le retrouve rarement (trois recherches sur cent suivent un sort perdu), et le personnage dans un livre : celui d'une ruine qui le gardait, ou d'un lieu sur quatre parmi ceux qui gardent un livre, si le sort fut trouvé avant lui.
- **Mesuré** sur Anteau, dix graines, avec un catalogue de 414 sorts (le plus bas · la médiane · le plus haut) :

| Années | Sorts connus | Sorts perdus | Le plus cher |
|---|---|---|---|
| 100 | 5 · 14 · 35 | 0 · 0 · 1 | 1 · 2 · 2 points |
| 500 | 8 · 164 · 251 | 0 · 1 · 9 | 1 · 5 · 7 points |
| 2 500 | 88 · 332 · 406 | 8 · 120 · 296 | 11 · 13 · 13 points |

- **En jeu** : la page de la ville dit les sorts qu'elle tient et qui a trouvé quoi ; quelqu'un d'ici les enseigne au prix d'une leçon, sauf là où la magie est au ban ; la carte « Ton savoir » les propose ; un mage du lieu en sait autant que son niveau ; le livre d'une ruine porte d'abord un sort perdu, tu avant d'être lu, qui s'étudie ensuite comme un parchemin.

## 9. Les créatures

- Les blocs du SRD servent tels quels (§6). Le **danger** d'un bloc se calcule de ses nombres (points de vie, CA, attaque, dégâts par round) et s'affiche en comparaison du personnage, jamais en niveau : combien de fois plus longtemps que la créature il tiendrait. Quatre fois : sans danger ; une fois et demie : à portée ; au-delà des deux tiers : à égalité ; au-delà du quart : danger ; en dessous : danger mortel *(à régler)*.
- **Les créatures apprennent aussi** : l'âge d'une créature lui donne des heures par la même règle.
- **L'assembleur** fabrique une créature à graine fixe, tous ses nombres venant de tables de règles : une base (bloc du ruleset) × un gabarit (ancien, jeune, mort-vivant, géant, corrompu, sacré) × un à trois traits d'élite (effets déjà connus du moteur) × l'histoire du lieu (faune, menaces, terres marquées).
  Codé par V5-44 : la clé d'une créature assemblée est sa recette, sa fiche se refait à chaque lecture.
- **Où elle naît** (V5-46) : la fiche d'un gabarit ou d'un trait dit les terres où il vient souvent (`often`), seulement (`only`) ou jamais (`never`). Une terre maudite n'a jamais de créature sacrée. La créature assemblée tient dans le budget de PX de la rencontre qu'elle remplace.
- **Son âge** (V5-46) : le bloc vaut pour l'âge adulte ; chaque niveau gagné ensuite donne +1 à l'attaque, aux sauvegardes et au DD, 15 % de points de vie et de dés de souffle *(à régler)*.
- **L'unique** : une grammaire de corps (parties, matière, attaque, faiblesse) tirée une fois, avec un nom. Codé par V5-45, spec `specs/creatures-uniques.md` ; ses tables vivent dans le code, dans tous les jeux de règles.

### 9.1 La page d'une fiche (V5-49)

Une seule forme pour les cinq familles et les gabarits, celle que l'auteur a prise pour les sorts et les espèces : des puces d'identité, puis des tableaux soignés (`components/rules/FicheSansClasse.tsx`, les mots dans `src/i18n/fichesSansClasseFr.ts`). Prise par défaut le 2 janvier 2027, l'auteur la corrige après coup.

| Famille | Puces | Tableaux |
|---|---|---|
| Compétence | famille ou fond, ce qu'elle nourrit, son rôle, ce qu'un livre en apprend | ce qu'elle couvre (tests, armes, outils) ; ses techniques (niveau, heures, paliers suivants) ; pour la magie, ses pouvoirs, ses mélanges, ses sorts repliés, le contrecoup |
| Don ou tare | genre, catégorie, ce qu'il coûte ou rend, sa lignée | ce qui change, toujours face à l'ordinaire ; ce avec quoi il ne se prend pas |
| Origine | milieu, lettres, train de vie, qui élève ainsi | ce qu'on y apprend ; ce qu'on en garde et ce que le lieu doit avoir |
| Prière | celles de la compétence qui tient la foi | un tableau par domaine, celles de toute foi d'abord ; le pacte a la même forme, par nature |
| Recette | la fiche du sort, inchangée | son coût, les compétences qu'elle demande, qui l'a trouvée |
| Gabarit de créature | gabarit ou trait, son épithète, ses crans | ce qui change, sur quelles créatures, où elle naît ; un nombre qui suit la créature se lit « 1d6 à 4d6 » |

## 10. Ce que la spec ne tranche pas

- Tous les chiffres *(à régler)*.
- Les listes elles-mêmes, que l'auteur retouche dans son ruleset.
