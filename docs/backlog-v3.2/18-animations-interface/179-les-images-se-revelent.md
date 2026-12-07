# ☑ V3.2-179 — Les portraits et les illustrations se révèlent comme un brouillard qui se lève · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Un portrait ou une illustration de lieu s'affiche par morceaux au fil du chargement. Le révéler par un masque, une fois chargé, colle à l'idée de découverte du jeu (le brouillard qui se lève). Pas pour les petites icônes ni les vignettes. Demande de l'auteur, 7 décembre.

**À faire.**
- Esquisses : cercle qui s'ouvre depuis le centre, brume qui se dissipe (masque bruité), balayage de haut en bas ; l'auteur choisit.
- Un rappel de ref partagé (`components/shared/`) qui, si l'image n'est pas encore chargée, la cache puis la révèle à l'événement `load` ; une image déjà en cache s'affiche telle quelle, sans clignoter.
- Appliquer au portrait du wiki (`PublicPortrait`), au portrait du volet d'une personne (`VoletPersonne`), aux images de bloc (`PublicBlockView`) et à l'image d'en-tête (`ParallaxImage`).
- Masque CSS (`mask-image`) animé par une propriété enregistrée (`@property`) : aucune mise en page recalculée.

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Un portrait qui charge se révèle par le masque choisi, une fois chargé.
- [x] Un portrait déjà en cache s'affiche sans clignoter.
- [x] Une image en erreur garde le comportement actuel (initiales, ou rien).
- [x] Avec « réduire les animations », l'image apparaît d'un coup.

**Dépend de.** Rien.

**Ce qui a été fait** (7 décembre, fil « Améliorer les animations de l'interface », variantes choisies sur esquisses : https://claude.ai/artifact/TX77Nrc94S5mnYbKapb9G7).
- `components/shared/revelerImage.ts` (rappel de ref) et `ImageRevelee.tsx` (pour le composant serveur `PublicBlockView`) : une image pas encore chargée attend cachée, puis sort de la brume (variante B, 500 ms) ; une image en cache ne reçoit rien ; une erreur rend l'image à son appelant.
- Appliqué à `PublicPortrait`, au portrait de `VoletPersonne`, aux images de bloc de `PublicBlockView` et à `ParallaxImage`.
