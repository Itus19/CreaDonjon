# ☑ V3.2-222 — Les composantes des sorts : mains et bouche libres toujours, composantes coûteuses en option · `M` · sans modèle IA · Modèle conseillé : Opus (écran : Sonnet)

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé avec l'Orbe chromatique (un diamant de 50 po) le 7 décembre : aucune composante n'est vérifiée. Décision de l'auteur (7 décembre) : « Ça fait partie des options de début de partie de faire en sorte que cela contrôle et retire de l'inventaire du lanceur. Mais par défaut l'option est désactivée et tout le monde peut lancer des sorts sans ces objets, mais en respectant le fait d'avoir les mains libres ou la bouche non bâillonnée. »

**À faire.**
- **Toujours** (sans option) : un sort à composante somatique (S) demande une main libre (ni deux armes, ni arme à deux mains et bouclier ; une focalisation ou un objet tenu pour la composante M compte comme main libre pour S, règle 2024) ; un sort à composante verbale (V) demande une bouche libre (pas Bâillonné, pas sous Silence). Refus avec la raison, comme un sort non préparé.
- **Option de partie** « Composantes matérielles coûteuses », coupée par défaut : à l'écran de réglages du début de partie ET modifiable en cours de jeu (règle de l'auteur : tout réglage se change en jeu). Allumée : un sort dont la composante M a un coût (ou « consommée ») exige l'objet dans l'inventaire du lanceur, et le retire s'il est consommé. Coupée : personne n'en a besoin.
- Les composantes viennent de la fiche du sort (`components`, `material`) ; le coût et la consommation se lisent dans le texte SRD de la composante M (« worth at least 50 GP », « which the spell consumes »), une fois, à l'ingestion.
- **Écran : esquisse B choisie par l'auteur (7 décembre)** : une section « Magie » à part dans `ReglagesPartie.tsx` (écran de départ et volet Réglages en jeu), avec l'interrupteur « Composantes coûteuses » et le rappel fixe « Toujours vérifié : une main libre pour les gestes, une bouche libre pour les paroles ». Esquisses : fichier du projet `composantes-sorts/esquisses.html`.
- L'encens de 10 po d'Appel de familier passe par la même option.

**Critères d'acceptation**
- [x] Tests du noyau : mains libres selon ce que tient le personnage, bouche libre selon ses états, objet coûteux trouvé et retiré quand l'option est allumée, ignoré quand elle est coupée.
- [x] En solo, option coupée, le magicien lance l'Orbe chromatique sans diamant ; Bâillonné, il ne lance aucun sort à composante V.
- [x] Option allumée, sans diamant au sac, l'Orbe est refusé avec la raison.

**Ce qui a été fait (7 décembre, PR #194).**
- Noyau `src/core/rules/composantes.ts` : mains prises (armes, arme à deux mains par propriété ou emplacement `two_hands`, bouclier, tout autre objet tenu ; une focalisation laisse sa main libre pour un sort à composante M), bouche fermée (Bâillonné, Silence), composante coûteuse lue dans le texte SRD (prix, « consumes », mots anglais et français), objet du sac qui en tient lieu (nom, et valeur suffisante quand le prix est connu).
- Réglage `solo_costly_components` (`tableSettings.ts`), coupé par défaut, réglable au départ et en jeu ; section « Magie » de `ReglagesPartie.tsx` (esquisse B) avec le rappel fixe.
- `castSoloSpell` : refus `hands_not_free`, `mouth_not_free`, `costly_component_missing` avant tout dé ; le réglage n'est lu que pour un sort à composante coûteuse ; la composante consumée quitte le sac (contrôle de version), avec un fait au récit. Les composantes voyagent dans `SpellOption` (`components`, `material`).
- Limites levées à la demande de l'auteur (7 décembre) : « Annuler ce tour » rend la composante consumée (le sac d'avant le sort va au journal du tour) ; les sorts des PNJ vérifient aussi bouche, mains (ce qu'ils tiennent dans leur sac, focalisation comprise) et composante coûteuse, sauf quand leur fiche dit « requires no Material components » (la plupart des incantations du SRD 2024) ; une composante consumée quitte leur sac, et « Annuler ce tour » la rend.
- Reste : le don Mage de guerre est reconnu par sa clé `war-caster` (PJ) ou un trait « War Caster » (PNJ) ; pour un PNJ, une arme à deux mains ne se reconnaît qu'à l'emplacement `two_hands`.

**Dépend de.** Rien (V3.2-217 a rendu l'Orbe jouable).
