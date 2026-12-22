# 0184 — Le tort relie deux histoires

**Date :** 2026-12-22
**Statut :** acceptée le 22 décembre 2026 : l'auteur a choisi « Fusionner » sur la PR #473, avec les cinq recommandations (V4-234, Fable). Prolonge l'ADR 0127 (les intrigues sont des gabarits distribués par le moteur) ; s'appuie sur les ADR 0104, 0122, 0136, 0148 et 0182. Les cinq choix de l'auteur sont en fin de document.

## Contexte

L'auteur veut un univers vivant (21 décembre 2026) : « des intrigues enchaînent sur d'autres intrigues », des histoires de famille « à la Trône de Fer », des morts qui se relèvent, et un personnage qui « fait partie de l'univers et peut produire lui-même des intrigues malgré lui ». Son exemple : le personnage tue quelqu'un dans la rue ; l'enfant de la victime cherche le meurtrier et devient protagoniste.

Aujourd'hui une intrigue naît d'un gabarit tiré au sort (`specs/intrigues.md` §6). Son issue laisse un état (mort, ruine, prison), une haine ou une attitude, mais aucune donnée ne dit **de quoi** une histoire découle : la suivante ne peut s'y accrocher que par hasard. Les familles n'existent que pour les maisons régnantes du passé, et aucune menace non humaine ne vit au présent.

## Options

**Ce qui relie deux histoires.**
- **A — Rien de plus : laisser les relations `hates` faire le lien.** Refusé : une haine ne dit ni sa cause, ni sa date, ni qui sait quoi, et le casting l'emploie par hasard.
- **B — Enchaîner les gabarits entre eux** (« après un empoisonnement, tirer une vengeance »). Refusé : c'est un scénario écrit d'avance, et un acte du personnage n'y entre pas.
- **C — Un fait daté, le tort**, que tout ce qui blesse quelqu'un écrit de la même façon, et dont naît la réponse. Retenu.

**Où vit un tort.**
- **A — Un bloc `wrongs` sur la page de la ville**, réservé au MJ, à côté du bloc `regime`. Aucune migration : un type de bloc est une donnée du registre. Retenu.
- **B — Une table `wrongs`** avec sa RLS. Plus simple à interroger d'un monde entier, mais une migration, et rien ne lit les torts hors du rattrapage d'une ville.
- **C — L'état JSON de la scène.** Refusé : un tort appartient à une ville et lui survit quand le personnage s'en va.

**Le personnage comme auteur.**
- **A — Passer par le réglage de destinée**, comme les rôles d'aujourd'hui. Refusé : en « anonyme », tuer un passant resterait sans suite, ce qui est l'inverse de la demande.
- **B — Une conséquence n'est pas une destinée** : toujours permise, bornée par la densité. Retenu.

## Décision

