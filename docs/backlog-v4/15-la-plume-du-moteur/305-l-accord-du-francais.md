# ☐ V4-305 — L'accord du français : un lexique de formes et un accordeur (genre, nombre, élision, contraction, conjugaison) · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §7 · ADR 0198.

**Objectif.** Les tournures évitent aujourd'hui tout accord et toute préposition devant un nom, ce qui les rend raides (« On remarque sa voix »). Une fois le ticket fait, une tournure s'écrit une fois et se décline : « {le:lieu} », « {de:nom} », « {il:pnj} recule, blessé·e accordé », au singulier comme au pluriel.

**À faire.**
- `src/core/plume/accord.ts`, pur, tests d'abord : article défini, indéfini, partitif ; élision (« l'auberge », « d'Anna », h muet et aspiré) ; contraction (« au », « du », « aux ») ; pluriel ; accord de l'adjectif et du participe ; conjugaison au présent, à l'imparfait et au passé composé des verbes du lexique.
- Le genre vient de la fiche quand il est connu (`gender` du bloc personnage) ; sinon la tournure épicène est choisie d'office, comme aujourd'hui. Le neutre (« iel », point médian) est une forme du lexique, pas un cas oublié.
- Le lexique des formes (`src/i18n/plume/lexiqueFr.ts`) ne contient que les mots employés par les tournures. Aucune dépendance (ADR 0198, point 7). Si le lexique passe cinq cents mots, proposer `lefff-helper` (Apache-2.0, 4,3 Mo, données Lefff sous LGPL-LR) en dépendance de développement : s'arrêter et demander.
- Les noms propres générés (lieux, PNJ) reçoivent leur genre grammatical et leur initiale (voyelle, h) à la génération ou par déduction, jamais stockés s'ils se recalculent (règle 16).

**Sous-tâches Haiku** : lister les mots des tournures absents du lexique.

**Critères d'acceptation**
- [ ] Un jeu de cinquante noms (féminins, masculins, neutres, à voyelle, à h aspiré, pluriels) s'accorde sans faute dans vingt tournures (test).
- [ ] Un mot employé par une tournure et absent du lexique fait échouer les tests.
- [ ] Aucune dépendance nouvelle à l'exécution (ou la décision de l'auteur est citée).

**Dépend de.** V4-302 ; V4-304 pour le format des tournures.
