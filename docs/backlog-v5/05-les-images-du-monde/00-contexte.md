# Backlog V5 — 5. Les images du monde

Demande de l'auteur (30 décembre 2026, fil « Étudier un générateur d'images léger ») : un générateur d'images dans l'app, léger, qui tourne sur un ordinateur portable et rende assez bien : paysages, images de fond, peut-être portraits, dans un style cohérent.

**Hors du chemin critique.** Le cap (`docs/CAP.md`) ne fait pas du graphisme une priorité : ce thème ne retarde rien, et aucun ticket de code ne part avant le choix de l'auteur entre les propositions A, B et C de l'étude.

## Ce que l'étude a montré

`docs/audit/2026-12-30-generateur-d-images.md` (V5-53). Sur une machine sans carte graphique (4 cœurs, 16 Go), SDXL Turbo avec OpenVINO rend un paysage en 10 à 15 secondes et un portrait en 6 à 7 secondes, dans un style qui tient sur une série. Il occupe 4,5 Go de disque et 8 Go de mémoire pendant qu'il travaille : jamais en même temps que le modèle de texte sur 16 Go.

**Conception.** `specs/images-du-monde.md` et l'ADR 0242 (proposé, 2 janvier 2027) : l'auteur a choisi la proposition B le 31 décembre.

## Les principes

- **L'image est un décor, jamais une donnée.** Rien de ce qu'elle montre ne revient dans le moteur (règles 8 et 9, ADR 0148).
- **Le moteur écrit la consigne**, d'après les traits tirés (V4-31) et ce qu'il sait du lieu. Pas d'IA de texte. Même page, même graine, même image.
- **La consigne est bornée par l'audience** (règle 11) : seuls les traits visibles de qui regardera l'image.
- **Une charte d'image par monde** : un modèle, une phrase de style, un cadrage par sorte d'image, une graine tirée de la page, des mots écartés.
- **Un portrait par personne**, fait une fois et gardé. Un petit modèle ne redessine pas la même personne dans une autre pose.
- **Hors du tour de jeu** : à la demande, ou quand le modèle de texte se tait.

## Les briques et leur chaîne

```
page du wiki ─▶ consigne d'image ─▶ fournisseur d'images ─▶ fichier ─▶ image de la page
(traits, lieu)     (V5-56)            (V5-57, V5-58)      (assets)   (V5-59, V5-60)

repli sans IA : la bibliothèque toute faite (V5-61)
```

## Ordre

V5-54 (mesure sur la Surface), puis V5-55 (conception, après le choix de l'auteur), puis V5-56 et V5-57 ensemble, V5-58, et enfin l'écran choisi : V5-59 (A), V5-60 (B, avec la refonte graphique du backlog V6) ou V5-61 (C).

L'air de famille (étude `docs/audit/2027-01-02-heredite-des-traits.md`) : V5-82 et V5-83 ne demandent aucun modèle et peuvent partir avant le reste ; V5-82 avant V5-56, qui en traduit les listes. V5-84 vient après V5-57.
