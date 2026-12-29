# 0194 — Le wiki d'un monde à règles personnelles peut être partagé, sans ses règles

**Date** : 29 décembre 2026 · **Statut** : acceptée

**Contexte.** Le ruleset de la table de l'auteur est passé en `personal_reference` (V4-53). Le verrou de `specs/ruleset-personnel.md` §3.1 a alors coupé le lien du wiki de sa campagne et interdit d'en créer un autre, alors que ce wiki est son propre texte.

**Options.** (a) Garder le verrou : plus de wiki public pour ce monde. (b) Détacher le monde de sa variante : la table perd ses règles. (c) Autoriser le lien `public_only`, le wiki public n'envoyant aucune carte de règle.

**Décision** (de l'auteur) : (c). La frontière passe du lien au contenu : le wiki sort, les règles personnelles non.

**Conséquences.** Une migration amende le déclencheur ; tout autre `scope` reste refusé. La seule barrière pour les règles est désormais `resolveRuleRefPreviews` (audience `public`), gardée par un test : toute nouvelle lecture d'un ruleset depuis `publicShare.ts` doit la respecter. Ce que l'auteur écrit lui-même dans son wiki est publié tel quel : ne pas y recopier un texte d'ouvrage. Export, copie et bascule d'origine restent interdits.
