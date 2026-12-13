# ADR 0173 — L'Influence classée par le moteur, et l'ordre des effets simultanés

**Statut** : proposée · **Date** : 13 décembre 2026 · **Ticket** : V4-90

## Contexte

La règle 2024 d'Influencer demande de savoir si la créature *veut bien*, *s'y refuse* ou *hésite* avant tout test. En solo, aucun modèle ne doit en décider (règle 8, ADR 0148). La règle des effets simultanés laisse le choix de l'ordre à la personne dont c'est le tour.

## Options

A. Une liste fermée de demandes (renseigner, laisser passer, rendre service, donner, cesser, fuir, se rendre, trahir) croisée avec l'attitude (amitié ressentie, camp) et, en combat, le but et l'état de la créature (ADR des esprits de combat). B. Ne classer que les demandes de combat, laisser le reste au test.

## Décision

A, choix de l'auteur (13 décembre 2026). `src/core/rules/influence.ts` : la trahison est toujours refusée ; une créature en fuite ou rendue accède à « cesse, fuis, rends-toi » ; une créature qui veut vaincre s'y refuse ; hors combat, l'amie accède aux petites demandes, l'hostile refuse de donner ou servir ; sinon elle hésite (DD 15 ou son Intelligence, avantage amicale, désavantage hostile). Une phrase hors lexique reste un test ordinaire. À la table, l'attitude vient du camp et le MJ peut accorder ou refuser sans test.

Effets simultanés : chaque personnage pose d'avance une préférence (soins d'abord, dégâts d'abord, ordre d'arrivée), choix A de l'auteur (V4-183) : lue sans arrêter le combat, gardée dans `entity_runtime_state.ordre_des_effets`. Sans préférence, et pour un monstre : soins d'abord, puis l'ordre d'arrivée.

## Conséquences

Une demande nouvelle s'ajoute au lexique (`DEMANDES_FR`) et à sa classe, pas au prompt. Tromper ou persuader demande d'être compris (ligne « Langues ») ; un échec fait attendre 24 heures la même demande de la même manière (`scene.influencesRatees`, solo).
