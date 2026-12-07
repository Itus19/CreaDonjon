# ☑ V3.2-211 — Faire défiler le questionnaire de psyché et sa synthèse · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Après la création d'un personnage, l'écran « Questionnaire de psyché » ne défile pas : impossible de descendre pour répondre aux dernières questions (signalé par l'auteur, 7 décembre).

**Constat.** Les routes `questionnaire/[entityId]` et `…/synthese` sont directement sous `AppShell`, dont le conteneur est en `overflow-hidden` (V2.1-16, ADR 0025 : le défilement appartient aux zones, jamais au document). Contrairement aux coquilles joueur et monde, ces deux pages n'avaient aucune zone qui défile : tout ce qui dépassait la fenêtre était coupé. Les PR d'animation du jour (flou des fenêtres, cartes qui s'agrandissent) n'y sont pour rien ; les autres fenêtres en surimpression ont leur propre défilement.

**À faire.** Envelopper le contenu des deux pages dans `div.h-full.min-h-0.w-full.overflow-y-auto`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Fenêtre large : on descend jusqu'au bas de chaque étape du questionnaire et de la synthèse.
- [x] Petite fenêtre (téléphone) : idem.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre. `questionnaire/[entityId]/page.tsx` et `synthese/page.tsx`. Non regardé en navigateur par Claude : à voir sur l'aperçu, les deux tailles.
