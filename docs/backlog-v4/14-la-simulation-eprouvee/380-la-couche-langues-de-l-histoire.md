# ☑ V4-380 — La couche « langues » de l'histoire : locuteurs, force d'une langue, bascule d'une ville (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Faire émerger les langues de la simulation : aujourd'hui une langue est son peuple et rien ne bouge en deux mille ans ; aucune langue n'est plus forte qu'une autre (`specs/societes.md` §1.10 bis, ADR 0216).

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Noyau pur, tests d'abord. **Une couche de plus** du pas annuel (`COUCHES`), qui ne tourne qu'au cran `peoples` et un an sur vingt (`PAS_DES_LANGUES`). Sa ligne entre dans la table des couches (`specs/histoire-du-monde.md` §31) avec son canal vers le jeu.
2. État : `parle[ville × langue]` (la part de la ville dont c'est la langue du foyer), la liste des langues (une par peuple au départ), les locuteurs de chacune au pas d'avant. Rien d'autre.
3. Qui arrive apporte sa langue : la part d'un peuple qui grandit dans une ville y apporte la langue que ce peuple parle le plus dans le monde.
4. `attrait(langue, ville)` : cinq termes lus sur des couches existantes (part locale, cour, commerce, culte, école), poids 1 · 0,3 · 0,2 · 0,15 · 0,15 dans une table.
5. La bascule : 0,08 des locuteurs des autres langues passe à la langue de plus fort attrait, fois un facteur borné de 0,5 à 2 lu sur `openness`, `ancestors`, `concord` et le jugement de `foreign_tongue`.
6. `forceDeLaLangue` : déduite, quatre crans (`dominant`, `established`, `receding`, `dead`).
7. Journal : `language_shift`, avec sa cause (le terme d'attrait le plus fort). Importance basse, pour ne pas noyer la chronique.
8. `languesDuPresent` lit la couche : la langue des gens d'une ville est sa première langue, celle de commerce d'une région la plus pesée par le négoce, celle de cour la première de la capitale. La page de la ville (`history_present.languages`) garde sa forme.
9. Un réglage mis en cours de partie part de « chaque peuple parle sa langue », l'année suivante.

À ne pas faire : créer ou tuer une langue (V4-381) ; renommer une ville ou une personne ; faire converger les langues vers la carte (la carte n'en dit rien) ; donner à une langue un effet sur la stabilité ou la richesse.

**Critères d'acceptation**
- [x] Aux crans `simple` et `rules`, l'histoire est identique à l'octet près (dix graines d'Anteau).
- [x] Sur dix graines, mille ans : toute ville fondée a une première langue ; au moins une langue `dominant` et une `receding` au présent ; au moins une ville conquise depuis trois siècles a changé de première langue.
- [x] Coût écrit dans le ticket : moins de 3 % du temps de l'histoire, moins de 10 ko au résumé.
- [x] Le banc de partie entière (V4-262) passe.

**Choix maison validés le 31 décembre** : le pas de vingt ans, les cinq poids, le taux de bascule.

**Dépend de.** V4-375. L'auteur a validé §1.10 bis « telle quelle » le 31 décembre 2026 (ce ticket change les histoires au cran `peoples` seulement).

**Ce qui a été fait.** Noyau pur, tests d'abord (`sim/langues.test.ts`, `sim/languesDuPresent.test.ts`) :
- La couche `langues` (`sim/langues.ts`), vingt-quatrième du pas annuel, entre `courants` et `convergence`. Un an sur vingt, au seul cran `peoples`, sans aucun dé, et aucune autre couche ne la lit.
- L'état : la liste des langues, ce que parle chaque ville, les locuteurs de chaque langue au pas d'avant, et **la part de chaque peuple au pas d'avant** : sans elle, on ne sait pas qui est arrivé. C'est le seul ajout à la spécification (§1.10 bis le dit).
- `POIDS_DE_L_ATTRAIT`, `BASCULE` et `pressionDesValeurs` (de 0,5 à 2). L'école enseigne la langue que dit `langueDeLEcrit`.
- La force se lit sur la **part du monde** que tient la langue, à un centième près : les locuteurs comptés tels quels montent presque toujours avec la population, et aucune langue ne reculerait.
- Le fait `language_shift`, sa cause, sa phrase sur la frise (« On change de langue à X »).
- Le présent (`languesDuPresent.ts`) lit la couche. Le résumé gagne `strength` et `towns`, facultatifs : un résumé d'avant se lit comme avant, langue pour peuple. Une ville née depuis le dernier pas parle la langue de ses peuples ; une ruine garde la dernière qu'on y parlait.
- Le réglage allumé ou éteint en cours de partie est lu à l'année suivante.

**Mesuré** sur dix graines d'Anteau, mille ans : au cran `simple`, histoires identiques à l'octet près ; au cran `peoples`, tout le reste de l'histoire est identique aussi. Le cran `rules` (V4-376) ne passe pas par la couche, qui ne s'allume qu'à `peoples`. 681 villes par histoire, aucune sans langue ; au moins une langue `dominant` et deux `receding` dans chacune ; de 14 à 36 bascules par histoire ; de 2 à 7 langues sur 14 sans plus une ville. Coût : 1,9 à 3,0 % du temps de l'histoire, 8,3 à 8,9 ko au résumé, ≈ 32 ko de plus à l'instantané (≈ 7 ko compressé).

Le banc de partie entière passe au cran `peoples` : dix jours de jeu sur Anteau, deux passages, mêmes faits montrés.

**À savoir.** Une ville conquise depuis trois siècles qui a changé de langue existe (graine 3), mais une seule sur les dix histoires : à Anteau, les conquérants parlent souvent déjà la langue de la ville, et la cour ne pèse que 0,3 contre 1 pour les gens d'ici. Si l'auteur veut des conquêtes qui font changer de langue plus souvent, c'est ce poids qu'il faut monter.
