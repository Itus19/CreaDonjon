# ADR 0158 — Le modificateur porte sa situation

**Statut :** proposée (10 décembre 2026, V4-106).

**Contexte.** Un modificateur donnait un avantage ou un bonus toujours, jamais « contre les sorts », « contre l'état Empoisonné », « quand un allié est au contact de la cible » ni « en plein soleil ». Environ 160 règles du SRD attendaient ces deux briques (E6, E7 du catalogue) : Résistance à la magie, Tactique de meute, Sensibilité au soleil, Résistance naine, Ascendance féerique, Brave.

**Options.**
1. Une cible de modificateur par situation (`save.vs_spell`, `attack.pack`) : la liste des cibles explose, et deux situations ne se combinent pas.
2. Un champ propre à chaque fiche (un drapeau « tactique de meute » sur la créature) : contraire au vocabulaire commun (`specs/editeur-de-fiche.md` §2.4).
3. **Une condition sur le modificateur** (`if`), prise dans le vocabulaire fermé de `zCondition`.

**Décision.** Option 3. `zModifier.if` est un sous-ensemble de `zCondition` (`and`, `or`, `not`, `has_condition` sur `self` ou `target`), étendu de `situation` (liste fermée `SITUATIONS`) et `save_vs_condition` ; `zCondition` connaît aussi ces deux opérateurs, lus dans les étiquettes de l'événement. La condition n'est permise que sur un jet. `characterSheet()` met ces modificateurs de côté (`situationalModifiers`) et ne les applique jamais d'office ; le jet les lit avec les faits que le serveur établit (`situation.ts`). **Un fait inconnu est faux** : on ne donne pas un avantage qu'on ne sait pas justifier. Les traits de créature, encore en texte, sont lus par leur nom (Résistance à la magie, Tactique de meute, Sensibilité au soleil) jusqu'à V4-60.

**Conséquences.** Une règle maison peut dire « avantage contre les sorts quand je suis À terre » sans code. Chaque appelant qui lance un jet doit fournir ses faits : la sauvegarde porte sa source (le sort, les états qu'elle évite), figée dans la demande à la table. L'avantage d'un état déjà annulé par un désavantage puis combiné à une situation peut revenir (`issueAvecSituation` combine des résultats, pas toutes les sources) : écart toléré, aucun cas du SRD ne le touche. L'immunité à un état (Aura de dévotion) et le plein soleil à la table restent à V4-131.
