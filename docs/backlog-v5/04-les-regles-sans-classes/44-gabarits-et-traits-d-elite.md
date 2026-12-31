# ☑ V5-44 — Fabriquer des créatures : gabarits, traits d'élite, assembleur · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Demande de l'auteur : des monstres à l'infini, avec des traits d'élite à la manière de Diablo (§9). Une fois le ticket fait, une créature est une base, un gabarit et des traits, tirés à graine fixe.

**À faire.**
- Les gabarits (une douzaine) et les traits d'élite (une quarantaine) comme fiches du ruleset, faits d'effets déjà connus du moteur.
- L'assembleur dans le noyau : tous les nombres viennent des fiches (règle 8) ; un nom dans la langue du pays.
- Montrer à l'auteur la fiche d'une créature assemblée, simple et complexe, avant de saisir les listes.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La même graine donne la même créature (test).
- [x] Un loup « ancien, enflammé » a les points de vie du gabarit et inflige des dégâts de feu en plus (test).

**Dépend de.** V5-43.

**Ce qui a été fait** (31 décembre 2026, sans migration).
- **L'assembleur** (`src/core/rules/assemblerCreature.ts`) : une base du bestiaire, au plus un gabarit, un à trois traits d'élite. Tous les nombres viennent des fiches ; leurs formules lisent ceux de la base (`tier`, `prof`, `con.mod`…). Le texte de chaque attaque dit les mêmes nombres que ce que le moteur joue.
- **Le bloc `creature_template`** et le type de fiche du même nom : ce que la pièce change (points de vie, CA, attaque, dégâts, vitesse, taille, résistances), à quelles créatures elle va, ce qu'elle exclut. Un souffle, une régénération ou un bond s'écrit dans les blocs communs `actions` et `traits`.
- **La clé est la recette** : `wolf--gabarit-ancien--elite-enflamme`. `getRuleEntryForWorld` refait la fiche à la lecture ; rien n'est écrit en base (règle 16), la base n'est pas touchée (règle 18), et une pièce absente ne rend aucune fiche.
- **Le tirage** à graine fixe (`tirerDesPieces`), avec ce que le lieu admet (`permis`, pour V5-46). Le nom s'accorde (« goule ancienne »), et un nom propre se tire dans la langue du pays (`nomPropreDeCreature`).
- **Les listes** : 13 gabarits et 44 traits, dans le fichier de règles de l'auteur, hors de Git. Essai sur les 331 créatures du SRD, 30 tirages chacune (9 930) : chaque bloc est valide, chaque action ajoutée se lit et se joue.
- Deux exemples montrés à l'auteur : le loup ancien et enflammé, le troll dominant, givré, bondissant et renversant.

**Limites**
- Personne ne rencontre encore une telle créature : c'est V5-46 qui la fait naître quelque part.
- Le danger affiché ne compte ni les états ni les sauvegardes ajoutées à la touche (même limite que V5-43).
- Les gabarits à dégâts fixes pèsent lourd sur une bête minuscule : un rat élémentaire frappe jusqu'à cinq fois plus fort. Le facteur de puissance monte d'autant de crans ; à régler au jeu.
- Pas essayé contre la vraie base.
