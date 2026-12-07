# ☑ V3.2-238 — Enregistrer une partie dans un fichier · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une fois le ticket fait, la personne qui possède une partie solo obtient un fichier qui la contient toute, à tout moment, sans arrêter la partie.

**À faire.**
- Un service `exportGameSave` à côté de `src/server/services/worldExport.ts`, qui réutilise `lireMonde` pour le monde et lit l'état de la partie par de nouvelles fonctions de `src/server/repos/` (règle 20).
- Une route validée par Zod (règle 4), ouverte à la seule personne qui possède la partie : le fichier contient ce que seul le MJ sait. Liste de contrôle de `docs/SECURITE.md` §2.
- Le numéro du dernier tour vient du journal (`session_events`), jamais d'un compteur stocké à part.
- Dire dans le compte rendu ce qu'un export consomme en lectures (`docs/QUOTAS.md`) : il se lance à la demande, jamais en boucle.

**Sous-tâches Haiku** : lancer les vérifications et résumer.

**Critères d'acceptation**
- [x] Le fichier d'une partie de test passe le schéma de V3.2-237.
- [x] Un compte qui ne possède pas la partie reçoit un refus (test d'intégration, comptes de test existants).
- [x] Le fichier ne contient ni clé, ni jeton, ni valeur dérivée (test).

**Dépend de.** V3.2-237.

**Ce qui a été fait.** 7 décembre 2026.

- `src/server/repos/gameSave.ts` : une lecture par table, filtrée par le monde ou la partie à travers une jointure (jamais une liste d'identifiants dans l'adresse), par pages de 1 000 lignes, triée par clé : deux exports du même état donnent les mêmes lignes.
- `src/server/services/gameSave.ts#exportGameSave` : réservé au propriétaire du monde de la partie, partie solo seulement ; le numéro du dernier tour et le dernier événement viennent du journal ; la version dont la partie part (`table_settings.save_base`, écrite par la reprise) passe dans l'en-tête et sort des lignes ; le fichier passe son propre schéma avant de sortir. Avertissements : un jet en attente (non sauvegardé), les images citées sans être contenues.
- Route `GET /api/solo/sauvegarde?campaignId=…` : rend `{ save, warnings, suggestedFilename }`, comme l'export de monde.
- **Liste de contrôle `SECURITE.md` §2** : paramètre validé par Zod ; session exigée ; droit vérifié côté serveur avant toute lecture, sur l'objet visé (propriétaire du monde de cette partie) ; « refusé » répondu avant « introuvable » (une partie invisible est refusée pareil) ; aucune valeur venue du client crue ; la RLS de chaque table s'applique en plus ; aucune variable nouvelle. Pas de `security definer`.
- **Coût** (`QUOTAS.md`) : 43 lectures, une de plus par tranche de 1 000 lignes d'une table au-delà de la première, plus trois (droit, rulesets, fenêtres de jet). À la demande seulement.
- `src/server/services/gameSave.integration.test.ts` sur la vraie base (comptes du groupe fixe) : le fichier passe le schéma et porte journal et état de jeu ; deux exports identiques ; un autre compte refusé (403) ; ni clé, ni jeton, ni table dérivée. 4 tests passés.
- **Limite connue** : l'app hébergée refuse un corps de requête au-delà de 4,5 Mo, et une réponse aussi lourde est lente ; une grosse partie (monde généré de milliers de fiches) passera par le stockage avec V3.2-242.
