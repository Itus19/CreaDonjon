# Backlog V4 — 16. Les images du monde

Demande de l'auteur (30 décembre 2026, fil « Étudier un générateur d'images léger ») : un générateur d'images dans l'app, léger, qui tourne sur un ordinateur portable et rende assez bien : paysages, images de fond, peut-être portraits, dans un style cohérent.

**Hors du chemin critique.** Le cap (`docs/CAP.md`) ne fait pas du graphisme une priorité : ce thème ne retarde rien, et aucun ticket de code ne part avant le choix de l'auteur entre les propositions A, B et C de l'étude.

## Ce que l'étude a montré

`docs/audit/2026-12-30-generateur-d-images.md` (V4-352). Sur une machine sans carte graphique (4 cœurs, 16 Go), SDXL Turbo avec OpenVINO rend un paysage en 10 à 15 secondes et un portrait en 6 à 7 secondes, dans un style qui tient sur une série. Il occupe 4,5 Go de disque et 8 Go de mémoire pendant qu'il travaille : jamais en même temps que le modèle de texte sur 16 Go.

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
(traits, lieu)     (V4-355)            (V4-356, V4-357)      (assets)   (V4-358, V4-359)

repli sans IA : la bibliothèque toute faite (V4-360)
```

## Ordre

V4-353 (mesure sur la Surface), puis V4-354 (conception, après le choix de l'auteur), puis V4-355 et V4-356 ensemble, V4-357, et enfin l'écran choisi : V4-358 (A), V4-359 (B, avec la refonte graphique du backlog V6) ou V4-360 (C).
