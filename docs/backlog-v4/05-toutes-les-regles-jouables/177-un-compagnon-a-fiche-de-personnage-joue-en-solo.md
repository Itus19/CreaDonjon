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
- [x] Un compagnon clerc à fiche de personnage soigne un allié en péril, sinon frappe ou lance un sort sur un ennemi (test).
- [x] Un compagnon guerrier à fiche attaque avec son arme et son bonus d'attaque calculé (test).
- [x] Sans rien de jouable, il Esquive, et le journal le dit (le chemin des PNJ sans attaque, inchangé).

**Dépend de.** V4-171.

**Ce qui a été fait** (13 décembre 2026, sans migration)
- `src/core/rules/compagnonAFiche.ts` : `profilDuCompagnon` traduit la fiche dérivée dans la forme du tour des PNJ. Fiche allégée (caractéristiques, sauvegardes, Médecine, CA, PV, vitesse, taille, niveau porté comme FP pour que la maîtrise soit la sienne), une attaque par arme équipée (caractéristique, maîtrise, bonus des règles du personnage ; sinon la frappe à mains nues), une multiattaque d'après Attaque supplémentaire, une incantation (DD et bonus de la fiche, sorts mineurs à volonté, sorts de niveau sur une réserve commune d'emplacements `compagnon:emplacements`, coût bonus ou réaction gardé). Tests : `compagnonAFiche.test.ts`.
- `src/server/services/compagnonsAFiche.ts` : les entités du passage sans fiche allégée mais avec un bloc `character` ; leur contexte de fiche et leur grimoire (`loadSpellBook`). Coût : une lecture des blocs `character`, puis, par compagnon, le contexte de sa fiche et deux lectures du grimoire s'il lance des sorts.
- `soloNpcTurns.ts` : le profil remplit les mêmes tables que la fiche allégée ; un sort de soin en action (Soins) se lance sur l'allié le plus mal en point, tombé à 0 PV compris (aussi pour les PNJ à bloc de stats). Tests : `soloNpcTurnsCompagnon.test.ts`.

**Limites**
- Les emplacements dépensés se comptent sur la ligne de combat du compagnon, pas dans l'état de jeu de sa fiche : un combat suivant les retrouve pleins.
- Un sort se lance à son niveau de base ; les dés de bonus de la fiche (Marque du chasseur, Bénédiction) et les aptitudes à activer (Second souffle, Conduit divin) ne sont pas joués.
- Les composantes ne sont pas vérifiées (une focalisation est supposée).
