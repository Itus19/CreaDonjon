# ☑ V3.2-204 — Un curseur dessiné par nos jetons, à la piste qui se remplit · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le curseur « Âge du monde » de la nouvelle partie montre une piste blanche et une encoche minuscule (relevé de l'auteur, 7 décembre). La charte disait : curseur natif, seulement teinté d'accent, le reste dessiné par le navigateur ; c'est cette règle qui donnait ce rendu, sur tous les curseurs de l'app (flou du fond, volume, recadrage d'image, pôles et centres d'intérêt). Variante choisie sur esquisses : B, la piste qui se remplit d'ambre.

**À faire.**
- `app/globals.css` : piste fine, remplie d'ambre jusqu'à la pastille ; pastille ronde ambre cerclée du fond ; halo au survol ; anneau au clavier sur la pastille.
- `components/shared/RemplissageCurseurs.tsx`, posé une fois dans le layout racine, recopie la valeur de chaque curseur dans `--rempli` (le CSS ne la connaît pas) ; `lib/ui/curseur.ts` calcule la part remplie, avec ses tests. Firefox remplit seul (`::-moz-range-progress`).
- Charte §4 et planche « Écrans », section `curseur-natif`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La part remplie se calcule entre les bornes, bornes absentes comprises (tests).
- [x] Le curseur « Âge du monde » montre une pastille ronde ambre et une piste remplie jusqu'à elle, en sombre et en clair.
- [x] Un curseur caché sous un dessin (pôles de personnalité, `opacity-0`) garde sa taille.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre, même fil et mêmes esquisses. Règles en couche `base` pour l'élément (une classe de taille ou d'opacité garde la main), pseudo-éléments hors couche. Vérifié dans l'app sur un curseur injecté. L'observateur ne suit que les attributs `value`, `min`, `max` des nœuds de la page : un coût négligeable.
