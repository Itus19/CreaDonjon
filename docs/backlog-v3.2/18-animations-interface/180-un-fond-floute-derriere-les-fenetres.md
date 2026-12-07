# ☐ V3.2-180 — Un fond légèrement flouté derrière les fenêtres · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Derrière une fenêtre (confirmation, palette de commandes, fenêtres de la carte, carte agrandie), le voile assombrit sans séparer : l'écran derrière reste aussi net que la fenêtre. Un flou léger met la fenêtre au premier plan. Léger, parce qu'un flou fort coûte cher aux machines modestes, surtout par-dessus la carte. Demande de l'auteur, 7 décembre.

**À faire.**
- Esquisses : flou de 2, 4 et 8 px, avec ou sans fondu d'entrée du voile ; l'auteur choisit.
- Une classe dans `app/globals.css` (flou, fondu d'entrée de 150 à 200 ms), posée sur les voiles en `fixed inset-0 bg-scrim` : `ConfirmDialog`, `CommandPalette`, `FeuilleAssigner`, `EntityHistoryPanel`, les trois fenêtres de la carte, les deux cartes agrandies, `InvitationInitiative`.
- Sans flou quand le système demande moins de transparence (`prefers-reduced-transparency`).

**Sous-tâches Haiku** : planche « Surfaces et retours » du catalogue.

**Critères d'acceptation**
- [ ] Ouvrir une confirmation floute légèrement l'écran derrière, en clair comme en sombre.
- [ ] Ouvrir une fenêtre de la carte par-dessus la carte ne fait pas saccader le déplacement de la fenêtre ou du pointeur.
- [ ] Avec « réduire la transparence », le voile reste sans flou.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
