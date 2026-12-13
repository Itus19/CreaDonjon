# ☐ V4-177 — Un compagnon bâti comme un personnage joue son tour en solo · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de V4-171 (13 décembre 2026). En solo, le moteur ne joue que les PNJ à bloc de stats et les créatures convoquées : un compagnon bâti avec une fiche de personnage (classe, niveaux) passe son tour sans rien faire (`soloNpcTurns.ts`, « pas encore joué par le moteur »). Un clerc compagnon ne lance donc ni soin, ni sort mineur, ni Renvoi des morts-vivants, et c'est vrai de toutes les classes. Une fois le ticket fait, un tel compagnon joue un tour simple et lisible avec sa fiche, comme un PNJ à bloc de stats.

**À faire.**
- Lire la fiche du compagnon par `characterSheet()` (attaques d'arme, sorts préparés et emplacements, aptitudes à activer), sans rien stocker de dérivé (règle 16).
- Un tour fermé et déterministe : attaquer l'ennemi choisi comme un PNJ, soigner un allié en péril (sort de soin ou aptitude à réserve), sinon Esquiver ; emplacements et usages dépensés sur sa ligne.
- Réutiliser l'exécuteur unique des sorts (`castSpell`) et des aptitudes (`planActivation`), sans chemin propre au solo.
- Le moral et le but de combat restent ceux des PNJ (ADR 0121 et suivants).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un compagnon clerc à fiche de personnage soigne un allié en péril, sinon lance un sort mineur sur un ennemi (test).
- [ ] Un compagnon guerrier à fiche attaque avec son arme et son bonus d'attaque calculé (test).
- [ ] Sans rien de jouable, il Esquive, et le journal le dit.

**Dépend de.** V4-171.

**Ce qui a été fait** (à remplir à la clôture).
