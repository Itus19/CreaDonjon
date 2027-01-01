# ☑ V5-28 — Les âges de la vie et le jet de vieillesse · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le temps a un prix (§4). Une fois le ticket fait, le corps s'use avec l'âge, d'après la longévité réglée de l'espèce.

**À faire.**
- Les tranches d'âge en parts de la longévité ; le jet de vieillesse et la perte d'heures dans une compétence du corps ; la mort au grand âge.
- L'espèce sans âge : aucun jet. Les PNJ vieillissent par la même règle, au rattrapage du monde.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une humaine de 60 ans fait un jet par an, un elfe de 60 ans aucun (test).
- [x] Un échec ne touche jamais un savoir ni la Volonté (test).
- [x] La vieillesse coupée, aucun jet, aucune perte, aucune mort de l'âge ; rallumée, elle ne rattrape rien (test).
- [x] Une espèce sans âge ne fait aucun jet sur mille ans (test).

**Dépend de.** V5-20, V4-419.

**Ce qui a été fait** (31 décembre 2026)
- `src/core/rules/vieillir.ts` : les âges en parts de la longévité, le jet, la perte d'un niveau du corps, la mort au grand âge, à graine fixe. `src/server/services/vieillir.ts` le branche au tour solo (au changement de jour) ; le récit dit ce que l'année a pris.
- L'enfance et la vieillesse changent la vitesse d'apprentissage du corps.
- Trois dons de la liste de l'auteur jouent désormais : Belle vieillesse, Vieillesse précoce, Mémoire courte.
- À la table, le MJ fait passer des années par la route des heures accordées. Aucune migration : `practice.aged` vit dans l'état de jeu.

**Suite : la vieillesse se coupe** (1er janvier 2027, demande de l'auteur)
- Un réglage de table, `aging`, allumé par défaut : dans « Nouvelle partie », dans le volet « Réglages » du solo et dans « Règles actives » à la table. Il ne se montre qu'avec des règles sans classes.
- Coupée : l'âge se compte, mais aucun jet, aucune perte, aucune mort de vieillesse, pour le personnage comme pour les PNJ ; aucune migration.

**Limites**
- Le bouton du MJ attend l'écran de la fiche (V5-27) ; les langues de l'enfance, V5-48.
- Les PNJ ont leurs heures depuis V5-47 ; ceux qui n'ont pas de fiche gardent le risque d'avant.
