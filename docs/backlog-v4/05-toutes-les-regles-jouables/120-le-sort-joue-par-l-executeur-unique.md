# ☐ V4-120 — Le sort joué par l'exécuteur d'effets unique · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Détaché de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md) à sa clôture (9 décembre). V4-55 a mis toutes les fiches de sort dans la forme 2 (la charge d'effets d'ADR 0152) ; le lancer, lui, relit encore cette forme par `spellSummary` et joue chaque genre de sort avec son propre code. Une fois le ticket fait, un sort se joue par `runEffectList` (`src/core/rules/effectList.ts`), comme une activation ou une action de créature : un effet n'a qu'un code qui l'applique.

**À faire.**
- **Lire d'abord** : ADR 0152, `specs/regles-blocs.md` §5 (« La fiche de sort standard »), `src/core/rules/effectList.ts`, `castSoloSpell` (`src/server/services/soloSpells.ts`), `castSpell` (`characterActions.ts`), `npcSpellCasting.ts`.
- **Trois lanceurs, un exécuteur** : le solo (`castSoloSpell`), la table (`castSpell`) et les PNJ passent la liste `effects` de la fiche à `runEffectList`, avec `self` = le lanceur et une résolution par cible.
- **Les nombres du lanceur** dans `ctx` : `spell_save_dc`, `spell_attack_bonus` (le DD et le bonus d'une aptitude qui accorde le sort l'emportent), `slot.level` ; les bonus de jet de la fiche (Bénédiction, objets) repliés dans les formules.
- **Les dégâts d'un sort de zone se lancent une fois** (règle 2024) : les sous-arbres de dés identiques sont tirés une fois par lancer, seulement quand il y a plusieurs cibles.
- **`areaTargetsInScene`** : la zone sans plan (aujourd'hui `ciblesDeZone`, ADR 0152 B2) donne les cibles à l'exécuteur.
- **La zone lue sur le plan quand il y en a un** (demande de l'auteur, 10 décembre) : en solo, le sort de zone d'un PJ prend toutes les créatures que la zone couvre sur le plan de l'espace (positions de la scène ou du combat), alliés compris, comme le font déjà les PNJ (`soloNpcTurns`, `ciblesDeZone`) ; il ne se contente plus des présents que la phrase nomme. À la table, l'outil d'initiative coche déjà d'office les cibles d'après les jetons du plan (`ciblesCocheesDOffice`, V4-127) ; le sort d'un PJ y gagne la même aide. Sans plan ni jetons, la liste reste manuelle.
- Ce qui reste autour, inchangé : abri, ouverture du combat, composantes, rebond (H14), choix d'énergie, enregistrement des jets (`roll_log`), effet `reveal` lu par la détection de magie.
- **Tests d'abord** dans le noyau ; les tests de `soloSpells`, `characterActions` et `npcSpellCasting` passent sans être affaiblis.

**Critères d'acceptation**
- [ ] `castSoloSpell`, `castSpell` et le lancer des PNJ ne lisent plus la mécanique d'un sort ailleurs que par `runEffectList`.
- [ ] Une Boule de feu sur trois cibles lance ses dés une fois ; chaque cible fait sa sauvegarde.
- [ ] En solo avec un plan, la Boule de feu d'un PJ touche aussi l'allié qui se tient dans la sphère, sans que la phrase le nomme.
- [ ] Les jets restent enregistrés comme avant (journal des jets, détail du tour solo).
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-55 (fiche de sort v2), V4-104 (effet `attack`, fusionné).

**Ce qui a été fait** (à remplir à la clôture).
