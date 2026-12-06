# ☑ V3.2-147 — Les sorts d'un PNJ, vus puis nommés · `M` · sans modèle IA · Modèle conseillé : Opus — **après V3.2-159**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Reste de V3.2-62. Quand un PNJ lance un sort sous les yeux du personnage, sa fiche découverte dit « sait lancer des sorts » ; un jet d'Arcanes, dont le moteur fixe le DD d'après le niveau du sort, le nomme.

**Critères d'acceptation**
- [x] Un sort vu et non identifié : « sait lancer des sorts », sans nom ni niveau dans la réponse.
- [x] Après un jet d'Arcanes réussi, le nom du sort, lié au tour (« Annuler ce tour » le retire).

**Ce qui a été fait** (6 décembre, avec V3.2-159). Trois facettes (`src/core/rules/npcSpells.ts`, aucune migration : le motif de la table les admet) : `magic` (il sait lancer des sorts), `spell_seen:<clé>` (ce sort a été vu, jamais montré tel quel) et `spell:<clé>` (reconnu). Un sort lancé par un PNJ pendant que le personnage est conscient pose `magic` et `spell_seen`, liées à l'événement du tour des PNJ ; la phrase du tour dit « lance un sort » tant que le sort n'est pas reconnu. Un jet d'Arcanes sur ce PNJ (présent ou participant) cherche le sort vu le plus bas encore inconnu : le moteur fixe le DD à 15 + le niveau où il est lancé (`sortAReconnaitreChez`, appelé par `proposeIntentRequest`), et la lecture du jet (`revealCluesFromCheck`) écrit `spell:<clé>` liée au tour, « Annuler ce tour » la retire. La fiche découverte (`playerViewOfStatblock`, `PublicNpcView`) dit « Magie. Sait lancer des sorts », puis les noms reconnus ; l'action d'incantation découverte comme action ne montre plus sa liste de sorts.

Critères : `src/core/rules/facets.test.ts` (sans nom ni niveau, puis la clé reconnue), `src/core/rules/npcSpells.test.ts` (`sortAReconnaitre`, DD 15 + niveau), `src/server/services/checkClues.test.ts` (jet réussi : facette liée au tour ; raté : rien), `src/server/services/npcSpellCasting.test.ts` (la phrase du tour sans le nom).

**Écarts.** Le DD de la pastille montre le niveau du sort quand le réglage « DD visible » est allumé. À une table (vue construite en base, V3.2-87), la magie n'apparaît pas encore. Le nom de la fiche dans la phrase de fait est son vrai nom, comme les autres indices.

