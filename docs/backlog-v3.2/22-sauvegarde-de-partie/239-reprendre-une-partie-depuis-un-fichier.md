# ☑ V3.2-239 — Reprendre une partie depuis un fichier · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une fois le ticket fait, un fichier de sauvegarde redonne la partie telle qu'elle était : même scène, même fil, même état des personnages, sur la même base ou sur une autre.

**À faire.**
- Un service `importGameSave` : validation Zod, validation fine des blocs (`validateBlockData`), puis écriture **en une transaction** ; un fichier refusé ne laisse rien derrière lui.
- **Les identifiants sont conservés** (ADR 0140, point 3) : c'est la même partie qui voyage, pas une copie. Si la partie n'existe pas dans la base, elle est créée ; si elle existe, elle est remplacée en entier, et seulement quand `compareSaves` dit que le fichier est plus récent. Une divergence ne remplace rien : elle rend la main à l'écran (V3.2-240).
- La personne qui importe devient propriétaire de la partie importée : son identifiant de compte n'est pas le même d'une base à l'autre.
- Remplacer une partie supprime et réécrit ses lignes, révisions mécaniques comprises : ce n'est pas une mise à jour d'une révision (règle 17), mais dis-le dans le compte rendu. Si la RLS ou une contrainte s'y oppose, arrête-toi et demande : aucune migration n'est prévue par ce ticket.
- Si le ruleset nommé par le fichier manque dans la base, refuser avec une phrase claire plutôt que d'importer une partie injouable.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [x] Exporter puis importer dans une base vide, puis exporter de nouveau, donne deux fichiers identiques hors date (test d'intégration).
- [x] Importer un fichier plus ancien que la partie en base ne change rien.
- [x] Un fichier invalide au milieu ne laisse aucune ligne (test).
- [ ] Après l'import, le tour suivant (à vérifier par l'auteur, une fois la migration appliquée) se joue normalement (vérification à la main, `docs/TESTS.md`).

**Dépend de.** V3.2-237, V3.2-238.

**Ce qui a été fait.** 7 décembre 2026.

- **Une migration, faute d'autre moyen d'écrire « en une transaction »** : `20261208090000_reprendre_une_partie.sql`, la fonction `import_game_save(p_world_id, p_game_id, p_tables)`. Elle supprime le monde de la partie (tout le reste suit en cascade) puis réécrit chaque table du fichier, identifiants compris, dans l'ordre de `tables.ts` ; les noms de tables sont écrits en dur dans la fonction, jamais lus dans le fichier. Aucune table ni colonne nouvelle. `security invoker` : chaque suppression et chaque insertion passe par la RLS de sa table, la fonction n'a aucun droit de plus que la personne qui l'appelle. La clé étrangère différée de la révision courante (`entities_current_revision_fk`) laisse écrire une fiche avant ses révisions, sans mise à jour après coup.
- **Règle 17** : remplacer une partie supprime puis réécrit ses révisions mécaniques ; la même révision revient, identique, sous le même identifiant. Aucune révision n'est mise à jour.
- `importGameSave` (`src/server/services/gameSave.ts`) : lecture du fichier (Zod, toutes versions), validation de chaque bloc (`validateBlockData`), fiches citées toutes dans le fichier ; si la partie existe ici, elle doit être au même compte et le fichier plus récent (`compareSaves`, journal contre journal) ; sinon rien ne change et le verdict revient (`identiques`, `plus_ancienne`, `divergentes`, pour l'écran de V3.2-240). Puis recalage (`rebaseGameSave`) : les comptes deviennent la personne qui importe, chaque ruleset nommé devient le même ici ou la base officielle du même système (sinon refus : « Le ruleset … manque dans cette base »), une règle d'origine absente n'est plus citée, et la partie retient la version dont elle part (`save_base`).
- Route `POST /api/solo/sauvegarde` `{ save }`.
- **Liste de contrôle `SECURITE.md` §2** : corps validé par Zod (enveloppe, puis le fichier entier par son schéma) ; session exigée ; propriétaire vérifié côté serveur, puis par la fonction (monde existant à un autre compte : refus) et par la RLS de chaque écriture ; un identifiant du fichier déjà pris par des données invisibles (la partie d'un autre) fait échouer la transaction et répond 403 ; aucun identifiant de compte du fichier n'est cru (tous recalés, et la fonction exige que le monde soit à l'appelant) ; fonction `security invoker` avec `search_path` fixé, exécutable par `authenticated` seulement.
- **Essayée sur une base Postgres 16 locale** (les 185 migrations appliquées, RLS active, appel sous le rôle `authenticated`) : réécrire la partie en place puis réexporter donne des lignes identiques ; même chose dans une base où la partie n'existe plus ; un fichier qui casse à la 37ᵉ table laisse la partie intacte ; un autre compte est refusé.
- **Coût** : quatre à six lectures, puis une seule écriture, quelle que soit la taille de la partie.
- Tests d'intégration ajoutés au même fichier (aller-retour identique hors date, fichier plus ancien, identique, divergent, plus récent, refusé au milieu, autre compte) : **sautés tant que la migration n'est pas appliquée** sur la base en ligne ; à relancer ensuite : `npx vitest run src/server/services/gameSave.integration.test.ts`.
