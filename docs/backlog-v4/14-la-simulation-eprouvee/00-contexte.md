# Backlog V4 — 14. La simulation éprouvée, puis approfondie

Demande de l'auteur (30 décembre 2026, fil « Auditer le moteur de simulation ») : un moteur de simulation le plus réaliste possible sur la machine la plus légère possible ; des sociétés qui s'inventent par émergence, à la manière de Dwarf Fortress ; des PNJ qui ont leur propre vie. L'audit est dans `docs/audit/2026-12-30-moteur-de-simulation.md`.

## Ce que l'audit a trouvé

- **Le calcul est léger** : toute l'histoire en quelques secondes une fois, une année de jeu en moins d'un dixième de seconde. Ce qui pèse est le modèle d'IA, les allers-retours avec la base et ce qu'on y range.
- **La largeur n'a jamais été éprouvée** : 24 couches annuelles, aucune partie jouée de bout en bout, aucune somme du coût d'un tour.
- **Les cibles ne retiennent rien** : budgets dépassés, 15 écarts au banc sur `master`.
- **L'émergence est combinatoire mais courte** : les causes s'enchaînent, mais tout vocabulaire est une liste fermée de quelques entrées, et aucune personne ne cause rien.
- **Les personnes ordinaires n'ont pas de vie qui avance.**

## Le gel de la largeur (V4-261, décision de l'auteur du 30 décembre)

Aucune couche nouvelle n'entre dans le pas annuel (`COUCHES`, `sim/couches.ts`) tant que V4-262 (le banc de partie entière) et V4-263 (la table des couches) ne sont pas cochés. Restent permis : corriger, régler, brancher une couche existante sur le jeu, étendre une couche existante, et concevoir. Un ticket qui demande une couche nouvelle avant cela s'arrête et demande.

## Les règles qui tiennent

- Noyau pur, graine fixe, tests d'abord ; une cause pour chaque fait.
- Rien de déduit n'est stocké (règle 16).
- **Éprouver avant d'approfondir** : les tickets qui changent les histoires (V4-266, V4-268) attendent le banc et le oui de l'auteur sur leur conception.
- Tout chantier dit ce qu'il coûte en temps, en octets et en requêtes (`docs/QUOTAS.md`).
- L'intime, la nudité et la sexualité : adultes seulement, et le réglage des contenus matures coupe la mise en scène, jamais les faits (V4-49).

## Ordre

```
Éprouver    V4-260 (révisions) ─▶ V4-262 (banc de partie entière) ─▶ V4-263 (table des couches)
            V4-264 (mesure sur la Surface, cibles qui retiennent)      [V4-261 : gel, fait]

Approfondir V4-269 (concevoir les coutumes) ─▶ V4-270 (simulation) ─▶ V4-271 (en jeu)
            V4-272 (mœurs de départ, avec V4-269)
            V4-273 (concevoir le fil de vie) ─▶ V4-274
            V4-275 (le savoir comme monnaie, à tout moment)
            V4-276 (concevoir les lois et la contestation) ─▶ V4-277
            V4-278 (concevoir ce qui dépasse les États) ─▶ V4-279
            puis, après 269 et 276 : V4-280 (famille), V4-281 (travail), V4-282 (envers de la loi), V4-283 (impôt, armée), V4-284 (savoir), V4-287 (information), V4-288 (logement et prix des services)
L'aventure  V4-290 (guilde d'aventure) et V4-291 (donjons profonds), ensemble, après 276 et 278
Brancher    V4-289 (une route coupée vide l'étal : petit, peut partir tout de suite)
Éprouver, suite  V4-285 (ranger à part) ─▶ V4-286 (villes voisines), après le banc
Les langues V4-376 (cran des règles) ─▶ V4-377 (chaque personne) ─▶ V4-378 (conversation) ─▶ V4-379 (interprète)   [audit du 31 décembre]
            V4-380 (couche de l'histoire, conception validée le 31 décembre) ─▶ V4-381 (naître, mourir) ─▶ V4-382 (wiki), V4-383 (lire), V4-425 (le pouvoir, la résistance, le rayonnement)
Fait        V4-265 ─▶ V4-266 (le présent sort de l'histoire)
            V4-267 ─▶ V4-268 (les personnes qui pèsent)
```

Les conceptions (Fable) peuvent partir tout de suite ; leur code attend le banc.

## Cohérence entre les conceptions (relecture du 30 décembre)

