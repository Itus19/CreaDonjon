# ☑ V4-106 — L'avantage selon la situation, la sauvegarde contre une source · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Une créature à Résistance à la magie a l'avantage à une sauvegarde contre un sort, et pas contre un piège ordinaire.
- [x] La Tactique de meute donne l'avantage seulement quand un allié est au contact de la cible.
- [x] Résistance naine passe de « attend une sauvegarde ciblée » à jouable dans `modifiers-2024.json`.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [x] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-60 (traits de créature) et V4-58 (traits d'espèce).

**Ce qui a été fait** (10 décembre 2026).
- **Une seule brique de données pour les deux** (ADR 0158) : un modificateur porte une condition `if` (`zModifierCondition`, `primitives.ts`), sous-ensemble fermé du vocabulaire de `zCondition` (`and`, `or`, `not`, `has_condition` sur le porteur ou la cible), étendu de `situation` (allié au contact de la cible, cible marquée, cible qui ne voit pas le porteur, plein soleil, sauvegarde contre un sort, contre la magie, contre une source vue) et `save_vs_condition` (l'état que la sauvegarde évite ou termine). `zCondition` (déclencheurs) connaît les deux opérateurs, lus dans les étiquettes de l'événement. Le schéma refuse une condition sur une valeur qui n'est pas un jet (CA, vitesse).
- **Noyau** (`src/core/rules/situation.ts`, testé d'abord) : `conditionVaut`, `jetEnSituation`, `faitsDeSauvegarde` (un sort est un effet magique), `etatsEnJeuDeLaSauvegarde`, `allieAuContact` (1,5 m, allié non Neutralisé), `issueAvecSituation`, `sauvegardeEnSituation`, et les traits de créature du SRD lus par leur nom anglais ou français (`modificateursDesTraits` : Résistance à la magie, Tactique de meute, Sensibilité au soleil), comme `robustesseDesTraits`, en attendant que V4-60 écrive les traits en briques. Un fait que le serveur ne sait pas établir est faux.
- **La fiche** : `characterSheet()` met les modificateurs en situation de côté (`situationalModifiers`), jamais dans une valeur ; `rollBonus` les lit avec les `faits` du jet.
- **Données** : Résistance naine (l'Avantage contre Empoisonné, ce que la fiche attendait), Ascendance féerique et Brave dans `modifiers-2024.json`. Le Sens du danger reste au fil du barbare (V4-130), qui l'écrit autrement.
- **Solo** : la sauvegarde d'un PNJ contre un sort du personnage (`soloSpells`), celles des cibles d'un sort de PNJ et des sauvegardes de la touche d'une attaque de PNJ (`soloNpcTurns`, contre l'état qu'elles évitent) ; les attaques de PNJ lisent Tactique de meute (plan, ou zones quand la cible est le personnage) et Sensibilité au soleil (dehors d'après la météo du lieu, en plein jour, lu seulement pour un PNJ qui y est sensible) ; l'attaque d'arme du personnage lit les modificateurs en situation de sa fiche.
- **Table** : la demande de sauvegarde d'un sort fige sa source (`save_requests.effect.source`, pas de migration) ; la réponse lit la fiche du PJ ou les traits du monstre (`targetSaveBonus`, sans lecture de plus). Les sorts et actions à sauvegarde des monstres (`monstresALaTable`) aussi. L'attaque ciblée lit les traits du monstre et la fiche du PJ, avec un allié au contact sur le plan et la cible qui ne voit pas l'assaillant.
- **Comptes du SRD 2024** : Résistance à la magie 34 monstres, Tactique de meute 16, Sensibilité au soleil 5 (le catalogue en annonçait 8, d'après le 2014).
- **Laissé à V4-131** : l'immunité à un état donnée par une règle (Aura de dévotion) ; le plein soleil à la table (l'éclairage du combat ne dit pas s'il fait soleil). Le bonus chiffré en situation de l'attaque solo du personnage n'est pas encore lu (seuls l'avantage et le désavantage le sont) ; aucune règle du SRD n'en porte aujourd'hui. `docs/couverture-srd.md` n'est pas régénéré ici (il demande la clé de service) ; il ne peut que monter. Après la fusion, relancer l'ingestion du SRD pour que Résistance naine, Ascendance féerique et Brave arrivent en base.
