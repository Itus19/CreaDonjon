# ☐ V4-304 — La grammaire de tournures : des tournures emboîtées, choisies selon la situation, à graine fixe · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §6 · ADR 0198.

**Objectif.** Le texte de scène choisit une tournure parmi une liste plate. Une fois le ticket fait, une tournure peut en appeler d'autres (« {ouverture}, {geste} {maniere} »), porter des conditions (nuit, pluie, foule, attitude hostile, blessure grave) et un poids, et le moteur prend la plus précise qui s'applique. C'est la méthode de Tracery et d'Improv, écrite dans le noyau.

**À faire.**
- `src/core/plume/grammaire.ts`, pur, tests d'abord : développer un symbole, filtrer par conditions lues sur le contexte du tour, préférer la tournure la plus spécifique, tirer à graine fixe (partie, tour, fait).
- Une tournure écartée parce que déjà lue récemment laisse la place à la suivante (la mémoire est V4-311 ; ici, l'interface seulement).
- Format des tournures en données dans `src/i18n/plume/`, validé par Zod au chargement des tests, jamais d'`eval` ni de code dans une tournure (règle 7).
- Porter `texteDeScene.ts` et `sceneFr.ts` sur la grammaire sans changer un seul texte produit (test doré), puis les répliques (`repliquesFr.ts`).

- **Une page de lecture pour l'auteur** dès ce ticket (audit, §5.1) : cent tours tirés, avant et après, à lire d'un coup. L'auteur juge le ton avant que les briques suivantes partent.
- Vérifier que les fichiers de tournures ne partent pas au navigateur (aucun import depuis un fichier `'use client'`).

**Sous-tâches Haiku** : porter les listes de `sceneFr.ts` au nouveau format ; compter les tournures par symbole.

**Critères d'acceptation**
- [ ] Le même tour rejoué donne le même texte (test).
- [ ] Une tournure conditionnée « nuit et flamme » sort de nuit à la bougie, jamais en plein jour (test).
- [ ] Les textes de scène d'avant le ticket sortent à l'identique (test doré).
- [ ] Une tournure qui cite un symbole ou une condition inconnus fait échouer les tests.

**Dépend de.** V4-302.
