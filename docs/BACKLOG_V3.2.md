# Backlog V3.2 — Le solo à l'usage

**Version :** 1.1 — 29 novembre 2026 (tableau remis à jour d'après le code ; version 1.0 du 18 novembre)
**Ouvert après la première séance solo réellement jouée.**

Même esprit que la V3.1, et même discipline : **pas de lots planifiés à l'avance**. Ce backlog recueille ce que le mode solo montre **quand on y joue vraiment**, séance après séance. Un ticket s'y ajoute quand quelque chose a gêné à l'écran, pas quand il a été imaginé. Taille attendue : `S` ou `M` ; un ticket plus gros se découpe.

La différence avec la V3.1 : celle-ci recueillait les rugosités de l'outil (le wiki, les règles, les écrans du MJ) ; celle-là recueille ce qui gêne **en jouant**. C'est la matière que les lots E et F du backlog V3 attendent (`docs/BACKLOG_V3.md`, étape 1 : jouer) — mais ces tickets-ci se corrigent sans attendre, ils ne demandent pas trois séances.

**Comment c'est rangé** (depuis le 6 décembre, V3.2-156). Ce fichier est l'**index** : l'ordre recommandé, ce qui reste à vérifier, et la table de tous les tickets. **Chaque ticket a son fichier**, dans le dossier de son thème (`backlog-v3.2/NN-theme/NNN-titre.md`) : l'objectif, ce qu'il faut faire, les critères d'acceptation, puis ce qui a été fait. Le contexte commun d'un thème (ce qui existe, les décisions, les lots) est dans le `00-contexte/` du dossier. Un nouveau ticket part du gabarit [`backlog-v3.2/00-gabarit-ticket.md`](backlog-v3.2/00-gabarit-ticket.md), prend le numéro suivant et ajoute sa ligne ici et dans le contexte de son thème.

**Lire la table.** **État** : ☑ terminé, c'est-à-dire code fusionné et critères vérifiables par les tests cochés (ce qui ne se vérifie qu'en jouant, à l'écran ou avec le modèle local est listé plus bas, « À vérifier par l'auteur ») ; ☐ il reste du code à écrire. **Claude** : le modèle conseillé pour le coder (Fable ne code pas : il conçoit ce qui demande beaucoup de réflexion d'un coup, un moteur avec sa spec et son ADR, les lignes directrices de couches de simulation qui s'enchaînent, ou il cherche un bug tenace que les autres modèles ne trouvent pas ; un ticket dont les lignes directrices viennent de Fable le dit dans son titre ; Opus conçoit et touche au noyau, à l'IA, au schéma ou à la sécurité ; Sonnet code un ticket bien spécifié ; Haiku fait les gestes mécaniques : cocher le backlog, renuméroter un ticket, lancer les vérifications) ; un astérisque signale un modèle déduit du texte du ticket, faute d'être écrit dans son titre ; « — » : non indiqué. **IA du jeu** : s'il faut un fournisseur d'IA joignable (LM Studio) pour coder ou vérifier.

---

## Déjà ouverts ailleurs, même séance

Trois défauts de la même séance vivent dans la V3.1, parce qu'ils y ont été relevés avant l'ouverture de ce backlog. Ils font partie du même chantier et ne sont pas renumérotés :

| Ticket | Titre |
|---|---|
| [V3.1-225](backlog-v3.1/01-rugosites.md) | Le solo ne peut pas faire apparaître un figurant (le tirage est inerte) |
| [V3.1-226](backlog-v3.1/01-rugosites.md) | Une question posée dans la fiction n'est pas une question au MJ |
| [V3.1-227](backlog-v3.1/01-rugosites.md) | « Présents » doit montrer les inconnus, avec ce qu'on en voit |
| [V3.1-223](backlog-v3.1/01-rugosites.md) | Un tour sans narration doit le dire |

---

## Ordre recommandé

1. **Ce qui coûte peu et gêne à chaque tour** : V3.2-4 (la zone qui ne se vide pas), V3.2-3 (on ne sait pas si c'est parti), V3.2-2 (le contour).
2. **Ce qui change le texte lui-même** : V3.2-5 (la deuxième personne) — une ligne de consigne, un réglage de partie.
3. **Ce qui demande du dessin** : V3.2-1 (les bulles), V3.2-12 (les volets), puis V3.2-7 (l'onglet Wiki).
4. **Ce qui demande de la conception** : V3.2-6 (les liens automatiques), le plus risqué ; V3.2-13 (l'attitude perçue), puis V3.2-14 qui en dépend.
5. **Ce qui casse le jeu à chaque auberge** : V3.2-8 et 9 (le moteur règle un échange, au prix des règles), puis 10 (l'écran), puis 11 (le PNJ sait ce que tu as et ce que tu dois). Décision : ADR 0110.
6. **La vie du monde** (`07-vie-du-monde/`, ADR 0115) : après la fusion de la PR #17, V3.2-29 à 40.
7. **La fiche allégée des PNJ** (`08-fiche-pnj/`, ADR 0118) : V3.2-46 à 52.
8. **L'écran de jeu** (`09-ecran-de-jeu/`, ADR 0120) : lot 1 (V3.2-55 à 58) et la date (V3.2-59), les petits correctifs (69 à 71), puis le volet d'une personne (60 à 65) et le combat (66 à 68, 73, 74 ; ADR 0121).
9. **Le début d'une partie solo** (`11-debut-de-partie/`) : V3.2-88 (le personnage créé est le personnage joué) et 104 (sa description), puis 89 (un monde par partie, ADR 0126), 90 à 92 (graine, écran de nouvelle partie, carte importée), 93 (parcours et scène d'ouverture), 105 (les réglages en cours de partie), 106 (la faim et la soif), 174 (un ton préréglé pour chaque contenu mature), 183 (saisir l'âge à la création), 184 (le calendrier et l'âge du monde), 202 (les espèces d'un monde importé).
10. **Les quêtes et les sorts** (`12-quetes-et-sorts/`) : V3.2-96 et 97 (les sorts), puis 94 et 95 (les quêtes), puis 98 (les chiffres de fin).
11. **Les intrigues et la destinée** (`13-intrigues/`) : V3.2-107 (spec et ADR), puis 108 et 110 (noyau, banque de gabarits), 109 (l'avancement, après V3.2-33), 111 et 112 (habillage, contact avec les quêtes), 113 (les réglages), 114 (le fil rouge), 115 plus tard, 121 (les indices à portée des sens).
12. **Les plans d'espace** (`14-plans-d-espace/`, ADR 0132) : V3.2-122 et 123 (noyau, gabarits), 124 (ce qui change), 125 (positions dans la scène), 126 (fouille et indices), 127 (combat), 128 (récit) ; puis le plan de ville à la demande : 129 (étude, l'auteur a choisi de porter TownGeneratorOS), 159 et 160 (portage), 130 (raccord à Azgaar), 131, 132 ; puis 163 (marcher dans les rues) et 171 (flâner sans but).
13. **Le rendu des cartes** (`15-rendu-des-cartes/`, ADR 0133) : après V3.2-122, 139 (lumière et vision sur le plan) puis 140 (le dessin du plan) ; pour la carte du monde, 141 (la géométrie gardée), 142 (la carte dessinée), 143 (ses calques).
14. **L'outillage de Claude** (`16-outillage-claude/`, audit du 5 décembre) : V3.2-149 (lire une section) puis 150 (déléguer à nouveau), qui font l'essentiel du gain ; 151 (règle et histoire séparées, index) ; 152 (`CLAUDE.md` allégé, après 149 et 151) ; 153 (planches, sur choix de l'auteur).
15. **La réputation** (`17-reputation/`, demande du 6 décembre) : V3.2-165 (spec et ADR, après le choix de l'auteur), puis 166 (hauts faits), 167 (la rumeur en ville), 168 (le PNJ qui en a entendu parler), puis 169 (l'écran) et 170 (surnom, la rue).
16. **Les animations de l'interface** (`18-animations-interface/`, demande du 7 décembre) : esquisses d'abord, puis V3.2-175 (survol des boutons) et 176 (pulse au clic), qui touchent tous les écrans ; 180 (fond flouté) ; 177 (carte qui s'agrandit) ; 178 (icônes) et 179 (images révélées).
17. **L'histoire du monde simulée** (`20-histoire-du-monde/`, demande du 7 décembre) : V3.2-185 (spec et ADR, après les choix de l'auteur), puis 186 (le noyau), 187 à 191 (climat, catastrophes, population, économie, politique), 192 (tenir le présent), 193 (tamis et frise), 194 et 195 (wiki, présent du jeu), 196 (après le présent), 201 (le rattrapage à l'arrivée), 197 et 198 (écrans, esquisses d'abord), 199 plus tard, 200 (les figures).
18. **Les flux et les quotas** (`23-flux-et-quotas/`, demande du 7 décembre, carte `docs/FLUX.md`) : V3.2-243 (les sondages s'arrêtent onglet caché), 244 (le fil ne relit que le nouveau), 245 (plus de sondage en solo), puis 246 (mesurer l'ouverture et le tour avant de les corriger).

---

## À vérifier par l'auteur

*Remise à jour du 29 novembre, d'après le code et les PR fusionnées (jusqu'à #101).* Ces tickets sont codés et testés ; il reste un geste que seul l'auteur peut faire.

**Migrations et test contre la vraie base** (à faire en premier : sans elles, les écrans concernés s'affichent sans indices ni savoir des PNJ) :
- V3.2-49 : `20261127150000_indices_decouverts.sql`.
- V3.2-80 : `20261128100000_savoir_des_pnj.sql`.
- V3.2-87 : `20261128120000_indices_a_table.sql`.
- V3.2-32 : `20261129170000_agenda_de_la_vie.sql`, puis `npx vitest run src/server/repos/lifeAgendaRls.integration.test.ts`.
- V3.2-85 : `npx vitest run src/server/repos/indicesEtSavoirRls.integration.test.ts`, une fois les trois migrations appliquées.
- V3.2-166 : `20261207100000_hauts_faits.sql` (sans elle, les hauts faits ne s'écrivent pas : le tour le dit dans les journaux du serveur et continue).
- V3.2-170 : `20261207200000_surnoms.sql` (sans elle, ni ligne de la rue ni surnom : le tour le dit dans les journaux du serveur et continue).
- V3.2-239 : migration `20261208090000_reprendre_une_partie.sql` appliquée le 7 décembre, tests de la vraie base passés ; reste à la main : enregistrer une partie, la reprendre, jouer le tour suivant.
- V3.2-202 : `20261207230000_ruleset_actif_des_mondes_importes.sql` (sans elle, un monde importé avant le correctif, Anteau compris, n'a toujours aucune espèce à choisir) ; puis, à l'écran, une création de personnage dans Anteau liste les espèces et affiche « 4 à faire » tant que rien n'est choisi.

**Avec le modèle local (LM Studio)** : V3.2-64 (parler à un PNJ sans façon de parler au wiki : une note « Façon de parler » apparaît dans Changements ; son humeur vue s'affiche sous son nom dans le volet ; une arme qu'il n'a pas, nommée par le récit, n'entre pas dans sa fiche), V3.2-15 (poser au MJ une façade « amical » sur un PNJ qui hait le personnage : l'anneau du rail dit « amical », la narration le montre aimable, avec au plus un indice), V3.2-32 (un PNJ qui annonce « demain à l'aube, au marché » n'est plus au comptoir le lendemain), V3.2-38 (demander à l'aubergiste où trouver le noble ou un artisan : sa page naît avec « Selon … », puis aller voir ; et en arrivant dans une ville, le noble et le prêtre sont dans le wiki, de nom), V3.2-102 (dix tours sans « narration inutilisable »), V3.2-23 et V3.2-101 (rejouer le corpus du classement, `AI_EVAL_CLASSEMENT=1`), V3.2-111 (l'habillage d'une intrigue), V3.2-154 (se lier avec un PNJ jusqu'à ce qu'il confie une aspiration cachée : elle apparaît dans son volet), V3.2-157 (rendre sa bourse à un PNJ, puis l'insulter devant un autre : chacun a sa cause dans « Ce qui a changé son attitude » ; un revirement net s'annonce dans le fil ; « Annuler ce tour » fait disparaître la cause), V3.2-128 (dix tours dans une auberge : la narration ne cite aucune porte absente du plan ; elle place les gens là où l'onglet Plan les montre ; un objet qu'elle pose, une bougie, apparaît sur le plan), V3.2-158 (après une mort, « Laisser passer des années », dix ans, quelqu'un de neuf : l'ouverture dit d'abord le temps passé et les changements de règne, sans en inventer d'autres), V3.2-174 (un combat en ton cru, puis le même en ton pudique : la différence de détail se voit), V3.2-137 (« Récit » avec scènes intimes, un personnage adulte « habitude » de la nudité devant une personne nue : la narration la décrit sans s'y arrêter ; « surprise » : elle se trouble ; scènes intimes coupées : rien ne change).

**En jouant ou à l'écran** :
- Les animations : V3.2-177 (« Agrandir » une carte sur une fiche : elle grandit depuis sa place et y revient, deux cartes sur la même fiche), 179 (un portrait qui charge sort de la brume), 180 (ouvrir une fenêtre de la carte par-dessus la carte sur une machine modeste : pas de saccade).
- L'écran de jeu : V3.2-1 (le fil sur un vrai téléphone), 7, 12, 14, 16 (colonnes), 55 à 58 (rail et volet), 60 à 63 (le volet d'une personne : la psyché découverte après un jet de Perspicacité, « comment tu le sais » au survol ; portrait, état visible, « Envers toi » en barres ; la fiche découverte, CA estimée puis exacte après une attaque, en tête pendant un combat), 67 (le combat dans le rail : entrée rouge et pulsée, contour, pastille du bandeau, volet Combat et déroulé des combats passés), 68 (attaquer un présent : la pastille « Initiative » d'abord, la carte de l'ordre, un PNJ plus rapide frappe avant l'attaque, pastilles d'économie d'action dans le volet ; reste de 66 : changer d'avis avant l'initiative retire le combat, attaquer juste après une Discrétion réussie surprend tout le monde), 72 (page wiki d'un PJ).
- La narration : V3.2-17, 18, 19, 24, 100, 120 (les liens vers les fiches, sur de vrais récits).
- Les flux : V3.2-245 (un tour libre, un tour avec jet lancé depuis la fiche, un tour de combat : la fiche, le fil et la demande de jet suivent sans recharger ; puis l'écran laissé ouvert une minute sans y toucher, aucun appel dans l'onglet Réseau).
- Les PNJ : V3.2-46, 47, 48, 52, 54, 81 à 84, 86.
- La vie du monde : V3.2-37 (l'archétype de vie sous le radar d'une fiche « aubergiste », puis changé à la main) ; V3.2-34 (relire le catalogue des événements dans `src/core/worldgen/events.ts`, puis passer une soirée dans une taverne) ; V3.2-39 (flâner au marché d'une ville agitée avec un personnage peu attentif : la bourse s'allège sans un mot, et le manque se dit une fois, au plus tard quelques heures après ou au premier achat) ; V3.2-35 (revenir dans une ville après quelques semaines : ses grands événements récents se disent à l'arrivée, et une émeute d'une grande ville finit par arriver ailleurs comme rumeur).
- Le combat : V3.2-66 ; 127 (le combat sur le plan : l'abri du mobilier et des créatures, les détours, l'onglet Plan pendant un combat et le mouvement du round) ; V3.2-161, 162 et 147 (affronter un mage du SRD avec un allié à ses côtés : sa Boule de feu vous prend tous les deux : il lance « un sort », sa fiche dit « sait lancer des sorts » ; un jet d'Arcanes réussi le nomme, et les tours suivants disent « Boule de feu » ; il faut que la fiche allégée garde l'action « Spellcasting » du SRD, en anglais) ; V3.2-164 (sur le plan, un mage dont un garde allié est collé au personnage préfère un sort à une cible à sa Boule de feu ; avec le trait « Sculpter les sorts » sur sa fiche, le récit dit qu'il épargne son garde).
- Le début de partie : V3.2-91 (avec la carte Anteau), 93 ; V3.2-174 (allumer la violence, choisir « Cru », écrire une précision, rouvrir le volet « Réglages » en cours de partie : tout est resté).
- La réputation : V3.2-166 à 169 (tuer quelqu'un devant témoins, revenir deux jours plus tard : un aubergiste en a entendu parler et le dit ; arriver dans la ville voisine ; ouvrir « Ta réputation » dans le rail) ; V3.2-170 (devenir célèbre dans une ville, entendre la foule te donner un surnom, le revoir dans le volet).
- La fin de partie : V3.2-78, « Nouveau personnage, même monde » (mourir, passer la main, créer, ouvrir le lendemain) « Reprendre un compagnon » (mourir près d'un ami, le choisir, créer sa fiche, reprendre dans la scène) et « Jouer l'héritier ou l'héritière » (mourir avec une ardoise et de l'argent, créer son enfant, voir à l'ouverture la bourse, l'ardoise et l'accueil des PNJ qui aimaient ou détestaient le défunt) et « Recommencer à neuf » (l'écran « Nouvelle partie » s'ouvre avec le monde d'origine déjà choisi).
- Les intrigues : V3.2-112 (une intrigue complète, de l'indice au dénouement).
- La carte du monde : V3.2-142 (réimporter Anteau, ouvrir la carte entière sur la fiche de la frise et sur un vrai téléphone ; en partie, l'onglet Carte ne montre que les villes découvertes) ; V3.2-143 (le groupe sur sa ville, la nuit et la météo du moment sur la carte).
- Le plan de ville : V3.2-132 (dans une ville, l'onglet Carte s'ouvre sur « Ville » : muraille, place, lieux découverts et rues devant eux, le lieu où l'on est en accent ; lisibilité en thème clair et sombre, sur un bourg et une capitale).
- Flâner : V3.2-171 (dans la rue, « je descends la rue vers le sud » puis « je vais voir la place » : le plan change de tronçon, l'heure avance, les rues entrent dans l'onglet Ville ; une auberge croisée devient connue de nom ; toucher la sortie vers une rue voisine dans l'onglet Plan ; avec LM Studio, dix tours de promenade sans rue ni lieu absents du plan).
- Marcher dans les rues : V3.2-163 (dans une ville, sortir de l'auberge : l'onglet Plan montre une rue, avec la porte de l'auberge derrière soi, et l'onglet Ville la marque à l'accent ; puis aller au temple : l'heure avance de quelques minutes, et les rues suivies restent dans l'onglet Ville).
- Le plan de la pièce : V3.2-140 (onglet Plan en partie : on ne voit que ce que la lumière et la vue permettent ; toucher le plan déplace le personnage ; fluidité sur un vrai téléphone et arrêt de la pluie avec « réduire les animations »).

---

## Où trouver un ticket

| Fichier | Contenu |
|---|---|
| [`01-ecran-du-solo/`](backlog-v3.2/01-ecran-du-solo/00-contexte.md) | L'écran central : bulles, contour, chargement, envoi, jet dans le fil, faux jets (V3.2-1 à 4, 20, 21) |
| [`02-recit-et-liens/`](backlog-v3.2/02-recit-et-liens/00-contexte.md) | Le texte : la personne du récit, les liens vers les fiches (V3.2-5, 6, 120) |
| [`03-colonnes/`](backlog-v3.2/03-colonnes/00-contexte.md) | Les colonnes : l'onglet Wiki, les volets, les présents (V3.2-7, 12 à 16, 25) |
| [`04-commerce/`](backlog-v3.2/04-commerce/00-contexte.md) | Acheter, vendre, échanger : le moteur règle, le PNJ réagit (V3.2-8 à 11) |
| [`05-narration/`](backlog-v3.2/05-narration/00-contexte.md) | La narration qui fait avancer l'histoire : consigne, horloge, déplacement, repos long, ligne du tour (V3.2-17 à 19, 26, 27) |
| [`06-jet-ou-pas/`](backlog-v3.2/06-jet-ou-pas/00-contexte.md) | Faut-il un jet ? L'IA classe, le moteur fixe le DD (V3.2-22 à 24, ADR 0113) |
| [`07-vie-du-monde/`](backlog-v3.2/07-vie-du-monde/00-contexte.md) | La vie du monde : routines, régime, événements, psyché (V3.2-29 à 40, ADR 0115) |
| [`08-fiche-pnj/`](backlog-v3.2/08-fiche-pnj/00-contexte.md) | La fiche allégée des PNJ, les indices, les jets des PNJ (V3.2-46 à 52, 54, ADR 0118) |
| [`09-ecran-de-jeu/`](backlog-v3.2/09-ecran-de-jeu/00-contexte.md) | L'écran de jeu : rail de jeu, volet de consultation, volet d'une personne, date, combat, fin de partie, petits correctifs (V3.2-55 à 78, 99, 103, 214 à 216, ADR 0120) |
| [`10-correctifs-moteur/`](backlog-v3.2/10-correctifs-moteur/00-contexte.md) | Les trois correctifs du moteur : contexte de scène, oracle, sortie JSON (V3.2-100 à 102, ADR 0125) |
| [`11-debut-de-partie/`](backlog-v3.2/11-debut-de-partie/00-contexte.md) | Le début d'une partie solo : un monde par partie, la graine, l'écran de nouvelle partie, la carte importée, la scène d'ouverture (V3.2-88 à 93, 104 à 106, 174, 183, 184, 202, 210 à 213) |
| [`12-quetes-et-sorts/`](backlog-v3.2/12-quetes-et-sorts/00-contexte.md) | Les quêtes et les sorts en solo, et leurs chiffres de fin de partie (V3.2-94 à 98, 116 à 119) |
| [`13-intrigues/`](backlog-v3.2/13-intrigues/00-contexte.md) | Les intrigues à étapes, leurs réglages de densité et de destinée, le fil rouge (V3.2-107 à 115, 121, 144 à 146) |
| [`14-plans-d-espace/`](backlog-v3.2/14-plans-d-espace/00-contexte.md) | Les plans d'espace : le plan d'une pièce tiré à graine fixe, positions, fouille, combat, plan de ville (V3.2-122 à 132, ADR 0132) |
| [`15-rendu-des-cartes/`](backlog-v3.2/15-rendu-des-cartes/00-contexte.md) | Le rendu hybride : la carte du monde dessinée, les plans d'espace dessinés avec repli sur un caractère (V3.2-139 à 143) |
| [`16-outillage-claude/`](backlog-v3.2/16-outillage-claude/00-contexte.md) | L'outillage de Claude : dépenser moins de jetons (V3.2-148 à 153, audit du 5 décembre) |
| [`17-reputation/`](backlog-v3.2/17-reputation/00-contexte.md) | La réputation du personnage : hauts faits, rumeurs de ville et de faction, jugement, surnom (V3.2-165 à 170) |
| [`18-animations-interface/`](backlog-v3.2/18-animations-interface/00-contexte.md) | Les animations de l'interface : survol des boutons, pulse au clic, carte qui s'agrandit, icônes, images révélées, fond flouté (V3.2-175 à 180, 207 à 209) |
| [`20-histoire-du-monde/`](backlog-v3.2/20-histoire-du-monde/00-contexte.md) | L'histoire du monde simulée : climat, catastrophes, population et migrations, économie, guerres aux effets réels, convergence vers la carte, figures (V3.2-185 à 201) |
| [`21-voyages/`](backlog-v3.2/21-voyages/00-contexte.md) | Les voyages : partir pour un lieu, chemin et durée, imprévus de la route, nuits dehors, sommeil interrompu, la mer (V3.2-223 à 235, ADR 0139) |
| [`22-sauvegarde-de-partie/`](backlog-v3.2/22-sauvegarde-de-partie/00-contexte.md) | La sauvegarde de partie : une partie dans un fichier, la reprendre, l'essai de la base locale, la plus récente gagne, le lanceur local, le wiki de la table hors ligne (V3.2-236 à 242, 247 à 258, ADR 0140 à 0142) ; l'app installée sur le poste du MJ |
| [`23-flux-et-quotas/`](backlog-v3.2/23-flux-et-quotas/00-contexte.md) | Les flux et les quotas : sondages du solo, fil borné, mesure de l'ouverture et du tour (V3.2-243 à 246, `docs/FLUX.md`) |

**Ouverts** (☐). Les tickets terminés sont dans la table « Terminés », en fin de fichier. Pour lire un ticket : ouvre son lien, ou `npm run ticket -- V3.2-NN`.

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-236](backlog-v3.2/22-sauvegarde-de-partie/236-concevoir-la-sauvegarde-de-partie.md) | ☑ | Fable | sans | Concevoir la sauvegarde de partie : étude, ADR et tickets |
| [V3.2-237](backlog-v3.2/22-sauvegarde-de-partie/237-le-format-du-fichier-de-sauvegarde.md) | ☑ | Opus | sans | Le format du fichier de sauvegarde |
| [V3.2-238](backlog-v3.2/22-sauvegarde-de-partie/238-enregistrer-une-partie-dans-un-fichier.md) | ☑ | Opus | sans | Enregistrer une partie dans un fichier |
| [V3.2-239](backlog-v3.2/22-sauvegarde-de-partie/239-reprendre-une-partie-depuis-un-fichier.md) | ☑ | Opus | sans | Reprendre une partie depuis un fichier |
| [V3.2-240](backlog-v3.2/22-sauvegarde-de-partie/240-l-ecran-des-sauvegardes.md) | ☐ | Sonnet | sans | L'écran des sauvegardes : enregistrer, reprendre |
| [V3.2-241](backlog-v3.2/22-sauvegarde-de-partie/241-essayer-la-base-locale-avec-l-ia-locale.md) | ☐ | Sonnet | **avec** | Essayer la base locale avec l'IA locale allumée |
| [V3.2-242](backlog-v3.2/22-sauvegarde-de-partie/242-la-sauvegarde-la-plus-recente-gagne.md) | ☐ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne |
| [V3.2-247](backlog-v3.2/22-sauvegarde-de-partie/247-une-base-neuve-se-monte-sans-retouche.md) | ☐ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro |
| [V3.2-248](backlog-v3.2/22-sauvegarde-de-partie/248-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☐ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve |
| [V3.2-249](backlog-v3.2/22-sauvegarde-de-partie/249-l-ia-locale-en-mode-production-local.md) | ☐ | Opus | **avec** | L'IA locale acceptée quand l'app tourne en production sur la machine |
| [V3.2-250](backlog-v3.2/22-sauvegarde-de-partie/250-le-lanceur-local-complet.md) | ☐ | Sonnet | sans | Un double-clic lance le jeu en local : base, app et fenêtre de jeu |
| [V3.2-251](backlog-v3.2/22-sauvegarde-de-partie/251-un-executable-de-lancement.md) | ☐ | Opus | sans | Un installateur : un .exe qui installe l'app et ouvre le jeu dans sa fenêtre |
| [V3.2-252](backlog-v3.2/22-sauvegarde-de-partie/252-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☐ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets |
| [V3.2-253](backlog-v3.2/22-sauvegarde-de-partie/253-concevoir-l-installateur.md) | ☑ | Fable | sans | Concevoir l'app installée sur le poste du MJ : ADR et tickets |
| [V3.2-254](backlog-v3.2/22-sauvegarde-de-partie/254-le-poste-tourne-sans-secret-du-serveur.md) | ☐ | Opus | **avec** | L'app tourne sur un poste sans aucun secret du serveur |
| [V3.2-255](backlog-v3.2/22-sauvegarde-de-partie/255-le-lanceur-se-met-a-jour.md) | ☐ | Opus | sans | L'app installée vérifie les mises à jour et les installe |
| [V3.2-256](backlog-v3.2/22-sauvegarde-de-partie/256-telecharger-l-app-depuis-le-portail.md) | ☐ | Sonnet | sans | Télécharger l'app depuis le portail |
| [V3.2-257](backlog-v3.2/22-sauvegarde-de-partie/257-vercel-ne-deploie-que-la-version-publiee.md) | ☐ | Sonnet | sans | Vercel ne déploie plus que la version publiée |
| [V3.2-258](backlog-v3.2/22-sauvegarde-de-partie/258-essayer-la-base-sans-docker.md) | ☐ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite |
| [V3.2-223](backlog-v3.2/21-voyages/223-concevoir-le-voyage.md) | ☑ | Opus | sans | Concevoir le voyage entre deux lieux : ADR et tickets |
| [V3.2-224](backlog-v3.2/21-voyages/224-l-itineraire-et-la-duree.md) | ☑ | Opus | sans | Le chemin et la durée d'un voyage, calculés par le moteur |
| [V3.2-225](backlog-v3.2/21-voyages/225-partir-pour-un-lieu.md) | ☑ | Opus | sans | « Je pars pour le village » met le personnage en route |
| [V3.2-226](backlog-v3.2/21-voyages/226-les-imprevus-de-la-route.md) | ☑ | Opus | sans | Des imprévus sur la route, tirés par le moteur |
| [V3.2-227](backlog-v3.2/21-voyages/227-betes-et-monstres-de-la-route.md) | ☑ | Opus | sans | Bêtes et monstres de la route, à la mesure du personnage |
| [V3.2-228](backlog-v3.2/21-voyages/228-la-nuit-sur-la-route.md) | ☑ | Opus | sans | La nuit sur la route : relais ou campement, météo du pays traversé |
| [V3.2-229](backlog-v3.2/21-voyages/229-un-sommeil-interrompu.md) | ☑ | Opus | sans | Un bruit, une attaque : le sommeil peut être interrompu |
| [V3.2-230](backlog-v3.2/21-voyages/230-le-voyage-a-l-ecran.md) | ☑ | Sonnet | sans | Le voyage à l'écran : où l'on en est sur la route |
| [V3.2-231](backlog-v3.2/21-voyages/231-raconter-le-voyage.md) | ☐ | Opus | **avec** | La narration raconte le chemin sans rien en décider |
| [V3.2-232](backlog-v3.2/21-voyages/232-traverser-par-la-mer.md) | ☑ | Opus | sans | Traverser par la mer : un passage payé, des jours en mer |
| [V3.2-233](backlog-v3.2/21-voyages/233-chercher-de-quoi-manger-en-route.md) | ☐ | Opus | sans | Chercher de quoi manger en route : la cueillette et la chasse |
| [V3.2-234](backlog-v3.2/21-voyages/234-des-brigands-cruels-ou-rançonneurs.md) | ☑ | Opus | sans | Des brigands cruels ou rançonneurs : attaquer ou exiger la bourse |
| [V3.2-235](backlog-v3.2/21-voyages/235-changer-de-plan-en-route.md) | ☑ | Opus | sans | Changer de plan en route : demi-tour, nouveau cap, autre moyen, autre allure |
| [V3.2-243](backlog-v3.2/23-flux-et-quotas/243-les-sondages-du-solo-s-arretent-onglet-cache.md) | ☑ | Sonnet | sans | Un onglet solo oublié ne consomme plus rien |
| [V3.2-244](backlog-v3.2/23-flux-et-quotas/244-le-fil-ne-relit-que-le-nouveau.md) | ☑ | Sonnet | sans | Le fil ne relit que ce qui est nouveau |
| [V3.2-245](backlog-v3.2/23-flux-et-quotas/245-le-solo-relit-apres-un-geste-sans-sonder.md) | ☑ | Opus | sans | Le solo relit après un geste, il ne sonde plus |
| [V3.2-246](backlog-v3.2/23-flux-et-quotas/246-mesurer-l-ouverture-du-solo-et-un-tour.md) | ☐ | Opus | **avec** | Mesurer l'ouverture du solo et un tour, étape par étape |
| [V3.2-215](backlog-v3.2/09-ecran-de-jeu/215-la-saison-une-seule-fois-dans-le-bandeau.md) | ☑ | Sonnet | sans | La saison une seule fois dans le bandeau |
| [V3.2-214](backlog-v3.2/09-ecran-de-jeu/214-la-carte-scene-ne-double-plus-le-bandeau.md) | ☑ | Sonnet | sans | La carte « Scène » ne double plus le bandeau |
| [V3.2-213](backlog-v3.2/11-debut-de-partie/213-un-texte-d-ouverture-meme-sans-ia.md) | ☑ | Opus | **avec** | Un texte qui raconte le début de l'histoire, même quand l'IA se tait |
| [V3.2-216](backlog-v3.2/09-ecran-de-jeu/216-le-volet-personnage-ouvert-garde-son-cadre.md) | ☑ | Sonnet | sans | Le volet personnage ouvert garde son cadre et sa jauge de charge |
| [V3.2-212](backlog-v3.2/11-debut-de-partie/212-fusionner-apercu-et-synthese-du-questionnaire.md) | ☑ | Sonnet | sans | Fusionner l'aperçu et la synthèse du questionnaire de psyché |
| [V3.2-211](backlog-v3.2/11-debut-de-partie/211-faire-defiler-le-questionnaire-de-psyche.md) | ☑ | Sonnet | sans | Faire défiler le questionnaire de psyché et sa synthèse |
| [V3.2-210](backlog-v3.2/11-debut-de-partie/210-presenter-l-historique-et-l-espece-a-la-creation.md) | ☑ | Sonnet | sans | Présenter chaque historique et chaque espèce par son paragraphe, à la création |
| [V3.2-209](backlog-v3.2/18-animations-interface/209-un-curseur-dessine-par-nos-jetons.md) | ☑ | Sonnet | sans | Un curseur dessiné par nos jetons, à la piste qui se remplit |
| [V3.2-208](backlog-v3.2/18-animations-interface/208-le-champ-de-fichier-se-lit-comme-un-bouton.md) | ☑ | Sonnet | sans | Le champ « Choisir un fichier » se lit comme un bouton |
| [V3.2-207](backlog-v3.2/18-animations-interface/207-un-contour-ambre-au-survol-partout.md) | ☑ | Sonnet | sans | Un contour ambre au survol, sur tout ce qui se clique |
| [V3.2-175](backlog-v3.2/18-animations-interface/175-les-boutons-se-reconnaissent-au-survol.md) | ☑ | Sonnet | sans | Les boutons se reconnaissent au survol |
| [V3.2-176](backlog-v3.2/18-animations-interface/176-un-pulse-quand-on-clique.md) | ☑ | Sonnet | sans | Un pulse quand on clique sur un bouton |
| [V3.2-177](backlog-v3.2/18-animations-interface/177-la-carte-s-agrandit-sur-place.md) | ☑ | Opus | sans | La carte s'agrandit sur place au lieu de sauter à un autre écran |
| [V3.2-178](backlog-v3.2/18-animations-interface/178-les-icones-apparaissent-en-fondu.md) | ☑ | Sonnet | sans | Les icônes apparaissent en fondu quand un menu ou un volet s'ouvre |
| [V3.2-179](backlog-v3.2/18-animations-interface/179-les-images-se-revelent.md) | ☑ | Sonnet | sans | Les portraits et les illustrations se révèlent comme un brouillard qui se lève |
| [V3.2-180](backlog-v3.2/18-animations-interface/180-un-fond-floute-derriere-les-fenetres.md) | ☑ | Sonnet | sans | Un fond légèrement flouté derrière les fenêtres |
| [V3.2-158](backlog-v3.2/09-ecran-de-jeu/158-laisser-passer-des-annees-avant-de.md) | ☑ | Opus | **avec** | Laisser passer des années avant de reprendre |
| [V3.2-155](backlog-v3.2/11-debut-de-partie/155-les-lieux-alentour-naissent-pendant.md) | ☑ | Opus | sans | Les lieux alentour naissent pendant la partie |

---

## Méthode

Mêmes règles qu'ailleurs : `docs/CHARTE-UI.md` avant tout code d'interface, une planche du catalogue par élément nouveau ou modifié (`docs/catalogue/`), `docs/CABLAGE.md` avant tout nouveau chargement, `docs/QUOTAS.md` pour ce que ça consomme. Jamais d'émoji.


---

## Terminés

Tickets ☑, gardés pour mémoire ; ce qui reste à vérifier à l'écran ou en jouant est dans « À vérifier par l'auteur ».

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-1](backlog-v3.2/01-ecran-du-solo/001-qui-parle-et-quand-les-bulles.md) | ☑ | — | sans | Qui parle, et quand : les bulles du fil |
| [V3.2-2](backlog-v3.2/01-ecran-du-solo/002-le-contour-de-que-fais-tu.md) | ☑ | — | sans | Le contour de « Que fais-tu ? » |
| [V3.2-3](backlog-v3.2/01-ecran-du-solo/003-on-ne-sait-pas-si-c.md) | ☑ | — | sans | On ne sait pas si c'est parti, ni si l'IA répond |
| [V3.2-4](backlog-v3.2/01-ecran-du-solo/004-la-zone-de-texte-se-vide.md) | ☑ | — | sans | La zone de texte se vide à l'envoi |
| [V3.2-5](backlog-v3.2/02-recit-et-liens/005-le-recit-s-adresse-au-joueur.md) | ☑ | — | **avec** | Le récit s'adresse au joueur : tu, ou vous |
| [V3.2-6](backlog-v3.2/02-recit-et-liens/006-les-fiches-citees-par-le-recit.md) | ☑ | — | **avec** | Les fiches citées par le récit deviennent des liens |
| [V3.2-7](backlog-v3.2/03-colonnes/007-l-onglet-wiki-chercher-et-lire.md) | ☑ | Sonnet | sans | L'onglet Wiki : chercher et lire sur place |
| [V3.2-8](backlog-v3.2/04-commerce/008-le-moteur-regle-un-echange.md) | ☑ | Opus | sans | Le moteur règle un échange |
| [V3.2-9](backlog-v3.2/04-commerce/009-le-prix-vient-des-regles-et.md) | ☑ | Opus | sans | Le prix vient des règles et du wiki |
| [V3.2-10](backlog-v3.2/04-commerce/010-acheter-vendre-donner-depuis-que-fais.md) | ☑ | Opus | sans | Acheter, vendre, donner depuis « Que fais-tu ? » |
| [V3.2-11](backlog-v3.2/04-commerce/011-le-pnj-sait-ce-que-tu.md) | ☑ | Opus | **avec** | Le PNJ sait ce que tu as et ce que tu dois |
| [V3.2-12](backlog-v3.2/03-colonnes/012-les-volets-le-fil-s-etale.md) | ☑ | — | sans | Les volets : le fil s'étale, un onglet au bord de chaque volet |
| [V3.2-13](backlog-v3.2/03-colonnes/013-l-attitude-percue-des-presents-arrive.md) | ☑ | — | sans | L'attitude **perçue** des présents arrive à l'écran |
| [V3.2-14](backlog-v3.2/03-colonnes/014-les-presents-dans-la-bande-du.md) | ☑ | — | sans | Les présents dans la bande du Monde fermé |
| [V3.2-15](backlog-v3.2/03-colonnes/015-ecrire-la-facade-d-un-pnj.md) | ☑ | — | **avec** | Écrire la façade d'un PNJ, et la faire jouer au narrateur |
| [V3.2-16](backlog-v3.2/03-colonnes/016-la-fiche-repliee-montre-des-jauges.md) | ☑ | — | sans | La fiche repliée montre des jauges circulaires |
| [V3.2-17](backlog-v3.2/05-narration/017-une-consigne-de-mj-et-le.md) | ☑ | Opus | **avec** | Une consigne de MJ, et le contexte pour la suivre |
| [V3.2-18](backlog-v3.2/05-narration/018-l-horloge-suit-l-histoire.md) | ☑ | Opus | sans (avec pour vérifier) | L'horloge suit l'histoire |
| [V3.2-19](backlog-v3.2/05-narration/019-l-ia-t-emmene-ailleurs-lieux.md) | ☑ | Opus | **avec** | L'IA t'emmène ailleurs : lieux et pièces |
| [V3.2-20](backlog-v3.2/01-ecran-du-solo/020-le-jet-demande-se-lance-depuis.md) | ☑ | — | sans | Le jet demandé se lance depuis le récit, DD et issue masqués au choix |
| [V3.2-21](backlog-v3.2/01-ecran-du-solo/021-un-nom-de-competence-ou-d.md) | ☑ | — | sans | Un nom de compétence ou d'arme au milieu d'une phrase ne lance plus de jet |
| [V3.2-22](backlog-v3.2/06-jet-ou-pas/022-du-palier-au-dd-et-la.md) | ☑ | Opus | sans | Du palier au DD, et la réussite automatique |
| [V3.2-23](backlog-v3.2/06-jet-ou-pas/023-le-classifieur-son-prompt-et-son.md) | ☑ | Opus | **avec** | Le classifieur, son prompt et son corpus |
| [V3.2-24](backlog-v3.2/06-jet-ou-pas/024-le-classement-joue-le-tour-la.md) | ☑ | Opus | sans (avec pour vérifier) | Le classement joue le tour, la pastille propose |
| [V3.2-25](backlog-v3.2/03-colonnes/025-deux-bandes-de-meme-largeur.md) | ☑ | — | sans | Deux bandes de même largeur |
| [V3.2-26](backlog-v3.2/05-narration/026-dormir-dans-le-recit-fait-un.md) | ☑ | Opus | sans | Dormir dans le récit fait un repos long |
| [V3.2-27](backlog-v3.2/05-narration/027-la-ligne-du-tour-les-notes.md) | ☑ | Opus | sans | La ligne du tour, les notes du monde d'office, le temps du combat |
| [V3.2-28](backlog-v3.2/05-narration/028-les-presents-suivent-la-piece.md) | ☑ | Opus | sans | Les présents suivent la pièce |
| [V3.2-29](backlog-v3.2/07-vie-du-monde/029-archetypes-de-vie-et-position.md) | ☑ | Opus* | sans | Archétypes de vie et `position()` |
| [V3.2-30](backlog-v3.2/07-vie-du-monde/030-les-gens-attaches-a-un-lieu.md) | ☑ | Opus* | sans | Les gens attachés à un lieu |
| [V3.2-31](backlog-v3.2/07-vie-du-monde/031-la-presence-calculee-dans-le-solo.md) | ☑ | Opus* | sans | La présence calculée dans le solo |
| [V3.2-32](backlog-v3.2/07-vie-du-monde/032-l-agenda-exceptions-datees.md) | ☑ | Opus* | sans (avec pour vérifier) | L'agenda : exceptions datées |
| [V3.2-33](backlog-v3.2/07-vie-du-monde/033-le-regime-d-une-ville.md) | ☑ | Opus* | sans | Le régime d'une ville |
| [V3.2-34](backlog-v3.2/07-vie-du-monde/034-les-evenements-a-l-heure-autour.md) | ☑ | Opus* | sans | Les événements à l'heure autour du personnage |
| [V3.2-35](backlog-v3.2/07-vie-du-monde/035-le-rattrapage-et-les-nouvelles-qui.md) | ☑ | Opus* | sans | Le rattrapage et les nouvelles qui voyagent |
| [V3.2-36](backlog-v3.2/07-vie-du-monde/036-le-questionnaire-de-psyche-a-la.md) | ☑ | Opus* | sans | Le questionnaire de psyché à la Ultima IV |
| [V3.2-37](backlog-v3.2/07-vie-du-monde/037-l-archetype-de-vie-sur-la.md) | ☑ | Sonnet* | sans | L'archétype de vie sur la fiche, déduit du métier |
| [V3.2-38](backlog-v3.2/07-vie-du-monde/038-les-absents-temoignages-et-personnalites-publiques.md) | ☑ | Opus* | **avec** | Les absents : témoignages et personnalités publiques |
| [V3.2-39](backlog-v3.2/07-vie-du-monde/039-un-evenement-non-remarque-se-decouvre.md) | ☑ | Opus* | sans | Un événement non remarqué se découvre plus tard |
| [V3.2-40](backlog-v3.2/07-vie-du-monde/040-franchise-centres-d-interet-normes-et.md) | ☑ | Opus* | sans | Franchise, centres d'intérêt, normes et façades |
| [V3.2-41](backlog-v3.2/05-narration/041-les-pnj-restent-dans-leur-role.md) | ☑ | Opus | sans (avec pour vérifier) | Les PNJ restent dans leur rôle, les prix se disent, la pluie reste dehors |
| [V3.2-42](backlog-v3.2/05-narration/042-la-carte-se-tire-des-qu.md) | ☑ | Opus | sans | La carte se tire dès qu'on la demande |
| [V3.2-43](backlog-v3.2/05-narration/043-en-solo-l-ia-sait-ce.md) | ☑ | Opus | sans (avec pour vérifier) | En solo, l'IA sait ce que sait le MJ |
| [V3.2-44](backlog-v3.2/05-narration/044-une-esquisse-servie-ou-nommee-par.md) | ☑ | Opus | sans | Une esquisse servie ou nommée par son prénom devient une fiche |
| [V3.2-45](backlog-v3.2/07-vie-du-monde/045-le-nom-d-une-personne-calculee.md) | ☑ | Opus* | sans | Le nom d'une personne calculée, au premier contact |
| [V3.2-46](backlog-v3.2/08-fiche-pnj/046-jauger-quelqu-un-n-est-pas.md) | ☑ | Opus | sans | Jauger quelqu'un n'est pas l'attaquer |
| [V3.2-47](backlog-v3.2/08-fiche-pnj/047-la-fiche-de-base-d-un.md) | ☑ | Opus | sans | La fiche de base d'un PNJ, tirée du SRD |
| [V3.2-48](backlog-v3.2/08-fiche-pnj/048-equipement-probable-et-bourse.md) | ☑ | Sonnet | sans | Équipement probable et bourse |
| [V3.2-49](backlog-v3.2/08-fiche-pnj/049-la-table-des-indices-decouverts-et.md) | ☑ | Opus | sans | La table des indices découverts et la vue joueur |
| [V3.2-50](backlog-v3.2/08-fiche-pnj/050-un-jet-reussi-revele-des-indices.md) | ☑ | Opus | sans | Un jet réussi révèle des indices |
| [V3.2-51](backlog-v3.2/08-fiche-pnj/051-en-solo-le-wiki-se-lit.md) | ☑ | Opus | sans | En solo, le wiki se lit en vue joueur |
| [V3.2-52](backlog-v3.2/08-fiche-pnj/052-le-moteur-fait-les-jets-des.md) | ☑ | Opus | **avec** | Le moteur fait les jets des PNJ |
| [V3.2-53](backlog-v3.2/05-narration/053-ceux-qui-partagent-la-piece-entrent.md) | ☑ | Opus | sans | Ceux qui partagent la pièce entrent au Wiki |
| [V3.2-54](backlog-v3.2/08-fiche-pnj/054-le-recit-nourrit-la-fiche-du.md) | ☑ | Opus | **avec** | Le récit nourrit la fiche du PNJ |
| [V3.2-55](backlog-v3.2/09-ecran-de-jeu/055-en-jeu-le-rail-devient-le.md) | ☑ | Opus | sans | En jeu, le rail devient le rail de jeu |
| [V3.2-56](backlog-v3.2/09-ecran-de-jeu/056-le-volet-de-consultation.md) | ☑ | Opus | sans | Le volet de consultation |
| [V3.2-57](backlog-v3.2/09-ecran-de-jeu/057-les-fiches-et-les-regles-se.md) | ☑ | Opus | sans | Les fiches et les règles se lisent en entier dans le volet |
| [V3.2-58](backlog-v3.2/09-ecran-de-jeu/058-les-notes-dans-le-volet.md) | ☑ | Sonnet | sans | Les notes dans le volet |
| [V3.2-59](backlog-v3.2/09-ecran-de-jeu/059-la-date-et-la-saison-dans.md) | ☑ | Opus | sans | La date et la saison, dans le bandeau et pour l'IA |
| [V3.2-60](backlog-v3.2/09-ecran-de-jeu/060-le-volet-d-une-personne-portrait.md) | ☑ | Opus | sans | Le volet d'une personne : portrait, état, humeur |
| [V3.2-61](backlog-v3.2/09-ecran-de-jeu/061-envers-toi-barres-continues-avec-zone.md) | ☑ | Opus | sans | « Envers toi » : barres continues avec zone floue |
| [V3.2-62](backlog-v3.2/09-ecran-de-jeu/062-fiche-inventaire-et-magie-decouverts.md) | ☑ | Opus | sans | Fiche, inventaire et magie découverts |
| [V3.2-63](backlog-v3.2/09-ecran-de-jeu/063-la-psyche-decouverte.md) | ☑ | Opus | sans | La psyché découverte |
| [V3.2-64](backlog-v3.2/09-ecran-de-jeu/064-ce-que-l-ia-observe-le.md) | ☑ | Opus | **avec** | Ce que l'IA observe, le moteur l'enregistre |
| [V3.2-65](backlog-v3.2/09-ecran-de-jeu/065-l-orientation-dans-la-personnalite.md) | ☑ | Opus | sans | L'orientation dans la personnalité |
| [V3.2-66](backlog-v3.2/09-ecran-de-jeu/066-adr-le-moteur-ouvre-un-combat.md) | ☑ | Opus | sans | ADR : le moteur ouvre un combat en solo |
| [V3.2-67](backlog-v3.2/09-ecran-de-jeu/067-le-combat-dans-le-rail.md) | ☑ | Opus | sans | Le combat dans le rail |
| [V3.2-68](backlog-v3.2/09-ecran-de-jeu/068-l-initiative-dans-le-fil.md) | ☑ | Opus | sans | L'initiative dans le fil |
| [V3.2-69](backlog-v3.2/09-ecran-de-jeu/069-demande-honoree-ne-sort-plus-dans.md) | ☑ | Sonnet | sans | « Demande honorée » ne sort plus dans la ligne du tour |
| [V3.2-70](backlog-v3.2/09-ecran-de-jeu/070-une-attaque-demande-sa-cible-l.md) | ☑ | Opus | sans | Une attaque demande sa cible ; l'attaque à mains nues existe |
| [V3.2-71](backlog-v3.2/09-ecran-de-jeu/071-l-outil-de-des-ne-s.md) | ☑ | Sonnet | sans | L'outil de dés ne s'ouvre plus après le résultat |
| [V3.2-72](backlog-v3.2/09-ecran-de-jeu/072-la-page-wiki-d-un-pj.md) | ☑ | Opus | sans | La page wiki d'un PJ montre sa fiche, pas des titres vides |
| [V3.2-73](backlog-v3.2/09-ecran-de-jeu/073-le-tour-d-un-pnj-en.md) | ☑ | Opus | **avec** | Le tour d'un PNJ en combat |
| [V3.2-74](backlog-v3.2/09-ecran-de-jeu/074-moral-et-fin-du-combat.md) | ☑ | Opus | sans | Moral et fin du combat |
| [V3.2-75](backlog-v3.2/09-ecran-de-jeu/075-le-personnage-a-terre-jets-contre.md) | ☑ | Opus | sans | Le personnage à terre : jets contre la mort, un allié qui stabilise |
| [V3.2-76](backlog-v3.2/09-ecran-de-jeu/076-le-sort-de-qui-tombe-et.md) | ☑ | Opus | sans | Le sort de qui tombe, et la fin de la partie solo |
| [V3.2-77](backlog-v3.2/09-ecran-de-jeu/077-le-butin-passe-chez-le-voleur.md) | ☑ | Opus | sans | Le butin passe chez le voleur, le capturé est enfermé |
| [V3.2-78](backlog-v3.2/09-ecran-de-jeu/078-fin-de-partie-et-continuer-dans.md) | ☑ | Opus | **avec** | Fin de partie, et continuer dans le même monde |
| [V3.2-80](backlog-v3.2/08-fiche-pnj/080-ce-que-les-pnj-savent-du.md) | ☑ | Opus | **avec** | Ce que les PNJ savent du personnage |
| [V3.2-81](backlog-v3.2/08-fiche-pnj/081-les-signes-distinctifs-dissimules.md) | ☑ | Opus | sans | Les signes distinctifs dissimulés |
| [V3.2-82](backlog-v3.2/08-fiche-pnj/082-les-jets-opposes.md) | ☑ | Opus | sans | Les jets opposés |
| [V3.2-83](backlog-v3.2/08-fiche-pnj/083-annuler-ce-tour-efface-aussi-ce.md) | ☑ | Opus | sans | « Annuler ce tour » efface aussi ce que le tour a appris |
| [V3.2-84](backlog-v3.2/08-fiche-pnj/084-plus-de-verbes-pour-cacher.md) | ☑ | Opus | sans | Plus de verbes pour cacher |
| [V3.2-85](backlog-v3.2/08-fiche-pnj/085-test-d-integration-de-la-rls.md) | ☑ | Opus | sans | Test d'intégration de la RLS des indices et du savoir des PNJ |
| [V3.2-86](backlog-v3.2/08-fiche-pnj/086-les-indices-en-combat.md) | ☑ | Opus | sans | Les indices en combat |
| [V3.2-87](backlog-v3.2/08-fiche-pnj/087-les-indices-dans-le-jeu-a.md) | ☑ | Opus | sans | Les indices dans le jeu à table |
| [V3.2-88](backlog-v3.2/11-debut-de-partie/088-en-solo-le-personnage-cree-est.md) | ☑ | Sonnet | sans | En solo, le personnage créé est le personnage joué |
| [V3.2-89](backlog-v3.2/11-debut-de-partie/089-un-monde-a-soi-pour-chaque.md) | ☑ | Opus | sans | Un monde à soi pour chaque partie solo |
| [V3.2-90](backlog-v3.2/11-debut-de-partie/090-la-graine-du-monde.md) | ☑ | Opus | sans | La graine du monde |
| [V3.2-91](backlog-v3.2/11-debut-de-partie/091-l-ecran-nouvelle-partie.md) | ☑ | Sonnet | sans | L'écran « Nouvelle partie » |
| [V3.2-92](backlog-v3.2/11-debut-de-partie/092-partir-d-une-carte-importee.md) | ☑ | Opus | sans | Partir d'une carte importée |
| [V3.2-93](backlog-v3.2/11-debut-de-partie/093-le-parcours-de-premiere-partie-et.md) | ☑ | Opus | **avec** | Le parcours de première partie et la scène d'ouverture |
| [V3.2-94](backlog-v3.2/12-quetes-et-sorts/094-une-quete-proposee-acceptee-suivie.md) | ☑ | Opus | **avec** | Une quête proposée, acceptée, suivie |
| [V3.2-95](backlog-v3.2/12-quetes-et-sorts/095-la-quete-avance-avec-l-histoire.md) | ☑ | Opus | **avec** | La quête avance avec l'histoire |
| [V3.2-96](backlog-v3.2/12-quetes-et-sorts/096-lancer-un-sort-en-solo.md) | ☑ | Opus | sans | Lancer un sort en solo |
| [V3.2-97](backlog-v3.2/12-quetes-et-sorts/097-les-sorts-en-combat.md) | ☑ | Opus | sans | Les sorts en combat |
| [V3.2-98](backlog-v3.2/12-quetes-et-sorts/098-les-chiffres-de-fin-de-partie.md) | ☑ | Sonnet | sans | Les chiffres de fin de partie : sorts, quêtes, repas, nuits |
| [V3.2-99](backlog-v3.2/09-ecran-de-jeu/099-le-titre-bretteur-sans-record-de.md) | ☑ | Sonnet | sans | Le titre « Bretteur » sans record de dégâts |
| [V3.2-100](backlog-v3.2/10-correctifs-moteur/100-le-recit-connait-l-etat-du.md) | ☑ | Opus | **avec** | Le récit connaît l'état du personnage et le tempérament des présents |
| [V3.2-101](backlog-v3.2/10-correctifs-moteur/101-un-oracle-oui-non-pour-les.md) | ☑ | Opus | **avec** | Un oracle oui/non pour les actions libres incertaines |
| [V3.2-102](backlog-v3.2/10-correctifs-moteur/102-une-sortie-json-garantie-pour-le.md) | ☑ | Opus | **avec** | Une sortie JSON garantie pour le modèle local |
| [V3.2-103](backlog-v3.2/09-ecran-de-jeu/103-les-signes-distinctifs-en-liste-sur.md) | ☑ | Opus | sans | Les signes distinctifs, en liste sur la fiche |
| [V3.2-104](backlog-v3.2/11-debut-de-partie/104-le-personnage-se-decrit-a-la.md) | ☑ | Sonnet | sans | Le personnage se décrit à la création, et l'IA le lit |
| [V3.2-105](backlog-v3.2/11-debut-de-partie/105-les-reglages-de-la-partie-depuis.md) | ☑ | Sonnet | sans | Les réglages de la partie, depuis l'écran solo |
| [V3.2-106](backlog-v3.2/11-debut-de-partie/106-la-faim-et-la-soif.md) | ☑ | Opus | sans | La faim et la soif |
| [V3.2-107](backlog-v3.2/13-intrigues/107-la-spec-des-intrigues-et-son.md) | ☑ | Opus | sans | La spec des intrigues et son ADR |
| [V3.2-108](backlog-v3.2/13-intrigues/108-noyau-le-gabarit-le-motif-et.md) | ☑ | Opus | sans | Noyau : le gabarit, le motif et la distribution des rôles |
| [V3.2-109](backlog-v3.2/13-intrigues/109-noyau-l-avancement-chaque-semaine-les.md) | ☑ | Opus | sans | Noyau : l'avancement chaque semaine, les effets et les indices |
| [V3.2-110](backlog-v3.2/13-intrigues/110-la-banque-des-gabarits-de-depart.md) | ☑ | Opus | sans | La banque des gabarits de départ |
| [V3.2-111](backlog-v3.2/13-intrigues/111-l-habillage-d-une-intrigue-par.md) | ☑ | Opus | **avec** | L'habillage d'une intrigue par l'IA |
| [V3.2-112](backlog-v3.2/13-intrigues/112-le-contact-une-quete-nee-d.md) | ☑ | Opus | **avec** | Le contact : une quête née d'une intrigue |
| [V3.2-113](backlog-v3.2/13-intrigues/113-les-reglages-densite-d-intrigues-et.md) | ☑ | Sonnet | sans | Les réglages « densité d'intrigues » et « destinée » |
| [V3.2-114](backlog-v3.2/13-intrigues/114-le-fil-rouge-des-destinees-heroique.md) | ☑ | Opus | **avec** | Le fil rouge des destinées héroïque et élu·e |
| [V3.2-115](backlog-v3.2/13-intrigues/115-trouver-des-intrigues-dans-la-chronique.md) | ☑ | Opus | sans | Trouver des intrigues dans la chronique (tamisage) |
| [V3.2-116](backlog-v3.2/12-quetes-et-sorts/116-la-recompense-d-une-quete-se.md) | ☑ | Opus | **avec** | La récompense d'une quête se négocie |
| [V3.2-117](backlog-v3.2/12-quetes-et-sorts/117-les-sorts-de-soin-du-srd.md) | ☑ | Sonnet | sans | Les sorts de soin du SRD se jouent |
| [V3.2-118](backlog-v3.2/12-quetes-et-sorts/118-la-duree-d-un-sort-se.md) | ☑ | Opus | sans | La durée d'un sort se décompte en combat |
| [V3.2-119](backlog-v3.2/12-quetes-et-sorts/119-annuler-ce-tour-retire-l-etat.md) | ☑ | Opus | sans | « Annuler ce tour » retire l'état posé sur un adversaire |
| [V3.2-120](backlog-v3.2/02-recit-et-liens/120-le-recit-lie-les-fiches-connues.md) | ☑ | Opus* | sans | Le récit lie les fiches connues |
| [V3.2-121](backlog-v3.2/13-intrigues/121-les-indices-a-portee-des-sens.md) | ☑ | Opus | sans | Les indices à portée des sens |
| [V3.2-122](backlog-v3.2/14-plans-d-espace/122-noyau-le-plan-d-un-espace.md) | ☑ | Opus | sans | Noyau : le plan d'un espace, tiré à graine fixe |
| [V3.2-123](backlog-v3.2/14-plans-d-espace/123-les-gabarits-d-espace.md) | ☑ | Sonnet | sans | Les gabarits d'espace |
| [V3.2-124](backlog-v3.2/14-plans-d-espace/124-ce-qui-change-dans-un-plan.md) | ☑ | Opus | sans | Ce qui change dans un plan est mémorisé |
| [V3.2-125](backlog-v3.2/14-plans-d-espace/125-les-positions-dans-la-scene-solo.md) | ☑ | Opus | sans | Les positions dans la scène solo |
| [V3.2-126](backlog-v3.2/14-plans-d-espace/126-fouiller-a-portee-et-la-place.md) | ☑ | Opus | sans | Fouiller à portée, et la place des indices |
| [V3.2-127](backlog-v3.2/14-plans-d-espace/127-le-combat-solo-sur-le-plan.md) | ☑ | Opus | sans | Le combat solo sur le plan |
| [V3.2-128](backlog-v3.2/14-plans-d-espace/128-le-recit-lit-le-plan.md) | ☑ | Opus | **avec** | Le récit lit le plan |
| [V3.2-129](backlog-v3.2/14-plans-d-espace/129-etude-porter-towngeneratoros.md) | ☑ | Opus | sans | Étude : porter TownGeneratorOS |
| [V3.2-159](backlog-v3.2/14-plans-d-espace/159-porter-la-geometrie-de-towngeneratoros.md) | ☑ | Opus | sans | Porter la géométrie de TownGeneratorOS |
| [V3.2-160](backlog-v3.2/14-plans-d-espace/160-porter-le-modele-de-ville-et-les-quartiers.md) | ☑ | Opus | sans | Porter le modèle de ville et les quartiers de TownGeneratorOS |
| [V3.2-130](backlog-v3.2/14-plans-d-espace/130-noyau-le-plan-d-une-ville.md) | ☑ | Opus | sans | Noyau : le plan d'une ville, tiré depuis sa page |
| [V3.2-131](backlog-v3.2/14-plans-d-espace/131-raccorder-les-lieux-du-wiki-au.md) | ☑ | Opus | sans | Raccorder les lieux du wiki au plan de ville |
| [V3.2-132](backlog-v3.2/14-plans-d-espace/132-afficher-le-plan-de-ville-au.md) | ☑ | Sonnet | sans | Afficher le plan de ville, au fil des découvertes |
| [V3.2-133](backlog-v3.2/07-vie-du-monde/133-le-questionnaire-a-la-creation-dans.md) | ☑ | Sonnet* | sans | Le questionnaire à la création, dans tous les modes |
| [V3.2-134](backlog-v3.2/07-vie-du-monde/134-la-synthese-de-la-psyche-et.md) | ☑ | Sonnet* | sans | La synthèse de la psyché et du caractère |
| [V3.2-135](backlog-v3.2/07-vie-du-monde/135-les-questions-d-intimite.md) | ☑ | Opus* | sans | Les questions d'intimité |
| [V3.2-136](backlog-v3.2/07-vie-du-monde/136-une-reponse-de-compromis-a-chaque.md) | ☑ | Opus* | sans | Une réponse de compromis à chaque dilemme |
| [V3.2-137](backlog-v3.2/07-vie-du-monde/137-le-recit-tient-compte-de-l.md) | ☑ | Opus* | sans (avec pour vérifier) | Le récit tient compte de l'intimité du personnage |
| [V3.2-139](backlog-v3.2/15-rendu-des-cartes/139-noyau-la-lumiere-et-la-vision.md) | ☑ | Opus | sans | Noyau : la lumière et la vision sur la trame d'un plan |
| [V3.2-140](backlog-v3.2/15-rendu-des-cartes/140-dessiner-un-plan-d-espace-avec.md) | ☑ | Sonnet | sans | Dessiner un plan d'espace, avec repli sur un caractère |
| [V3.2-141](backlog-v3.2/15-rendu-des-cartes/141-garder-la-geometrie-de-la-carte.md) | ☑ | Opus | sans | Garder la géométrie de la carte à l'import |
| [V3.2-142](backlog-v3.2/15-rendu-des-cartes/142-la-carte-du-monde-dessinee-limitee.md) | ☑ | Opus | sans | La carte du monde dessinée, limitée à ce que sait le personnage |
| [V3.2-143](backlog-v3.2/15-rendu-des-cartes/143-les-calques-de-la-carte-le.md) | ☑ | Sonnet | sans | Les calques de la carte : le groupe, le brouillard de guerre, la météo, le jour et la nuit |
| [V3.2-144](backlog-v3.2/13-intrigues/144-un-chapitre-du-fil-rouge-s.md) | ☑ | Opus | sans | Un chapitre du fil rouge s'ouvre aussi à l'arrivée dans une ville |
| [V3.2-145](backlog-v3.2/13-intrigues/145-annuler-ce-tour-defait-ce-que.md) | ☑ | Opus | sans | « Annuler ce tour » défait ce que le moteur a fait vivre pendant le tour |
| [V3.2-146](backlog-v3.2/13-intrigues/146-l-histoire-du-monde-figures-maisons.md) | ☑ | Opus | sans | L'histoire du monde : figures, maisons et trahisons (couches 2 et 3) |
| [V3.2-148](backlog-v3.2/16-outillage-claude/148-analyser-ce-que-coute-une-session.md) | ☑ | Opus | sans | Analyser ce que coûte une session, et proposer les changements |
| [V3.2-149](backlog-v3.2/16-outillage-claude/149-lire-une-section-pas-un-document.md) | ☑ | Sonnet | sans | Lire une section, pas un document |
| [V3.2-150](backlog-v3.2/16-outillage-claude/150-deleguer-a-nouveau-avec-des-briefs.md) | ☑ | Opus | sans | Déléguer à nouveau, avec des briefs à jour |
| [V3.2-151](backlog-v3.2/16-outillage-claude/151-separer-la-regle-de-l-histoire.md) | ☑ | Sonnet | sans | Séparer la règle de l'histoire, et indexer |
| [V3.2-152](backlog-v3.2/16-outillage-claude/152-claude-md-sous-200-lignes-consignes.md) | ☑ | Opus | sans | `CLAUDE.md` sous 200 lignes, consignes chargées à la demande |
| [V3.2-153](backlog-v3.2/16-outillage-claude/153-des-planches-du-catalogue-qu-on.md) | ☑ | Sonnet | sans | Des planches du catalogue qu'on lit par section |
| [V3.2-156](backlog-v3.2/16-outillage-claude/156-un-fichier-par-ticket.md) | ☑ | Opus | sans | Un fichier par ticket, et l'index dit l'état et le modèle |
| [V3.2-154](backlog-v3.2/09-ecran-de-jeu/154-l-aveu-d-un-pnj-et.md) | ☑ | Opus | **avec** | L'aveu d'un PNJ, et ce qui a changé son attitude |
| [V3.2-147](backlog-v3.2/09-ecran-de-jeu/147-les-sorts-d-un-pnj-vus.md) | ☑ | Opus | sans | Les sorts d'un PNJ, vus puis nommés |
| [V3.2-161](backlog-v3.2/09-ecran-de-jeu/161-un-pnj-lance-un-sort.md) | ☑ | Opus | sans | Un PNJ lance un sort de sa fiche en combat |
| [V3.2-162](backlog-v3.2/09-ecran-de-jeu/162-le-sort-de-zone-d-un-pnj.md) | ☑ | Opus | sans | Le sort de zone d'un PNJ touche tous ceux qui s'y trouvent |
| [V3.2-163](backlog-v3.2/14-plans-d-espace/163-marcher-dans-les-rues-de-la-ville.md) | ☑ | Opus | sans | Marcher dans les rues de la ville, d'un tronçon à l'autre |
| [V3.2-164](backlog-v3.2/09-ecran-de-jeu/164-les-allies-dans-un-sort-de-zone.md) | ☑ | Opus | sans | Un PNJ compte ses alliés avant un sort de zone, et l'évocateur les épargne |
| [V3.2-157](backlog-v3.2/09-ecran-de-jeu/157-ce-que-le-personnage-fait-devant.md) | ☑ | Opus | **avec** | Ce que le personnage fait devant un PNJ change ce qu'il ressent |
| [V3.2-171](backlog-v3.2/14-plans-d-espace/171-flaner-dans-les-rues-sans-but.md) | ☑ | Opus | **avec** | Flâner dans les rues, d'un tronçon à l'autre, sans but |
| [V3.2-165](backlog-v3.2/17-reputation/165-spec-et-adr-de-la-reputation.md) | ☑ | Opus | sans | Concevoir la réputation : spec et ADR |
| [V3.2-166](backlog-v3.2/17-reputation/166-les-hauts-faits-et-leurs-temoins.md) | ☑ | Opus | **avec** | Les hauts faits du personnage et leurs témoins |
| [V3.2-167](backlog-v3.2/17-reputation/167-ce-qui-se-dit-en-ville.md) | ☑ | Opus | sans | Ce qui se dit en ville : la rumeur grandit, se déforme et voyage |
| [V3.2-168](backlog-v3.2/17-reputation/168-un-pnj-a-peut-etre-entendu-parler.md) | ☑ | Opus | sans | Un PNJ rencontré a peut-être entendu parler de toi |
| [V3.2-169](backlog-v3.2/17-reputation/169-ta-reputation-a-l-ecran.md) | ☑ | Sonnet | sans | Ta réputation à l'écran, telle que tu la connais |
| [V3.2-170](backlog-v3.2/17-reputation/170-un-surnom-et-la-rue-qui-reagit.md) | ☑ | Opus | **avec** | Un surnom, et la rue qui réagit à ton passage |
| [V3.2-174](backlog-v3.2/11-debut-de-partie/174-un-ton-preregle-pour-chaque-contenu.md) | ☑ | Opus | **avec** | Un ton préréglé pour chaque contenu mature |
| [V3.2-183](backlog-v3.2/11-debut-de-partie/183-saisir-l-age-a-la-creation.md) | ☑ | Opus | sans | Saisir l'âge à la création, et l'année de naissance suit |
| [V3.2-184](backlog-v3.2/11-debut-de-partie/184-choisir-le-calendrier-et-l-age-du-monde.md) | ☑ | Opus | sans | Choisir le calendrier et l'âge du monde avant de jouer |
| [V3.2-185](backlog-v3.2/20-histoire-du-monde/185-spec-et-adr-du-moteur-d-histoire.md) | ☐ | Opus | sans | Concevoir le moteur d'histoire : spec et ADR |
| [V3.2-186](backlog-v3.2/20-histoire-du-monde/186-le-pas-annuel-et-l-etat-du-monde.md) | ☑ | Opus | sans | Le noyau : l'état du monde simulé, le pas annuel et le journal |
| [V3.2-187](backlog-v3.2/20-histoire-du-monde/187-le-climat-et-les-recoltes.md) | ☑ | Opus | sans | Le climat et les récoltes : siècles froids, sécheresses, hivers volcaniques |
| [V3.2-188](backlog-v3.2/20-histoire-du-monde/188-les-catastrophes.md) | ☑ | Opus | sans | Les catastrophes : crues, séismes, éruptions, incendies, épidémies qui voyagent |
| [V3.2-189](backlog-v3.2/20-histoire-du-monde/189-la-population-et-les-migrations.md) | ☑ | Opus | sans | La population et les migrations : croissance, réfugiés, peuples mêlés, ruines |
| [V3.2-190](backlog-v3.2/20-histoire-du-monde/190-l-economie.md) | ☑ | Opus | sans | L'économie : production, commerce par les routes, trésors, âges d'or et crises |
| [V3.2-191](backlog-v3.2/20-histoire-du-monde/191-la-politique-et-les-guerres.md) | ☑ | Opus | sans | La politique : guerres aux effets réels, révoltes, sécessions, effondrements |
| [V3.2-192](backlog-v3.2/20-histoire-du-monde/192-tenir-le-present-de-la-carte.md) | ☑ | Opus | sans | Tenir le présent de la carte : convergence et règlement final |
| [V3.2-193](backlog-v3.2/20-histoire-du-monde/193-le-tamis-et-la-frise.md) | ☑ | Opus | sans | Le tamis et la frise : ce qu'on raconte, siècle par siècle |
| [V3.2-194](backlog-v3.2/20-histoire-du-monde/194-le-wiki-recoit-l-histoire.md) | ☑ | Opus | sans | Le wiki reçoit l'histoire : section Histoire, royaumes disparus, ruines |
| [V3.2-195](backlog-v3.2/20-histoire-du-monde/195-le-present-du-jeu-herite-de-l-histoire.md) | ☐ | Opus | sans | Le présent du jeu hérite de l'histoire : richesse, fléaux, peuples, climat |
| [V3.2-196](backlog-v3.2/20-histoire-du-monde/196-le-meme-moteur-apres-le-present.md) | ☐ | Opus | sans | Le même moteur après le présent : pendant l'absence et à chaque année de jeu |
| [V3.2-197](backlog-v3.2/20-histoire-du-monde/197-simuler-dans-un-web-worker.md) | ☐ | Opus | sans | La simulation tourne dans un Web Worker, avec une barre d'avancement |
| [V3.2-198](backlog-v3.2/20-histoire-du-monde/198-la-frise-filtree-et-la-carte-a-une-date.md) | ☐ | Opus | sans | La frise filtrée par genre, et la carte à une date |
| [V3.2-199](backlog-v3.2/20-histoire-du-monde/199-religions-legendes-et-artefacts.md) | ☐ | Opus | sans | Couche 4 : religions qui se répandent, légendes, artefacts |
| [V3.2-200](backlog-v3.2/20-histoire-du-monde/200-les-figures-de-l-histoire.md) | ☐ | Opus | sans | Les figures de l'histoire : généraux, chefs de révolte, fondateurs, héros |
| [V3.2-201](backlog-v3.2/20-histoire-du-monde/201-le-rattrapage-a-l-arrivee-dans-une-ville.md) | ☐ | Opus | sans | Arriver dans une ville rattrape ce qu'elle a vécu depuis la dernière simulation |
| [V3.2-202](backlog-v3.2/11-debut-de-partie/202-choisir-son-espece-dans-un-monde-importe.md) | ☑ | Opus | sans | Choisir son espèce dans un monde importé, et des étapes cochées seulement quand elles sont faites |
| [V3.2-205](backlog-v3.2/11-debut-de-partie/205-une-barre-laterale-propre-au-solo.md) | ☑ | Sonnet | sans | Hors du jeu, une partie solo sans barre latérale : un parcours en étapes |
| [V3.2-206](backlog-v3.2/11-debut-de-partie/206-des-personnages-tires-au-sort-un-par-classe.md) | ☑ | Opus | sans | Des personnages tirés au sort, un par classe, à côté de « Nouveau personnage » |
| [V3.2-217](backlog-v3.2/12-quetes-et-sorts/217-les-sorts-du-magicien-de-niveau-1.md) | ☑ | Opus | sans | Les sorts du magicien de niveau 1 se jouent : Orbe chromatique, Simulacre de vie, Détection de la magie, Élémentalisme, Réparation |
| [V3.2-218](backlog-v3.2/12-quetes-et-sorts/218-le-repos-court-en-solo.md) | ☑ | Opus | sans | Le repos court en solo, et Restauration magique |
| [V3.2-219](backlog-v3.2/12-quetes-et-sorts/219-le-grimoire-du-magicien-et-les-rituels.md) | ☑ | Opus | sans | Le grimoire du magicien, les sorts préparés et les rituels |
| [V3.2-220](backlog-v3.2/12-quetes-et-sorts/220-le-familier-compagnon-complet.md) | ☑ | Opus | sans | Le familier, compagnon complet (Appel de familier) |
| [V3.2-221](backlog-v3.2/12-quetes-et-sorts/221-les-reactions-pendant-le-tour-des-pnj.md) | ☑ | Opus | sans | Les réactions du personnage pendant le tour des PNJ (Bouclier) |
| [V3.2-222](backlog-v3.2/12-quetes-et-sorts/222-les-composantes-des-sorts.md) | ☑ | Opus | sans | Les composantes des sorts : mains et bouche libres toujours, composantes coûteuses en option de partie |
