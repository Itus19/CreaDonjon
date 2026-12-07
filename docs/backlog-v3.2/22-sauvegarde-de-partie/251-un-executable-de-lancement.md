# ☐ V3.2-251 — Un exécutable avec son icône, qui démarre et arrête tout proprement · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le script de V3.2-250 suffit pour jouer. Un exécutable apporte une icône, un écran de démarrage qui dit où on en est, et un arrêt propre de l'app et de la base quand on ferme la fenêtre. À faire en dernier, quand le lancement et l'échange des sauvegardes (V3.2-242) sont stables.

**À faire.**
- **Arrête-toi et demande avant d'ajouter la dépendance** (`docs/SECURITE.md` §6), avec un ADR. Recommandation de l'étude : Tauri (licences MIT et Apache 2.0, exécutable d'une dizaine de Mo, moteur d'affichage d'Edge déjà présent dans Windows, mais du Rust dans le dépôt) plutôt qu'Electron (MIT, JavaScript, 150 à 200 Mo, son propre navigateur, plus de mémoire).
- L'exécutable est un lanceur : il démarre les mêmes pièces que V3.2-250 et affiche l'app. Il n'embarque ni la base ni un second moteur de jeu (ADR 0140, point 1). Docker reste nécessaire.
- Mises à jour : le lanceur s'appuie sur le dépôt de la machine (`git pull`), il n'est pas refabriqué à chaque changement de l'app.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] L'ADR de dépendance est accepté par l'auteur avant tout code.
- [ ] Ouvrir l'exécutable mène au jeu ; le fermer arrête l'app et la base locale.
- [ ] La fenêtre de jeu ne prend pas plus de mémoire que la fenêtre Edge de V3.2-250 (mesure).

**Dépend de.** V3.2-250, V3.2-242.

**Ce qui a été fait** (à remplir à la clôture).
