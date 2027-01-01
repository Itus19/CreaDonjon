# Le butin assemblé

**Version :** 0.2 — 31 décembre 2026 (l'auteur a répondu aux décisions le jour même : §16 ; les chiffres sont un premier jet que le banc de V4-402 règle). **Tickets :** V4-400 à 412, V4-430 et V5-51 (ancien V4-413), `docs/backlog-v4/17-le-butin-assemble/`. **Décision :** ADR 0218 (acceptée). **Document de conception pour l'auteur :** https://claude.ai/artifact/6N4jj1U6YMy3ShnLzNX8md, qui prolonge « Mes règles sans classes » (https://claude.ai/artifact/FU4QYYV2JuHg4xzMBng21G).

Demande de l'auteur (31 décembre 2026) : « une création procédurale, émergente, d'objets, d'armes, d'artefacts, avec des niveaux de rareté un peu à la Diablo, ou à la Path of Exile, quelque chose qui soit hyper riche », pour le solo et pour ses règles personnelles.

## 0. Sommaire

1. Les principes · 2. La recette d'un objet · 3. Les matières · 4. La facture · 5. Les propriétés · 6. La rareté et la capacité · 7. La provenance · 8. Les sources et le tirage · 9. Reconnaître · 10. Fabriquer, commander, enchanter · 11. L'objet gagne une histoire · 12. Artefacts et panoplies · 13. Les deux rulesets · 14. Où vit le code · 15. Ce qui est écarté · 16. Les décisions de l'auteur · 17. Les gemmes

## 1. Les principes

1. **Un objet est assemblé, pas tiré d'une liste** : une base, une matière, une facture, des propriétés, une provenance.
2. **Une seule grammaire** pour trouver, fabriquer, commander, enchanter et éveiller un objet : le tirage du butin appelle les fonctions de l'atelier (la leçon de Caves of Qud).
3. **La variété, pas l'inflation.** Le d20 ne supporte pas les nombres de Diablo : les bonus chiffrés restent petits (au plus +3 magique, +2 de facture, non cumulés) ; la richesse vient du nombre de propriétés possibles, de leurs conditions et de l'histoire de l'objet.
4. **Jamais calé sur le personnage.** Le butin suit qui a fait l'objet (la provenance) et qui le possède (la source). Personne ne lâche ce qu'il ne portait pas : c'est la règle déjà tenue pour les PNJ (inventaire tiré une fois à la création de la page).
5. **Le moteur décide, à graine fixe** (règles 8 et 9, ADR 0148). Tous les nombres viennent des tables ; l'IA ne nomme ni ne chiffre rien. Les noms sortent de la plume du moteur.
6. **Rien de dérivé n'est gardé** (règle 16) : la ligne du sac garde la recette ; la rareté, la valeur, la capacité employée, les modificateurs se recalculent.
7. **Le personnage ne voit que ce qu'il sait** (règle 5) : une propriété non reconnue ne quitte pas le serveur, comme l'estimation de V4-102 et la ligne non identifiée de V4-95.

## 2. La recette d'un objet

La ligne du bloc `inventory` (`src/core/schemas/blocks/inventory.ts`) garde `ref` (la base : la fiche d'équipement, inchangée) et gagne un champ facultatif `made` :

```ts
made: {
  material: string,            // clé de matière (§3)
  material_from?: string,      // un reste précis : `beast:<clé>` ou l'id d'une créature nommée
  craft: "crude" | "common" | "careful" | "fine" | "master" | "masterpiece",
  traits?: string[],           // traits de facture (§4.2), clés du fonds
  props?: { key: string, set?: Record<string, number | string>, known?: true, awakened?: true }[],
  flaws?: { key: string, set?: Record<string, number | string>, known?: true }[],
  origin?: string,             // la provenance (§7) : `town:<id>@<année>` ou `figure:<id>`
  maker?: string,              // la personne nommée, quand il y en a une
  seed: number,
  name?: string,               // le nom propre, quand il en a un
  deeds?: { year: number, kind: string, ref?: string }[]   // les faits (§11), bornés à 12
}
```

- C'est du JSON de bloc : aucune migration SQL. Une ligne sans `made` est un objet d'avant, lu comme aujourd'hui.
- `made` et `magic` (ADR 0157, la fiche magique posée sur une base) s'excluent : un objet du Manuel reste une fiche, un objet assemblé porte sa recette. Le réglage de partie de V4-404 dit lequel le monde produit.
- Toutes les lectures d'arme et d'armure passent déjà par `ref` : elles restent justes. Ce que `made` ajoute se lit par une seule fonction, `objetAssemble(ligne, tables)`, qui rend les modificateurs, activations et ressources dans le vocabulaire d'effets commun (ADR 0152), comme le ferait une fiche. Aucune brique nouvelle à l'étape 1.

## 3. Les matières

Une donnée du ruleset, livrée dans `data/butin/matieres.json` et surchargeable par le ruleset personnel (en base). Par matière : `key`, les familles de base qu'elle accepte (lame, armure de métal, bois, cuir, bijou…), `capacity`, `affinity` (éléments), `craft_min` (le niveau de métier demandé), `value_mult`, `goods` (la famille de denrées de `src/core/economie/familles.ts` d'où elle sort), et des effets sans magie exprimés en modificateurs existants (`fragile`, argent, mithral et adamantium : ceux des fiches du SRD).

Première liste (document de conception, § « Les matières ») : os et silex, bronze, fer, acier, obsidienne, argent, cristal, matière altérée (V4-99, V4-100, V4-103), reste d'une bête (V4-100, capacité selon son danger), mithral, adamantium, fer d'étoile. Une propriété d'un élément accordé compte 1 point de moins **pour la capacité**, jamais pour la rareté.

`economie/objets.ts` donne déjà la matière principale de chaque objet du SRD (fer, bois, étoffe) : c'est la matière par défaut d'une base.

## 4. La facture

### 4.1 Le jet

Une fois, à la fin de l'ouvrage : d20 + le niveau de métier (règles sans classes) ou le jet d'outil (D&D 2024). Seuils 10, 15, 20, 25, 30, 35 : grossière, courante, soignée, fine, de maître, chef-d'œuvre ; sous 10, l'ouvrage est raté et la moitié de la matière perdue. La même fonction `factureDuJet(total)` sert au personnage, à un PNJ qui fabrique et au tirage du butin.

| Facture | Arme | Armure, bouclier | Traits | Capacité | Valeur |
|---|---|---|---|---|---|
| grossière | −1 à l'attaque, se brise sur un 1 | −1 CA | 0 | −1 | × 0,5 |
| courante | — | — | 0 | 0 | × 1 |
| soignée | — | — | 1 | +1 | × 2 |
| fine | +1 attaque | prérequis de port −1 | 1 | +2 | × 5 |
| de maître | +1 attaque et dégâts | +1 CA | 2 | +4 | × 15 |
| chef-d'œuvre | +2 attaque, +1 dégâts | +1 CA | 3, marque de l'artisan | +6 | × 50 |

Le bonus de facture et un bonus magique de même nature ne se cumulent pas : le meilleur compte (un modificateur de source `craft`, écarté quand un modificateur magique de même cible est actif).

### 4.2 Les traits de facture

Des propriétés sans magie, du même fonds que le §5 avec `magic: false` : acérée, équilibrée, allégée, lestée, renforcée, ajustée, vite mise, dissimulée, mécanique sûre, de voyage, à chaton, ornée. Elles ne pèsent rien dans la rareté et la capacité, ne s'éteignent pas sous une antimagie, et se voient par « jauger » (§9). « Ornée » porte l'id d'un événement de l'histoire du monde.

Codés par V4-401 (`data/butin/traits-de-facture.json`). Deux écarts avec la conception : « acérée » compte un 1 comme un 2 au lieu de le relancer (la cible `die_min` existante), et « équilibrée » se lance à 6 m, sans portée longue.

## 5. Les propriétés

Un fonds fermé, `data/butin/proprietes.json`, validé par Zod. Par propriété :

- `key`, `family` (un objet ne porte jamais deux propriétés de la même famille), `tags` (où elle se pose : arme, armure, bouclier, bijou, bâton, consommable…),
- `intent` et `element` : sa lecture dans la grammaire des sorts des règles sans classes (douze intentions, dix éléments). Ce sont des étiquettes tant que la grammaire n'est pas codée ;
- `bind` : `once` (usage unique), `charges`, `constant`, `on_hit`, `when_hit` ; `when` : une condition facultative (genre de créature, nuit, terre, porteur blessé), qui retire 1 ou 2 points ;
- `weight` : son poids en points de magie, en formule des réglages (`set`) ;
- `effects` : ce qu'elle fait, en modificateurs, activations et ressources du vocabulaire commun. **Aucune propriété n'entre au fonds sans effets joués par le moteur.**

Poids du premier jet : +1/+2/+3 à l'attaque et aux dégâts ou à la CA : 3/6/10 ; +1d4/+1d6/+2d6 d'un élément par coup : 2/3/6 ; résistance : 6 ; +1/+2 à une compétence : 1/3 ; avantage sur une compétence : 3 ; voir dans le noir / l'invisible : 2/6 ; +3 m / marcher sur l'eau / voler : 2/3/8 ; état sur un coup, léger/lourd : 3/7 ; technique de compétence (ou aptitude) prêtée ou changée : 6. Usage unique : la moitié du coût du sort ; à charges : le coût du sort +1 (jusqu'à 3 charges) ou +2 (jusqu'à 7).

Codé par V4-402 (`data/butin/proprietes.json`), poids réglés par le banc : l'armure +1/+2/+3 pèse 6/10/15 (le SRD la dit rare, très rare, légendaire), la Résistance de 5 à 7 selon le type, un sort enclos 2/3/5/6/7 du niveau 1 au niveau 5, plus 1 (jusqu'à trois charges), 2 (sept) ou 3 (à volonté). Les défauts « vouée », « liée à une terre » et « capricieuse » attendent une brique ; d'autres, jouables, les remplacent.

