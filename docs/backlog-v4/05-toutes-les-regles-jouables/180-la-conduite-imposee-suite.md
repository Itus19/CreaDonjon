# ☑ V4-180 — La conduite imposée, suite : ce qui reste après V4-178 · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-178 (13 décembre 2026). Le personnage, les PNJ lanceurs et la table jouent la conduite imposée ; restent quelques cas que la PR 371 n'a pas couverts.

**À faire.**
- **Le personnage dominé** : en solo, il ne fait que s'interdire d'attaquer le camp de sa source ; les PNJ ne le traitent pas encore en allié, et la source ne peut pas lui donner d'ordre précis.
- **Domination, l'avantage** : la sauvegarde initiale se fait avec avantage si la lanceuse ou ses alliés combattent la cible (règle du sort).
- **Domination de bête lancée par un PNJ** : le filtre de type n'est pas relu quand le type de la cible est inconnu.
- **L'errance et la fuite du personnage** : elles ne provoquent pas d'attaque d'opportunité des PNJ.
- **« Lâche »** : l'objet lâché n'est que raconté (ni l'arme retirée des mains, ni posée au sol du plan).

**Critères d'acceptation**
- [x] Un PNJ qui domine le personnage voit ses alliés cesser de l'attaquer.
- [x] Le personnage sous Confusion qui erre hors de portée d'un PNJ subit son attaque d'opportunité.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-178.

**Ce qui a été fait** (13 décembre 2026, dans la PR 371, l'auteur ayant de nouveau demandé de compléter).
- **Le personnage dominé** : `campDe` (tour des PNJ) lit aussi l'ordre « Sers » porté par le personnage ; les PNJ du camp de sa source ne l'attaquent plus, ses anciens alliés le voient en ennemi.
- **L'avantage de Domination** : nœud `saving_throw` avec `advantage_if_fighting` (les trois Dominations) ; `SpellSummary.save.advantageIfFighting` ; `issueSiCombattue` (Avantage ajouté, Désavantage annulé, échec d'office gardé). Lu par le personnage qui lance en combat (cibles sur une ligne de combat) et par le PNJ lanceur ; à la table, la demande de sauvegarde d'une cible combattue passe en Avantage (« · avantage »), aussi quand un PNJ lance sur un personnage.
- **Le filtre de type pour un PNJ lanceur** : `typeDeCreatureSrd` (le type d'un bloc de stats en français ou en anglais, en clé du SRD) et `sortPermisSurLaCible` : un sort au filtre de type ne vise qu'une cible de type connu qui y entre (le personnage est humanoïde) ; vaut aussi pour Immobilisation de personne.
- **L'errance et la fuite du personnage** : son pas passe par `pasDuPjEnCombat` (mouvement dépensé, à terre il rampe) puis `opportunitesContreLePj` (sur le plan, le chemin marché ; sans plan, la fuite fait quitter le contact de tous).
- **« Lâche »** : `objetsTenus` (arme équipée ou objet à la main ; ni bouclier ni armure) ; le personnage les déséquipe après la résolution, et l'objet reste au sol, dans la pièce où il est tombé (`SceneState.auSol`, `src/core/rules/auSol.ts`, sans migration). Esquisse C choisie par l'auteur : une ligne « Au sol, ici » dans l'onglet Présents, avec « Ramasser » (route `POST /api/entities/[id]/actions/ramasser`, service `ramasser.ts`) qui le remet en main. Un PNJ ramasse son arme sans coût : pour lui, l'ordre reste un tour perdu.
- Tests : `dominationAvantage`, `auSol`, `ramasser`, `npcSpellsFiltre`, `objetsTenus`, et `soloNpcTurnsConduitePnj`, `npcSpellCastingConduite`, `soloSpells`, `conduiteALaBascule` complétés.
- **PNJ qui lâche** (quatrième « Compléter d'abord ») : ses armes tombent à ses pieds (`ARMES_DU_PNJ` dans `auSol`, avec sa place sur le plan) ; au tour suivant, il les reprend d'une interaction gratuite (SRD 5.2.1) ou, éloigné, y retourne d'abord (`repriseDesArmes`), et s'il ne les atteint pas, son tour s'y passe. Combat fini, la scène les oublie.
- **Sur le plan (esquisse B choisie par l'auteur)** : l'objet garde sa place (`point`), `planViewOf` envoie `ground` (cases vues seulement), le plan dessine un cercle pointillé et « Épée longue · au sol ». « Ramasser » en combat sur le plan exige d'être à portée de main (`too_far`).
