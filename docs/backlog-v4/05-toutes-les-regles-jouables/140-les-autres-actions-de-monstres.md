# ☑ V4-140 — Les autres actions de monstres : se cacher, changer de forme, avaler, réagir · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-139 (10 décembre, ADR 0160) a laissé. Les monstres du SRD 2024 foncent, se désengagent, se téléportent et lancent leurs sorts d'action bonus et de réaction ; une cinquantaine d'actions bonus et de réactions restent affichées avec la puce « décrite ».

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/actionDeCreature.ts`.
- **Se cacher** en action bonus (Ruse des gobelins, Discrétion de l'ombre) : un test de Discrétion contre la Perception passive, l'état Invisible jusqu'à ce qu'il attaque.
- **Changer de forme** (lycanthropes, vampire, mimique, doppelganger) : un changement de profil sans effet en combat, dit dans le récit.
- **Avaler** (ver pourpre, béhir, remorhaz, tarasque) : avec V4-115 ou à part.
- **Réagir à un déclencheur** : se fractionner (pouding noir, gelée ocre), regards et cris (basilic, méduse, diable des chaînes) avec la brique A8 de V4-109.
- **Sorts de soin ou de renfort** lancés en action bonus en solo (Aide divine, Arme spirituelle, Invisibilité) ; l'usage partagé d'Aide divine et de Magie protectrice (aujourd'hui compté par sort).
- **Téléport** : un trajet propre au lieu du chemin à pied ; Bouclier qui dure jusqu'au début du tour suivant.

**Critères d'acceptation**
- [x] En solo, un gobelin se cache en action bonus et un lycanthrope change de forme.
- [x] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-139. Avaler : V4-115.

## Ce qui a été fait (10 décembre 2026, PR 320, avec V4-60, V4-135 et V4-139)

- **Se cacher** (`cacheBonus`, `seCacherApres`) : son attaque faite, sans ennemi debout à son contact, la créature fait un test de Discrétion (compétence de sa fiche, sinon Dextérité, `bonusDeDiscretion`) ; 15 ou plus, et plus que la Perception passive du personnage, elle devient Cachée (`stealth_total`, comme le personnage de V4-125). La Discrétion de l'ombre demande une lumière faible ou les ténèbres (heure de la scène). Cachée, sa prochaine attaque a l'avantage et la révèle.
- **Changer de forme** : brique `play.no_combat_effect` (changer de forme quand le profil reste le même, s'enflammer ou s'éteindre), comptée jouée ; un lycanthrope prend sa forme hybride à son premier tour de combat (action bonus, une fois par combat, profil inchangé).
- **Soins en action bonus** (`soinBonus`, `lancerUnSoin`) : un sort de soin lancé en action bonus (Soins par la Bénédiction de la licorne, Mot de guérison par l'Aide divine) va à l'allié en péril le plus blessé, lui compris ; Soins au contact seulement.
- **Usage partagé** (`cleDUsage`) : les sorts d'une action à usages (Aide divine 2/jour, Magie protectrice 3/jour) se comptent sous la clé de l'action, en solo, à la table, pour le Contresort et pour Bouclier.
- **Bouclier** : la marque `shield_spell` garde +5 à la CA jusqu'au début du prochain tour de la créature (elle tombe comme l'esquive), à la table comme en solo.
- **Reste** pour [V4-142](142-les-actions-de-monstres-a-declencheur.md) : avaler, se fractionner, les regards et cris à déclencheur, les autres réactions et actions bonus particulières, les sorts de renfort, le trajet d'un téléport, la taille d'une forme.
