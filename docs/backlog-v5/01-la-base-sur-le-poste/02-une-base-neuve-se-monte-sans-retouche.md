# ☑ V5-2 — Une base neuve se monte sans retouche : deux migrations portent le même numéro · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-247, puis V4-10

**Objectif.** L'essai du 7 décembre (V4-8) a buté dès le départ : `supabase db reset` échoue sur une base neuve, parce que `20261108120000_combat_positions.sql` et `20261108120000_player_save_requests.sql` portent le même numéro. L'essai a été fait sur une copie temporaire où la seconde passait en `…120001`. Une fois le ticket fait, une base locale neuve se monte d'une seule commande.

**À faire.**
- **Arrête-toi et demande avant de toucher aux fichiers** : la règle 14 interdit de modifier une migration appliquée. Renommer un fichier sans changer son contenu ne change pas ce qui a été appliqué en ligne (l'auteur applique les migrations à la main), mais c'est à lui de le dire. Présente les deux issues : renommer la seconde en `20261108120001_…` ; ou laisser les fichiers et faire porter le contournement par le lanceur (V5-4).
- Vérifier qu'aucune autre paire ne partage un numéro (un test dans `lib/` ou `scripts/` qui échoue si deux fichiers de `supabase/migrations/` ont le même préfixe).

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [x] Sur une base locale vide, `supabase db reset` applique toutes les migrations sans intervention.
- [x] Un test échoue si deux migrations partagent un numéro.
- [x] La base en ligne n'est pas touchée.

**Dépend de.** Rien.

**Ce qui a été fait.** Déjà réglé par V3.2-265 : la seconde migration s'appelle `20261108120001_player_save_requests.sql`, et `src/server/testUtils/migrationsNumerotees.test.ts` échoue si deux fichiers partagent un numéro. Vérifié le 31 décembre 2026 avec V5-1 : les 211 migrations passent d'une traite sur une base vide, sous Linux et sous Windows avec `psql`, et par `supabase db reset` sur une base locale neuve. La base en ligne n'a pas été touchée.
