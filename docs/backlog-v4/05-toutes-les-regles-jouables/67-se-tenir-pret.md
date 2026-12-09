# ☐ V4-67 — Se tenir prêt · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : l'action Se tenir prêt n'existe que comme un nom sur la fiche de créature. Une fois le ticket fait, le personnage prépare une action ou un déplacement sur un déclencheur, et le moteur la joue quand le déclencheur arrive, avec sa réaction.

**À faire.**
- **Le déclencheur, en liste fermée** (jamais lu par une IA comme une condition, règle 8) : une créature arrive à portée, une créature attaque, une créature lance un sort, une créature franchit une porte ou sort de la pièce. Le choix se fait par le lexique ou par la barre d'intention.
- **L'action préparée** : une attaque, un déplacement, un sort (l'emplacement est dépensé à la préparation, la concentration tient jusqu'au déclenchement, comme le SRD 2024).
- **Le moteur surveille** pendant le tour des PNJ (`soloNpcTurns.ts`) et ouvre la fenêtre de réaction (V3.2-221) au déclenchement ; à la table, la fenêtre l'annonce au MJ.
- Perdue au début du tour suivant si rien ne s'est passé.

**Critères d'acceptation**
- [x] « je me tiens prêt à frapper le premier qui entre » : le PNJ qui s'approche subit l'attaque, la réaction est dépensée.
- [x] Un sort préparé dépense son emplacement et sa concentration se rompt comme une autre.
- [x] Rien ne se déclenche : l'action est perdue au début du tour suivant.

**Dépend de.** V4-64, V4-65 (réactions dans le tour des PNJ).

**Ce qui a été fait** (9 décembre 2026, solo puis table, esquisse A).
- Noyau pur `src/core/rules/actionPreparee.ts` : le lexique fermé (`SE_TENIR_PRET_FR`, `src/i18n/fr.ts`) lit l'action (attaque, recul, sort nommé de la fiche ; « lancer ma dague » reste une attaque) et le déclencheur (approche, attaque, sort, sortie ; la plus longue tournure gagne, le nom du sort est effacé avant). Sans déclencheur dit : l'approche, et le fait le dit. Une préparation par participant, gardée dans la scène (`actionsPreparees`), perdue au début de son tour suivant.
- Solo, préparer (`seTenirPretSolo.ts`, branché comme les actions communes de V4-66 : la route ne classe pas la phrase, la boucle du tour la joue) : l'action se paie ; un sort doit se lancer en une action et être d'un genre que le moteur sait libérer (attaque, sauvegarde, dégâts, décrit) ; son emplacement le plus bas est dépensé, sa concentration prise (libellé « … (préparé) »).
- Solo, déclencher (`soloNpcTurns.ts`) : le moteur surveille l'approche (pas sur le plan, ou « s'approche et attaque » sans plan), l'attaque (après les coups du PNJ), le sort (après qu'il l'a lancé) et la fuite. L'attaque part avec la réaction (arme au contact, arme à distance hors d'allonge, sinon elle attend), avant le coup du PNJ qui approchait ; un sort se libère par `castSoloSpell` sans reprendre d'emplacement, après le jet de concentration des coups déjà reçus ; un recul suit `placeDeRecul` et provoque les attaques d'opportunité. Le moteur joue l'action d'office : la phrase du joueur était la décision.
- Symétrie (CAP §2 ter) : un garde qui défend (but `defendre`), indemne, loin du contact, qui ne frappe qu'au corps à corps, tient sa place et se tient prêt ; le personnage qui avance dans son allonge sur le plan prend le coup (`pretsContreLePj`, même jet et même fenêtre de Bouclier qu'une attaque d'opportunité). Blessé, il charge.
- Table (esquisse A choisie par l'auteur) : bouton « Se tenir prêt… » à côté des gestes de l'écran de combat du joueur et sur la ligne dépliée du MJ, avec deux listes fermées (action, déclencheur). L'action se paie sur le budget du tour ; la préparation vit dans `turn_usage.once` (clé `pret:<déclencheur>:<action>`, datée du tour de son porteur), donc perdue d'elle-même à son tour suivant, sans migration. Pendant le tour d'un autre, le traqueur du MJ affiche un rappel sous la ligne du porteur : « Frapper » joue la réaction (meilleure attaque au contact d'un monstre, ou jet du personnage, à distance si les jetons sont loin), « Pas encore » le masque. Route `POST …/combats/[combatId]/ready`, service `sePreparerTable.ts`.
- Limites : à la table, un sort préparé dépense son emplacement quand le MJ le lance depuis la fiche au déclenchement (simplification) ; un recul préparé ne fait que dépenser la réaction et noter le geste, le MJ déplace le jeton. La barre d'intention n'est pas branchée (le lexique suffit en solo).
- Suite (9 décembre 2026, choix de l'auteur) : en solo, l'action prête ne part plus d'office. Au déclenchement, le tour des PNJ s'arrête et la ligne du fil (`CartePret`, esquisse B) propose chaque ennemi que l'action atteint à cet instant (au contact, ou tous avec une arme à distance ou un sort), « Reculer » pour un recul, et « Pas encore » qui la garde. Une autre phrase vaut « Pas encore » ; le tour du personnage commencé, elle est perdue. Un sort préparé dissipé par un coup ne s'offre pas. Route `POST …/solo/pret`, service `soloPret.ts`, reprise par `jouerTourDesPnj` (`reprise.pret`). Les PNJ gardent leur règle : le garde qui défend se tient prêt (confirmé par l'auteur).
