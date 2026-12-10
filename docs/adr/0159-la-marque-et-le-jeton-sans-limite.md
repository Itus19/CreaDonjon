# ADR 0159 — La marque, le jeton sans limite et l'effet qui change de porteur

**Statut :** proposée (10 décembre 2026, V4-107).

**Contexte.** Trois manques voisins bloquaient environ 140 règles (briques B3, B5, D7 du catalogue) : le filtre de cible n'existait que pour les sorts et ne savait dire que le type de créature ; rien ne disait « la cible de votre Marque du chasseur » ; un effet qui dure ne pouvait pas se rejouer à chaque tour (Arme spirituelle) ni passer à une autre cible (déplacer la Marque du chasseur ou le Maléfice quand la cible tombe).

**Options.**
1. Des champs propres à chaque sort (`hunters_mark_target`, `repeat_each_turn`) : contraire à `specs/editeur-de-fiche.md` §2.4.
2. Une marque comme état (« Marqué ») : un état n'a pas de source par lanceur, deux rôdeuses se confondraient.
3. La marque est un **effet qui dure** posé sur la cible, avec sa source ; une condition le lit ; le jeton d'un effet peut être **sans limite** ; un effet `transfer_effect` déplace l'instance.

**Décision.** Option 3. B3 : `zTargetFilter` (type visé ou exclu, taille maximale, blessée, a une tête, état porté), lu par une seule fonction `filtreDeCible`, que la restriction des sorts rejoint ; un fait inconnu ne refuse jamais. B5 : `target_bears_effect` dans `ModifierCondition` (lu au jet par les marques que le serveur établit, `marquesDe`) et `bears_effect` dans `zCondition` (`TriggerActorState.marks`). D7 : `token.unlimited` (le jeton ne se décompte pas, l'effet dure son temps) et `transfer_effect` (`when_bearer: any | down`), joué par `transfererEffet` : même instance, même temps restant, nouveau porteur.

**Conséquences.** Marque du chasseur et Arme spirituelle s'écrivent en données (`data/srd/playable-2024.json`) ; le Maléfice, Image silencieuse ou Rayon de lune suivront sans code. Le serveur ne lit les effets du combat pour une marque que si une règle de l'assaillant en demande une (`lisLesMarques`). Le solo ne les jouera qu'une fois le sort passé par l'exécuteur unique (V4-120).

**Complément (10 décembre, avant fusion).** L'Arme spirituelle a son jeton sur le plan (esquisse A choisie par l'auteur, fidèle à la règle). Plutôt qu'une colonne ou une fiche de créature inventée, le sort se convoque lui-même : une ligne convoquée dont `rule_key` égale `source_rule_key` est un objet de sort (`estObjetDeSort`, `src/core/rules/targeting.ts`). Le changement signé `summon` existant suffit (PV nuls) ; seule la vue joueuse change (colonne `spell_object`, migration `20261210160000`), pour que la liste de cibles d'une joueuse ne la propose pas. Son pas se compte au tour du lanceur (pose à 18 m au tour du lancer, date gardée dans `turn_usage.once`, puis 6 m), refusé à la joueuse au-delà, signalé au MJ (qui corrige le plan). Un PNJ qui porte la Marque gagne son d6 contre sa proie par le même calcul que la fiche d'un PJ (`desEnSituationDuPorteur`). Elle n'est ni ciblable, ni dans l'ordre des tours, ni dans une zone, ni dans les attaques d'opportunité ; une portée `from: "spell_object"` se mesure depuis elle. Le dé typé : un modificateur de dégâts peut porter `damage_type` (la Marque : force), lancé à part des dés de l'attaque.
