# ☑ V4-412 — Enchanter, c'est lancer un sort qui reste · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Dans les règles sans classes, une propriété magique est un sort permanent de la même grammaire. Une fois le ticket fait, le personnage enchante, sertit une gemme, défait une propriété et apprend une recette en étudiant un objet.

**À faire.**
- Enchanter : composer le sort, durée permanente (poids + 6 points), sous le plafond de la plus faible compétence engagée ; au-delà, un rituel de plusieurs jours. Un échec pose un défaut (le contrecoup).
- Enchanter une gemme (les gemmes elles-mêmes, leur taille, leur commerce et le sertissage sont dans V4-430). Défaire : retirer une propriété ou un défaut. Étudier : apprendre la recette du sort que l'objet porte.
- Les PNJ enchantent par la même règle : c'est ce qui borne le niveau de magie tiré par la provenance.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une personne dont l'élément est au niveau 9 pose une arme +1 et pas une +2 (test).
- [x] Un enchantement qui dépasserait la capacité de l'objet est refusé avec la raison en mots (test).
- [x] Étudier une lame ardente donne la recette « Blesser + Feu » au grimoire (test).

**Dépend de.** V4-402 ; V5-31 et V5-32 (backlog V5, thème 4, les règles sans classes).

**Ce qui a été fait** (31 décembre 2026, sans migration).
- Noyau : `src/core/butin/enchanter.ts`, avec ses tests ; les règles détaillées sont au §10 de la spécification.
- **Enchanter** un objet du sac ou une gemme taillée : une journée sous le plafond de la plus faible des deux compétences ; au-dessus, un rituel de 2, 4, 8 ou 16 jours. La première fois, un jet d'Arcanes ; raté, l'objet garde un défaut et la pierre se fêle.
- **Défaire** une propriété ou un défaut, par la compétence d'annulation. Un éveil et une relique ne se défont pas.
- **Étudier** un objet reconnu donne sa recette, qui se pose ensuite sans jet, et le sort de même grammaire (« Blesser + Feu ») quand elle en a un.
- **Les PNJ** : ce qu'une personne sait poser vient de la même règle (`poidsAuPlus`, lu par le tirage du butin).
- En solo par la phrase, à la table et en solo par la section « Enchanter » de l'onglet Atelier.
- Choix maison, à reprendre au besoin : les matières rares coûtent la moitié de la valeur que la magie ajoute ; les points d'un rituel se partagent entre ses jours ; défaire ne paie pas la durée.

**Limites.**
- Un rituel se mène seul : les personnes présentes ne prêtent pas encore leurs points à un enchantement.
- À la table, le MJ compte les journées.
- Une propriété sans sort de même grammaire (« puissance », « fil ») ne donne que sa recette.
- Sous D&D 2024, rien ne change : la fabrication d'objets magiques de V4-89 reste la règle.
- Pas encore joué dans une vraie partie ; les tests d'intégration n'ont pas été lancés.
