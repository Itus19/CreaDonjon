# ☑ V3.2-105 — Les réglages de la partie, depuis l'écran solo · `S` · sans modèle IA · Modèle conseillé : Sonnet — **codé le 28 novembre**

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur (28 novembre) : chaque réglage choisi au début d'une partie doit pouvoir s'allumer ou s'éteindre à tout moment de la partie.
- **Aujourd'hui (vérifié)** : les réglages du récit (tu ou vous, registre, scènes intimes et leur style) ne vivent que dans l'écran MJ, « Gestion de campagne », panneau Récit (`RecitPanel`). L'écran solo n'a que la pastille « DD et réussites » (`solo_show_outcome`, `SoloScreen.tsx`). En solo, il faut donc quitter la partie pour passer par l'écran MJ.
- Une entrée « Réglages » dans le rail de jeu (V3.2-55) ouvre, dans le volet, le même composant que l'écran « Nouvelle partie » (V3.2-91) : contenus matures, récit, DD et issue, survie (V3.2-106), et ce que l'auteur aura retenu des autres réglages. La graine et le monde de départ s'y lisent sans se changer.
- Un changement vaut dès le tour suivant (la consigne de narration se relit à chaque tour). Même route qu'aujourd'hui (`table_settings`, Zod), aucune migration.
- La pastille « DD et réussites » reste dans le fil, en raccourci.

**Critères d'acceptation**
- [x] Couper les scènes intimes en cours de partie : la consigne du tour suivant ne les mentionne plus (test de la consigne).
- [x] Planche du catalogue mise à jour.

**Sous-tâches Haiku** : libellés, planche du catalogue.
