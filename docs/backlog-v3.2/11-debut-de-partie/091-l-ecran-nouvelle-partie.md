# ☑ V3.2-91 — L'écran « Nouvelle partie » · `M` · sans modèle IA · Modèle conseillé : Sonnet (après le plan d'Opus) — **codé le 28 novembre**, reste la vérification avec la carte Anteau

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Remplace le formulaire « nom et règles » du chemin « Jouer en solo ». Un seul écran, en sections repliables, avec des valeurs par défaut qui permettent de lancer en un clic.
- **Le monde** : nom de la partie ; monde de départ (vierge, un de mes mondes, importer une carte, V3.2-92) ; graine (V3.2-90), tirée d'office, avec un bouton pour la retirer et un champ pour la saisir ; système de règles.
- **Les contenus matures** : scènes intimes (existe, `recit.scenes_intimes`, coupé par défaut) et leur style ; violence crue (nouveau, coupé par défaut) ; thèmes durs, torture ou maltraitance par exemple (nouveau, coupé par défaut). Chaque interrupteur nouveau rejoint la consigne de narration comme `scenes_intimes` aujourd'hui.
- **Le récit** : tu ou vous, le registre (existent, V3.2-5) ; DD et issue des jets affichés ou non (existe, `solo_show_outcome`).
- **Autres réglages proposés, à confirmer par l'auteur** : la mort (définitive, ou « revenir avant le coup fatal » permis, que l'écran de fin propose aujourd'hui) ; la date et la saison de départ ; le lieu de départ (au choix dans le monde, ou tiré). Ne pas les coder sans son accord.
- **La survie** : faim et soif (V3.2-106), coupées par défaut.
- Tous ces réglages restent modifiables ensuite, en cours de partie, depuis l'écran solo (V3.2-105), sauf la graine et le monde de départ. Les deux écrans partagent le même composant de réglages.

**Critères d'acceptation**
- [x] Lancer une partie avec les valeurs par défaut en un clic.
- [x] Les contenus matures sont coupés par défaut et la consigne de narration ne les mentionne pas tant qu'ils le sont (test de la consigne).
- [x] Planche du catalogue pour l'écran.

**Sous-tâches Haiku** : libellés, planche du catalogue.
