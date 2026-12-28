# 0191 — Le générateur de cartes d'Azgaar, embarqué dans un cadre isolé

**Date :** 2026-12-28
**Statut :** acceptée (V4-244 ; voie recommandée par l'étude V4-38, prise sans attendre selon la règle d'autonomie de l'auteur, qui peut revenir dessus)

## Contexte

Un monde neuf demandait de fabriquer une carte sur le site d'Azgaar et d'importer son fichier. L'étude `docs/audit/2026-12-28-generer-la-carte.md` compare trois voies : embarquer ce générateur, en écrire un, garder l'import.

## Décision

1. **Une copie figée** du générateur (1.164.0, licence MIT) vit dans `public/azgaar/<version>/` : 149 fichiers, 3 Mo, sans ses écrans d'édition, sa mesure d'audience ni ses traductions. `scripts/azgaar/copier.ts` la refait pour monter de version ; on ne la retouche jamais à la main. Ce n'est pas un paquet npm.
2. **Elle tourne sans l'identité de l'app.** Le cadre porte `sandbox="allow-scripts"`, sans `allow-same-origin`, et l'en-tête du dossier le répète : même ouvert directement, ce code ne lit ni la session, ni le stockage, ni une page de l'app. L'en-tête lui interdit aussi toute demande hors de son dossier.
3. **Un seul passage** : `scripts/azgaar/pont.js`, écrit par nous, envoie l'export par `postMessage`. `lib/monde/genererLaCarte.ts` vérifie la fenêtre d'où vient le message, valide sa forme et relit la carte avec `zAzgaarExport`. C'est une donnée, comme un fichier importé.
4. **Même graine, même taille : même monde**, quel que soit le navigateur. Le pont fixe la langue, dont le générateur tirait ses unités.

## Conséquences

- Le dossier `/azgaar/` est le seul que l'app accepte dans un cadre, et seulement dans les siens (`next.config.ts`). `proxy.ts` ne le traite pas : ses fichiers sont publics et demandés sans cookie.
- Le générateur compile lui-même quelques formules (`unsafe-eval`). La règle 7 vise notre code et ce qui touche nos données ; ici, rien de tel n'est à portée.
- Monter de version peut changer le monde d'une graine, ou casser le pont. `npm run verifier:azgaar` rejoue la chaîne dans un vrai navigateur. Une partie lancée garde sa carte en base : elle n'en dépend plus.
- Une génération charge environ 1 Mo, une fois par jour et par navigateur au plus, et aucune fonction du serveur.
