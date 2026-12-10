# ☐ V4-140 — Les autres actions de monstres : se cacher, changer de forme, avaler, réagir · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] En solo, un gobelin se cache en action bonus et un lycanthrope change de forme.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-139. Avaler : V4-115.
