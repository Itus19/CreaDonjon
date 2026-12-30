# ☑ V4-304 — La grammaire de tournures : des tournures emboîtées, choisies selon la situation, à graine fixe · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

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
- [x] Le même tour rejoué donne le même texte (test).
- [x] Une tournure conditionnée « nuit et flamme » sort de nuit à la bougie, jamais en plein jour (test).
- [x] Les textes de scène d'avant le ticket sortent à l'identique (test doré).
- [x] Une tournure qui cite un symbole ou une condition inconnus fait échouer les tests.

**Dépend de.** V4-302.

**Ce qui a été fait** (30 décembre 2026).
- **La grammaire** (`src/core/plume/grammaire.ts`, 120 lignes) : un symbole se développe, ses tournures peuvent en appeler d'autres (quatre niveaux au plus), le poids est `1 + 2 × conditions`, le tirage est à graine fixe, une tournure déjà lue laisse sa place. Une case absente écarte la tournure : le texte n'a jamais de trou.
- **Les conditions** (`conditions.ts`) : une liste fermée et typée, dix axes et un drapeau aujourd'hui (moment, période, lumière, foule, ce qu'on perçoit du temps, pluie, vent, ciel, manière, ton, flamme). L'issue d'un jet, la marge et la blessure entreront avec le fait typé (V4-303), le registre avec V4-308.
- **Le contrat** (`symboles.ts`) : trente-neuf symboles, chacun avec les cases qu'il reçoit.
- **Le vérificateur** (`verifier.ts`, premier morceau de V4-312) : symbole, condition ou case inconnus, doublon, boucle, accolade orpheline, conditions contradictoires, symbole sans tournure ; chaque faute nomme sa tournure.
- **Le portage** : la scène et les répliques sont passées sur la grammaire. Test doré : 4 000 scènes et 2 880 répliques, texte et tournures identiques à l'ancien code. Les identifiants du journal n'ont pas changé.
- **La page de lecture** (`npm run plume:lecture -- [fichier.html] [graine] [tours]`) : cent tours d'une partie d'essai (`src/core/plume/partieDEssai.ts`, huit lieux, le vrai tirage des présents). Une seule page vaut pour « avant » et « après » : ce ticket ne change pas un texte. Ce qu'on y lit confirme l'audit : les ouvertures (« De son côté », « Pendant ce temps ») et les listes d'étiquettes fatiguent vite.
- **Le navigateur** : le graphe des imports partant des 1 387 fichiers atteints depuis un `'use client'` ne touche aucun fichier de `src/i18n/plume/`.
