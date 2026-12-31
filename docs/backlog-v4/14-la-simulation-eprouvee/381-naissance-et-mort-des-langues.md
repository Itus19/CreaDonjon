# ☑ V4-381 — Naissance et mort des langues : langues filles, parlers de port, langues mortes (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Des langues inventées par l'histoire : aujourd'hui la liste est celle des peuples de la carte, et la parenté celle que la carte donne (`specs/societes.md` §1.10 bis).

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Noyau pur, tests d'abord, dans la couche de V4-380.
2. *Langue fille* : des villes dont la première langue n'a plus de chemin de route ouvert vers son foyer depuis trois siècles parlent une langue nouvelle (`from`). Sons : `langueFille` de `langue.ts`. Nom : tiré dans ses propres sons.
3. *Parler de port* : une ville de marché où deux langues tiennent chacune plus d'un tiers depuis deux siècles ; la langue née a deux mères (`from`, `mix`), qui la comprennent à demi. Une petite fonction mêle les deux jeux de sons.
4. *Mort* : plus aucune ville ne la parle. Elle reste dans la liste avec son année ; les livres des ruines des villes qui la parlaient à leur chute sont dans cette langue (`livresAnciens.ts`) ; une foi née dans cette langue garde son rite.
5. Une langue de règles liée à une espèce s'attache à la langue **racine** du peuple le plus ancien de l'espèce, vivante ou morte (`scholarly`).
6. Journal : `language_born` et `language_died`, avec leur cause.
7. Bornes : deux fois le nombre de peuples, soixante-quatre langues, deux naissances par siècle.
8. `Parler` gagne `mix` et `dead`, optionnels ; `comprend` lit les deux mères.

À ne pas faire : créer un peuple (un peuple reste une origine) ; changer un nom de ville ou de personne ; tirer une naissance au dé sans condition lue sur le monde.

**Critères d'acceptation**
- [x] Aux crans `simple` et `rules`, l'histoire est identique à l'octet près.
- [x] Sur dix graines, mille ans : entre la moitié et le double de langues vivantes par rapport aux peuples ; au moins une langue née et une langue morte sur l'ensemble des dix.
- [x] Un livre d'une ruine est dans une langue morte dans une histoire au moins, et un scribe ne le traduit que là où quelqu'un la lit.
- [x] Coût écrit dans le ticket, sous les cibles de V4-380.

**Choix maison validés le 31 décembre** : trois siècles, deux siècles, le tiers, les bornes.

**Dépend de.** V4-380.

**Ce qui a été fait.** Noyau pur, tests d'abord (`sim/naissancesDeLangues.test.ts`), à la fin du pas de vingt ans de V4-380 :
- `sim/naissancesDeLangues.ts` : `mourir` puis `naitre`. Aucun dé, sauf les sons du nom, à graine fixe. L'état gagne, par langue, son année de naissance, son année de mort et son foyer ; et deux listes courtes : les villes coupées du foyer de leur langue, et les marchés à deux langues, chacune avec l'année où cela a commencé.
- *Langue fille* : seuls les chemins **de terre** relient. Un sentier effacé, une guerre, un blocus coupent ; la mer ne relie pas. Une route rouverte efface les années de séparation. Tout le pays coupé change de langue ensemble.
- *Parler de port* (`mix`) : un port, ou une ville de 2 000 âmes. La langue née prend la moitié des deux camps. `langueMelee` tresse les deux jeux de sons.
- *Mort* : une langue qui a vécu et qu'aucune ville ne parle plus. Un peuple dont la langue est morte ne la ramène pas : il parle celle d'une voisine.
- Bornes : deux fois les peuples, soixante-quatre langues, deux naissances par siècle. Quand la place manque, un marché mûr passe d'abord, puis le pays le plus peuplé (choix maison).
- `language_born` et `language_died` au journal et sur la frise. Une langue née se dit « la langue Vorane », pas « la langue du peuple de Vorane ».
- Les livres : une ruine garde la dernière langue qu'on y parlait, et le livre dit si elle est morte (`dead`). Un scribe ne rend une langue morte que là où la foi d'ici s'y récite et où l'on sait lire, ou dans une école ; on ne l'apprend que là aussi.
- Les langues savantes : le personnage qui sait l'elfique le sait même si plus aucune ville ne le parle.

**Mesuré** sur dix graines d'Anteau, mille ans : aux crans `simple` et `rules`, histoires identiques à l'octet près, et au cran `peoples` tout le reste de l'histoire aussi. Quatorze langues naissent dans chaque histoire, une ou deux meurent ; de 21 à 26 langues vivantes pour 14 peuples. Quatre histoires sur dix ont au moins un livre de ruine dans une langue morte. Coût de la couche entière : 2,8 % du temps de l'histoire en moyenne sur les dix (cible 3 %), de 2,3 à 3,5 % selon la graine ; 7,8 à 9,1 ko au résumé (cible 10) ; ≈ 34 à 38 ko à l'instantané (≈ 9 ko compressé).

Banc de partie (dix jours sur Anteau, deux mille ans, langues `peoples`, savoirs `alive`) : deux passages, mêmes faits montrés.

**À savoir.**
- Le temps est juste sous la cible en moyenne ; trois graines sur dix la passent (3,2, 3,2 et 3,5 %). La mesure bouge d'un quart de point d'un essai à l'autre.
- À Anteau, la borne de deux naissances par siècle est atteinte à chaque siècle : la carte a une vingtaine de pays que la terre ne relie pas, et tous finissent par y avoir droit. Les plus peuplés passent d'abord, donc les derniers siècles font naître des langues d'une ou deux villes. Compter la mer comme un chemin n'y change presque rien (essayé sur quatre graines).
- (Avant V4-425 : depuis, sept histoires sur dix en ont un au moins.) Un parler de port naît dans une histoire sur dix à Anteau : 14 à 25 marchés à la fois ont deux langues à parts égales, mais presque jamais deux siècles de suite (120 à 140 ans d'ordinaire). Il en naîtrait plus avec une durée plus courte, validée à deux siècles.
- Exiger 2 000 ou 5 000 âmes d'un pays coupé ne change pas le nombre de naissances (essayé sur quatre graines) : la borne reste atteinte.
- (Avant V4-425, qui y répond.) Une ville conquise d'une seule langue ne peut pas en changer par la cour seule : la cour, le négoce, le rite et l'école ensemble pèsent 0,8 quand les gens d'ici pèsent 1. Il y faut des arrivées. C'est l'effet des poids validés.
- Trouvé au banc, présent avant ce ticket : une guerre à douze États donnait un identifiant de plus de 200 caractères, et la partie ne se créait pas. Une seule borne (`zIdDeFait`) vaut maintenant partout où cet identifiant est cité.
