# ☑ V3.2-281 — La fiche n'affiche plus 0/0 PV avant la première action · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [25-defauts-de-l-essai-local](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'essai V4-8 (7 décembre), avant la première action, la fiche du guerrier tiré au sort affichait 0/0 PV et aucune arme, puis 12/12 et la pique après le premier tour. Le défaut existe toujours dans `master` du 8 décembre, même après V3.2-275 : `FicheJouableSolo` affiche la fiche calculée dans le navigateur dès que les blocs sont là, sans attendre les règles résolues. Tant qu'elles ne sont pas arrivées, ou si leur lecture a échoué, cette fiche est calculée sur des règles vides : 0 PV maximum, aucune arme connue. `useCharacterSheetContext` le disait pourtant (`rulesetPret` : « à ne pas afficher »).

**À faire.**
- `lib/ui/solo.ts`, `ficheAAfficher` : la bande tire ses chiffres de la fiche calculée quand les règles sont arrivées, sinon de la fiche calculée par le serveur (`/sheet`), sinon de rien (« Chargement… »).
- `useResolvedRuleset` dit aussi quand la lecture a échoué (`echec`), pour que cette fiche vide ne s'affiche pas non plus.
- Le corps de la fiche (armes, jets, sorts) attend les règles.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Les quatre cas de `ficheAAfficher` sont testés : règles arrivées, pas encore là, lecture échouée, rien du tout (`lib/ui/solo.test.ts`).
- [x] Avant les règles et la fiche du serveur, la colonne dit « Chargement… », jamais 0/0.

**Dépend de.** Rien.

**Ce qui a été fait.** 8 décembre 2026, fil « Corriger les quatre défauts de l'essai local ». `lib/ui/solo.ts` (`ficheAAfficher`), `components/blocks/useResolvedRuleset.ts` (`echec`), `components/blocks/useCharacterSheetContext.ts` (`rulesetEchec`), `components/solo/FicheJouableSolo.tsx` (la bande et le corps attendent), tests dans `lib/ui/solo.test.ts`. Écart : si les règles échouent mais que la fiche du serveur arrive, la bande est juste, mais le corps se calcule encore sur des règles vides (la lecture échouée se voit dans la console).
