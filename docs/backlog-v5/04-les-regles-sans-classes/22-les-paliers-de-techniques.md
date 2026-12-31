# ☑ V5-22 — Les paliers : une compétence débloque des techniques · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les aptitudes de classe déjà jouables se rattachent à un niveau de compétence. Une fois le ticket fait, Haches 7 donne une deuxième attaque à la hache.

**À faire.**
- Une aptitude du ruleset peut porter `(compétence, niveau)` au lieu de `(classe, niveau)` ; l'exécuteur ne change pas.
- Une technique ne vaut qu'avec sa compétence (§2.6). Talent fiable au niveau 10 de toute compétence.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'attaque supplémentaire gagnée aux Haches ne vaut pas à l'arc (test).
- [x] Discrétion 3 donne 1d6 d'attaque sournoise, Discrétion 5 en donne 2d6 (test).
- [x] Aucune aptitude du SRD n'est modifiée (règle 18).

**Dépend de.** V5-21.

**Ce qui a été fait** (31 décembre 2026).
- Une technique cite l'aptitude du ruleset par sa clé, dans le bloc `skill` ; `tiers` dit à quel niveau de compétence elle vaut et quel niveau de classe ses formules lisent alors. Aucune aptitude n'est recopiée ni modifiée (règle 18).
- L'arme tenue porte sa compétence (`skill:<clé>`) jusqu'aux jets et au compte des attaques : une technique des Haches ne vaut ni à l'arc ni aux poings. Une technique du Bouclier demande un bouclier porté.
- La même technique apprise par deux armes garde ses nombres pour chacune.
- Bottes au niveau 3 de l'arme, Talent fiable au niveau 10 de toute compétence, jamais par une voisine à moitié.
- Limite : un effet d'espèce qui grandit avec le niveau de personnage vaut 0 sans classe ; V5-25 (naître) le rattache.
