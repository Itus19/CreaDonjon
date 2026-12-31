# Backlog V6 — La refonte graphique

**Version :** 1.0 — 30 décembre 2026
**Ouvert à la demande de l'auteur** (fil « Auditer l'interface et son esthétique »). **Il vient en dernier** (choix de l'auteur, 31 décembre) : il ne démarre pas avant la fin du backlog V5, pour que tous les écrans existent quand on les redessine et qu'aucun ne soit oublié. D'ici là, un écran nouveau reste simple, et son ticket l'ajoute à la carte des écrans (V6-5). Deux tickets n'attendent rien : V6-18 (la vitesse) et V6-19 (les petits défauts).

## La cible

Une interface qui a un parti pris : **la scène d'abord quand on joue, une lecture calme quand on consulte, les mêmes fondations partout** (recommandation de l'audit, à confirmer par l'auteur). Toutes les esquisses se refont, famille d'écrans par famille d'écrans. Audit : `docs/audit/2026-12-30-interface-et-esthetique.md`. Esquisses de principe : `/mnt/project-files/refonte-graphique/esquisses.html`.

## Ordre recommandé

1. **V6-2** : la direction, éprouvée sur trois écrans témoins.
2. **V6-3 et V6-5** : les fondations et la carte des écrans.
3. **V6-4 puis V6-6** : les briques en composants, puis la coquille.
4. **Les écrans par famille**, esquisses puis code : le solo (V6-7, 8), la fiche (V6-9, 10), le wiki et les règles (V6-11, 12), les outils du MJ (V6-13, 14), les accueils (V6-15), l'entrée et les assistants (V6-16), le téléphone (V6-17).
5. **V6-20** : le catalogue et la charte, d'après le code final.
6. À part, sans attendre : **V6-18** (la vitesse) et **V6-19** (les petits défauts).

Même format que les autres backlogs : ce fichier est l'index, chaque ticket a son fichier. Pour lire un ticket : `npm run ticket -- V6-2`.

## Tickets

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V6-1](backlog-v6/01-la-refonte-graphique/01-auditer-l-interface.md) | ☑ | Fable | sans | Auditer l'interface et son esthétique : cohérence, chevauchements, vitesse, références, directions |
| [V6-2](backlog-v6/01-la-refonte-graphique/02-choisir-la-direction.md) | ☐ | Fable | sans | Choisir la direction : trois écrans témoins dans la direction retenue, quatre modes et téléphone |
| [V6-3](backlog-v6/01-la-refonte-graphique/03-ecrire-les-fondations.md) | ☐ | Fable | sans | Écrire les fondations : texte, espacements, rayons, ombres, surfaces, mouvement, polices |
| [V6-4](backlog-v6/01-la-refonte-graphique/04-les-briques-en-composants.md) | ☐ | Sonnet | sans | Les briques en composants : bouton, panneau, titre de page, champ, puce, à variantes fermées |
| [V6-5](backlog-v6/01-la-refonte-graphique/05-la-carte-des-ecrans.md) | ☐ | Fable | sans | La carte des écrans : un seul rail, les outils du MJ rangés par moment, les mêmes mots partout |
| [V6-6](backlog-v6/01-la-refonte-graphique/06-la-coquille.md) | ☐ | Sonnet | sans | La coquille : rail, volets, dé, radio, fond |
| [V6-7](backlog-v6/01-la-refonte-graphique/07-esquisses-du-solo.md) | ☐ | Fable | sans | Esquisses du solo : le récit d'abord, le journal du moteur en retrait |
| [V6-8](backlog-v6/01-la-refonte-graphique/08-coder-le-solo.md) | ☐ | Opus | sans | Coder l'écran du solo d'après ses esquisses |
| [V6-9](backlog-v6/01-la-refonte-graphique/09-esquisses-de-la-fiche.md) | ☐ | Fable | sans | Esquisses de la fiche de personnage : lire d'abord, modifier ensuite |
| [V6-10](backlog-v6/01-la-refonte-graphique/10-coder-la-fiche.md) | ☐ | Sonnet | sans | Coder la fiche de personnage d'après ses esquisses |
| [V6-11](backlog-v6/01-la-refonte-graphique/11-esquisses-du-wiki-et-des-regles.md) | ☐ | Fable | sans | Esquisses du wiki et des fiches de règle : une seule langue de lecture |
| [V6-12](backlog-v6/01-la-refonte-graphique/12-coder-le-wiki-et-les-regles.md) | ☐ | Sonnet | sans | Coder le wiki et les fiches de règle d'après leurs esquisses |
| [V6-13](backlog-v6/01-la-refonte-graphique/13-esquisses-des-outils-du-mj.md) | ☐ | Fable | sans | Esquisses des outils du MJ : table, bataille, initiative, générateurs, rencontres, gestion de campagne |
| [V6-14](backlog-v6/01-la-refonte-graphique/14-coder-les-outils-du-mj.md) | ☐ | Sonnet | sans | Coder les outils du MJ d'après leurs esquisses |
| [V6-15](backlog-v6/01-la-refonte-graphique/15-accueils-et-ecrans-vides.md) | ☐ | Sonnet | sans | Les accueils et les écrans vides : dire quoi faire ensuite |
| [V6-16](backlog-v6/01-la-refonte-graphique/16-entree-et-assistants.md) | ☐ | Sonnet | sans | L'entrée et les assistants : connexion, nouvelle partie, création de personnage, questionnaire |
| [V6-17](backlog-v6/01-la-refonte-graphique/17-le-telephone.md) | ☐ | Sonnet | sans | Le téléphone : chaque écran refait relu à 390 px |
| [V6-18](backlog-v6/01-la-refonte-graphique/18-la-vitesse.md) | ☐ | Opus | sans | La vitesse : des pages légères avant le premier affichage |
| [V6-19](backlog-v6/01-la-refonte-graphique/19-petits-defauts.md) | ☑ | Sonnet | sans | Les petits défauts relevés par l'audit |
| [V6-20](backlog-v6/01-la-refonte-graphique/20-catalogue-et-charte.md) | ☐ | Haiku | sans | Refaire le catalogue et la charte d'après le code final |
| [V6-21](backlog-v6/01-la-refonte-graphique/21-le-fond-de-scene.md) | ☐ | Fable, puis Sonnet | sans | Le fond de scène : l'image du lieu derrière le récit, lisible partout |
| [V6-22](backlog-v6/01-la-refonte-graphique/22-le-debut-de-partie-en-etapes.md) | ☐ | Fable, puis Sonnet | sans | Le début de partie en étapes, avec son résumé (ancien V4-422) |
| [V6-23](backlog-v6/01-la-refonte-graphique/23-la-table-prend-le-meme-chemin.md) | ☐ | Sonnet | sans | La table à MJ humain prend le même chemin, et le solo n'a plus qu'une porte (ancien V4-423) |
