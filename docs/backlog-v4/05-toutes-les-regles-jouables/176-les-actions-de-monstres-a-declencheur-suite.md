# ☑ V4-176 — Les actions de monstres à déclencheur, suite : regards, réactions et actions bonus particulières, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-142 (12 décembre, ADR 0171) a laissé, après avaler et se fractionner : les actions bonus et réactions des monstres du SRD 2024 qui restent affichées avec la puce « décrite » (`docs/couverture-srd.md`, brique `monster_action`).

**À faire.**
- **Lire d'abord** : `docs/adr/0171-engloutir-et-se-fractionner.md`, `src/core/rules/declencheursDeMonstre.ts`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/reactionsAuxEvenements.ts` (brique A8, V4-109).
- **Regards et cris à déclencheur** : Regard troublant (diable des chaînes, au début du tour du personnage), Cri (criard, sans effet de combat : `no_combat_effect`), Nuage d'encre (pieuvres), Regard effroyable (momie).
- **Réactions particulières** : Détourner l'attaque (chef gobelin), Protection (gardien protecteur), Dévier le projectile (géant de pierre), Antennes réflexes (oxydeur), Poursuite (nalfeshnee).
- **Actions bonus particulières** : Moulinet (Rampage du gnoll et de la hyène géante), Piqué (rukh), Ramener (ettercap, enlaceur), Marche des arbres, Saut éthéré, Bulles, Disparition, Consumer la vie, Cri de guerre (géant du givre) ; les sauvegardes en action bonus (Gémissement, Regard pétrifiant, Cauchemar) au tour solo.
- **Sorts de renfort** lancés en action bonus en solo : Bénédiction, Sanctuaire, Invisibilité, Arme spirituelle, Restauration partielle (Aide divine de l'acolyte et du prêtre).
- **Engloutir, la suite** : la grenouille et le crapaud géants (une action, sans sauvegarde), le kraken (des dégâts d'abord) ; un PNJ englouti qui fait régurgiter ; l'abri de l'engloutissement contre un sort du personnage en solo.
- **Le trajet d'un téléport** (il suit aujourd'hui le chemin à pied) ; **la taille d'une forme** (l'hybride de taille G d'un lycanthrope, les formes du vampire) ; à la table, se cacher reste au MJ.

**Critères d'acceptation**
- [x] En solo, un gnoll fait son Moulinet après avoir blessé une cible en péril, et un chef gobelin détourne une attaque sur un allié.
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-142.

**Ce qui a été fait** (13 décembre 2026, sans migration ; amendement de l'ADR 0171).
- **Le Moulinet** (gnoll, hyène géante) : `moulinetDe` lit l'action bonus (« after dealing damage to a creature that is already Bloodied … half its Speed … one Rend attack », et sa traduction) ; `moulinetDeclenche` (des dégâts sur une cible debout déjà En péril avant le coup). Au tour solo des PNJ, le coup qui le déclenche l'ouvre ; ses attaques faites, il enchaîne en action bonus (usage « 1/Day » dépensé) : la moitié de sa Vitesse, puis l'attaque nommée contre sa cible d'avant, sinon l'ennemi le plus proche qu'il atteint. Il ne quitte pas l'allonge du personnage pour ça.
- **Détourner l'attaque** (chef gobelin) : `detournementDe` et `allieDuDetournement` (noyau) ; `detournerLAttaque` (`opportunite.ts`), appelé à la résolution de l'attaque du personnage en solo, avant la Parade : visé et touché, il échange sa place avec un allié de taille P ou M à 1,5 m (sans plan : un allié dans la même zone), qui devient la cible ; le jet est relu contre la CA de l'allié, et sa réaction est dépensée.
- **« Compléter d'abord »** (13 décembre, choix de l'auteur) : le Moulinet qui sort de l'allonge du personnage lui offre d'abord son attaque d'opportunité (la pause de V4-65), puis frappe ; **Effroi** (quasit) et **Visage troublant** (doppelganger) : `npcSaveActionFromText(…, { repetee: true })` lit l'état seul que la cible secoue à la fin de ses tours, et le tour solo le tient par un effet qui dure (`repeatSave`, refaite par `rollRepeatSavesAtTurnEnd`), aussi après la réaction du personnage à sa sauvegarde ratée (`sauvegardeDuPj.repetee`). Sans l'option, la lecture ne change pas (table, import).
- **Second « Compléter d'abord »** (13 décembre) : les **sorts de renfort** en action bonus. L'Aide divine (prêtre, acolyte, couatl, déva, planétar, solar) et la Bénédiction de la licorne n'étaient pas lues : `incantationDuPnj` les lit désormais avec la caractéristique et le DD de l'incantation (« using the same spellcasting ability as Spellcasting »), ce qui rend aussi leurs soins jouables. `renfortsPnj.ts` (noyau) : **Bénédiction** = marque `benediction:<lanceur>` sur lui et deux alliés à 9 m (jamais le personnage), tenue par un effet de concentration du lanceur ; +1d4 aux attaques (`attackDice`) et aux sauvegardes des PNJ ; **Sanctuaire** = marque `sanctuaire:<lanceur>:<DD>` sur l'allié le plus blessé en péril ; qui l'attaque (PNJ au tour solo, personnage à la résolution de son attaque, `sanctuaireContreLePj`) fait d'abord une sauvegarde de Sagesse, ratée il perd son attaque ; le protégé qui attaque la perd.
- Relevé de couverture : monstres 97 → 103 sur 334.
- Le reste de la liste (regards et cris, autres réactions et actions bonus, sorts de renfort, grenouille, crapaud et kraken, trajet du téléport, taille d'une forme) passe à **V4-184**.
