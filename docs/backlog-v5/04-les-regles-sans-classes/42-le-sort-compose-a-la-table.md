# ☑ V5-42 — À la table : les heures accordées par le MJ et le sort composé · `M` · sans modèle IA · Modèle conseillé : Fable, puis Sonnet

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Décision de l'auteur : les règles valent pour tous les styles de jeu (§3.2). Une fois le ticket fait, une table à MJ humain et le jeu à distance jouent ces règles.

**À faire.**
- **Esquisses d'abord** : l'écran de fin de séance où le MJ répartit des heures ; le sort composé à l'écran de bataille, que le MJ peut retoucher.
- Les jets faits dans l'app créditent tout seuls ; le MJ garde la main sur tout.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'auteur a choisi une esquisse. *(Le fil a pris celle qu'il recommande, l'auteur corrigera après coup : consigne du 27 décembre.)*
- [x] Une séance sans aucun jet dans l'app peut quand même créditer des heures.

**Dépend de.** V5-20, V5-31, V5-27.

**Ce qui a été fait**
- **Les heures de la séance** : outil Table, « Toute la table », « Heures de pratique » (`components/shell/HeuresDeLaTable.tsx`). Un choix pour toute la table, puis par personne ; une compétence se choisit dans la liste des règles, avec ses heures et leur source. Le MJ voit le niveau que cela donne avant de valider. Aucun jet n'est nécessaire.
- **Un sort se paie en points** depuis la fiche (onglet Actions) et depuis l'écran de bataille : le prix sur la carte, le jet de Volonté quand on force, le contrecoup en combat. Ce qui empêcherait le sort de partir se vérifie avant de prendre un point (`payerALaTable`).
- **Le rituel** (`RituelALaTable.tsx`) : hors combat, sur la carte du sort. Des heures, et les personnes qui prêtent leurs points ; le plafond relevé s'affiche avant de lancer. Le serveur relit les réserves et n'accepte que des fiches que la personne tient.
- **Retoucher un sort composé** : c'est une fiche de règle, le MJ la modifie comme les autres.

**Limites**
- Lire un esprit, faire oublier, voir à travers, changer le ciel : l'app prend les points et demande la sauvegarde, le MJ dit ce qui arrive. C'est voulu : à cette table, le récit est le sien.
- Une personne qui joue ne peut compter que sur les fiches qu'elle tient ; à plusieurs joueuses et joueurs, c'est le MJ qui mène le rituel. Les PNJ présents n'aident pas à la table.
- Le rituel n'avance pas l'heure de la partie : le MJ passe le temps.
- Les réactions qui lisent un emplacement (Bouclier, Contresort) ne s'offrent pas en points : V5-50.
- Seule la personne qui tient les règles y inscrit un sort neuf.
- Une langue ne se propose au partage des heures que si quelqu'un l'a commencée.
- Vu avec des données d'essai à 360 et 1000 px ; rien n'a été essayé contre la vraie base.
