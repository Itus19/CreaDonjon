# ☐ V4-126 — Le moteur lit les fiches cachées des PNJ quand une joueuse agit · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Limite laissée par V4-109 : quand une joueuse lance un sort à la table, le serveur agit avec ses droits et ne voit pas le bloc de stats d'un PNJ du wiki caché aux joueuses. Une PNJ qui connaît Contresort n'est donc pas repérée, et le sort part sans offre au MJ. Une fois le ticket fait, le moteur lit ces fiches par une demande signée (ADR 0041), comme il lit déjà les lignes du combat, sans jamais les envoyer à la joueuse.

**À faire.**
- Une fonction de base signée qui rend les blocs de stats des participants d'un combat, pour le moteur seul (migration ; son SQL complet montré à l'auteur).
- `contreursPossibles` (`contresortPnj.ts`) l'emploie quand l'appelant est une joueuse.

**Critères d'acceptation**
- [ ] Un PNJ du wiki au bloc caché qui a Contresort reçoit l'offre quand une joueuse lance un sort.
- [ ] Rien du bloc caché n'atteint le client de la joueuse.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-109.

**Ce qui a été fait** (à remplir à la clôture).
