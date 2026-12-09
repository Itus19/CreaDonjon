# ☐ V4-105 — Les états en briques : restrictions d'actions, jets subis, lien à la source · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Deuxième du classement de V4-54 : les quinze états du SRD ne sont que de la prose (`condition_effects`), sauf Aveuglé et Invisible que lit la perception. Or toute règle qui pose un état (72 sorts, 79 monstres) n'est jouée qu'à moitié tant que l'état n'a pas ses effets. Trois briques manquent pour les écrire : ce qu'on ne peut plus faire, ce que subissent les jets contre le porteur, et le lien à la créature qui a posé l'état. Une fois le ticket fait, chaque état s'écrit comme un effet qui dure fait de briques, et le moteur l'applique.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **D8, les restrictions d'actions** : dans l'effet qui dure, une liste fermée : pas d'action, pas d'action bonus, pas de réaction, pas de déplacement, ne parle pas, ne lance pas de sort, ne garde pas sa concentration, « une seule chose par tour ». Lue par le budget du tour (`actionBudget.ts`, `turnBudget.ts`) et par la concentration. Sert aussi la Rage et Abjuration d'ennemis.
- **D9, les jets subis** : les jets d'attaque **contre** le porteur ont l'avantage ou le désavantage (selon la distance : À terre), critique d'office au contact (Paralysé, Inconscient), critique annulé (Armure en adamantium). L'échec d'office aux sauvegardes existe déjà (`forced_save_failures`) : le ramener dans la même forme. Sert aussi Témérité, Frappe étourdissante.
- **D10, le lien à la source** : l'effet garde qui l'a posé ; « ne peut s'approcher volontairement de la source », « ne peut attaquer ni cibler le charmeur », « désavantage tant que la source est en vue ». Lu par le ciblage (`targeting.ts`), le déplacement et les tactiques des PNJ.
- **Les fiches d'état** se réécrivent avec ces briques **dans V4-56**, pas ici. Ce ticket fournit les briques et les teste sur les quinze états du SRD. Empoigné et À terre sont joués par V4-68 : s'y brancher, sans doublon.

**Sous-tâches Haiku** : recenser les lectures actuelles d'un état dans `src/core` (perception, coverage, npcRolls) pour la liste des endroits à brancher.

**Critères d'acceptation**
- [ ] Les quinze états du SRD s'écrivent avec les briques existantes et D8, D9, D10 (test qui les parcourt tous), sauf l'Épuisement, forme propre (§7 du catalogue) ; Assourdi et la part « ne vieillit pas » de Pétrifié attendent la capacité de monde (V4-110).
- [ ] Un personnage Neutralisé ne peut rien faire de son tour ; une attaque contre une cible Paralysée au contact est un critique ; un Effrayé ne peut s'approcher de sa source.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Va avec V4-56 (fiches d'états) ; s'accorde avec V4-68 (Empoigné, À terre).

**Ce qui a été fait** (à remplir à la clôture).
