# ☐ V4-317 — La plume nourrit le récit de l'IA : un modèle minuscule reformule, un garde vérifie · `M` · **avec** un modèle IA joignable · Modèle conseillé : Opus

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §11 · ADR 0198.

**Objectif.** Aux crans avec modèle, l'IA reçoit des faits et écrit tout le récit, ce qui est lent sur le poste de l'auteur. Une fois le ticket fait, un cran peut donner au modèle le texte de la plume à **reformuler** : la tâche est assez simple pour un modèle de quelques centaines de millions de paramètres, et le texte de la plume s'affiche tout de suite en attendant.

**À faire.**
- Amender `specs/moteur-de-jeu.md` §7 bis et l'ADR 0148 : le texte de la plume peut être donné à un modèle, encadré comme une donnée (règle 10) ; il n'est toujours jamais relu comme une donnée.
- Un mode « reformuler » dans `src/server/ai/` (règle 12) : consigne courte et stable, sortie en texte simple diffusé, `ai_usage_log` à chaque appel (règle 13).
- Le garde, dans `src/core` : le texte rendu doit contenir tous les noms propres et tous les chiffres du texte de la plume, aucun nom propre de plus, et rester dans une longueur bornée ; sinon le texte de la plume reste affiché. Les répliques entre guillemets ne sont pas reformulées (les voix de V4-309 restent intactes).
- Le texte de la plume s'affiche d'abord ; le texte reformulé le remplace quand il est prêt et accepté.
- Essai à mettre aux vérifications de l'auteur : un modèle français de 350 millions à 1,7 milliard de paramètres (famille Luth) sur la Surface, temps par tour et taux de refus du garde.

**Sous-tâches Haiku** : relever temps et taux de refus sur cinquante tours.

**Critères d'acceptation**
- [ ] Un texte reformulé qui perd un nom ou un chiffre est refusé, et le texte de la plume reste (test).
- [ ] Un texte reformulé qui ajoute un nom propre est refusé (test).
- [ ] Sans modèle joignable, rien ne change pour la personne qui joue.
- [ ] `ai_usage_log` est écrit à chaque appel, réussi ou non (test).

**Dépend de.** V4-306 (un texte de plume digne d'être reformulé) ; V4-17, V4-18 (faits).
