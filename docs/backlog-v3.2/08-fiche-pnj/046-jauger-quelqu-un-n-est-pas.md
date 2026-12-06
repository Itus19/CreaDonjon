# ☑ V3.2-46 — Jauger quelqu'un n'est pas l'attaquer · `S` · sans modèle IA · Modèle conseillé : Opus — **codé le 26 novembre ; reste à vérifier en jouant**

Thème : [08-fiche-pnj](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Un verbe placé après une hypothèse (« si je », « si j' », « au cas où », « et si »…), dans la même proposition, est ignoré par le lexique : « si je venais à l'attaquer » ne propose plus d'attaque (`hypotheticalMarkers`, `src/core/rules/intent.ts` ; liste dans `src/i18n/fr.ts`).
- « déterminer », « évaluer », « observer », « toiser », « détailler » proposent un jet de Perception.

**Critères d'acceptation**
- [x] « j'essaie de déterminer si Mabelle semble apte à se défendre si je viendrais à l'attaquer » : Perception sur Mabelle (`src/i18n/intentLexicon.test.ts`).
- [x] « et si j'attaque Mabelle ? » : aucun jet ; « j'attaque Mabelle » : une attaque.
- [ ] En jouant : la pastille propose Perception, et le nom de l'arme s'affiche en français. Le libellé « longsword » vient d'une fiche d'arme que la résolution des noms ne trouve pas (`resolveBlockReferences`) : à reproduire sur la partie de l'auteur.
