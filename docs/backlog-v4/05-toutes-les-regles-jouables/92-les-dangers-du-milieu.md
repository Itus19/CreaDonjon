# ☐ V4-92 — Les dangers du milieu : chute, feu, suffocation, froid, chaleur, eau, altitude, glace, vent · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Le monde a un climat, une météo et des reliefs, mais aucun ne fait de mal : tomber, brûler, se noyer ou geler n'ont pas de règle. Une fois le ticket fait, le moteur applique les dangers du glossaire (chute, feu, suffocation) et les effets du milieu de la « Boîte à outils », d'après ce qu'il sait déjà du lieu et du temps qu'il fait.

**Ce ticket ne refait pas** : la météo et le climat (ADR 0116, `src/core/weather`), qu'il lit ; la faim et la soif (V3.2-106, déjà jouées) ; le voyage (ADR 0139) ; la faune et la flore (V4-71 à V4-81) ; les états et l'épuisement (V4-56), qu'il pose sans les redéfinir.

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Chute** : 1d6 par 3 m, 20d6 au plus, à terre à l'arrivée ; tomber dans l'eau.
- **Feu** (danger « en feu ») : dégâts à chaque tour, l'action pour l'éteindre.
- **Suffocation** : retenir son souffle (1 + modificateur de Constitution minutes), puis l'épuisement à chaque tour.
- **Le milieu** : froid extrême, chaleur extrême, eau glaciale, eau profonde, haute altitude, glace glissante, glace fine, vent fort, fortes précipitations. Chaque effet a son seuil (température, altitude, force du vent) lu dans la météo et le terrain, sa sauvegarde et sa conséquence. Le sac de couchage et la couverture comptent, comme le dit l'équipement.
- En solo, le danger se déclenche seul quand ses conditions sont réunies, une fois par heure de jeu au plus ; les faits du tour le disent avant qu'il frappe, pour que la personne qui joue puisse réagir.
- À la table, le MJ pose un danger sur la scène d'un geste.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Une chute de 9 m inflige 3d6 et laisse à terre ; au-delà de 60 m, 20d6 (tests).
- [ ] Sous l'eau, un personnage de Constitution 14 tient 3 minutes, puis gagne un niveau d'épuisement par tour (test).
- [ ] Une heure dehors par froid extrême sans protection demande la sauvegarde de la règle ; avec des vêtements adaptés, non (test).
- [ ] Les seuils se lisent dans la météo calculée : aucun n'est tiré par l'IA (relecture).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. Se sert de V4-56 pour l'effet de l'épuisement, s'il est fait. Déjà posé par V4-110 : `degatsDeChute`, `souffleEnMinutes`, `milieuAquatique` et `consequencesDuMilieu` (`survival.ts`), qui déclenchent la chute écrite dans la phrase, et `souffleSousLEau` (la suffocation suivie d'un tour à l'autre, `scene.sousLEau`) ; ce ticket les branche au terrain et à la météo (la hauteur, l'eau profonde du lieu).

**Ce qui a été fait** (à remplir à la clôture).