Sept conceptions (V4-265, 267, 269, 273, 276, 278, et 272 qui se code d'après 269) décrivent la même chose sous des angles voisins : ce qu'est un peuple. Pour qu'elles ne posent pas chacune son vocabulaire :

- **L'inventaire d'abord** (demande de l'auteur, 30 décembre : pas de doublon). Chaque conception commence par relever ce que le backlog et le code font déjà sur son sujet, le reprend, et ne conçoit que ce qui manque entre les morceaux. Chaque ticket du thème porte un paragraphe « Déjà là » ; s'il se révèle incomplet, la conception le corrige avant d'aller plus loin.
- **Un seul jeu d'axes par peuple.** V4-269 pose les valeurs (elles remplacent ou prolongent les dix axes des mœurs) ; V4-276 n'en invente pas d'autres : la forme de société, le régime, l'appartenance et la légitimité se **lisent** sur ces valeurs et sur le journal. V4-278 lit à son tour le régime et les valeurs. L'ordre de conception est donc 269, puis 276, puis 278 ; 272 se cale sur 269.
- **Une seule liste de groupes.** Les classes, institutions, cultes, clans, bandes et corps de plusieurs villes sont des groupes au même sens : un intérêt, des membres, un poids. V4-276 pose ce sens ; V4-273 (qui est aimé ou haï de quel groupe), V4-275 (quel groupe cherche quel fait) et V4-278 (corps de plusieurs États) le reprennent.
- **Les personnes viennent après les structures.** V4-267 (les personnes qui pèsent) se conçoit après 276 : un chef de mouvement, un prince qui convoque des états, un prélat qui arbitre sont des rôles que 276 et 278 auront nommés.
- **Le présent sans convergence change tout le reste.** Tant que la convergence existe (V4-265 non fait), régimes, pactes et droits de voix du passé sont libres, mais ceux du présent doivent rejoindre la carte. L'auteur a choisi le même jour, pour la V5, qu'Azgaar ne donne plus que la terre (`docs/audit/2026-12-30-generation-de-carte.md`) : les conceptions visent ce monde-là, et disent ce qui tient en attendant.
- **Le poids.** Le résumé d'histoire pèse déjà 432 Ko pour une cible de 150. Chaque conception chiffre ce qu'elle ajoute à l'instantané et au résumé, et rien ne se code avant V4-262.
- **Le récit.** Chaque fait nouveau est un fait de plus à donner à un petit modèle. V4-263 dit par quel canal il arrive au jeu ; une conception qui n'a pas de canal le dit.
- **Les contenus durs** (régimes qui persécutent, purges, misère, prostitution) suivent les réglages de contenu de la partie, comme l'intime : le réglage coupe la mise en scène, jamais les faits.

## Ce que la relecture a ajouté (30 décembre, « je veux tout » de l'auteur)

- V4-280 la famille et la parenté ; V4-281 le travail et la propriété ; V4-282 l'envers de la loi (les « lieux de résistance » de l'auteur) ; V4-283 l'impôt, la dépense et l'armée ; V4-284 le savoir. Ce sont des conceptions : leur code se découpe en tickets à leur clôture.
- V4-285 et V4-286 : les recommandations 8 et 9 de l'audit.
- V4-287 l'information et la parole ; V4-288 le logement et le prix des services (les denrées suivent déjà la ville, pas les services). Les droits selon le genre, le peuple et l'âge, et le statut de la magie, sont dans V4-276 ; les âges de la vie dans V4-280 ; le crédit dans V4-281 ; le soin dans V4-283.
- **La réputation est faite** (V3.2-165 à 170, `specs/reputation.md`) : aucun ticket ; V4-275 et V4-287 s'en servent.
- **La justice a déjà son ticket** : V4-47 (fait) donne à chaque ville ses délits, ses peines, le zèle et la corruption de sa garde. Ce qui manque encore, qui juge et selon quelle procédure, se conçoit dans V4-276 avec le régime.

## La carte du thème (tour d'horizon du 30 décembre)

Le thème a grandi de 15 à 33 tickets en un jour. Il se lit en six blocs ; les numéros ne disent pas l'ordre.

| Bloc | Ce qu'il traite | Déjà dans le moteur | Tickets |
|---|---|---|---|
| A. Éprouver | Poids, mesures, rangement | bancs de cohérence et de budget | 260, 261 (fait), 262, 263, 264, 285, 286, 289 |
| B. Ce qu'est un peuple | Valeurs, coutumes, fêtes, mœurs de départ, famille, âges de la vie | dix axes de mœurs, usages de l'intime, familles calculées, succession | 269, 270, 271, 272, 280 |
| C. Le pouvoir | Forme de société, régime, droits, lois, contestation, justice, parole, impôt, armée, envers de la loi | bloc Régime, loi et crime, édits, traces de crise, classes et institutions, marché noir | 276, 277, 282, 283, 287 |
| D. Vivre et produire | Travail, propriété, crédit, logement, prix des services, savoir, soin | denrées, prix, négoce, train de vie, servitude, condition, guildes | 281, 284, 288, 275 |
| E. Entre les États | Pactes, ligues, corps, droit commun, approvisionnement négocié | relations, tutelle, tribut, mariages, religions | 278, 279 |
| F. Les personnes et l'aventure | Fil de vie, personnes qui pèsent, guilde d'aventure, donjons, place du personnage | PNJ recalculés, quêtes, réputation, compagnons, lieux d'aventure | 273, 274, 267, 268, 290, 291, 292 à 301 |
| G. Le présent sans convergence | Le monde généré vit son histoire | convergence vers la carte | 265, 266 |

**Ordre des conceptions** : 269, puis 276, puis 280 et 281 et 278, puis 282, 283, 284, 287, 288, puis 273, 290, 291, puis 267, et 292 en dernier ; les tickets 293 à 301 (gérer ce qu'on tient) en sont le code et les écrans, écrits d'avance à la demande de l'auteur, et se réajustent à la clôture de 292. Les blocs A et le ticket 289 n'attendent personne.

**Quatre règles de plus, pour que l'ensemble tienne**
- **Une seule spec.** Les conceptions des blocs B à E écrivent dans un fichier neuf, `specs/societes.md`, avec un glossaire commun en tête (peuple, groupe, valeur, droit, loi, régime, pacte, corps), au lieu d'ajouter quinze sections à `specs/histoire-du-monde.md`, qui dépasse déjà 1 200 lignes. V4-269 crée le fichier et le glossaire (fait le 30 décembre : §0 le glossaire, §1 les valeurs et les coutumes).
- **Le MJ et le wiki gardent la main.** Tout ce qu'une conception fait naître (régime, loi, coutume, guilde, pacte) doit pouvoir être écrit ou corrigé à la main dans un bloc, et ce qui est écrit l'emporte sur ce qui est calculé. Une conception qui ne dit pas où cela s'édite n'est pas finie.
- **Les réglages du monde tiennent en une liste.** Chaque conception déclare ses réglages de création (guilde d'aventure, donjons, et les autres s'il y en a), avec une valeur par défaut qui redonne le monde d'aujourd'hui. Ils vivent tous dans l'écran « Nouvelle partie » et dans les réglages en cours de partie.
- **Chaque conception dit ce que le personnage peut y faire**, et la symétrie est la règle (décision de l'auteur, 30 décembre) : ce qui est possible pour un PNJ l'est pour le personnage, et inversement. La gestion qui en sort est voulue ; elle se délègue. V4-292 relit l'ensemble de ce point de vue et pose les écrans par fonction.

**Ce que le tour d'horizon laisse de côté, exprès.** L'espionnage et les ambassades (dans 278) ; la mer, les pirates et les flottes (les bandes en mer existent, le reste attend la carte en V5) ; les villages et la campagne situés (V5-11, la contrée) ; les dieux qui agissent (V4-42 et V4-52 les tiennent) ; la faune, la flore et le climat (thème 8 et météo).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-260](260-le-monde-simule-ne-fait-plus-de-revision.md) | ☐ | Opus | sans | Le monde simulé ne remplit plus l'historique des révisions |
| [V4-261](261-geler-la-largeur.md) | ☑ | Fable | sans | Geler la largeur : aucune couche nouvelle tant que la simulation n'est pas éprouvée |
| [V4-262](262-le-banc-de-partie-entiere.md) | ☑ | Opus | sans | Le banc de partie entière : cent jours joués par un script, sans IA |
| [V4-263](263-la-table-des-couches.md) | ☑ | Fable | sans | La table « couche, ce qu'on en voit en jeu » |
| [V4-264](264-mesurer-sur-la-surface-et-tenir-les-cibles.md) | ☐ | Opus | sans | Mesurer sur la Surface, récrire les budgets, et faire tenir les fourchettes par un test |
| [V4-265](265-concevoir-le-present-qui-sort-de-l-histoire.md) | ☑ | Fable | sans | Concevoir un monde généré dont le présent sort de l'histoire |
| [V4-266](266-le-present-sort-de-l-histoire.md) | ☑ | Opus | sans | Un monde généré vit son histoire sans convergence (lignes directrices : Fable) |
| [V4-267](267-concevoir-les-personnes-qui-pesent.md) | ☑ | Fable | sans | Concevoir les personnes qui pèsent : quelques centaines de vies qui causent l'histoire |
| [V4-268](268-les-personnes-qui-pesent.md) | ☑ | Opus | sans | Les personnes qui pèsent causent les événements de l'histoire (lignes directrices : Fable) |
| [V4-269](269-concevoir-les-coutumes-a-la-maniere-de-dwarf-fortress.md) | ☑ | Fable | sans | Concevoir les coutumes visibles, au plus près de Dwarf Fortress |
| [V4-270](270-les-coutumes-dans-la-simulation.md) | ☐ | Opus | sans | Les valeurs et les coutumes d'une société, dans la simulation (lignes directrices : Fable) |
| [V4-271](271-les-coutumes-en-jeu.md) | ☑ | Opus | sans | Les coutumes se voient et se vivent en partie (lignes directrices : Fable) |
| [V4-272](272-des-moeurs-de-depart-qui-sortent-de-la-terre.md) | ☐ | Opus | sans | Des mœurs de départ penchées par le milieu et par l'espèce |
| [V4-273](273-concevoir-le-fil-de-vie-des-personnes.md) | ☑ | Fable | sans | Concevoir le fil de vie : les personnes rencontrées ont une vie qui avance |
| [V4-274](274-le-fil-de-vie-des-personnes.md) | ☑ | Opus | sans | Les personnes rencontrées vivent entre deux visites (lignes directrices : Fable) |
| [V4-275](275-le-savoir-comme-monnaie.md) | ☐ | Opus | sans | Le savoir comme monnaie : un secret se vend au groupe qui le cherche, et le renom paie un enseignement |
| [V4-276](276-concevoir-les-lois-et-la-contestation.md) | ☑ | Fable | sans | Concevoir les lois, leurs effets et la contestation, pour toute forme de société |
| [V4-277](277-les-lois-et-la-contestation.md) | ☑ | Opus | sans | Les lois ont des gagnants et des perdants, et on les conteste (lignes directrices : Fable) |
| [V4-278](278-concevoir-ce-qui-depasse-les-etats.md) | ☑ | Fable | sans | Concevoir ce qui dépasse les États : alliances, ligues, ordres et droit commun |
| [V4-279](279-ce-qui-depasse-les-etats.md) | ☑ | Opus | sans | Les pactes et les corps qui dépassent les États (lignes directrices : Fable) |
| [V4-280](280-concevoir-la-famille-et-la-parente.md) | ☑ | Fable | sans | Concevoir la famille et la parenté : unions, filiation, héritage, maison |
| [V4-281](281-concevoir-le-travail-et-la-propriete.md) | ☑ | Fable | sans | Concevoir le travail et la propriété : qui possède, qui travaille pour qui, qui reçoit quoi |
| [V4-282](282-concevoir-l-envers-de-la-loi.md) | ☑ | Fable | sans | Concevoir l'envers de la loi : ce qui est interdit existe quand même, et se trouve |
| [V4-283](283-concevoir-l-impot-la-depense-et-l-armee.md) | ☑ | Fable | sans | Concevoir l'impôt, la dépense et l'armée : ce que le pouvoir prend, ce qu'il en fait, qui porte les armes |
| [V4-284](284-concevoir-le-savoir-et-sa-transmission.md) | ☑ | Fable | sans | Concevoir le savoir : écrit, écoles, techniques, et comment ils se répandent |
| [V4-285](285-ranger-la-carte-le-resume-et-l-instantane-a-part.md) | ☐ | Opus | sans | Ranger la carte, le résumé d'histoire et l'instantané à part, et n'écrire que ce qui change |
| [V4-286](286-les-villes-voisines-au-meme-pas.md) | ☐ | Opus | sans | Les villes voisines vivent au même pas que celle du personnage |
| [V4-287](287-concevoir-l-information-et-la-parole.md) | ☑ | Fable | sans | Concevoir l'information et la parole : qui dit quoi, qui le contrôle, ce qu'on a le droit de dire |
| [V4-288](288-concevoir-le-logement-et-le-prix-des-services.md) | ☑ | Fable | sans | Concevoir le logement et le prix des services : loyers, gages, nuitées et récompenses suivent la ville |
| [V4-289](289-une-route-coupee-vide-l-etal.md) | ☑ | Opus | sans | Une route coupée vide l'étal : bandes et embargo comptent au présent comme dans l'histoire |
| [V4-290](290-concevoir-la-guilde-d-aventure.md) | ☑ | Fable | sans | Concevoir la guilde d'aventure : rangs, tableaux de quêtes, compagnies et légendes, réglable par monde |
| [V4-291](291-concevoir-les-donjons-profonds.md) | ☑ | Fable | sans | Concevoir les donjons profonds : étages, salles tirées à la demande, énigmes, trésors, réglables par monde |
| [V4-292](292-concevoir-la-place-du-personnage-dans-la-societe.md) | ☑ | Fable | sans | Concevoir la place du personnage dans la société : posséder, tenir une charge, fonder, régner |
| [V4-293](293-les-fonctions-tenues-dans-le-moteur.md) | ☑ | Opus | sans | Les fonctions tenues : un seul registre pour le personnage et les PNJ |
| [V4-294](294-posseder-et-louer-un-bien.md) | ☑ | Opus | sans | Posséder un bien : acheter, louer, entretenir, hériter |
| [V4-295](295-tenir-un-atelier-ou-une-echoppe.md) | ☑ | Opus | sans | Tenir un atelier ou une échoppe : produire, vendre, tenir ses comptes |
| [V4-296](296-les-personnes-qu-on-emploie.md) | ☑ | Opus | sans | Les personnes qu'on emploie : embaucher, payer, former, perdre |
| [V4-297](297-deleguer-une-fonction.md) | ☑ | Opus | sans | Déléguer : confier une fonction à quelqu'un et recevoir ses comptes |
| [V4-298](298-gouverner-tenir-une-charge-publique.md) | ☑ | Opus | sans | Gouverner : tenir une charge publique, du conseil de ville au trône |
| [V4-299](299-le-volet-mes-charges-et-les-ecrans-de-gestion.md) | ☑ | Sonnet | sans | Le volet « Mes charges » et les écrans de gestion : biens, commerce, personnes, compagnie |
<<<<<<< HEAD
| [V4-300](300-l-ecran-de-gouvernement.md) | ☑ | Sonnet | sans | L'écran de gouvernement, le même de la maison au royaume |
| [V4-301](301-les-pnj-gerent-comme-le-personnage.md) | ☐ | Opus | sans | Les PNJ gèrent comme le personnage : rivaux, concurrents, voisins |
=======
| [V4-300](300-l-ecran-de-gouvernement.md) | ☐ | Sonnet | sans | L'écran de gouvernement, le même de la maison au royaume |
| [V4-301](301-les-pnj-gerent-comme-le-personnage.md) | ☑ | Opus | sans | Les PNJ gèrent comme le personnage : rivaux, concurrents, voisins |
>>>>>>> origin/master
| [V4-325](325-le-trone-se-voit-en-ville.md) | ☐ | Opus | sans | Le trône se voit en ville : qui règne, et un trouble qui se sent |
| [V4-326](326-chaque-foi-a-son-lieu.md) | ☑ | Opus | sans | Chaque foi a son lieu : temples, chapelles et cultes cachés |
| [V4-327](327-la-terre-a-bout-se-voit.md) | ☐ | Opus | sans | La terre à bout se voit : réserve, étal et raison dite |
| [V4-328](328-la-parente-deduite.md) | ☑ | Opus | sans | La parenté déduite : unions, filiation, héritage, âges de la vie (lignes directrices : Fable) |
| [V4-329](329-le-foyer-suit-la-parente.md) | ☑ | Opus | sans | Le foyer suit la parenté : conjoints, toit, héritier (lignes directrices : Fable) |
| [V4-330](330-la-parente-dans-l-histoire.md) | ☑ | Opus | sans | La parenté dans l'histoire : naissances, cadets, partage, lois de famille (lignes directrices : Fable) |
| [V4-331](331-la-parente-en-jeu.md) | ☑ | Opus | sans | La parenté en jeu : demander une union, vivre sous un toit, hériter, adopter (lignes directrices : Fable) |
| [V4-332](332-le-regime-de-travail-deduit.md) | ☐ | Opus | sans | Le régime de travail déduit : qui possède, sur quel lien, les portes du secours (lignes directrices : Fable) |
| [V4-333](333-le-travail-dans-l-histoire.md) | ☐ | Opus | sans | Le travail dans l'histoire : bras qui manquent, enclosure, guildes, morts au travail (lignes directrices : Fable) |
| [V4-334](334-le-travail-en-jeu.md) | ☑ | Opus | sans | Le travail en jeu : gagner sa vie selon la ville, être reçu par une guilde, recevoir un secours (lignes directrices : Fable) |
| [V4-335](335-le-credit-entre-les-gens.md) | ☑ | Opus | sans | Le crédit entre les gens : prêter, emprunter, le gage, et qui ne rend pas (lignes directrices : Fable) |
| [V4-336](336-la-regle-de-l-envers.md) | ☑ | Opus | sans | La règle de l'envers : ce qui reste d'un interdit, et à quel degré de l'ombre (lignes directrices : Fable) |
| [V4-337](337-les-morceaux-lisent-l-envers.md) | ☑ | Opus | sans | Le marché noir, les lieux du vice et les façades lisent la règle de l'envers (lignes directrices : Fable) |
| [V4-338](338-l-envers-dans-l-histoire.md) | ☑ | Opus | sans | L'envers dans l'histoire : rafles, fugitifs, sortie au jour, cascade (lignes directrices : Fable) |
| [V4-339](339-l-envers-en-jeu.md) | ☑ | Opus | sans | L'envers en jeu : chercher, être introduit, fréquenter, protéger ou trahir (lignes directrices : Fable) |
| [V4-340](340-le-regime-fiscal-et-les-armes.md) | ☑ | Opus | sans | Le régime fiscal et les armes, déduits : qui paie, qui perçoit, qui se bat (lignes directrices : Fable) |
| [V4-341](341-la-depense-et-la-levee-dans-l-histoire.md) | ☑ | Opus | sans | La dépense et la levée dans l'histoire : postes, coupes, mutineries, occupation (lignes directrices : Fable) |
| [V4-342](342-l-impot-l-appel-et-le-soin-en-jeu.md) | ☑ | Opus | sans | L'impôt, l'appel aux armes et le soin en jeu (lignes directrices : Fable) |
| [V4-343](343-seize-savoirs-et-qui-les-tient.md) | ☐ | Opus | sans | Seize savoirs : ce qu'ils exigent, qui les tient, qui lit (lignes directrices : Fable) |
| [V4-344](344-les-savoirs-voyagent-et-se-perdent.md) | ☐ | Opus | sans | Les savoirs voyagent et se perdent : porteurs, ruines, magie courante (lignes directrices : Fable) |
| [V4-345](345-le-savoir-en-jeu.md) | ☑ | Opus | sans | Le savoir en jeu : apprendre, lire, fabriquer ici, porter un savoir (lignes directrices : Fable) |
| [V4-346](346-les-voix-et-les-versions.md) | ☑ | Opus | sans | Les voix d'une ville, le régime de la parole et les versions d'un fait (lignes directrices : Fable) |
| [V4-347](347-la-parole-au-present.md) | ☑ | Opus | sans | La parole au présent : ce qui arrive au personnage, par quelle voix, et ce qu'il risque à dire (lignes directrices : Fable) |
| [V4-348](348-lancer-un-bruit.md) | ☑ | Opus | sans | Lancer un bruit, payer une voix, placarder, démentir, faire taire (lignes directrices : Fable) |
| [V4-375](375-les-langues-en-jeu.md) | ☑ | Opus | sans | Les langues en jeu : qui comprend qui, et ce que coûte une langue qu'on ne parle pas |
| [V4-349](349-le-facteur-des-services-et-le-gage-du-jour.md) | ☑ | Opus | sans | Le facteur des services, le gage du jour et le rapport de vie (lignes directrices : Fable) |
| [V4-350](350-le-logement.md) | ☑ | Opus | sans | Le logement : à qui sont les murs, sept toits, et qui ne paie plus (lignes directrices : Fable) |
| [V4-351](351-les-prix-le-logis-et-les-recompenses-en-jeu.md) | ☑ | Sonnet | sans | Les prix, le logis et les récompenses en jeu (lignes directrices : Fable) |
| [V4-352](352-la-maison-d-aventure-et-la-guilde-dans-l-histoire.md) | ☑ | Opus | sans | La maison d'aventure et la guilde dans l'histoire (lignes directrices : Fable) |
| [V4-353](353-les-rangs-et-le-tableau-de-quetes.md) | ☑ | Opus | sans | Les rangs et le tableau de quêtes (lignes directrices : Fable) |
| [V4-354](354-les-compagnies-la-sienne-et-les-autres.md) | ☑ | Opus | sans | Les compagnies : la sienne et les autres (lignes directrices : Fable) |
| [V4-355](355-la-guilde-en-jeu.md) | ☑ | Sonnet | sans | La guilde en jeu : la salle, le tableau, la plaque et l'onglet « Guilde » (lignes directrices : Fable) |
| [V4-356](356-les-niveaux-et-les-salles-tires-a-l-entree.md) | ☑ | Opus | sans | Les niveaux et les salles tirés à l'entrée (lignes directrices : Fable) |
| [V4-357](357-le-danger-l-ecologie-et-le-temps-du-donjon.md) | ☑ | Opus | sans | Le danger, l'écologie et le temps du donjon (lignes directrices : Fable) |
| [V4-358](358-les-enigmes-que-le-moteur-verifie.md) | ☑ | Opus | sans | Les énigmes que le moteur vérifie (lignes directrices : Fable) |
| [V4-359](359-le-donjon-en-jeu.md) | ☑ | Sonnet | sans | Le donjon en jeu : descendre, la réglette des niveaux et les réglages (lignes directrices : Fable) |
| [V4-360](360-le-grand-donjon.md) | ☐ | Opus | sans | Le grand donjon : un lieu que tient une puissance, et la ville qui en vit (lignes directrices : Fable) |
| [V4-361](361-le-fil-de-vie-se-voit.md) | ☑ | Sonnet | sans | Le fil de vie se voit : les phrases du retour et la page de la personne (lignes directrices : Fable) |
| [V4-362](362-les-sieges-et-le-mobile-apres-coup.md) | ☑ | Opus | sans | Les sièges, leurs titulaires et le mobile après coup (lignes directrices : Fable) |
| [V4-363](363-des-lieux-ou-entrer-dans-chaque-ville.md) | ☑ | Opus | sans | Des lieux où entrer dans chaque ville née de la carte |
| [V4-364](364-le-present-decide.md) | ☐ | Opus | sans | Le présent décidé : près du personnage, les personnes qui pèsent choisissent pour de bon (lignes directrices : Fable) |
| [V4-384](384-les-dogmes-et-les-dieux-des-fois.md) | ☑ | Opus | sans | Les dogmes, les rites et les dieux des fois, déduits de l'histoire et montrés dès la création |
| [V4-385](385-le-troupeau-vit.md) | ☑ | Opus | sans | Le troupeau vit : naissances par saison, fourrage, hiver, pertes (lignes directrices : Fable) |
| [V4-387](387-les-naissances.md) | ☑ | Opus | sans | Les naissances : la richesse du foyer, les politiques, limiter, avoir un enfant autrement (lignes directrices : Fable) |

## Troisième passage (30 décembre) : ce qui manquait encore

Passe par mots-clés sur le noyau, à confirmer en ouvrant chaque conception. La simulation couvre déjà plus qu'on ne le croit : épidémies, famines, catastrophes, climat, migrations, monnaie et dette (V4-48), longévité des peuples (V4-41), puissances magiques, pèlerinages, foires. Cinq sujets n'avaient ni code ni ticket ; ils sont rangés dans des conceptions existantes plutôt que dans des tickets nouveaux :

- **Les langues** (elles ne servent qu'aux noms) : qui comprend qui, langue de cour, de culte, de commerce ; dans V4-269 et V4-287.
- **Les suites de la guerre** : occupation, pillage, prisonniers et rançons, soldats démobilisés, réfugiés ; dans V4-283.
- **Ce que la magie courante change** : soin, résurrection, nourriture créée, messages, vérité contrainte, et ce qu'en font l'économie, la justice et la guerre ; dans V4-284.
- **La mort** : rites funéraires, deuil, culte des ancêtres, ce qu'on fait des corps là où l'on relève les morts ; dans V4-269.
- **Les bêtes dans la société** : bétail, montures, bêtes de trait et de compagnie comme richesse et comme travail ; dans V4-281.