Les **défauts** (`flaws`) sont au même fonds, avec un poids négatif : voyante, bruyante, vouée, assoiffée (1) ; liée à une terre, capricieuse, vorace, jalouse (la malédiction de V4-95), lourde à l'âme (2).

Le même fonds sert aux traits d'élite des monstres du générateur de créatures (hors de ce thème) : on ne l'écrit qu'une fois.

## 6. La rareté et la capacité

- **Rareté** = la somme des poids bruts des propriétés magiques (sans défauts, sans accord), lue sur l'échelle : 0 ordinaire ; 1-2 commun ; 3-5 peu commun ; 6-9 rare ; 10-14 très rare ; 15 et plus légendaire. `artifact` est réservé aux objets de l'histoire (§12). Légendaire et artefact ne sont pas deux crans d'une même échelle (précision de l'auteur, 31 décembre) : un objet légendaire est un sommet de facture et d'enchantement, qu'on pourrait refaire ; un artefact est unique, né d'un événement, et peut être faible. À l'écran, chacun a sa couleur : or pour le légendaire, turquoise pour l'artefact, jamais le rouge des défauts. Ce sont les raretés que lisent déjà `connaisseurs.ts`, `fabricationSrd.ts` et `identification.ts`.
- **Capacité** = celle de la matière + celle de la facture. La somme des poids, accord et défauts déduits, ne la dépasse pas. Seuls un éveil (§11) et un artefact passent au-dessus.
- **Le banc de calibrage** (V4-402) réécrit les objets magiques du SRD dans le fonds et mesure la part dont la rareté calculée retombe sur la rareté écrite ; cible : 80 % au moins, les écarts listés.
- **Harmonisation** : demandée à partir de 6 points. C'est un **réglage de début de partie** (décision de l'auteur, 31 décembre), `harmonisation`, inscrit au registre de V4-417 dans le domaine des objets, en deux parties :
  - `limit`, le nombre d'objets liés à la fois : `none` (illimité, aucun lien à nouer), `fixed` avec `count` de 1 à 6 (3 par défaut), ou `grows` (trois, quatre à Volonté 8, cinq à Volonté 14 ; proposé seulement quand les règles de la partie ont la compétence Volonté) ;
  - `bond`, le temps pour se lier : `instant`, `short_rest` (par défaut) ou `long_rest`.
  Par défaut : `fixed` 3 et `short_rest` sous D&D 2024 (la règle du livre), `grows` et `short_rest` sous les règles sans classes. Comme tout réglage, il se change en cours de partie ; si la limite baisse, la personne choisit quels liens elle garde.
  **Codé par V5-51** (`src/core/rules/harmonisation.ts`, réglage `table_settings.harmonisation`, `null` = ce que disent les règles). Se lier marque la ligne du sac (`bonding`) et compte aussitôt dans la limite ; le repos demandé noue le lien, et c'est alors que se réveille une malédiction. À `none`, porter un objet vaut s'y lier, malédictions comprises. Baisser la limite ne rompt rien : l'écran dit combien de liens rompre, et rien de nouveau ne se lie d'ici là. Ce qui ajoute un emplacement par les règles (Voleur 13) s'ajoute à la limite. Hors d'une partie, le lien est immédiat. Le défaut « vouée » attend la Ferveur.

