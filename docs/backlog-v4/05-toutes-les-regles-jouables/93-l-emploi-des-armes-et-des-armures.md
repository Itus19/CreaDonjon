# ☐ V4-93 — L'emploi des armes et des armures, et les combats particuliers · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Les armes et les armures sont « jouables à 100 % » au relevé parce que leurs fiches sont complètes, mais plusieurs règles d'emploi ne sont lues par personne : la Force minimale et le désavantage en Discrétion d'une armure sont sur la fiche et le moteur les ignore. Une fois le ticket fait, ces règles s'appliquent, et les combats particuliers du SRD ont la leur.

**Ce ticket ne refait pas** : la forme des fiches d'armes et d'armures (V4-59), les bottes d'arme (jouées), le combat à deux armes (joué), les attaques d'opportunité (V4-65), la lutte (V4-68), les objets magiques (V4-59), les montures en voyage (ADR 0139).

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Armure** : sans formation (désavantage aux tests de Force et de Dextérité, pas de sorts) ; Force minimale (vitesse réduite) ; désavantage en Discrétion ; le temps pour l'enfiler et l'ôter. Ce sont des valeurs dérivées : rien n'est stocké (règle 16).
- **Portée** : désavantage à longue portée, refus au-delà ; désavantage pour une attaque à distance au contact d'un ennemi.
- **Propriétés** : munitions comptées et à moitié récupérées après le combat ; chargement ; lancer ; allonge ; arme lourde ; à deux mains ; polyvalente.
- **Arme improvisée** : 1d4, sans maîtrise, portée de jet.
- **Assommer** : au coup de corps à corps qui met à 0 PV, la cible tombe à 1 PV, inconsciente. À relier aux vaincus (V3.2, « la mort et les vaincus »).
- **Abri sans plan** : dans les zones abstraites, le lieu donne ou non un abri.
- **Combat monté** : monter et descendre, monture contrôlée ou libre. **Combat sous l'eau** : la règle du SRD sur les armes et le feu.
- **Briser un objet** : CA et PV d'après la matière et la taille, seuil de dégâts, immunités ; à accorder avec le DD pour forcer qui existe (`fineDc.ts`).

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Un personnage en harnois avec 13 en Force voit sa vitesse réduite et a le désavantage en Discrétion ; rien n'est stocké (tests).
- [ ] Un tir à l'arc court à 30 m a le désavantage ; à 100 m il est refusé ; au contact d'un ennemi, désavantage (tests).
- [ ] Vingt flèches tirées : dix se retrouvent après le combat (test).
- [ ] « Je l'assomme » sur le coup qui mettrait à 0 PV laisse la cible inconsciente à 1 PV, en solo (test).
- [ ] Une porte de bois a une CA et des PV ; un coup sous son seuil de dégâts ne lui fait rien (test).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-64 pour les gestes du tour. V4-59 si la forme des fiches d'armes change avant.

**Ce qui a été fait** (à remplir à la clôture).
