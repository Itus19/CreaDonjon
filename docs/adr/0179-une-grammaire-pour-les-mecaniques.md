# ADR 0179 — Une grammaire pour les mécaniques : la brique choisit la forme

**Statut** : acceptée · **Date** : 18 décembre 2026 · **Ticket** : V4-200

## Contexte

Le bloc « Toutes les règles jouables » a donné son interface à chaque mécanique sur esquisses, un ticket à la fois (environ soixante-dix pages). Le moteur est unifié (briques, ADR 0152), l'interface non : treize composants à la table et cinq en solo pour une question posée par le jeu, une dizaine de rangées « Verbe ▸ » écrites à part, un plan de combat qui reçoit un mode par ticket, deux capsules du tour. L'auteur a demandé le 18 décembre s'il fallait tout reprendre.

## Options

A. Une refonte générale des écrans de jeu, les fils de règles à l'arrêt. B. Écrire la règle commune, l'appliquer tout de suite aux tickets nouveaux, et faire converger l'existant par petits chantiers après le bloc des règles. C. La même règle, et la convergence tout de suite, en parallèle des fils. D. Ne rien changer.

## Décision

B, choisie par l'auteur. `specs/grammaire-des-mecaniques.md` fixe **sept formes** (la demande, la rangée d'action, le geste sur le plan, la capsule du tour, l'option au jet, la pastille sur la créature, l'outil du MJ hors combat), le tableau qui donne la forme d'après la brique, et les mots des boutons. Tout ticket qui montre une mécanique écrit « Forme : … » et réutilise le composant de la forme ; il ne montre des esquisses que si aucune forme ne convient. Une huitième forme demande un ADR.

## Conséquences

Moins d'esquisses à trancher : seulement les écrans nouveaux et les vraies nouveautés. La convergence (V4-201 à V4-211) ne touche ni le moteur ni la base, et attend la fin des fils qui écrivent dans les mêmes fichiers ; le plan passe en dernier. D'ici là, des composants anciens gardent leurs mots et leur place : c'est une dette connue, listée au §5 de la spécification. La consigne du 7 décembre (« des esquisses pour tout changement d'interface ») ne vaut plus pour une mécanique qui entre dans une forme.