## 7. La provenance

`provenanceDe(monde, lieu, année, graine)` rend, sans rien garder :

- les matières possibles et leurs poids de tirage (l'abondance des denrées de la ville, V4-84, à l'époque dite) ;
- la distribution des niveaux d'artisan (taille de la ville, corps de métiers et école de V4-39, savoirs de V4-36 et V4-344) ;
- la part d'objets enchantés et la distribution des niveaux de qui enchante (la place de la magie de la ville, V4-42 ; plafonnée par le réglage de présence de la magie) ;
- les éléments favoris (domaines des dieux de la foi locale, V4-384 ; empreinte magique de la contrée, V4-98) ;
- la langue des inscriptions et la façon de nommer (V4-37, V4-375 et suivants).

Codé par V4-403 (`src/core/butin/provenance.ts`), d'après la seule page de la ville : `faitsDeLaVille` puis `provenanceDe(faits, année)`. La graine n'entre que dans les tirages.

Un objet ordinaire n'a pas de provenance gardée : il est du lieu où on le trouve.

## 8. Les sources et le tirage

Une source rend une valeur à dépenser et une provenance :

| Source | Branchement |
|---|---|
| une personne | l'inventaire tiré à la création de sa page : son arme et son armure sont assemblées d'après son métier, sa fortune et ses niveaux |
| une bête | ses restes (V4-100) : des matières, jamais un objet fini |
| un monstre qui amasse | ce que l'histoire dit qu'il a pris ; chaque pièce garde la provenance de sa victime |
| un lieu d'aventure | par niveau et par salle (V4-356), d'après ses occupants successifs |
| un étal, un atelier | ce que ses artisans savent faire (§10) |
| une récompense | elle suit le **rang de la quête** (`rangDeLaQuete`, V4-353) : la valeur à dépenser et le niveau de facture montent avec le rang ; plafonnée par V4-351 |

