# ☐ V4-165 — La vue Bataille dans le jeu à distance · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'écran du jeu à distance (`/mj/distance`, ADR 0103) n'a ni plan ni combat. L'écran de bataille est construit pour servir aussi là : même écran qu'à la table, le journal devenant le fil de la partie, avec sa saisie (choix de l'auteur du 12 décembre : le même écran, une zone de chat puisque le jeu est aussi asynchrone, des écrans semblables partout).

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**Esquisses choisies par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/esquisses-bataille-a-distance.html`, esquisse C pour le MJ (le fil sous le plan, avec la poignée) et les téléphones du bas de la page.

**À faire.**
- Un seul fil : l'onglet « Journal » de V4-158 devient « Fil » et mêle, dans l'ordre, les messages du jeu à distance (`FilADistance`, `session_events`) et les événements du combat. Aucune seconde liste, aucun sondage nouveau : dire ce que le fil charge (QUOTAS).
- La saisie existante du MJ (`JeuMjDistance` : « + » pour demander un jet, « Pour : » pour un message secret, qui on attend) se place sur la dernière ligne de l'onglet « Fil ». Elle n'apparaît pas dans les autres onglets.
- Une demande de réaction ou de sauvegarde (V4-162) reste dans le fil sous forme de carte tant que personne n'a répondu, en plus de sa fenêtre et de l'onglet « En attente » ; le MJ peut y répondre pour la joueuse.
- Barre du haut : une bascule « Récit » / « Bataille » ; hors combat l'écran à distance actuel ne change pas. La pastille « Attend : … » reprend `view.waiting`.
- Téléphone d'une joueuse : sous la poignée, les onglets « Combat », « Fil », « Zones », « Règles ». La saisie vit dans l'onglet « Fil » (avec « Pour : » la table ou le MJ en privé). Une ligne « dernier message » reste visible sous le plan et l'onglet « Fil » porte le nombre de non-lus. La variante « saisie toujours visible » attend la réponse de l'auteur : ne pas la coder sans elle.
- Les secrets restent filtrés côté serveur (règle 5) : un message « Pour : » n'arrive jamais chez qui ne doit pas le lire.
- Ajouter une vue « Bataille » à `JeuMjDistance` et à l'écran à distance des joueuses, qui réutilise les composants de V4-158 et V4-163.
- « Montrer le plan » aux joueuses : le réglage déjà décidé (jeu-a-distance, AD-E8).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] À distance, le MJ ouvre la vue Bataille et y mène un combat ; le fil est sous le plan, la poignée règle sa hauteur, la saisie envoie un message à la table ou à une seule joueuse.
- [ ] Une sauvegarde demandée à une joueuse absente reste en carte dans le fil jusqu'à sa réponse ou celle du MJ.
- [ ] Sur téléphone, la saisie n'apparaît que dans l'onglet « Fil » ; un message reçu pendant qu'elle regarde sa fiche s'annonce sur la ligne « dernier message ».
- [ ] Une joueuse à distance voit le plan si le MJ l'a montré.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158, V4-163.

**Ce qui a été fait** (à remplir à la clôture).
