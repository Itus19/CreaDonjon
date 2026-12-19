# ☑ V4-189 — L'emploi des armes, suite : la table, briser un objet en jeu, l'arme improvisée et l'arme lancée, l'allonge, le mithral · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Né de : [V4-93](93-l-emploi-des-armes-et-des-armures.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-93 (13 décembre 2026). Le noyau de V4-93 (`src/core/rules/armesEtArmures.ts`) sait tout ce qui suit ; le jeu ne s'en sert pas encore.

**À faire.**
- **La table** : la portée et les munitions dans le jet ciblé (`targetedRoll.ts`), comme le solo (`tirDuPj.ts`) ; « assommer » proposé au coup qui mettrait à 0 PV. Esquisses avant de coder.
- **Briser un objet en jeu** : viser une porte, un coffre, une serrure par une attaque, avec `profilDObjet` et `frapperUnObjet` (même forme que les pans de mur de V4-179), les dégâts subis gardés comme les marques `pan:`. La matière et la taille viennent de la chose visée (`fineDc.ts` sait déjà la nommer) ; forcer reste un test.
- **L'arme improvisée** : « je lui fracasse une chaise », 1d4 sans maîtrise (`ARME_IMPROVISEE`), et une arme à distance qui frappe au contact.
- **L'arme lancée** reste au sol où elle tombe (`auSol`, V4-180) ; une dague lancée n'est plus en main.
- **L'allonge du personnage** (propriété Allonge, `allongeEnMetres`) pour l'attaque d'opportunité qu'il porte (`soloNpcTurns.ts`, `quitteLAllongeDuPj`).
- **L'armure de mithral** lève la Force minimale et le désavantage en Discrétion de sa base.
- **Assommer, la suite** : l'Inconscient assommé se réveille après un repos court, ou dès qu'il regagne des PV.

**Critères d'acceptation**
- [x] À la table, un tir au-delà de la longue portée est refusé, et une flèche quitte le sac (test).
- [x] « Je frappe la porte » en solo lui retire des PV ; un coup sous son seuil ne lui fait rien (test).
- [x] Une dague lancée tombe au sol près de la cible (test).
- [x] Un harnois de mithral ne réduit pas la vitesse d'un personnage à 13 en Force (test).
- [x] Les lignes de `docs/couverture-regles-generales.md` sont à jour.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-93.

**Ce qui a été fait.**

- **Table** (esquisse A choisie par l'auteur) : le jet ciblé d'une arme mesure la distance sur le plan (`tirDuPjALaTable`, `tirDuPj.ts`), refuse au-delà de la longue portée (`beyond_range`) ou sans munition (`no_ammunition`), ajoute les désavantages (longue portée, ennemi au contact) et retire une munition du sac. L'outil de dés montre la distance sous chaque cible (grisée hors de portée), les munitions dans le titre, et la pastille « Assommer » aux dégâts d'une arme de corps à corps (`knockOut`).
- **Briser un objet** : `chosesABriser.ts` reconnaît porte, coffre, fenêtre, grille, serrure… (liste dans `armes-et-armures-2024.json`) ; les dégâts s'additionnent sur l'objet de la scène (`degats` de `objetsDuMonde`), sous le seuil rien, à 0 PV l'objet cède. « Frapper à la porte » reste toquer.
- **Arme improvisée** : « avec une chaise » et autres mots des données, ou un objet du sac ; 1d4, sans maîtrise.
- **Arme lancée** : elle quitte la main et reste au sol près de la cible (`lancerLArmeAuSol`, `auSol` de V4-180), annulable.
- **Allonge** : l'attaque d'opportunité du personnage contre un PNJ qui s'éloigne suit l'allonge de ses armes tenues (`allongeDesArmesTenues`).
- **Mithral** : `armureSansGeneDuMithral` lève Force minimale et désavantage en Discrétion.
- **Réveil de l'assommé** : marque `assomme` posée au K.-O. ; tout soin ou un repos court la lève avec Inconscient.
- Complément (« Compléter d'abord », choix de l'auteur) : à la table, la moitié des munitions tirées revient au sac quand le MJ termine le combat (fait au journal de la séance), et l'arme lancée quitte la main du tireur, à rééquiper dans le sac une fois ramassée (la table n'a pas de sol sur son plan).
- Second complément (« Compléter d'abord ») : à la table, les munitions tirées se comptent sur la ligne d'initiative du tireur (`munitions:<ligne>:<clé>` dans ses usages), rendues une seule fois à la fin du combat, avec ou sans scène. En solo, un PNJ assommé laissé après le combat reste « sans connaissance » aux Présents une heure de jeu (le repos court du SRD), même si la vie du lieu bouge, puis reprend connaissance (`assommes` de la scène).
- Troisième complément (« Compléter d'abord ») : en solo, un PNJ dont le but est d'arrêter sans tuer assomme le personnage d'un coup au corps à corps qui l'aurait mis à 0 PV (1 PV, Inconscient, sauf tué sur le coup) ; le combat est perdu et le sort du vaincu suit (le garde le capture).
- Limites : les murs restent ceux du plan.