Le tirage `tirerUnObjet(source, graine)` : base → matière → facture (un niveau d'artisan tiré, puis `factureDuJet`) → enchantements (y en a-t-il, niveau de qui enchante, propriétés pesées par les étiquettes et les éléments favoris, sous la capacité) → défauts → nom. Paresseux : à la découverte, comme tout ce qui émerge d'agrégats. Même graine, même objet.

Un **réglage du monde** `butin` : `manual` (les fiches du ruleset, comme aujourd'hui) ou `assembled`. Il rejoint les réglages existants (`REGLAGES_DU_MONDE` dans `src/server/repos/blocks.ts`, V4-277 : guilde, langues, coutumes…) et leur écran ; aucun autre thème n'avait de réglage pour les objets (vérifié le 31 décembre). Modifiable en cours de partie ; les objets déjà tirés ne changent pas.

Codé par V4-404 (`src/core/butin/tirage.ts`, `sources.ts`). Le niveau de qui possède l'objet relève celui de l'artisan (on ne porte pas l'ouvrage d'un apprenti au niveau 12) et la part d'objets enchantés ; sa fortune, de −2 à 3, l'artisan qu'il s'offre. Un objet enchanté prend la plus belle facture de trois ; un sur sept a un défaut. La récompense d'une affiche est prise sur la prime, la moitié au plus.

## 9. Reconnaître

Trois gestes, qui étendent V4-95 :

- **Jauger** (le métier de la base ; l'outil sous D&D 2024, DD 10) : matière, facture, traits de facture, et combien de choses restent à reconnaître. La matière et la facture se voient sans jauger : les chiffres du sac les disent.
- **Reconnaître** (Arcanes, DD 10 + le poids) : une propriété à la fois ; `known` passe à vrai sur la ligne. Une propriété reconnue une fois l'est sur tout objet futur : le savoir est gardé avec le personnage (`lore`, dans son sac), et la propriété a sa page dans le wiki de la partie, découverte. Une propriété qui s'est manifestée trois fois est reconnue sans jet : à une touche, ou à un repos pour ce qui joue sans cesse. En passant, une propriété par jour ; une heure de repos les tente toutes. À la table, l'étude garde la règle du SRD.
- **Lire** (la langue du peuple de la ville d'origine, ou un scribe d'ici contre paiement) : le nom et la provenance (`read`).

Tant qu'une propriété n'est pas connue, le navigateur ne reçoit que « une propriété inconnue » ; ses effets constants jouent.

## 10. Fabriquer, commander, enchanter

- **Fabriquer** étend V4-89 (`rules/fabrication.ts`) : le plan d'ouvrage gagne la matière et les traits choisis ; le dernier jour lance `factureDuJet`. Les jours et le coût se multiplient par la valeur de la matière.
- **Commander** (codé par V4-408, en solo) : un atelier du monde fait l'objet au niveau de ses artisans, dans un délai, payé d'avance ; c'est la commande de V4-102 ouverte aux objets ordinaires et aux bases. Chaque métier d'une ville a son atelier, de niveau fixe ; il promet la facture d'un 10 au dé.
- Ces deux gestes ne jouent que dans un monde au réglage « assemblés ». Un ouvrage raté se reprend du début, la moitié de la matière rachetée. Une matière qui ne s'achète pas (dépouille, matière altérée) vient du sac.
- **Acheter à l'étal** (codé par V4-409, en solo) : au marché, des pièces de plusieurs mains ; dans un atelier, celles d'une seule, du métier que dit son enseigne et au niveau que promettent ses commandes. Deux à six pièces selon la taille de la ville, tirées une fois par mois de jeu, chacune unique. L'ouvrage suit le cours de sa matière (V4-85) : le fer renchérit là où il manque, et une matière en pénurie ou interdite quitte l'étal. Une pièce enchantée est reconnue de qui la vend ; elle se paie 1,2 fois son estimation, jamais moins que celle-ci, si bien que la revendre à un connaisseur ne rapporte rien. Ni légendaire, ni ouvrage de maître dans un hameau.
- **Revendre** : un objet assemblé dont on n'a pas reconnu la magie se reprend au prix de son ouvrage ; reconnu, il entre dans le marché des connaisseurs (V4-102) à sa rareté calculée.
- **Enchanter, défaire, étudier** (codé par V4-412, `src/core/butin/enchanter.ts`), quand la magie vient du monde. Sous D&D 2024, la fabrication d'objets magiques de V4-89 reste la règle.
  - *Le prix* : poids + 6 points, sous le plafond de la plus faible des deux compétences engagées, l'intention et l'élément de la propriété ; sans élément à elle, celui que la personne connaît le mieux. Une journée de travail ; chaque point au-dessus du plafond double les journées, jusqu'à seize (quatre points, comme un rituel de sort). Les points se partagent entre les jours *(choix maison)*.
  - *Les matières rares* coûtent la moitié de la valeur que la magie ajoute *(choix maison)* : enchanter n'imprime pas d'or.
  - *Le jet* : la première fois, Arcanes contre 10 + coût. Raté, points et matières sont perdus et l'objet garde un défaut tiré au dé ; une pierre se fêle. Réussi, la recette est sue et se pose désormais sans jet.
  - *Ce qui se refuse* : dépasser la capacité, deux magies de la même famille, un objet qu'on n'a pas entièrement reconnu, une relique, une pierre brute ou fêlée.
  - *Défaire* coûte le poids, sans la durée, par l'intention d'annuler. Un éveil appartient à l'objet.
  - *Étudier* un objet reconnu : 4 heures par point de coût ; on en tire la recette, et le sort de même grammaire quand le moteur sait le lancer.
  - *Les gens du monde* suivent la même règle : seul·e et en seize jours, une personne pose au plus son niveau moins deux points.

## 11. L'objet gagne une histoire

`deeds` garde au plus douze faits. Un haut fait (tuer une créature nommée ou unique, clore une guerre ou une intrigue, une nuit sur une terre marquée, dix ans au même poing, survivre à qui le portait) donne un nom propre et une page du wiki, et tire une chance d'**éveil** : une propriété du fonds liée au fait, posée hors capacité (`awakened`). Rare, décidé par le moteur, borné à deux éveils par objet. Les objets des figures de l'histoire arrivent en partie avec leurs faits.

Codé par V4-410 (`src/core/butin/hautsFaits.ts` pour les règles, `src/server/services/hautsFaitsDObjet.ts` pour les écrire) :

| Clé | Ce qui s'est passé | Quand le moteur l'écrit |
|---|---|---|
| `slew` | a tué quelqu'un qui compte (un nom propre, une créature légendaire, la tête d'une bande) | à la fin du combat, sur l'arme du coup fatal porté par le personnage |
| `foiled` | a servi à déjouer une affaire | quand l'affaire est close |
| `hallowed`, `blighted` | a passé une nuit sur une terre sacrée ou maudite | au long repos, une fois par lieu |
| `carried` | dix ans, puis vingt, au même poing | au repos ; `since` retient l'année où l'on a commencé à le porter |
| `outlived` | a survécu à qui le portait | à la mort de cette personne |
| `borne` | a été porté par une figure de l'histoire | au tirage de l'objet |

- **La chance d'éveil** est le réglage de partie `eveils` : `none` (jamais), `rare` (30 pour mille hauts faits, par défaut), `common` (150 pour mille). Le tirage est fixe pour un objet et un fait : le refaire ne change rien. La propriété pèse 5 points au plus et vient du fonds.
- **Ce qu'on a vécu se sait** (`lived`) : le fait, le nom qu'il donne et la page se voient sans lire d'inscription. Un fait d'avant reste gravé, donc caché, tant qu'on ne l'a pas lu ; la lecture complète la page.

## 12. Artefacts et panoplies

Avec le réglage `assembled`, `natureDesArtefacts.ts` (V4-51) compose les pouvoirs d'un artefact dans le fonds, d'après qui l'a fait et pourquoi, au lieu de choisir des fiches par rareté ; les deux valeurs séparées (ce qu'il est, ce qu'on en dit) ne changent pas. Une **panoplie** réunit les objets d'une même figure ou d'un même ordre. Son effet d'ensemble **grandit avec le nombre de pièces portées** (demande de l'auteur) : un premier bonus à deux pièces, plus fort à chaque pièce de plus, entier quand elle est complète ; il s'écrit comme une propriété du fonds dont le réglage lit le nombre de pièces.

Codé par V4-411 :

- **Composer** (`history/artefactsAssembles.ts`) : la puissance de V4-51 donne un compte de points (3 à 5, 6 à 9, 10 à 14, 15 à 20), le but fait venir plus souvent les intentions qui le servent, une figure qui pratiquait la magie y enferme volontiers un sort. La matière et la facture se tirent sans regarder la puissance : elles se voient, et ne doivent rien dire de la magie. Une couronne et un sceau n'ont pas de fiche de règle : leur recette porte la base (`made.base`).
- **Reconnaître** : comme tout objet assemblé (§9). Son nom est connu ; sa figure, sa ville et sa panoplie se lisent dans l'inscription. Un artefact sans magie garde son secret à part (V4-51), pour que rien ne le distingue des autres.
- **La panoplie** (`butin/panoplies.ts`, `data/butin/panoplies.json`) réunit les artefacts qu'un même État a laissés, un par genre, cinq au plus : dans l'histoire, une figure n'en laisse qu'un et une maison presque jamais deux. Le but que ses pièces partagent le plus choisit le bonus. Rien ne s'ajoute au résumé du monde : tout se redéduit à graine fixe.

## 13. Les deux rulesets

| | D&D 2024 | Règles sans classes |
|---|---|---|
| Le jet de facture | jet d'outil (caractéristique + maîtrise) | d20 + niveau du métier |
| Les prérequis | ceux de la fiche de base | compétences : groupe d'armes pour le bonus de facture (3, 6, 9), Puissance, Port d'armure |
| Enchanter | fabrication d'objets magiques (V4-89) | le sort permanent (V4-412) |
| Niveaux tirés de la provenance | ramenés à un bonus d'outil et à un niveau de lanceur | des niveaux de compétence |

Les étapes 1 à 3 ne dépendent pas des règles sans classes.

**Les prérequis sans classes, codés par V5-51** (`src/core/rules/prerequisPratiques.ts`). Le bonus de facture d'une arme demande sa compétence d'arme à 3 (fin), 6 (maître), 9 (chef-d'œuvre) ; en dessous il ne joue pas et la fiche dit pourquoi, mais un malus joue toujours. Une arme lourde demande Puissance 6, ou Réflexes 6 si elle est à distance *(choix maison)*. Une armure ne demande que Port d'armure (2, 5, 8) ; une facture fine ou mieux abaisse ce palier de 1 *(choix maison)*. Activer une propriété à charges demande les Arcanes ou l'élément à la moitié du poids, arrondie au-dessus ; sinon un jet `d20 + niveau` contre `10 + poids`, et l'usage est dépensé même raté *(choix maison)*. Une potion et un sort mineur ne demandent rien ; un parchemin garde son propre jet (`regles-sans-classes.md` §7.5). « Réservé aux magiciens » devient : avoir pratiqué la magie ; « réservé aux guerriers » tombe.

## 14. Où vit le code

Tout le calcul est PUR, dans `src/core/butin/` (recette, matières, facture, fonds, rareté, tirage, provenance, hauts faits), tests d'abord. Les données dans `data/butin/`. Les lectures du monde passent par les services existants ; aucune requête nouvelle hors `src/server/repos/**`. Le tirage est paresseux et ne lit que ce que la scène a déjà chargé : il ne coûte aucune requête de plus par tour (`docs/QUOTAS.md`).

**Contenu de règles.** Les tables de ce thème sont écrites par nous, sans texte d'un manuel : elles sont livrées avec l'app, comme `data/nature/`. Ce que l'auteur y ajoute de sa main vit en base, dans son ruleset personnel, jamais dans Git (`specs/ruleset-personnel.md`).

## 15. Ce qui est écarté

- L'usure et la durabilité (seules les matières fragiles se brisent).
- Les mots runiques et les orbes : les gestes du §10 les remplacent.
- Le butin calé sur le niveau du personnage, et la « chance magique ».
- Toute propriété décrite par l'IA.

## 16. Les décisions de l'auteur (31 décembre 2026)

1. Le réglage `butin` est un réglage du monde (§8). 2. Le bonus de facture sans magie : oui, non cumulé. 3. Les raretés gardent les noms de D&D ; l'artefact a sa couleur. 4. Jamais le niveau du personnage ; la récompense suit le rang de la quête (§8). 5. Pas d'usure pour commencer. 6. L'éveil : oui, rare. 8. Les gemmes : oui, avec toute leur filière (§17). 9. Les panoplies : oui, avec un effet qui grandit (§12). 10. La fiche : B au sac, A sur la page.

Plus rien n'est ouvert : l'harmonisation (7) devient un réglage de début de partie (§ prérequis et harmonisation), et le calibrage par le banc (11) est accepté.

## 17. Les gemmes

Une gemme est un petit objet assemblé : une pierre (la matière), une taille (la facture), au plus une propriété. `data/butin/gemmes.json` : huit à douze sortes, avec la valeur de base du SRD (10 à 5 000 po), une capacité et un élément accordé.

- **Le gisement** : les pierres brutes sortent des régions qui produisent la famille de denrées `precious` (`economie/familles.ts`) ; chaque sorte a ses terres, tirées à graine fixe de la géologie de la contrée.
- **La taille** : `factureDuJet` avec Joaillerie (ou les outils de joaillier) : brute, taillée, fine, parfaite ; une taille ratée fêle la pierre et divise sa valeur.
- **Le commerce** : les joailliers achètent et vendent ; le prix suit l'abondance (V4-85) ; une gemme est une fortune légère, donc volée (V4-336), taxée aux portes, et acceptée en paiement par les connaisseurs.
- **Le sertissage** : dans un objet au trait « à chaton » ; la gemme se retire sans perte. Sa propriété compte dans la rareté et la capacité de l'objet qui la porte.
- **L'enchantement** d'une gemme taillée : §10 (V4-412). Une gemme trouvée peut déjà porter une propriété tirée.

**Comme c'est codé (V4-430, `src/core/butin/gemmes.ts`, `data/butin/gemmes.json`).**

- **Douze sortes** : quartz et agate (10 po), onyx et pierre de lune (50), améthyste, perle et jade (100), topaze (500), opale et saphir (1 000), rubis et diamant (5 000). Chacune a ses contrées (biomes), sa capacité (2 à 11), son élément et le niveau de métier que demande sa taille (1 à 12).
- **Le gisement** : une ville dont le sol donne la ressource `precious` tire une à trois sortes de sa contrée, à la graine de la ville. Une sorte d'ici vaut sept dixièmes de son cours.
- **La taille** (une journée, outils de joaillier obligatoires) : le jet de facture. Sous 10, la pierre est fêlée ; 10 à 19, taillée ; 20 à 29, fine ; 30 et plus, parfaite. Valeur face à la pierre taillée du SRD : fêlée un dixième, brute la moitié, fine une fois et demie, parfaite deux fois et demie. Une pierre ne se taille qu'une fois.
- **Le prix** : valeur × cours des métaux précieux et des gemmes × gisement. Un joaillier vend un dixième au-dessus et reprend un dixième en dessous ; aucun marchandage ne fait vendre sous le cours ni reprendre au-dessus, donc l'aller-retour ne rapporte rien. Un connaisseur présent la prend au cours : elle lui sert de paiement. L'octroi et les interdits de l'État jouent comme pour toute denrée.
- **L'étal** : trois pierres du mois chez un joaillier, une au marché d'une ville, et deux brutes de plus près d'un gisement. Une pierre de grande valeur ne se propose que là où quelqu'un peut la payer. Un trésor mis à l'abri (amas, tombeau, temple, magot) garde une à trois gemmes, prises sur sa valeur.
- **La magie d'une gemme se voit** : rien à y reconnaître. Son poids tient dans la capacité de sa sorte, et l'élément de la pierre l'attire. Au chaton, elle compte dans la rareté, les liens et la capacité de l'objet, un point de moins si elle est accordée à la pierre.
- **Le chaton** : une heure, avec des outils de joaillier ou à l'établi d'un joaillier. Une pierre brute ne tient pas. Un objet n'a qu'un chaton (trait « à chaton »).
- **La valeur** : une gemme sertie ajoute sa valeur entière, magie comprise, et rien de plus ; la sertir ne crée pas d'or. Qui achète un objet ne compte pas sa pierre : il le dit, et mieux vaut la retirer. À l'étal, la pierre d'un objet se paie à son propre cours, pas à celui du fer.
- **Un objet trouvé** porte déjà sa pierre une fois sur trois quand il a un chaton : une pierre sans magie, à la mesure de l'artisan.
- **Pas encore** : le vol ciblé d'une gemme (elle se vole comme le reste du sac).
