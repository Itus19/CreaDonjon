# ☐ V4-162 — Réactions et sauvegardes : la même fenêtre chez la joueuse et chez le MJ · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet) (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand une réaction ou une sauvegarde est demandée à un PJ, la fenêtre doit s'ouvrir chez la joueuse et chez le MJ, sans réglage : si elle joue sans l'application, le MJ répond pour elle.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Chez la joueuse : une feuille qui monte du bas (téléphone) ou une fenêtre (tablette), puis disparaît ; rien d'affiché en permanence. S'appuyer sur `OffreReaction`, `OffreOpportunite`, les `save_requests` et `SauvegardesProvider`.
- Chez le MJ : un bandeau doré en bas du plan, une pastille sur la ligne du PJ, et « Répondre pour elle » qui ouvre la même fenêtre (lancer, ou saisir le dé de la table, V4-159 ; ou « Elle laisse passer »).
- La première réponse ferme l'autre fenêtre (le serveur refuse la seconde proprement). Le journal note une réponse saisie par le MJ.
- Pas d'interrupteur « joue sans l'application » (décision de l'auteur).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Une attaque d'opportunité offerte à un PJ ouvre la fenêtre des deux côtés ; la réponse du MJ ferme celle de la joueuse.
- [ ] Une sauvegarde demandée se remplit par le MJ avec un dé saisi.
- [ ] Deux réponses simultanées : une seule compte, l'autre reçoit un message clair.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158, V4-159.

**Ce qui a été fait** (à remplir à la clôture).
