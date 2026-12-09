# ☐ V4-115 — Créatures légendaires et régénération · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Douzième du classement de V4-54. 32 monstres du SRD ont la Résistance légendaire, et la plupart des actions légendaires ; aucune ne joue. Quelques traits (Régénération du troll ou du vampire, Robustesse de mort-vivant) dépendent du type des derniers dégâts subis, que le moteur ne garde pas. Ce ticket ne débloque presque rien seul : il vient après V4-104 (multiattaque), V4-108 (effet périodique) et V4-109 (chute à 0 PV), et finit les créatures de haut niveau.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **F3, actions et résistance légendaires** : un budget hors tour (trois actions par round, rendu au début du tour de la créature, une à la fin du tour d'une autre), payé par des activations de la créature ; la Résistance légendaire, une réaction à sa propre sauvegarde ratée qui la change en réussite, trois fois par jour (A6 de V4-104).
- **F5, l'exception sur les dégâts subis** : la créature garde les types de dégâts subis depuis son dernier tour ; une condition les lit (« sauf s'il a subi des dégâts de feu ou d'acide »). Sert la Régénération (D11 de V4-108) et la Robustesse de mort-vivant (A10 de V4-109).
- Exemples à faire passer en test : Dragon rouge adulte (résistance et actions légendaires), Liche, Troll, Vampire, Zombi.

**Sous-tâches Haiku** : lister les monstres du SRD à Résistance légendaire et à Régénération.

**Critères d'acceptation**
- [ ] Un dragon adulte joue ses actions légendaires entre les tours des autres, et change une sauvegarde ratée en réussite trois fois par jour.
- [ ] Un troll ne régénère pas au début de son tour s'il a subi des dégâts de feu ou d'acide depuis.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-104, V4-108, V4-109. Prépare V4-60 (créatures).

**Ce qui a été fait** (à remplir à la clôture).
