# ☐ V4-106 — L'avantage selon la situation, la sauvegarde contre une source · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Troisième du classement de V4-54, environ 160 règles du SRD. Un modificateur sait donner l'avantage à une sauvegarde ou à une attaque, mais toujours, jamais « contre les sorts », « contre l'état Charmé », « quand un allié est au contact de la cible » ni « en plein soleil ». La Résistance à la magie (34 monstres), la Tactique de meute (16), la Sensibilité au soleil (8), Ascendance féerique, Brave et Résistance naine attendent ces deux briques. Une fois le ticket fait, un modificateur peut porter sa situation.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **E6, la sauvegarde contre une source** : un modificateur de sauvegarde (avantage, immunité, bonus) qui ne vaut que contre un état nommé, contre les sorts, contre les effets magiques, contre ce que le porteur voit. Le jet de sauvegarde porte donc sa source (le sort, l'état qu'il risque, la créature) jusqu'à `rollBonus()`. `modifiers-2024.json` attend cette brique pour Résistance naine.
- **E7, l'avantage selon la situation** : un modificateur conditionné par l'état du combat : allié au contact de la cible, cible marquée par le porteur (B5, V4-107), porteur caché ou cible qui ne le voit pas, lumière vive du soleil, cible À terre. La condition se lit avec le vocabulaire fermé de `zCondition`, étendu de ce qu'il faut (positions sur le plan, zones sans plan, lumière de la scène).
- Exemples à faire passer en test : Résistance à la magie, Tactique de meute, Sensibilité au soleil, Ascendance féerique, Brave, Attaque sournoise (allié au contact).

**Sous-tâches Haiku** : compter dans `data/srd/srd-2024.json` les monstres à Résistance à la magie, Tactique de meute, Sensibilité au soleil.

**Critères d'acceptation**
- [ ] Une créature à Résistance à la magie a l'avantage à une sauvegarde contre un sort, et pas contre un piège ordinaire.
- [ ] La Tactique de meute donne l'avantage seulement quand un allié est au contact de la cible.
- [ ] Résistance naine passe de « attend une sauvegarde ciblée » à jouable dans `modifiers-2024.json`.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-60 (traits de créature) et V4-58 (traits d'espèce).

**Ce qui a été fait** (à remplir à la clôture).
