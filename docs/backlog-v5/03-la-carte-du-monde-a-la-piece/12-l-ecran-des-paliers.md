# ☑ V5-12 — L'écran des paliers : du monde à la pièce dans l'onglet Carte · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, l'onglet Carte passe d'un palier à l'autre (Monde, Contrée, Ville, Lieu, Pièce) par un sélecteur et par la molette sous le curseur, et ne montre que ce que le personnage connaît.

**Lignes directrices (V5-10).** `specs/generation-du-monde.md` §12.7 ; esquisses `/mnt/project-files/carte-paliers/esquisses.html`, **esquisse A** (le fil d'Ariane de lieux nommés).
- Le fil nomme les lieux, pas les paliers. Un palier qui manque (un relais sans ville) ou que le personnage ne connaît pas n'a pas de cran : il n'est ni grisé, ni envoyé.
- Descendre : toucher une chose qui s'ouvre, ou la molette sous le curseur. Remonter : un cran du fil, ou la molette. « Où je suis » ramène au palier le plus fin du personnage.
- Le plan de la pièce devient le dernier cran du même écran ; `PlanDeLaPiece` et `PlanDeVille` restent les composants, le bouton « Ville | Monde » disparaît.
- Un niveau de donjon est un Lieu : il se lit dans le fil (« Mine d'Orsène, niveau 2 »), sans sélecteur à part ; les étages d'un bâtiment se choisissent dans le cran du lieu.
- Le dessin de la contrée : une couleur par genre de sol (neuf genres, §12.3), les voies et l'eau par-dessus, les lieux en dernier ; le rendu de Realm de watabou sert de référence (§12.8), sans rien en copier.
- Écran simple, d'après le catalogue : le V6 le redessinera.

**À faire.**
- D'après l'esquisse choisie dans V5-10. Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9) ; mettre la planche à jour.
- Le dessin de la contrée, dans le style de la carte du monde (ADR 0133), avec repli sur un caractère pour un genre sans dessin.
- Une route serveur par palier nouveau, entrée validée par Zod, filtrée avant l'envoi (règle 5).
- Dire ce que chaque changement de palier coûte en requêtes (`docs/QUOTAS.md`) : cible, une lecture à l'ouverture du palier, puis rien.

**Critères d'acceptation**
- [x] On descend du monde à la pièce où se trouve le personnage, et on remonte.
- [x] Un palier inconnu du personnage ne s'ouvre pas, et rien de caché n'est envoyé.
- [x] La planche du catalogue est à jour.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-10, V5-11.

**Ce qui a été fait** (31 décembre 2026).

- **Le fil d'Ariane** (`FilDesPaliers.tsx`) nomme les lieux, du monde à la pièce. L'onglet Carte s'ouvre là où se tient le personnage ; l'onglet Plan et le bouton « Ville | Monde » ont disparu.
- **Descendre et remonter** : au toucher, au clavier et à la molette, un palier à la fois. Le monde ouvre le pays d'une ville connue, le pays ouvre ses villes et ses villages découverts, la ville ses lieux connus.
- **La contrée** (`Contree.tsx`, `lib/carte/dessinContree.ts`) se dessine en SVG, une couleur par sol, les noms sans chevauchement.
- **Le serveur** (`src/server/services/paliers.ts`) rend le fil et la contrée en une lecture (`/paliers`), les pièces connues d'un lieu par une autre (`/lieu`). Le connu vient des trajets : une route a sa page, la marche garde ses pas, et la route en cours ne se voit que jusqu'où l'on en est (`contree/connu.ts`).
- **Vérifié** dans un navigateur, avec les vraies données d'Anteau et des réponses simulées : la descente, la remontée, « Où je suis », le repli du fil sur un volet étroit. Pas encore essayé dans une vraie partie.
- **Ce qui reste ailleurs** : le choix de l'étage attend les étages (V5-13) ; les camps de bandes et les sources de magie ne se découvrent encore nulle part, donc ne se montrent pas ; une route où l'on a fait demi-tour se voit entière.
