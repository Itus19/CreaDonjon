# ☐ V4-190 — La Sensibilité au soleil sur tous les tests d'une créature · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** « En plein soleil, désavantage aux tests de caractéristique et aux jets d'attaque » (Sensibilité au soleil, 5 monstres du SRD). Les attaques le lisent (V4-106, V4-146, V4-149) ; les tests, seulement deux en combat solo (se dégager, se cacher, V4-149).

**À faire.**
- Lire la situation `in_sunlight` sur les tests de créature qui restent : les jets de PNJ hors combat (`npcChecks.ts` : `jouerJetDePnj`, `ddOpposeDuPnj`, d'après la météo et l'heure, comme `enPleinSoleil` du tour des PNJ), la recherche du personnage caché (`chercherLeCache`), les tests opposés de lutte et de bousculade en solo, les tests d'un monstre à la table (dégagement, libération de zone), avec la pastille « Plein soleil » du combat et l'aura du Nimbe sacré (`enPleinSoleilParUneZone`).
- Une seule fonction pour « ce PNJ est-il en plein soleil ? », partagée par ces chemins.

**Critères d'acceptation**
- [ ] Un kobold en plein jour dehors rate plus souvent sa Perception hors combat (désavantage lu et journalisé).
- [ ] À la table sous la pastille « Plein soleil », le test de dégagement d'un kobold a le désavantage.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-149.
