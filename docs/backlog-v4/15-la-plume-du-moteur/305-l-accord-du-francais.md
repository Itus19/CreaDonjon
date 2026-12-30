# ☑ V4-305 — L'accord du français : un lexique de formes et un accordeur (genre, nombre, élision, contraction, conjugaison) · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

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
- [x] Un jeu de cinquante noms (féminins, masculins, neutres, à voyelle, à h aspiré, pluriels) s'accorde sans faute dans vingt tournures (test).
- [x] Un mot employé par une tournure et absent du lexique fait échouer les tests.
- [x] Aucune dépendance nouvelle à l'exécution (ou la décision de l'auteur est citée).

**Dépend de.** V4-302 ; V4-304 pour le format des tournures.

## Ce qui a été fait

**L'accordeur (30 décembre 2026).** `src/core/plume/accord.ts`, pur, sans dépendance.

- **Une tournure s'écrit une fois** : `{nom:x}`, `{il:x}`, `{le:x}`, `{un:x}`, `{de:x}`, `{a:x}`, `{adj:secoué:x}`, `{v:entrer:x}`, `{v.imparfait:…}`, `{v.passe:…}`, `{chiffre:heure:n}`. Le mot qui précède s'élide tout seul (« qu'Anna », « s'il »).
- **Le nom se lit tel qu'il est écrit**, rien n'est stocké : « Le Fanal » donne « au Fanal », « Auberge du Pont » donne « à l'Auberge du Pont » (son premier mot est au lexique), « une rousse » est au féminin, « Valombre » reste nu. L'article écrit l'emporte sur la fiche ; sans article, c'est le genre de la fiche.
- **Un genre inconnu ne se devine pas** : la tournure qui en aurait besoin s'efface devant une autre. Le vérificateur exige que chaque symbole en garde une sans accord. Le neutre est un genre connu : « iel », « secoué·e », « heureux·se ».
- **Le vérificateur** refuse un mot absent du lexique, un nom que le symbole ne reçoit pas, et une préposition devant une case qui a déjà la sienne.
- **Dans la partie** : dix tournures accordées pour l'arrivée dans un lieu, un départ, une venue ; les phrases du journal perdent leurs « de le mal », « de Aube » et leurs masculins d'office (« Aube est ébranlée », ou « ébranlé·e » quand la fiche ne dit rien).
- **Une seule règle d'élision** : trois copies de « de » et « à » devant un nom (ordres de combat, cercles de téléportation, captivité) passent par ici. Celles de la génération du monde restent à part : elles nomment des lieux déjà écrits dans des parties.
- **Le lexique** (`src/i18n/plume/lexiqueFr.ts`) : moins de cent mots, très loin des cinq cents où il faudrait demander un outil. Un test tient ce plafond.

**Ce que cela ne fait pas encore.** Les fiches allégées des PNJ ne portent pas de genre, et la scène n'en lit pas : dans son texte, seuls s'accordent les noms qui le portent (« la femme au manteau gris ») et le personnage. Les espaces insécables se posent au rendu du texte (V4-306).
