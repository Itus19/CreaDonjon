# ☐ V4-190 — La Sensibilité au soleil sur tous les tests d'une créature · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** « En plein soleil, désavantage aux tests de caractéristique et aux jets d'attaque » (Sensibilité au soleil, 5 monstres du SRD). Les attaques le lisent (V4-106, V4-146, V4-149) ; les tests, seulement deux en combat solo (se dégager, se cacher, V4-149).

**À faire.**
- Lire la situation `in_sunlight` sur les tests de créature qui restent : les jets de PNJ hors combat (`npcChecks.ts` : `jouerJetDePnj`, `ddOpposeDuPnj`, d'après la météo et l'heure, comme `enPleinSoleil` du tour des PNJ), la recherche du personnage caché (`chercherLeCache`), les tests opposés de lutte et de bousculade en solo, les tests d'un monstre à la table (dégagement, libération de zone), avec la pastille « Plein soleil » du combat et l'aura du Nimbe sacré (`enPleinSoleilParUneZone`).
- Une seule fonction pour « ce PNJ est-il en plein soleil ? », partagée par ces chemins.

**Critères d'acceptation**
- [x] Un kobold en plein jour dehors rate plus souvent sa Perception hors combat (désavantage lu et journalisé).
- [x] À la table sous la pastille « Plein soleil », le test de dégagement d'un kobold a le désavantage.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-149.

## Ce qui a été fait (14 décembre, dans la PR 388 du Nimbe sacré, choix de l'auteur « Compléter d'abord »)

- **Une seule lecture du noyau** (`situation.ts`) : `litLeSoleil(règles, cibles)` dit si une règle lit le soleil sur ce jet (le serveur ne cherche le soleil qu'alors) ; `testAuSoleil(règles, auSoleil)` rend l'avantage et sa raison. L'attaque de monstre à la table (`targetedRoll.ts`) lit la même fonction.
- **D'où vient le soleil** (`pleinSoleil.ts`) : en solo, `sceneEnPleinSoleil` (dehors, en plein jour, d'après la météo ; sorti du tour des PNJ, qui l'appelle aussi) ; à la table, `ligneEnPleinSoleil` (la pastille « Plein soleil », sinon le Nimbe sacré, sur le plan ou dit à la main).
- **Solo hors combat** (`npcChecks.ts`) : le jet du PNJ (`jouerJetDePnj`) et son jet opposé (`ddOpposeDuPnj`) au désavantage ; le fait du journal le dit (« en plein soleil, avec désavantage »), sans dé ni total.
- **Solo en combat** : chercher le personnage caché (`chercherLeCache`) : −5 à la Perception passive, pire dé à l'action Chercher ; se dégager et se cacher l'avaient déjà (V4-149).
- **Table** : le test de dégagement d'une empoignade (`degagementALaTable.ts`) et la libération d'une zone (`liberationDeZone.ts`) d'un monstre ; la phrase du journal le dit.
- **L'initiative** (un test de Dextérité, ajoutée le 15 décembre sur « Compléter d'abord ») : `initiativeForParticipant` lit les traits du monstre (fiche allégée ou bestiaire) et, s'il y est sensible, demande le soleil à l'appelant : en solo la météo (ouverture du combat, embuscade), à la table la pastille « Plein soleil » du combat (« Lancer toutes les initiatives », relancer une ligne), lue une fois.
- **Lutte et bousculade** : en 2024, la cible fait une sauvegarde, pas un test ; la Sensibilité au soleil n'y pèse pas. Rien à lire.
- **Tests** : `soleilSurLesTests.test.ts` (noyau, 3), `npcChecks.test.ts` (+3), `degagementALaTable.test.ts` (+2), `soloNpcTurnsCache.test.ts` (+1), `combatsInitiativeSoleil.test.ts` (4).

## Limites

- À la table, l'initiative ne lit que la pastille « Plein soleil », pas le Nimbe sacré : le combat ne fait que commencer, l'aura n'est en général pas encore allumée.
