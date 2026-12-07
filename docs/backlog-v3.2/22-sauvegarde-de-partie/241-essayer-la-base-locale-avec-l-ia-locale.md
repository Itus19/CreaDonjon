# ☐ V3.2-241 — Essayer la base locale avec l'IA locale allumée · `S` · **avec modèle IA** · Modèle conseillé : Sonnet (essai, sans code)

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Jouer avec la base sur la machine suppose un Supabase local, donc Docker Desktop, qui partage la mémoire avec LM Studio. Avant d'écrire la suite (V3.2-242), il faut savoir si la machine de l'auteur tient les deux.

**À faire.**
- Sur la machine de l'auteur, avec son accord à chaque installation : Docker Desktop, `supabase start`, `supabase db reset`, puis l'app lancée contre cette base, LM Studio allumé avec le modèle habituel et un contexte de 32768.
- Jouer dix tours d'une partie de test. Relever : mémoire utilisée, temps d'ouverture du solo, temps d'un tour, et les mêmes chiffres contre la base en ligne.
- Aucun code. Si l'essai demande un changement du dépôt, le noter pour V3.2-242 au lieu de le faire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un tableau des mesures, base locale et base en ligne, écrit dans ce ticket.
- [ ] Une conclusion en une phrase : la machine tient les deux, ou non, et ce qui a cédé.

**Dépend de.** Rien. Peut se faire avant V3.2-237.

**Ce qui a été fait** (à remplir à la clôture).
