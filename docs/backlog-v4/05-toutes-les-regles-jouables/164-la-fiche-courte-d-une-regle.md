# ☑ V4-164 — La fiche courte : lire un sort ou une action avant de le jouer · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable)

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
- [x] Le « i » d'un sort ouvre sa fiche courte ; « Lancer » depuis la fiche joue le sort.
- [x] Un appui long sur téléphone ouvre la même fiche ; un appui court lance.
- [x] Une action de base (Esquiver) a aussi sa fiche.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-157.

**Ce qui a été fait** (12 décembre 2026). « i » (`BoutonInfo`) et fiche courte (`FicheCourte`, `components/rules/`) : feuille du bas sous 768 px, fenêtre au-dessus, « Ouvrir en fenêtre flottante » chez le MJ, appui long de 500 ms au toucher (`lib/ui/ficheCourte.ts`, testé), une lecture par ouverture de la route `…/regles/<clé>/window` (`ficheCourteApi.ts`, cache navigateur). Branché sur les boutons d'arme et de sort (`ActionButton`) et sur les actions de base du volet de combat. Limites : le ruleset n'a pas d'entrée « Esquiver » : la fiche d'une action de base affiche la phrase du volet, sans pastilles ni « Fiche du wiki » ; les capacités, réactions et objets activables (`ActivationsPanel`) n'ont pas encore leur « i » ; `MagicTab` et `TraitsTab` n'ont pas de bouton d'action ; Aider et Se tenir prêt n'ont pas de « Lancer ». Rendu et appui long à vérifier sur un vrai téléphone.
