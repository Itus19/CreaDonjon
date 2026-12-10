# ADR 0161 — Entreprendre une action est un événement

**Statut :** proposée (10 décembre 2026, V4-133).

**Contexte.** La Fusion avec l'ombre (Faveur de l'esprit nocturne) rend Invisible jusqu'à ce que le personnage « entreprenne une action, une action Bonus ou joue sa Réaction ». Les événements du vocabulaire fermé (`TRIGGER_EVENTS`) disaient l'attaque et le sort lancé, pas l'action payée : Esquiver, Se tenir prêt, une activation ou une Réaction laissaient l'état en place, et la table devait le retirer à la main.

**Options.**
1. Ne rien ajouter et lister tous les gestes (attaque, sort, Esquiver…) dans `ends_on` : la liste n'est jamais close, et une action nouvelle l'oublie.
2. Un champ propre à l'effet (« finit après une action ») : contraire au vocabulaire commun (`specs/editeur-de-fiche.md` §2.4).
3. **Un événement de plus, `action_taken`**, émis là où le compte du tour se paie.

**Décision.** Option 3. Le compte du tour est le seul endroit où toute action passe : `actionPrise(avant, après)` (noyau, `turnBudget.ts`) dit qu'une action (Attaque ouverte, Magie, action accordée comprises) ou une action Bonus vient d'être payée ; le mouvement et l'attaque suivante d'une même action Attaque n'en sont pas. Le serveur émet alors `action_taken` pour celui qui paie (`finirApresUneAction`) : au compte de la table (`updateTurnBudgetFor`), au geste du solo (`depenserGesteSolo`), et quand une Réaction se joue (`depenserReaction`, la fenêtre de jet). Les effets de la règle qui vient de payer restent (`saufSourceKey`) : l'action Bonus qui pose l'Invisible ne le fait pas tomber.

**Conséquences.** Le vocabulaire passe à 23 événements. Chaque paiement d'action coûte une lecture des effets du porteur (une requête indexée, au rythme des gestes humains), et rien de plus s'il n'en porte aucun qui finisse ainsi. Une réaction automatique sans fenêtre de jet (Sauvagerie martiale) n'émet pas l'événement ; aucune règle du SRD n'en dépend aujourd'hui.
