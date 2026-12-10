# ☑ V4-139 — Les actions bonus et réactions des monstres jouées par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-135 (10 décembre, ADR 0160) a laissé. Les fiches de monstres du SRD 2024 ont maintenant leurs 75 actions bonus et 22 réactions, mais le moteur n'en joue que 13 (les sauvegardes lues dans le texte et la Parade). Les autres sont affichées avec la puce « décrite ».

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `src/core/rules/actionDeCreature.ts` (`jeuDuTexte`), `src/core/rules/npcSpells.ts`.
- **Lancer un sort en action bonus ou en réaction** (Foulée brumeuse, Aide divine 2/jour, Magie protectrice : Contresort ou Bouclier) : la brique `play.spellcasting` existe ; le tour du PNJ doit la jouer avec son coût et son usage partagé.
- **Les actions communes en action bonus** (Ruse : Foncer, Se désengager, Se cacher ; Fuite agile) : le tour du PNJ les joue avec le code de V4-66.
- **Le reste** : se téléporter (C12, V4-113), bondir et charger (déplacement), changer de forme (texte, sans effet en combat), avaler (V4-115 ou un ticket à part), les réactions à un déclencheur (Fractionnement, Regard troublant : brique A8 de V4-109).
- **Données** : les 19 créatures du SRD 2024 absentes de `srd-2024.json` (Pirate, Capitaine de la garde, Fantassin, Allosaure…) entrent dans la donnée, avec leur traduction.

**Critères d'acceptation**
- [x] En solo et à la table, un PNJ avec Foulée brumeuse ou Ruse s'en sert en action bonus. En solo, le moteur le joue ; à la table, le MJ lance le sort depuis la liste « Lancer » (coût affiché) et déplace le jeton.
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte. Régénéré après la fusion et l'import (estimation sur la donnée : 78 → 88 sur 316).
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-135, V4-66. Le téléport : V4-113.

## Ce qui a été fait (10 décembre 2026, PR 320, avec V4-60 et V4-135)

- **Briques** (`creatureBlocks.ts`, ADR 0160 §6) : `play.takes` (Foncer, Se désengager, Se cacher, Esquiver) et `play.moves` (mètres ou fraction de la Vitesse, téléport, vers un ennemi), lues dans le texte anglais par `jeuDuTexte` (`actionsCommunesDuTexte`, `deplacementDuTexte`). « Casts X, Y, or Z » donne une brique `play.spellcasting` (`sortsLancesDuTexte`), qui reprend la caractéristique et le DD de l'Incantation.
- **Solo** (`soloNpcTurns.ts`, `actionBonusPnj.ts`) : un PNJ qui n'atteint pas sa cible fonce, bondit, charge ou se téléporte (Foulée brumeuse, 9 m) en action bonus ; un PNJ qui fuit se désengage d'abord s'il le peut, sans attaque d'opportunité. Les sorts d'action bonus ou de réaction ne sont pas lancés comme action.
- **Réactions** : Bouclier (+5 à la CA contre l'attaque qui le déclenche, usages `spell:shield`) par `paradeDuPnj` ; Contresort d'une Magie protectrice par le chemin de V4-109.
- **Table** : les rangées « Lancer » d'un monstre disent « en action bonus » ou « en réaction ».
- **Données** : 15 créatures absentes entrent dans `srd-2024.json` (Mouche géante, Nuée de sénestres, Capitaine de la garde, Minotaure de Baphomet, Pirate, Capitaine pirate, Sphinx merveilleux, Chef gros-bras, Abattis de troll, Fantassin, Allosaure, Ankylosaure, Archélon, Hippopotame, Ptéranodon), lues par `scripts/lib/statblock-en.ts`, avec leur traduction officielle dans `monstres-actions-fr-2024.json`. Écartés : Destrier d'outre-monde et Esprit draconique (créatures convoquées, déjà dans `summoned-creatures-2024.json`), Insecte géant (CA et PV selon le niveau du sort) et Avatar de la mort (PV en formule). Les « 19 » du ticket comptaient ces quatre-là.
- **Reste** pour [V4-140](140-les-autres-actions-de-monstres.md) : se cacher, changer de forme, avaler, se fractionner, regards et cris de réaction, sorts de soin ou de renfort en action bonus en solo, usage partagé d'Aide divine et de Magie protectrice (compté par sort), trajet d'un téléport (il suit le chemin à pied), Bouclier qui ne dure que l'attaque déclenchante.
