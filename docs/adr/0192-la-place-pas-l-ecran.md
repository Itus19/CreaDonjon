# 0192 — Un écran se range selon sa place, et la zone qui défile a une marge

**Date :** 2026-12-29
**Statut :** acceptée (V4-249, choix de l'auteur sur carte).

## Contexte

L'app installée vit dans une fenêtre que chaque personne taille à son goût. Les écrans changeaient de disposition selon la largeur de la fenêtre, sans savoir si le rail est déplié. Et une centaine de zones `overflow-y-auto` coupaient à leur bord le contour du survol et du focus, avec l'ascenseur collé au contenu.

## Options

- **Dispositions.** Garder les paliers d'écran et en ajouter ; ou des paliers de place (`@container`, dans Tailwind 4, sans dépendance).
- **Défilement.** Corriger chaque zone à la main ; ou une classe commune.

## Décision

1. Les colonnes d'un écran suivent `@container`. `md:` reste pour ce qui appartient au téléphone (barre du bas). Quand il faut changer de composants, `useZoneEtroite` mesure la place.
2. Toute zone verticale qui défile porte `.zone-defilante` : 6 px de marge reprise par une marge négative, la place de l'ascenseur toujours réservée. Une zone qui a déjà 12 px de marge à elle (`p-3` et plus) ne coupe rien et reste comme elle est.
3. Une case ou un groupe sans contenu ne garde pas sa place.
4. `lib/zonesDefilantes.test.ts` compte les zones sans l'une ni l'autre ; le plafond ne fait que baisser.

## Conséquences

La zone demande 12 px libres à droite et 6 ailleurs : l'espace vient du `gap` du parent, jamais d'une marge posée sur elle. L'accueil ne garde plus ses trois cases du haut vides (AG-17).
