# ☐ V4-164 — La fiche courte : lire un sort ou une action avant de le jouer · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les boutons ne disent pas ce que fait un sort ou une action. L'auteur veut lire sa définition sans quitter le combat.

**Maquette validée par l'auteur le 12 décembre 2026** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html` (à ouvrir avant de coder ; elle fait foi pour la disposition, pas pour les chiffres, qui y sont simulés).

**À faire.**
- Un petit « i » toujours en haut à droite de chaque bouton d'attaque, de sort, de capacité, de réaction, d'objet et d'action de base ; sur téléphone, un appui long fait la même chose.
- La fiche courte : nom, pastilles (coût, portée, durée, concentration), le texte de la règle, la montée en niveau, puis « Lancer » et « Fiche du wiki ». Sur téléphone, une feuille du bas ; chez le MJ, une fenêtre, avec « Ouvrir en fenêtre flottante » (fenêtres existantes des règles).
- Le texte vient de la fiche de règle du ruleset de la table (routes `…/regles/…/window` existantes) : rien n'est saisi en double, et le contenu de règles n'entre pas dans Git.
- Une lecture par ouverture, pas de préchargement de toutes les fiches (QUOTAS).

**Sous-tâches Haiku** : planche du catalogue, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Le « i » d'un sort ouvre sa fiche courte ; « Lancer » depuis la fiche joue le sort.
- [ ] Un appui long sur téléphone ouvre la même fiche ; un appui court lance.
- [ ] Une action de base (Esquiver) a aussi sa fiche.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-157.

**Ce qui a été fait** (à remplir à la clôture).
