# ☐ V3.2-222 — Les composantes des sorts : mains et bouche libres toujours, composantes coûteuses en option · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé avec l'Orbe chromatique (un diamant de 50 po) le 7 décembre : aucune composante n'est vérifiée. Décision de l'auteur (7 décembre) : « Ça fait partie des options de début de partie de faire en sorte que cela contrôle et retire de l'inventaire du lanceur. Mais par défaut l'option est désactivée et tout le monde peut lancer des sorts sans ces objets, mais en respectant le fait d'avoir les mains libres ou la bouche non bâillonnée. »

**À faire.**
- **Toujours** (sans option) : un sort à composante somatique (S) demande une main libre (ni deux armes, ni arme à deux mains et bouclier ; une focalisation ou un objet tenu pour la composante M compte comme main libre pour S, règle 2024) ; un sort à composante verbale (V) demande une bouche libre (pas Bâillonné, pas sous Silence). Refus avec la raison, comme un sort non préparé.
- **Option de partie** « Composantes matérielles coûteuses », coupée par défaut : à l'écran de réglages du début de partie ET modifiable en cours de jeu (règle de l'auteur : tout réglage se change en jeu). Allumée : un sort dont la composante M a un coût (ou « consommée ») exige l'objet dans l'inventaire du lanceur, et le retire s'il est consommé. Coupée : personne n'en a besoin.
- Les composantes viennent de la fiche du sort (`components`, `material`) ; le coût et la consommation se lisent dans le texte SRD de la composante M (« worth at least 50 GP », « which the spell consumes »), une fois, à l'ingestion.
- **Écran : esquisse B choisie par l'auteur (7 décembre)** : une section « Magie » à part dans `ReglagesPartie.tsx` (écran de départ et volet Réglages en jeu), avec l'interrupteur « Composantes coûteuses » et le rappel fixe « Toujours vérifié : une main libre pour les gestes, une bouche libre pour les paroles ». Esquisses : fichier du projet `composantes-sorts/esquisses.html`.
- L'encens de 10 po d'Appel de familier passe par la même option.

**Critères d'acceptation**
- [ ] Tests du noyau : mains libres selon ce que tient le personnage, bouche libre selon ses états, objet coûteux trouvé et retiré quand l'option est allumée, ignoré quand elle est coupée.
- [ ] En solo, option coupée, le magicien lance l'Orbe chromatique sans diamant ; Bâillonné, il ne lance aucun sort à composante V.
- [ ] Option allumée, sans diamant au sac, l'Orbe est refusé avec la raison.

**Dépend de.** Rien (V3.2-217 a rendu l'Orbe jouable).
