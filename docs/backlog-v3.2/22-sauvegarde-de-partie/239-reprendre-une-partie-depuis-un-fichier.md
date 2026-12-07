# ☐ V3.2-239 — Reprendre une partie depuis un fichier · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Exporter puis importer dans une base vide, puis exporter de nouveau, donne deux fichiers identiques hors date (test d'intégration).
- [ ] Importer un fichier plus ancien que la partie en base ne change rien.
- [ ] Un fichier invalide au milieu ne laisse aucune ligne (test).
- [ ] Après l'import, le tour suivant se joue normalement (vérification à la main, `docs/TESTS.md`).

**Dépend de.** V3.2-237, V3.2-238.

**Ce qui a été fait** (à remplir à la clôture).
