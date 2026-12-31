# ☑ V4-425 — La langue d'une ville conquise : ce que le pouvoir en fait, la résistance, le rayonnement · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Après V4-381, une ville conquise ne changeait presque jamais de langue, et la cour pesait partout du même poids. Question posée à l'auteur (faut-il monter ce poids ?), sa réponse du 31 décembre 2026 : cela manque de nuance. Tout dépend de l'approche du conquérant (la langue officielle dans la loi, ou le respect des langues de ses gens) ; il y a des espaces de résistance, où une langue réprimée se transmet à l'oral, de manière informelle ; et des enjeux de *soft power*.

**Conception** : `specs/societes.md` §1.10 septies.

**Critères d'acceptation**
- [x] Aux crans `simple` et `rules`, l'histoire est identique à l'octet près ; au cran `peoples`, tout ce qui n'est pas les langues aussi.
- [x] Quatre politiques, toutes présentes sur dix graines ; à conquête égale, plus la loi est dure, plus la langue de la cour gagne ; reconnue, la langue des gens d'ici ne bouge pas.
- [x] Une langue interdite tient mieux là où l'on tient aux ancêtres et à la famille, et revient quand la loi tombe.
- [x] Une langue entre dans des villes sans conquête, et un conquérant peut prendre celle des vaincus.
- [x] En jeu : la loi se dit à l'arrivée, et la langue interdite est celle des confidences.

**Ce qui a été fait.** Noyau pur, tests d'abord (`sim/politiqueDesLangues.test.ts`) : `sim/politiqueDesLangues.ts` (la politique de chaque État, les langues cachées par ville, l'éclat de chaque langue), lu par `sim/langues.ts`. Trois faits de plus au journal et sur la frise. Le résumé et la page de la ville portent la politique ; `rules/langues.ts` et `languesDUnePersonne.ts` la lisent. Aucune migration : tout est dans l'état de l'histoire et le résumé, en champs optionnels.

**Mesuré** sur dix graines d'Anteau, mille ans.
- De 14 à 54 lois sur les langues par histoire. Au présent, sur 90 États : 36 laissent faire, 24 ont une langue officielle, 15 reconnaissent les langues, 15 interdisent les autres.
- Parmi les villes prises et tenues deux siècles qui parlaient autre chose que la cour, celle-ci est devenue la première langue de 30 % là où elle est officielle (37 sur 124), de 10 % là où l'on laisse faire (24 sur 236), de 10 % là où les autres sont interdites (2 sur 20, trop peu pour conclure), et d'aucune là où elles sont reconnues (0 sur 9).
- De 0 à 236 retours de langues interdites par histoire ; jusqu'à 324 langues encore cachées dans une ville au présent.
- De 26 à 148 changements de langue par histoire (une vingtaine avant).
- Coût : la couche prend 4,4 % du temps de l'histoire (3,1 % avant ; la cible de 3 % est dépassée), soit 71 à 142 ms. Résumé : 8,3 à 9,7 ko (cible 10). Instantané : 9 à 11 ko compressés.

**À savoir.**
- Aucune autre couche ne lit les langues : un interdit ne nourrit pas encore les révoltes. Le brancher changerait toutes les histoires de ce cran.
- Une partie déjà commencée garde ses langues ; les politiques y naissent au premier pas de vingt ans qui suit.

**Dépend de.** V4-381.
