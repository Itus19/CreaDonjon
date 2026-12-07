# ☐ V3.2-203 — Une barre latérale propre au solo, sans Chat ni Prochaine session · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** En créant une partie solo, la barre latérale affichée hors du jeu (choix du personnage, wiki, règles, notes) est celle de la table du MJ humain : Édition, Chat, Prochaine session (retour de l'auteur, 7 décembre 2026, capture de l'écran « Choisis ton personnage »). Ces entrées n'ont pas de sens sans MJ. Une fois le ticket fait, un monde sans MJ humain a sa propre barre ; le rail de jeu (ADR 0120, V3.2-55), affiché dans la page solo, ne change pas.

**À faire.**
- Esquisses d'abord (règle de l'auteur) : https://claude.ai/artifact/APKKH8P9L3CHAR4hZbRCSd, variantes A (même rail, épuré), B (la partie en tête), C (pas de rail avant de jouer). Coder la variante choisie.
- `components/shell/PlayerShell.tsx` : quand `hasHumanGm` est faux, la liste des destinations, la barre flottante du téléphone et le bas du rail suivent la variante choisie ; plus de badge « Prochaine session » ni de Chat.
- Rien côté serveur : `hasHumanGm` est déjà lu par le layout joueur.
- Planche du catalogue de la coquille joueur.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Dans un monde sans MJ humain, la barre hors du jeu ne montre ni Chat, ni Prochaine session, ni Édition (test du composant ou de la liste pure des destinations).
- [ ] Une table avec MJ humain garde sa barre actuelle (même test).
- [ ] La barre flottante du téléphone suit la même liste.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
