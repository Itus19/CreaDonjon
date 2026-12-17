# ☐ V4-188 — Les combats particuliers : le combat monté, le feu sous l'eau, l'abri sans plan · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Né de : [V4-93](93-l-emploi-des-armes-et-des-armures.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Né de V4-93 (13 décembre 2026). V4-93 a joué l'armure, la portée, les munitions, assommer et le combat sous l'eau à l'attaque ; trois règles du SRD demandent chacune une donnée que le jeu n'a pas encore, et des écrans : elles viennent ici.

**À faire.**
- **Combat monté** (SRD 5.2.1, « Combat monté ») : monter et descendre (la moitié de la vitesse, monture à 1,5 m), monture contrôlée (l'initiative du cavalier, Foncer, Se désengager ou Esquiver seulement) ou libre (son propre tour), chute à DD 10 de Dextérité quand la monture est déplacée de force ou mise À terre. Les chiffres sont déjà dans `data/srd/armes-et-armures-2024.json` (`monte`). Il faut un lien cavalier et monture sur les lignes du combat, et une esquisse pour la table et le solo avant de coder.
- **Le feu sous l'eau** : tout ce qui est sous l'eau a la résistance au feu (`RESISTANCE_SOUS_L_EAU`). Le solo sait seulement que le personnage est sous l'eau (`scene.sousLEau`) ; il faut savoir qui d'autre l'est.
- **L'abri sans plan** : dans les zones abstraites, le lieu donne ou non un abri (un comptoir, des tonneaux). Une donnée du lieu ou de la pièce, lue à l'attaque comme `abriDeLaCible` le fait sur le plan.

**Critères d'acceptation**
- [ ] Un personnage monte un cheval en combat pour la moitié de sa vitesse ; le cheval contrôlé ne prend que Foncer, Se désengager ou Esquiver (test).
- [ ] Une boule de feu sur une créature sous l'eau fait la moitié des dégâts (test).
- [ ] Sans plan, une cible derrière le comptoir d'une auberge a un abri partiel (test).
- [ ] Les lignes de `docs/couverture-regles-generales.md` sont à jour.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-93.

**Ce qui a été fait** (16 et 17 décembre 2026).
- Noyau `src/core/rules/combatsParticuliers.ts` (tests d'abord) : `defensesSousLEau`, `cleesSousLEau`, `abriSansPlan`, `monterEnSelle`, `descendreDeSelle`, `actionDeMontureControlee`, `montureDressee`, marques `en_selle_sur` / `monture_de`, `mouvementEnSelle`, `chuteDeSelle`, `lireGesteDeSelle` (lexique `GESTES_DE_SELLE_FR`). Chiffres et mots dans `data/srd/armes-et-armures-2024.json`. ADR 0175.
- Sous l'eau : `applyResolvedEffects` (table et solo) et le tour des PNJ (dégâts sur le personnage) ajoutent la Résistance au feu.
- Abri sans plan : `abriDeLaCible` (attaque et sort du personnage) et le tour des PNJ lisent les éléments de la pièce (`abriDuLieuSansPlan`).
- Combat monté en solo, esquisse A recommandée (par la phrase) : `selleSolo.ts`, branché dans la route du tour, `turnLoop`, `lireTourDuPj`, le pas sur le plan (la monture suit), `deplacerDeForce` (selle secouée) et `jouerTourDesPnj` (monture contrôlée sautée, chutes tranchées après).
- Esquisses choisies par l'auteur le 17 décembre : 1A, 2A, 3A.
- La table : service `selleALaTable.ts` et route `combats/[id]/selle` (monter pour la moitié de la Vitesse, descendre, ordres de la monture contrôlée une fois par tour, bascule Contrôlée / Libre du MJ) ; `moveTurn` saute la monture contrôlée, son esquive tombe au tour du cavalier ; `updateTurnBudgetFor` donne au cavalier la vitesse de sa monture ; jetons liés dans `moveParticipant` et `placerUnJetonSigne` ; chute DD 10 par la fenêtre de sauvegarde (effet `selle`, réponse dans `saveRequests.ts`), demandée après les états du MJ, un jet ciblé, une poussée et à la bascule de tour.
- Écran : `LigneDeSelle` dans le volet (« Monter… », « Descendre », pastilles), monture en retrait sous son cavalier au suivi d'initiative (`montureSousSonCavalier`), marque « Sous l'eau » au « + » des états du MJ, libellés des marques (`libelleDeCombatParticulier`).
- « Compléter d'abord » (17 décembre) : à la table, le cavalier qui quitte la selle retombe à 1,5 m de sa monture sur une case libre (`placeDeChute`) ; en solo, un PNJ à pied, sans ennemi au contact, à côté d'une monture dressée de son camp et plus grande, saute en selle et va à sa vitesse ; elle le suit sur le plan et ne joue plus son tour (`soloNpcTurns`).
