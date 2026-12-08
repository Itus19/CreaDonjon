# ☑ V4-8 — Essayer la base locale avec l'IA locale allumée · `S` · **avec modèle IA** · Modèle conseillé : Sonnet (essai, sans code)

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

**Ce qui a été fait.** 7 décembre 2026, essai terminé.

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
| Mémoire libre, tout allumé, au repos | environ 1 Go |

**Les dix tours** (7 décembre au soir, joués par Claude sur la Surface, app en mode développement, base locale, partie vierge, guerrier tiré au sort). Le moteur a tout arbitré : jets d'Investigation et d'Athlétisme demandés et lancés par le serveur, attaque, repos long. **L'IA n'a jamais narré** : chaque appel a dépassé son délai de 45 s et le repli sans IA a pris le relais, sans plantage.

| Tour | Durée côté serveur |
|---|---|
| Regarder autour | 106 s |
| Parler à l'aubergiste | 97 s |
| Fouiller la chambre | 48 s, puis jet (3 s) |
| Aller au marché | 101 s |
| Escalader | 49 s, puis jet (3 s) |
| Attaquer | 1,8 s, puis jet (1 s) ; aucun combat ne s'ouvre, le monde vierge n'a pas d'adversaire |
| Dormir | 102 s |
| Trois tours rejoués | 94 s, 100 s, 49 s |

Un tour d'environ 100 s est fait de deux délais de 45 s (le classement de l'action, puis la narration) ; environ 49 s, d'un seul. La compilation des pages ne compte pour rien : tout le temps passe à attendre l'IA.

**La cause : la mémoire.** Pendant le jeu il restait 533 Mo libres en moyenne, 45 Mo au plus bas. `llama-server` ne gardait en mémoire que 3,1 Go des 6,3 Go du modèle ; le reste se lisait sur le disque à chaque jeton. Appel direct à LM Studio pour 40 jetons : 47 s avec un contexte de 32768, 12 à 19 s avec 8192. Ce modèle « réfléchit » avant de répondre (37 jetons sur 40 partis en réflexion), ce qui allonge encore. À côté : Docker environ 1,9 Go, Node en développement 0,4 Go en moyenne et 1,2 Go au plus, l'app Claude 1,3 Go, le navigateur.

**Conclusion.** La base locale par Docker se monte et marche, mais **sur cette machine de 16 Go elle ne laisse pas assez de mémoire à l'IA locale pour jouer** dans les conditions de l'essai : l'IA se tait à chaque tour. Ce qui en découle pour la V4 :
- l'ordre choisi par l'auteur est confirmé : l'installateur relié à la base en ligne d'abord (pas de Docker), le mode production (V4-3, environ 1 Go de moins que le développement) ;
- le lanceur avec Docker (V4-12) n'est pas une étape confortable sur ce poste ; la base sur le poste doit viser moins de mémoire que Docker (V4-9 le mesure) ;
- pistes à mesurer avant de conclure définitivement : fermer le navigateur et l'app Claude pendant le jeu, lancer la base locale sans ses services annexes (environ 1 Go), un modèle plus petit ou sans réflexion, un contexte de 8192.

**Écarts.** Les mêmes mesures contre la base en ligne n'ont pas été faites ce soir : elles relèvent de V3.2-246. Le contexte de 32768 n'a pas tenu, l'essai s'est joué à 8192.

**Défauts vus en passant**, à vérifier hors de cet essai (mode développement, base neuve) et à mettre en tickets V3.2 s'ils se confirment : après un jet, `POST /api/solo/tour/<id>/raconter` répond 404 (trois fois sur trois) ; erreur d'hydratation, un `<div>` dans un `<p>` dans `PastilleJet` ; « Fiche non rechargée », du HTML reçu au lieu de JSON ; avant la première action la fiche affichait 0/0 PV et aucune arme, puis 12/12 et la pique. Déjà en tickets : V4-10, V4-11, V4-3. Mis en tickets le 8 décembre : V3.2-278 à 281 (`docs/backlog-v3.2/25-defauts-de-l-essai-local/`) ; 279, 280 et 281 corrigés, 278 rendu lisible et à revérifier au prochain essai local.
