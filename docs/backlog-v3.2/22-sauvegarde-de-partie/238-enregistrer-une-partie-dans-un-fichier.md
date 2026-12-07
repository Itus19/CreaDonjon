# ☐ V3.2-238 — Enregistrer une partie dans un fichier · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une fois le ticket fait, la personne qui possède une partie solo obtient un fichier qui la contient toute, à tout moment, sans arrêter la partie.

**À faire.**
- Un service `exportGameSave` à côté de `src/server/services/worldExport.ts`, qui réutilise `lireMonde` pour le monde et lit l'état de la partie par de nouvelles fonctions de `src/server/repos/` (règle 20).
- Une route validée par Zod (règle 4), ouverte à la seule personne qui possède la partie : le fichier contient ce que seul le MJ sait. Liste de contrôle de `docs/SECURITE.md` §2.
- Le numéro du dernier tour vient du journal (`session_events`), jamais d'un compteur stocké à part.
- Dire dans le compte rendu ce qu'un export consomme en lectures (`docs/QUOTAS.md`) : il se lance à la demande, jamais en boucle.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [ ] Le fichier d'une partie de test passe le schéma de V3.2-237.
- [ ] Un compte qui ne possède pas la partie reçoit un refus (test d'intégration, comptes de test existants).
- [ ] Le fichier ne contient ni clé, ni jeton, ni valeur dérivée (test).

**Dépend de.** V3.2-237.

**Ce qui a été fait** (à remplir à la clôture).
