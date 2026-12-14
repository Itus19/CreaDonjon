# ☐ V4-189 — L'emploi des armes, suite : la table, briser un objet en jeu, l'arme improvisée et l'arme lancée, l'allonge, le mithral · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] À la table, un tir au-delà de la longue portée est refusé, et une flèche quitte le sac (test).
- [ ] « Je frappe la porte » en solo lui retire des PV ; un coup sous son seuil ne lui fait rien (test).
- [ ] Une dague lancée tombe au sol près de la cible (test).
- [ ] Un harnois de mithral ne réduit pas la vitesse d'un personnage à 13 en Force (test).
- [ ] Les lignes de `docs/couverture-regles-generales.md` sont à jour.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-93.

**Ce qui a été fait** (à remplir à la clôture).
