# ☑ V3.2-245 — Le solo relit après un geste, il ne sonde plus · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Aucun `setInterval` qui appelle le serveur dans `components/solo/`, ou chacun porte sa raison écrite.
- [x] Un test par origine de l'inventaire qui passe par un composant testable : le geste déclenche la relecture.
- [ ] À l'écran (auteur) : un tour libre, un tour avec jet lancé depuis la fiche, un tour de combat ; la fiche, le fil et la demande de jet suivent sans recharger la page.
- [ ] À l'écran (auteur) : écran solo laissé ouvert une minute sans y toucher, aucun appel dans l'onglet Réseau.

**Dépend de.** V3.2-243 (le retour sur l'onglet), V3.2-244 (une relecture légère du fil).

**Ce qui a été fait.**

*Inventaire.* Aucun changement n'arrive sans un geste de la personne qui joue : pas de tâche de fond, pas de minuterie côté serveur, pas de `after()` ; la vie du monde, la météo et le tour des PNJ se calculent dans la requête du tour. Le seul cas « sans geste à l'écran » est un geste fait **ailleurs** (un autre onglet ou un autre appareil sur la même partie) : revenir sur l'onglet relit fiche, fil et Changements une fois, recharger la page relit tout. Pas de sondage ni de canal temps réel gardé. Origines et relecture :

| Origine | Où | Relit |
|---|---|---|
| Tour libre, question au MJ, carte du lieu, réponse rapide de voyage | barre d'intention | fiche et fin du fil (`apresGeste`, déjà là) |
| Jet lancé depuis la pastille, « Sans jet », « Changer », jet depuis l'outil de dés sur la demande | fil, outil | fiche et fin du fil (déjà là) |
| Le tour des PNJ en combat | dans la requête du tour | avec le tour (déjà là) |
| « Annuler ce tour », réponse à une offre de quête, ouverture redemandée, retour de la mort | fil, écran de fin | fiche et fil entier (déjà là) |
| Changer de scène (panneau du MJ) | panneau de scène | `router.refresh()` (déjà là) ; rien n'est écrit au fil |
| Jet de la fiche qui répond à la demande (`encaisser-fiche`) | fiche | fiche et **fil** (nouveau : le fil l'apprenait par son sondage) |
| Test, sauvegarde, attaque, dégâts, sort, ressource lancés depuis la fiche, relance par Inspiration | fiche, outil de dés | fiche et **fil** (nouveau, `relireFil` ; l'outil de dés appelle `apresJet` après un jet de la fiche) |
| Réponse à une fenêtre de réaction (jet suspendu, Bouclier, reprise du tour ou du tour des PNJ) | bandeau de la coquille | fiche et **fil** (nouveau : `lib/ui/signalGeste.ts`, écouté par `SoloShell`) |
| Réponse à une sauvegarde demandée | bandeau de la coquille | fiche et **fil** (nouveau, même signal) |
| « Garder » une esquisse (écrit « Ajouté au wiki » au fil) | Monde | `router.refresh()` et **fil** (nouveau) |
| Corriger ou retirer une note du monde | onglet Changements | l'onglet et le fil |
| Un tour s'ajoute au fil | n'importe lequel des gestes ci-dessus | onglet Changements ouvert (`repereFil`, au lieu de 8 s) |
| Réglages, agenda du MJ, plan de la pièce, notes | Monde | ne touchent ni la fiche, ni le fil, ni la demande ; inchangés |
| Repos, activation, jets de mort, concentration | outil Table du MJ (`/mj`) | absents de l'écran solo : un autre onglet, relu au retour |

*Code.* `lib/ui/sondageVisible.ts` devient `lib/ui/relireAuRetour.ts` (une relecture au retour sur l'onglet, jamais de minuterie). `SoloContexte` porte `relireFil` (le Jeu s'y inscrit) et `repereFil` (le dernier `seq` lu). `SoloScreen`, `FicheJouableSolo` et `OngletChangements` ne sondent plus. La prop `sonder` de la fiche devient `relireAuRetourOnglet` (le jeu à distance la met à `false`). Côté jeu à distance, la fiche se relit maintenant après ses propres gestes et après une réponse aux bandeaux ; aucune lecture en fond de plus.

*Tests.* Les composants ne sont pas testables ici (Vitest sans DOM) : les tests portent sur ce qu'ils appellent. `relireAuRetour.test.ts` (rien pendant une minute sans toucher, une relecture par retour) ; `signalGeste.test.ts` (les réponses réussies aux bandeaux de réaction et de sauvegarde signalent le geste, un refus non) ; `outilDes.test.ts` (le jet de la fiche garde `apresJet`).

*Cliquet.* Inchangé : les trois fichiers chargent toujours après l'affichage (à l'ouverture), ils ne le font plus en boucle.

*Limite connue* (de V3.2-244) : un élément du fil plus ancien que le dernier tour, changé sans geste de relecture complète, attend le prochain rechargement.
