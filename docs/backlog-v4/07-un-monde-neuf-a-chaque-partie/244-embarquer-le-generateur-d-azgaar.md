# ☑ V4-244 — Embarquer le générateur de cartes d'Azgaar, isolé dans un cadre · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Voie 1 de l'étude V4-38 (`docs/audit/2026-12-28-generer-la-carte.md`). Une fois le ticket fait, une fonction du navigateur rend une carte complète d'après une graine, sans réseau ni fichier.

**À faire.**
- **D'abord l'isolement** : le cadre en `sandbox` sans `allow-same-origin`, pour que ce code tiers n'atteigne ni la session ni le stockage de l'app. Il faut alors un petit script dans la copie, qui envoie l'export par `postMessage`. Si le générateur ne tourne pas ainsi, s'arrêter et proposer autre chose.
- Une copie figée d'une version (1.164.0), dans `public/azgaar/<version>/`, sans la mesure d'audience ni les polices distantes ; sa licence MIT à côté, une ligne dans `NOTICE.md`, un script qui refait la copie.
- `lib/monde/genererLaCarte.ts` : graine et taille en entrée, export en sortie, délai maximal, annulation, le cadre retiré ensuite. Le message reçu est validé (`zAzgaarExport`) et son origine vérifiée.
- `next.config.ts` : l'exception à `X-Frame-Options` et `frame-ancestors` pour ce seul dossier.
- Rien n'est chargé tant qu'on ne génère pas.
- Un ADR.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La même graine rend le même monde abstrait (test dans un vrai navigateur).
- [x] Aucune requête ne sort de l'app pendant la génération (même test).
- [x] Le cadre ne peut lire ni les cookies ni le stockage de l'app (même test).

**Dépend de.** V4-243, et le choix de la voie 1 par l'auteur.

**Ce qui a été fait** (28 décembre 2026, ADR 0191).
- **La copie** : `public/azgaar/1.164.0/`, 149 fichiers et 3 Mo. Le site entier en pèse 21 : les écrans d'édition, les traductions et les blasons n'y sont pas. Toutes les bases de noms y sont.
- **L'isolement marche** : la même graine rend la même carte dans le cadre isolé qu'en dehors. Le cadre ne lit ni les cookies, ni le stockage, ni la page de l'app, et l'en-tête du dossier suffit à l'imposer.
- **`genererLaCarte({ graine })`** rend l'export, avec un délai maximal et une annulation. Aucun écran ne l'appelle encore : c'est V4-245.
- **Vérifié** dans un vrai navigateur (`npm run verifier:azgaar`) et dans l'app en développement : 4 s pour 1 037 villes. Quatre-vingts graines générées sans échec. Pas mesuré sur la Surface ni sur un téléphone.
- **Corrigé en route** : le générateur choisissait milles ou kilomètres d'après la langue du navigateur ; le pont la fixe.
