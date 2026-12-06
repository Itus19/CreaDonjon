# ☑ V3.2-71 — L'outil de dés ne s'ouvre plus après le résultat · `S` · sans modèle IA · Modèle conseillé : Sonnet — **corrigé le 27 novembre**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le panneau de dés s'ouvrait après l'affichage du résultat.

**Cause.** `DiceRollProvider` ouvre l'outil à chaque jet reçu en direct (Realtime), pour qu'à une table on voie le jet des autres. En solo, le jet reçu est celui qu'on vient de lancer depuis la pastille du fil : l'outil s'ouvrait donc par-dessus, une seconde après.

**Fait.** Sur `/joueur/solo`, un jet en direct n'ouvre plus l'outil (la pastille et la carte du fil le montrent déjà). Le bouton dé de la barre l'ouvre toujours. Les jets restent tirés par le serveur avec `crypto.randomInt` (`src/server/services/rng.ts`) : rien n'est rejoué d'une partie à l'autre.
