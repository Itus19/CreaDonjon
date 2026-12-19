# ADR 0180 — Infliger des dégâts et imposer une sauvegarde sont des événements

**Statut :** proposée (19 décembre 2026, V4-197).

**Contexte.** Le Voile psychique (Âme acérée, Manuel du joueur 2024) rend Invisible « jusqu'à ce que vous infligiez des dégâts à une créature ou lui imposiez un jet de sauvegarde ». Le vocabulaire fermé (`TRIGGER_EVENTS`) avait `damage_dealt` sans producteur, et rien pour la sauvegarde imposée : la fiche approchait la règle par « attaque qui touche » et « sort lancé », qui oublie une Frappe malicieuse et fait tomber le voile sur un sort sans cible.

**Options.**
1. Garder l'approximation (`attack_hit`, `spell_cast`) : fausse dans les deux sens.
2. Un champ propre à l'effet : contraire au vocabulaire commun (`specs/editeur-de-fiche.md` §2.4).
3. **Produire `damage_dealt` et ajouter `forced_save`**, émis là où les effets s'appliquent.

**Décision.** Option 3. `applyResolvedEffects` (solo et table) émet `damage_dealt` pour l'auteur de chaque coup porté à une autre créature, et `forced_save` pour celui qui agit quand la liste appliquée porte une sauvegarde d'une autre créature (`evenementsDesAuteurs`, noyau). Un sort à sauvegarde émet aussi `forced_save` au geste du lanceur, avec `spell_cast` ; à la table, une sauvegarde demandée à une personne (sort sur un PJ, coup qui impose une sauvegarde) l'émet dès la demande.

**Conséquences.** Le vocabulaire passe à 24 événements. Une application d'effets qui ne blessait personne mais impose une sauvegarde lit les effets du combat une fois de plus.
