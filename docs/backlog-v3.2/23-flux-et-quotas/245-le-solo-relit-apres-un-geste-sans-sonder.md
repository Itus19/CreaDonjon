# ☐ V3.2-245 — Le solo relit après un geste, il ne sonde plus · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** En solo, rien ne change sans un geste de la personne qui joue, et chaque geste relit déjà la fiche et le fil (`apresGeste`, `SoloContexte`). Les sondages de 4 s datent du 24 septembre, quand les deux colonnes ne se parlaient pas ; ils recalculent toute la fiche (ruleset et fiche dérivée, `docs/FLUX.md` G2 et G4) quinze fois par minute pour rien. Une fois le ticket fait, l'écran solo n'appelle le serveur qu'à l'ouverture, après un geste, et au retour sur l'onglet.

**À faire.**
- **D'abord l'inventaire** (c'est la partie délicate, d'où Opus) : lister tout ce qui change la fiche, le fil ou la demande en cours, et vérifier que chacun déclenche une relecture. À regarder au moins : un jet lancé depuis la fiche (il doit faire relire le fil, colonne voisine), un repos, une activation, le tour des PNJ en combat, un jet suspendu par une réaction (`roll_windows`), « encaisser », « Annuler ce tour », la relève, un geste du MJ dans le panneau de scène, les réglages. Écrire la liste dans « Ce qui a été fait ».
- Retirer les `setInterval` de `SoloScreen` et de `FicheJouableSolo` en solo (`sonder` existe déjà : le jeu à distance s'en passe). Garder la relecture au retour sur l'onglet de V3.2-243.
- `OngletChangements` : relire à l'ouverture et après un geste, plus toutes les 8 s.
- Si l'inventaire trouve un changement qui n'a aucun geste à l'écran pour origine, **s'arrêter et le dire** : ce cas garde un sondage, avec sa raison écrite (Q2), ou demande un canal temps réel (Q3), ce qui est un choix de l'auteur.
- `docs/QUOTAS.md` Q2, `docs/CABLAGE.md` §5 et §6 (le plafond du cliquet baisse si un fichier ne charge plus après affichage), `docs/FLUX.md` §5, G2 et G4.

**Sous-tâches Haiku** : lancer typecheck, lint et `npm run test:unit` ; mettre à jour le plafond du cliquet.

**Critères d'acceptation**
- [ ] Aucun `setInterval` qui appelle le serveur dans `components/solo/`, ou chacun porte sa raison écrite.
- [ ] Un test par origine de l'inventaire qui passe par un composant testable : le geste déclenche la relecture.
- [ ] À l'écran (auteur) : un tour libre, un tour avec jet lancé depuis la fiche, un tour de combat ; la fiche, le fil et la demande de jet suivent sans recharger la page.
- [ ] À l'écran (auteur) : écran solo laissé ouvert une minute sans y toucher, aucun appel dans l'onglet Réseau.

**Dépend de.** V3.2-243 (le retour sur l'onglet), V3.2-244 (une relecture légère du fil).

**Ce qui a été fait** (à remplir à la clôture).
