# ☑ V4-317 — La plume nourrit le récit de l'IA : un modèle minuscule reformule, un garde vérifie · `M` · **avec** un modèle IA joignable · Modèle conseillé : Opus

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
- [x] Un texte reformulé qui perd un nom ou un chiffre est refusé, et le texte de la plume reste (test).
- [x] Un texte reformulé qui ajoute un nom propre est refusé (test).
- [x] Sans modèle joignable, rien ne change pour la personne qui joue.
- [x] `ai_usage_log` est écrit à chaque appel, réussi ou non (test).

**Dépend de.** V4-306 (un texte de plume digne d'être reformulé) ; V4-17, V4-18 (faits).

**Ce qui a été fait** (1er janvier 2027, sans migration).
- Un cran de plus au réglage du récit, **« Reformulé »**, entre « sans récit » et « petit ». Le tour s'y joue comme sans récit : le texte du moteur s'affiche tout de suite, puis le modèle du compte le récrit.
- Le garde (`src/core/plume/reformulation.ts`) : noms, nombres (en lettres aussi), paroles, longueur, personne du récit, langue. Détail : `specs/plume-du-moteur.md` §11.
- L'appel (`src/server/ai/soloReformulation.ts`), consigne de sept lignes, journalisé sous le motif `solo_rephrase`, même en échec.
- Un combat que le moteur raconte ensuite du même geste reste au fil : la version récrite ne remplace que ce qu'elle a lu.

**À vérifier par l'auteur** : sur la Surface, cinquante tours avec un modèle français de 350 millions à 1,7 milliard de paramètres. Le temps de chaque texte accepté est au journal (`session_events`, `payload.mesure.ms` des récits qui portent `reformule`) ; le taux de refus se lit en comparant leur nombre à celui des lignes `solo_rephrase` de `ai_usage_log`, et la console du serveur dit le motif de chaque refus.

**Limites.**
- Écrit et testé sans modèle réel : le taux de refus reste inconnu.
- Le garde ne comprend pas le sens : « refuse » devenu « accepte » passerait. Un nom qui est aussi un mot courant de la plume, s'il n'est qu'en tête de phrase, peut se perdre.
- La barre reste occupée le temps de l'appel, comme pour un récit. La limite de trente appels par heure vaut ici aussi ; au-delà, le texte du moteur reste.
- Le récit d'ouverture n'est pas reformulé. Le bouton « MJ », l'épilogue et « Raconter autrement » n'appellent personne à ce cran, comme sans récit.
