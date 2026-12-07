# ◐ V3.2-181 — Le réseau d'une fiche en constellation de verre, qu'on peut réarranger · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [19-wiki-visuel](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le bloc « Relations et liens » (`relations_graph`) est juste mais terne : des vignettes carrées, des traits neutres, une grille de points. L'auteur veut une « constellation » : des sphères colorées, des groupes, des liens de couleur, et pouvoir déplacer les éléments pour mieux voir un lien. Demande du 7 décembre (fil « Habiller le bloc relations en verre minéral ») ; l'auteur a choisi l'esquisse **A3 · Verre minéral, avec des liens droits** : [esquisses](https://claude.ai/artifact/HCE7xpAvp1qXCpneqtU25r), page « A approfondie ».

**À faire.**
- **Nature du lien** (noyau pur, tests d'abord) : `src/core/relationsGraph/natureDuLien.ts` range chaque `relation_type` de `RELATION_LABELS_FR` dans six natures : `famille` (parent, enfant, fratrie, ancêtre, adoption, beaux-parents), `amours` (`partner_of`, `married_to`, `ex_partner_of`, `loves`/`loved_by`), `amities` (`friend_of`, `mentor_of`/`apprentice_of`, `knows`), `allegeances` (`member_of`, `leads`, `serves`, `employs`… et leurs inverses), `lieux` (« Lieux et biens » : `located_in`, `works_at`, `owns`, `carries`, `originates_from`, `created`, `part_of`… et inverses), `hostilites` (`rival_of`, `hates`/`hated_by`). Un type inconnu tombe dans une septième nature neutre, « Autres ». Une fiche voisine prend la nature de son lien vers le centre ; une fiche à deux sauts, celle de la voisine qui l'y relie.
- **Placement** (`RelationsGraphCanvas.tsx`) : la simulation `d3-force` garde charge et collision, et ajoute une force vers l'ancre de chaque groupe (ancres réparties autour du centre). Toujours calculée une fois à l'ouverture, pas d'animation continue.
- **Sphères** (`RelationsGraphNodeCard.tsx`) : disque de verre dépoli teinté par la nature (reflet en haut à gauche, cœur coloré, liseré clair, `backdrop-filter`), l'icône du genre (`IconeFiche`) ou le portrait quand il existe ; la fiche du centre plus grande, dorée, avec un pouls. Les fiches à deux sauts plus petites.
- **Liens droits**, fins, de la couleur de leur nature, avec un halo léger et des points de lumière qui circulent ; un lien caché aux joueurs reste en pointillé gris (règle déjà en place, inchangée). La couleur d'attitude ne colore plus les liens : elle passe sur un **anneau de ressenti** autour de chaque sphère voisine (ce que la fiche du centre ressent pour elle, `relationshipColor` et les données d'attitude déjà lues par `RelationsGraphBlockEditor`), absent quand il n'y a pas de ressenti (lieux, objets, fiches à deux sauts). Choix de l'auteur du 7 décembre (« nature + anneau de ressenti », planche « Ce que change V3.2-181 »).
- **Groupes** : une étiquette de verre par groupe (nom et nombre), qui suit le centre de ses sphères ; des pastilles « Tout » et une par nature remplacent les filtres par genre. « Trouver… » et « Tout montrer » restent.
- **Déplacer** : glisser une sphère (souris ou doigt, `pointer events`, seuil de 4 px pour distinguer du clic) la fixe où on la pose (`fx`/`fy`), ses liens et l'étiquette du groupe suivent, puis une courte reprise de la simulation (une soixantaine de pas, sans animation sous `prefers-reduced-motion`) laisse ses voisines se replacer. Un point marque les sphères déplacées ; « Replacer » revient au placement d'origine. Le panoramique du fond reste. **Rien n'est enregistré** : les positions vivent dans l'état du composant.
- **Carte et chiffres** : la carte de la fiche choisie existante passe en verre ; des pastilles « Liens directs », « Groupes » et, en édition seulement, « Secrets » (liens non publics).
- Fond aux teintes de l'app (bulles floues), en clair et en sombre ; `prefers-reduced-motion` coupe pouls et points qui circulent. Même rendu sur le wiki public (`PublicRelationsGraphBlock.tsx`), qui ne reçoit que ce qui est visible (règle 5).
- Aucune migration, aucune route, aucune dépendance nouvelle (`d3-force` est déjà là).

**Sous-tâches Haiku** : planche `arbre` du catalogue (`docs/catalogue/`, `RelationsGraphNodeCard`, `RelationsGraphCanvas`), libellés des natures et des pastilles dans `messages/`.

**Critères d'acceptation**
- [x] `natureDuLien` : chaque clé de `RELATION_LABELS_FR` a une nature (test qui parcourt la table) ; un type inconnu donne « Autres ».
- [x] En édition, une voisine pour qui la fiche du centre a un ressenti porte un anneau de sa couleur (vert amical, rouge hostile, rose amour) ; sans ressenti, pas d'anneau. Sur le wiki public, l'anneau suit la règle actuelle (pas de coloration par attitude).
- [x] Une fiche voisine est dessinée avec la couleur de sa nature, groupée avec les autres de la même nature, sous une étiquette qui donne leur nombre.
- [x] Masquer une nature par sa pastille retire ses sphères, ses liens et son étiquette ; la fiche du centre ne disparaît jamais.
- [x] Glisser une sphère la déplace et ses liens suivent ; un clic sans glisser choisit la fiche comme avant ; « Replacer » rend le placement d'origine ; recharger la page ne garde rien.
- [x] En vue joueur (wiki public), aucun lien ni fiche cachés n'apparaît, et la pastille « Secrets » est absente.
- [x] Sous `prefers-reduced-motion`, rien ne bouge seul.
- [ ] À l'écran, en clair et en sombre : lisible sur une fiche de 30 voisines.

**Dépend de.** Rien.

**Ce qui a été fait.** `natureDuLien.ts` (table écrite en toutes lettres, test sur chaque clé de `RELATION_LABELS_FR`) ; `lib/ui/reseauPlacement.ts` (d3-force plus une ancre par nature, reprise de 60 pas après un glissement) ; sphères de verre dans `RelationsGraphNodeCard.tsx` ; `RelationsGraphCanvas.tsx` refait (liens droits colorés, étiquettes de groupe, pastilles par nature, glisser/« Replacer », pastilles de chiffres, fond à bulles) ; l'éditeur passe `ressentis` (anneau) à la place de `edgeColor`. Libellés `fiche.reseau.*` (fr/en), planche `arbre` du catalogue. Choix : la reprise après glissement est instantanée (pas de glissement animé des voisines), donc rien ne bouge seul sous `prefers-reduced-motion`. Les tests passent ; l'aspect à l'écran (clair, sombre, 30 voisines) reste à vérifier à la main.
