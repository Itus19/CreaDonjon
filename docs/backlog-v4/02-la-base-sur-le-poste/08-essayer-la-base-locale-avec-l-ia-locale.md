# ☐ V4-8 — Essayer la base locale avec l'IA locale allumée · `S` · **avec modèle IA** · Modèle conseillé : Sonnet (essai, sans code)

Thème : [02-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Ancien numéro : V3.2-241

**Objectif.** Jouer avec la base sur la machine suppose un Supabase local, donc Docker Desktop, qui partage la mémoire avec LM Studio. Avant d'écrire la suite (V4-13), il faut savoir si la machine de l'auteur tient les deux.

**À faire.**
- Sur la machine de l'auteur, avec son accord à chaque installation : Docker Desktop, `supabase start`, `supabase db reset`, puis l'app lancée contre cette base, LM Studio allumé avec le modèle habituel et un contexte de 32768.
- Jouer dix tours d'une partie de test. Relever : mémoire utilisée, temps d'ouverture du solo, temps d'un tour, et les mêmes chiffres contre la base en ligne.
- Aucun code. Si l'essai demande un changement du dépôt, le noter pour V4-13 au lieu de le faire.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un tableau des mesures, base locale et base en ligne, écrit dans ce ticket.
- [ ] Une conclusion en une phrase : la machine tient les deux, ou non, et ce qui a cédé.

**Dépend de.** Rien. Peut se faire avant V3.2-237.

**Ce qui a été fait** (en cours, 7 décembre 2026 ; les dix tours restent à jouer).

Machine : Surface, 15,8 Go de mémoire, Intel i5-1145G7. Docker Desktop 29.7.2 déjà installé, rien de nouveau installé. Aucun fichier suivi modifié, `.env.local` et la base en ligne non touchés.

| Mesure | Valeur |
|---|---|
| Démarrage de la base locale (images déjà présentes) | 4 s |
| Migrations appliquées | 185, après contournement du numéro en double (V4-10) |
| SRD chargé | 1 923 fiches, 5 932 blocs, aucun échec |
| Docker et WSL | environ 1,9 Go dans les conteneurs (0,7 Go vus par Windows) |
| LM Studio (gemma-4-e4b, contexte 8192) | 3,0 Go |
| Node, mode production (`next start`) | 0,26 Go ; page en 0,3 s |
| Node, mode développement (`npm run dev`) | 1,37 Go ; première ouverture d'une page jusqu'à 53 s, puis 0,4 s |
| Mémoire libre, tout allumé | environ 1 Go |

Conclusion provisoire : la machine tient la base locale et LM Studio ensemble, à condition de fermer le navigateur habituel ; le mode production est nettement plus léger mais refuse l'IA locale (V4-3). Défauts trouvés : V4-10, 248, 249. Reste : dix tours joués par l'auteur, avec le temps d'un tour et la mémoire pendant le jeu, modèle rechargé à 32768 de contexte.