1. **Le tort** (`Wrong`, `src/core/intrigues/wrongs.ts`) est un fait daté que le moteur seul écrit (règle 9, ADR 0148) : sa nature dans une liste fermée de douze (`death`, `injury`, `theft`, `ruin`, `humiliation`, `betrayal`, `abandonment`, `imprisonment`, `dishonor`, `abduction`, `dispossession`, `broken_oath`), sa gravité (`notable`, `marquant`, `legendaire`, les mots des hauts faits), sa semaine, sa ville, sa victime, son auteur (une personne, le personnage, une menace, ou personne), **qui sait qui est l'auteur** (`knownBy`), sa cause (une intrigue, un haut fait, un événement de la ville, un combat, un fait de l'histoire, une menace, et le tort dont il découle), son rang dans la chaîne, son statut et les réponses déjà données.
2. **Stockage** : un bloc `wrongs` sur la page de la ville de la victime, visibilité MJ, quarante torts vivants au plus et soixante éteints gardés en court pour remonter les chaînes. **Aucune migration.** Les relations de famille emploient les types qui existent (`parent_of`, `sibling_of`, `married_to`, `half_sibling_of`, `adopted_by`, `partner_of`).
3. **Qui porte un tort se recalcule** (règle 16) : la victime si elle vit, puis ses proches, chacun avec un poids `gravité × lien × usure × 0,7^rang`. Rien n'est stocké que les réponses données.
4. **Sept réponses, liste fermée** : venger, chercher l'auteur, porter plainte, demander réparation, faire chanter (un témoin, jamais un porteur), fuir, ne rien faire. La réponse se calcule d'après la psyché du porteur, la nature du tort et le régime de la ville ; le hasard à graine fixe ne départage que des notes proches. **La riposte ne dépasse pas le tort** : seule une mort appelle une mort.
5. **L'auteur inconnu** : un porteur qui ne figure pas dans `knownBy` ne peut que chercher. La recherche est la première phase de l'intrigue de suite, à chances hebdomadaires tirées des témoins, des indices et de la rumeur ; elle peut échouer, ou désigner un innocent quand elle passe par une rumeur déformée.
6. **Le personnage comme auteur** : ses actes écrivent des torts d'après les hauts faits du moteur (`pc_deeds`, ADR 0136), jamais d'après le récit. L'intrigue qui en naît le prend pour cible **quel que soit le réglage de destinée**. La destinée continue de régler les rôles qu'on lui offre ; elle ne l'abrite pas de ce qu'il a fait.
7. **L'amortissement**, cinq freins : l'usure (demi-vie d'un an, dix ans, trente ans selon la gravité), l'extinction (réparé, vengé, auteur mort), le rang (0,7 par maillon, plus de vengeance au-delà du quatrième), la borne par ville (une, deux ou trois intrigues de suite selon la densité), et la peur (au-delà de trois morts d'intrigue par an dans une ville moyenne, les réponses mortelles se rabattent sur la plainte ou la fuite).
8. **Un tort porté par un enfant attend** : aucune réponse avant l'âge adulte de son espèce ; le tort s'use entre-temps. Les contenus intimes gardent les bornes de V4-49.
9. **Les familles au présent** se calculent à graine fixe depuis une personne d'ancrage et ne deviennent des pages que lorsqu'un membre entre en jeu (ADR 0104) ; le wiki l'emporte toujours. Les règles de succession (V4-44) et les usages du mariage (V4-49) les enrichissent sans les bloquer : sans eux, aînesse et union simple.
10. **Les menaces** sont un module voisin (`src/core/threats/`), avec leur bloc `threat` sur une page réservée au MJ : cinq genres fermés, une cause réelle obligatoire, quatre étapes, des créatures prises dans les fiches du ruleset. Elles suivent le réglage de densité ; aucun réglage nouveau.
11. **Un fait dur existe toujours dans la simulation** ; le récit le montre selon les réglages de contenu (ADR 0182). Seuls les gabarits dont le cœur est la cruauté (lynchage, supplice) ne sont pas tirés quand « thèmes durs » est coupé.
12. **Le langage des gabarits gagne** trois conditions (`kin`, `house`, `age`), un effet (`wrong`), et deux champs facultatifs (`follows`, `hard`). Tout reste des listes fermées lues par du code (règle 7).

## Conséquences

- Chaque intrigue de suite garde le tort dont elle naît ; une chaîne se remonte d'un tort à l'autre, et le tamis du présent (V4-222) la lit comme un fil déjà fait.
- Un tort n'est pas un « fait qui pèse » (ADR 0182) : le premier est local et touche des personnes, le second est un agrégat appliqué au pas annuel. Le même événement peut écrire les deux ; le pas annuel ne lit jamais les torts.
- Annuler un tour défait ses torts et les intrigues qu'ils ont fait naître, par les relevés qui existent (`block_before`, `entity_created`).
- Coût (`docs/QUOTAS.md`) : aucun chargement nouveau. Le bloc `wrongs` se lit dans la requête qui lit déjà le bloc `regime` de la ville au rattrapage ; un tort s'écrit dans l'écriture du tour qui le cause.
- Jouable sans IA (V4-225) : chaque étape d'une intrigue de suite a sa phrase par défaut.
- Détail : `specs/intrigues.md` §12 à §20 (le §20 est un exemple suivi sur trois intrigues).

## Choix de l'auteur (22 décembre 2026 : les cinq recommandations retenues)

| # | Question | Retenu |
|---|---|---|
| 1 | Où vit un tort ? | Un bloc `wrongs` sur la page de la ville, sans migration (plutôt qu'une table) |
| 2 | Une intrigue née d'un acte du personnage ignore-t-elle la destinée, même en « anonyme » ? | Oui : c'est une conséquence, pas une destinée |
| 3 | La riposte peut-elle dépasser le tort ? | Non, sauf rarement chez une personne très impulsive : un vol ne vaut pas un meurtre |
| 4 | Un meurtre d'intrigue existe-t-il quand « violence crue » est coupée ? | Oui, dit sobrement ; seuls les gabarits de cruauté suivent « thèmes durs » (le ticket V4-241 disait l'inverse) |
| 5 | Les menaces ont-elles leur propre réglage de partie ? | Non : elles suivent la densité d'intrigues ; un réglage viendra si l'usage le demande |
