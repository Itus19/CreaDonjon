# Backlog V3.2 — 18. Les animations de l'interface

*Partie du backlog V3.2. L'index et la feuille de route : [`docs/BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md).*

Demande de l'auteur (7 décembre, fil « Améliorer les animations de l'interface ») : rendre l'interface plus vivante et plus lisible par quelques animations courtes. Six idées proposées, discutées avec Claude ; l'élastique en bout de liste est écarté (le navigateur le fait déjà sur téléphone et sur Mac, le recoder alourdit le défilement sur PC). L'auteur a ajouté une demande : que les boutons changent nettement au survol, pour qu'on voie que ce sont des boutons.

## Ce qui existe

- `prefers-reduced-motion` et le réglage « animations coupées » (`[data-motion="off"]`) ramènent déjà toute animation et toute transition à zéro, une fois pour toute l'application (`src/styles/tokens.css`). Rien à réimplémenter ticket par ticket.
- `:focus-visible` pose un anneau d'accent sur tout élément interactif (`app/globals.css`) ; parce que cette règle n'est dans aucune couche, elle l'emporte sur les `outline-none` de Tailwind.
- La charte (`docs/CHARTE-UI.md` §3 et §4) : boutons en pilule, `transition-colors` sur tout ce qui a un survol, aucun état « appuyé » propre (§9, écart relevé). Tailwind 4 ne met plus le curseur en main sur les boutons.
- Les voiles des fenêtres posées par-dessus l'écran : `bg-scrim`, sans flou, dans une dizaine de composants (`ConfirmDialog`, palette de commandes, fenêtres de la carte…).
- Les cartes agrandies (`MapBlockEditor`, `PublicMapBlock`) passent d'un coup du bloc à la vue plein écran.

## Les règles qui tiennent

- **Durées courtes**, de 150 à 250 ms pour ce qui répond à un geste ; un peu plus pour une image qui se révèle, puisqu'elle ne répond à aucun clic.
- **Ne pas compter sur la couleur seule** : un survol change aussi le contour ou le relief, et le curseur.
- **Thèmes clair et sombre** : que des jetons (`docs/CHARTE-UI.md` §2), vérifiés dans les deux.
- **Machines modestes** : pas de flou fort, pas d'animation qui tourne en continu, rien qui recalcule la mise en page à chaque image.
- **Une règle globale plutôt que 370 boutons retouchés** quand c'est possible : la charte préfère une règle mécanique à une règle déclarative (§8).
- **Esquisses d'abord** (demande de l'auteur du 7 décembre) : chaque ticket présente des variantes animées à choisir avant d'être codé.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V3.2-175](175-les-boutons-se-reconnaissent-au-survol.md) | ☑ | Sonnet | sans | Les boutons se reconnaissent au survol |
| [V3.2-176](176-un-pulse-quand-on-clique.md) | ☑ | Sonnet | sans | Un pulse quand on clique sur un bouton |
| [V3.2-177](177-la-carte-s-agrandit-sur-place.md) | ☑ | Opus | sans | La carte s'agrandit sur place au lieu de sauter à un autre écran |
| [V3.2-178](178-les-icones-apparaissent-en-fondu.md) | ☑ | Sonnet | sans | Les icônes apparaissent en fondu quand un menu ou un volet s'ouvre |
| [V3.2-179](179-les-images-se-revelent.md) | ☑ | Sonnet | sans | Les portraits et les illustrations se révèlent comme un brouillard qui se lève |
| [V3.2-180](180-un-fond-floute-derriere-les-fenetres.md) | ☑ | Sonnet | sans | Un fond légèrement flouté derrière les fenêtres |
| [V3.2-207](207-un-contour-ambre-au-survol-partout.md) | ☑ | Sonnet | sans | Un contour ambre au survol, sur tout ce qui se clique |
| [V3.2-208](208-le-champ-de-fichier-se-lit-comme-un-bouton.md) | ☑ | Sonnet | sans | Le champ « Choisir un fichier » se lit comme un bouton |
| [V3.2-209](209-un-curseur-dessine-par-nos-jetons.md) | ☑ | Sonnet | sans | Un curseur dessiné par nos jetons, à la piste qui se remplit |
