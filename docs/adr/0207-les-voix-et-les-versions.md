# 0207 — La parole : sept voix, un biais par voix, et le fait vrai reste seul au journal

**Date :** 2026-12-30
**Statut :** proposée (V4-287). Prolonge les ADR 0200 et 0204.

## Contexte

Les nouvelles voyagent par les routes, se déforment avec la distance et se corrigent ; chaque peuple garde sa version d'un fait ancien ; la rumeur porte le personnage. Mais une nouvelle n'a pas de bouche : personne ne la dit, ne la tait ni ne la tourne. Le noyau ne connaît ni censure ni propagande.

## Options

- **Garder des versions** par ville et par fait : des données qui grossissent sans fin, et deux vérités à tenir d'accord.
- **Un compteur de propagande** qui donne de la stabilité : un effet posé sans source.
- **Des vues calculées** (retenue) : la version est une fonction du fait, de la ville et de la voix.

## Décision

1. **Sept voix**, fermées, chacune présente ou non dans une ville, tenue par un groupe de l'ADR 0200, avec son public et sa langue.
2. **Le régime de la parole** d'un État : `censorship`, `proclamation`, `watch`, trois axes déduits de l'emprise, de la légitimité et du régime. Six sujets interdits, fermés.
3. **Un délit de plus**, `sedition`, à la fin de `DELITS`. C'est la seule loi ajoutée.
4. **Cinq biais**, fermés ; chaque voix a le sien. La version entendue est la déformation de la distance (existante) composée avec le biais de la voix.
5. **Le fait vrai reste seul au journal** ; aucune version n'est écrite. Un test le garde.
6. **La censure ne change que ce qu'on entend** et quand : aucun effet direct sur la stabilité. L'écart entre le dit et le pensé est la cascade de l'ADR 0204.
7. **Le personnage et les groupes** agissent par des faits qui pèsent (un bruit a un auteur et une vérité que le moteur garde), jamais par un texte de modèle.
8. **Aucune couche nouvelle** : tout est du présent, calculé à la demande. Réglage de monde `parole` (`simple` par défaut).

## Conséquences

- Les nouvelles sues du personnage gagnent la voix par laquelle il les a sues.
- La langue devient une barrière pour les nouvelles en réglage `langues` « par peuple ».
- Le code : V4-346 à V4-348.
