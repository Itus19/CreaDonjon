# ☐ V4-6 — L'app installée vérifie les mises à jour et les installe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-le-poste-et-l-installateur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-255

**Objectif.** Une fois le ticket fait, publier une version suffit : chaque poste la propose au démarrage suivant et l'installe en un geste.

**À faire.**
- Une action GitHub qui, à chaque version publiée (une étiquette de version, pas chaque fusion), construit l'installateur et le dépose dans les « Releases » du dépôt public.
- Au démarrage, l'app installée demande s'il existe plus récent, le dit, télécharge et s'installe avec l'accord de la personne. Sans Internet, elle démarre quand même.
- La mise à jour est vérifiée avant d'être installée (somme de contrôle fournie par l'outil de mise à jour). L'exécutable n'est pas signé pour l'instant : l'avertissement de Windows est expliqué dans la doc.
- Dire comment on publie une version dans `docs/` (une page courte), et qui le fait.
- Si la base en ligne est plus ancienne que l'app (migration pas encore appliquée par l'auteur), l'app le dit au lieu d'échouer.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une version publiée apparaît comme mise à jour sur un poste qui a la précédente, et s'installe.
- [ ] Hors ligne, l'app démarre sans attendre.
- [ ] Aucun secret dans l'action GitHub au-delà du jeton fourni par GitHub.

**Dépend de.** V4-5.

**Ce qui a été fait** (à remplir à la clôture).
