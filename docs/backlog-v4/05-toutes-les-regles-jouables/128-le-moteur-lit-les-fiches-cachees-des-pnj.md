# ☑ V4-128 — Le moteur lit les fiches cachées des PNJ quand une joueuse agit · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Limite laissée par V4-109 : quand une joueuse lance un sort à la table, le serveur agit avec ses droits et ne voit pas le bloc de stats d'un PNJ du wiki caché aux joueuses. Une PNJ qui connaît Contresort n'est donc pas repérée, et le sort part sans offre au MJ. Une fois le ticket fait, le moteur lit ces fiches par une demande signée (ADR 0041), comme il lit déjà les lignes du combat, sans jamais les envoyer à la joueuse.

**À faire.**
- Une fonction de base signée qui rend les blocs de stats des participants d'un combat, pour le moteur seul (migration ; son SQL complet montré à l'auteur).
- `contreursPossibles` (`contresortPnj.ts`) l'emploie quand l'appelant est une joueuse.

**Critères d'acceptation**
- [x] Un PNJ du wiki au bloc caché qui a Contresort reçoit l'offre quand une joueuse lance un sort.
- [x] Rien du bloc caché n'atteint le client de la joueuse.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-109.

**Ce qui a été fait.**
- Migration `20261210090000_lecture_signee_des_fiches_du_combat` : `engine_read_combat_statblocks`, demande signée, rend les seuls blocs `statblock` des entités participantes du combat.
- `readCombatStatblocksForEngine` (`engineSigning.ts`) ; `contreursPossibles` l'emploie quand l'appelant est une joueuse (`lectureSignee`).
- La phrase rendue à la joueuse ne nomme plus le monstre qui peut contrer ; le MJ voit l'offre sous sa ligne.
- Test `contresortPnj.test.ts` : la PNJ au bloc caché est repérée par la lecture signée, pas sans.
