# ☐ V4-17 — Le rôle de l'IA se règle par partie : « conteuse » ou « force de proposition » · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui toute partie demande au modèle le récit et 28 champs de données. Une fois le ticket fait, la personne qui joue choisit le rôle de l'IA pour sa partie (ADR 0148, point 1) : « conteuse » pour un petit modèle, « conteuse et force de proposition » pour un grand. Demande de l'auteur du 8 décembre.

**À faire.**
- **Esquisses d'abord** pour le réglage (écran de nouvelle partie et volet « Réglages » en cours de partie), choix de l'auteur avant de coder. Le réglage dit en une phrase ce que chaque rôle change, et ce qui manque encore au rôle « conteuse ».
- Le rôle vit dans `campaigns.table_settings.recit` (`src/core/campaigns/recit.ts`, jsonb, aucune migration). Valeur par défaut : le rôle complet, pour ne rien changer aux parties existantes ; à revoir avec l'auteur pour le mode poste.
- `narrateSoloTurn` (`src/server/ai/soloNarration.ts`) prend l'un des deux chemins. Le chemin « conteuse » appelle sans outil ni schéma, n'attend aucun champ, n'écrit aucune proposition. Le chemin complet ne change pas.
- Un test verrouille le point 4 de l'ADR : en rôle « conteuse », rien du texte reçu ne devient une donnée.

**Sous-tâches Haiku** : libellés dans `messages/`, planche du catalogue.

**Critères d'acceptation**
- [ ] En rôle « conteuse », la requête envoyée n'a ni `tools` ni `response_format` (test).
- [ ] En rôle complet, les tests actuels de la narration passent sans modification.
- [ ] Le réglage se change en cours de partie et vaut dès le tour suivant.
- [ ] Sur la Surface, un tour en rôle « conteuse » reçoit un récit (vérification à la main, bloc de fin du backlog).

**Dépend de.** ADR 0148 acceptée ; V4-20.

**Ce qui a été fait** (à remplir à la clôture).
