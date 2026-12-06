# ☑ V3.2-98 — Les chiffres de fin de partie : sorts, quêtes, repas, nuits · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- L'écran de fin (V3.2-78) et l'accueil comptent aussi : sorts lancés (et le préféré), quêtes réussies et échouées, repas pris, nuits passées (repos longs, V3.2-26).
- Tout se lit dans le journal par `chroniqueDuJournal` (`src/core/rules/chronique.ts`), sans ce qu'une annulation a défait. Un repas compte quand le journal l'a écrit : le geste « je mange » et les repas de la faim et de la soif (V3.2-106), qui s'écrivent même quand la survie est coupée.

**Critères d'acceptation**
- [x] Tests de chaque nouveau chiffre, annulation comprise (dans `vieEnChiffres`, voir ci-dessous).

*Fait le 29 novembre.* Les chiffres vivent dans `vieEnChiffres` (`src/core/rules/vieEnChiffres.ts`), le module des comptes de l'écran de fin, plutôt que dans `chroniqueDuJournal`, qui garde les lieux, les personnes et les moments : même journal, même règle d'annulation. Sorts : chaque tour qui porte `spell` (V3.2-96), et le plus lancé. Nuits : les repos longs du personnage (`world_update`, note « Repos long »), du bouton comme du récit. Repas : les `meal` que la faim et la soif écrivent (V3.2-106), même survie coupée ; boire seul n'est pas un repas. Quêtes : `bilanDesQuetes` (V3.2-95). Écran : cinq lignes au plus par colonne ; tours et retours passent sous « Bourse et trouvailles ». *Pas fait* : l'accueil (« Tes dés et tes titres ») lit la table des jets de toutes les parties, pas les journaux ; y ajouter ces chiffres demanderait de relire chaque journal, ce qui coûte en requêtes (docs/QUOTAS.md) : à décider avec l'auteur.

**Dépend de.** V3.2-94 à 97, et V3.2-106 pour les repas.
