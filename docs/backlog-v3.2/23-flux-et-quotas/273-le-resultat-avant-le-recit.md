# ☑ V3.2-273 — Le résultat du tour s'affiche avant le récit · `L` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 : tout le tour tient dans une seule requête HTTP ; avec un modèle local, l'écran reste figé jusqu'à 100 s, alors que le moteur a fini en quelques secondes. Une fois le ticket fait, le résultat mécanique (jet, changements, heure) s'affiche dès que le moteur a fini, et le récit arrive ensuite dans le fil.

**À faire.**
- Séparer la réponse de `POST /api/solo/tour` (et de `encaisser`) en deux temps : le tour joué tout de suite, la narration ensuite (route `raconter` existante, ou diffusion progressive). Change le contrat de la route : **ADR** (`docs/FLUX.md` §4, G6), à faire valider par l'auteur.
- Garder l'ordre de la règle 8 (le moteur décide avant que l'IA parle) et le repli sans récit (`sansNarration`).
- Déclarer `maxDuration` des routes qui appellent l'IA.

**Critères d'acceptation**
- [x] Le résultat du tour (faits, changements, heure) est rendu sans attendre la narration (test de la route).
- [x] Le récit arrive ensuite dans le fil, et un échec de narration le dit sans casser le tour (test).
- [x] `docs/FLUX.md` §4 redessiné.

**Dépend de.** Rien ; plus utile encore si V3.2-272 n'a pas suffi.

**Ce qui a été fait.** ADR 0146 : une requête, deux temps. `POST /api/solo/tour` et `.../encaisser` répondent en JSON par ligne (`application/x-ndjson`) : le tour joué en première ligne, puis le récit (ou la raison de son absence). Écriture et lecture dans `lib/solo/tourEnDeuxTemps.ts` (tests : le tour arrive avant que le récit soit prêt, échec et coupure rendent un récit manqué). Barre, pastille (« Sans jet », « Changer ») et carte de quête affichent le tour puis attendent le récit, la barre restant occupée. `maxDuration = 300` sur les routes qui attendent un modèle. Verrou de la règle 8 étendu (`turnIntent.noAi.test.ts`). Reste : la reprise après une fenêtre de réaction raconte encore en un temps ; vérification avec le modèle local au bloc de fin du backlog V4.
