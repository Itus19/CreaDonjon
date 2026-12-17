# ☐ V4-191 — Les dernières aptitudes de classe · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les douze classes du SRD 5.2.1 jouables à 100 % du niveau 1 à 20. Le relevé de couverture (`docs/couverture-srd.md`, 16 décembre) laisse encore des aptitudes partielles ou non évaluées chez le paladin (20/22), l'occultiste (12/14), le roublard (22/23) et l'ensorceleur (les 8 fiches de Métamagie). Leurs dépendances sont fusionnées : les actions modifiées (V3.1-136, `one_thing_per_turn`), le modèle du monde et la révélation (V3.1-138, V4-112, brique C16), le filtre de cible (V4-107, brique B3), les charges d'objet (V4-111, brique A5).

**À faire.**
- **Conduit divin du paladin, Perception divine** : une activation (action Bonus, une utilisation de Conduit divin) qui révèle les Célestes, Fiélons et Morts-vivants à 18 m pendant 10 minutes (effet `reveal`, sans concentration). À la table, ce qui est perçu s'ajoute au résultat de l'activation ; en solo, par la phrase, redit à chaque tour tant que les 10 minutes courent.
- **Abjuration d'ennemis** : la cible Effrayée ne fait qu'une seule chose à son tour (`one_thing_per_turn` sur l'effet qui dure, lu par le moteur des PNJ et signalé à la table) ; jouable en solo par la phrase.
- **Traversée des enfers (Fiélon 14)** : un Fiélon ne subit pas les 8d10 psychiques. Une condition de cible sur les dégâts (`only_vs`, le filtre fermé de V4-107), lue par l'exécuteur d'effets ; un type inconnu ne retire rien.
- **Manifestations occultes** : la seule partielle vient de l'Enseignement des Premiers-Nés, qui offre un don d'origine ; Vigilant (le seul non évalué) reçoit la maîtrise à l'Initiative et l'échange d'Initiative.
- **Utilisation d'objets magiques (Voleur 13)** : chaque usage d'une propriété d'objet qui dépense des charges lance 1d6 (dé du serveur) ; sur un 6, aucune charge dépensée. Activation d'objet et sort lancé depuis un objet.
- **Métamagie** : les 8 fiches d'option héritées du SRD 2014 sont jouées en code par `ensorceleur.ts` (V4-134) ; le relevé les compte comme telles.

**Critères d'acceptation**
- [ ] Au relevé régénéré : paladin 22/22, occultiste 14/14, roublard 23/23, ensorceleur sans fiche de Métamagie « non évaluée ».
- [ ] Un démon frappé par la Traversée des enfers est Neutralisé sans subir de dégâts ; un humanoïde subit les 8d10.
- [ ] Une créature sous l'Abjuration d'ennemis qui a déjà pris son action ne peut pas prendre d'action Bonus (moteur des PNJ).
- [ ] En solo, « j'use de ma perception divine » dit où sont les morts-vivants à 18 m et le redit au tour suivant ; « j'abjure le diable » pose l'état.
- [ ] Un voleur de niveau 13 qui fait un 6 au d6 garde sa charge, et le résultat le dit.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Ne pas toucher.** Les déclencheurs de monstre (PR 381) et les objets lancés ou posés (PR 389).

**Dépend de.** V3.1-136, V3.1-138, V4-107, V4-111, V4-112, V4-131, V4-134, V4-136.

## Ce qui a été fait (16 décembre)

- **Traversée des enfers** : `deal_damage.except_creature_types` (triggers.ts) ; l'exécuteur (`runEffectList`, `sansDegatsEpargnes`) retire ces dégâts, branches comprises, pour une cible dont le type connu est exclu. L'activation lit le profil des cibles quand la liste en porte (`aDesDegatsEpargnes`, featureActivation.ts). La lacune est levée.
- **Abjuration d'ennemis** : `restrictions: ["one_thing_per_turn"]` sur l'effet Effrayé ; le moteur des PNJ s'y tient, la table le signale (`interditParEtats`, comme Hébété). En solo, « j'abjure le diable » (`paladinSolo.ts`) : action Magie, cibles nommées d'abord, au plus le modificateur de Charisme (`ciblesDAbjuration`, paladin.ts).
- **Perception divine** : activation `divine-sense` sur `paladin-channel-divinity` (action Bonus, une utilisation, effet `reveal` à 18 m). Toute activation qui révèle dit ce qui est perçu dans son résultat, à la table comme en solo (`revelationSolo`). En solo, la détection reste dans la scène 10 minutes sans concentration (`concentration: false`), redite à chaque tour, et cesse quand le personnage est Neutralisé.
- **Utilisation d'objets magiques** : `utilisationDObjetsMagiques.ts` (d6 du serveur, une fois par usage qui paie des charges d'objet ; « une fois par aube » n'en est pas) ; branché dans l'activation d'un objet et le sort lancé depuis un objet. La lacune est levée.
- **Vigilant** : la maîtrise à l'Initiative (modifiers-2024.json). L'échange d'Initiative attend le choix d'esquisse (`/mnt/project-files/dernieres-aptitudes/esquisses-echange-d-initiative.html`) ; sa lacune reste déclarée d'ici là.
- **Métamagie** : les 8 fiches `metamagic-*` comptées comme jouées en code (`APTITUDES_JOUEES_EN_CODE`, coverage.ts), ce que fait `ensorceleur.ts` depuis V4-134.
- **Tests** : `dernieresAptitudes.test.ts` (9), `paladin.test.ts` (4), `utilisationDObjetsMagiques.test.ts` (5), `sheetInitiative.test.ts` (+1), `srdPlayableData.test.ts` (Abjuration jouable).

## Limites

- Perception divine : « la présence de tout lieu ou objet consacré ou profané » n'est pas lue (le monde ne marque aucun lieu ainsi).
- Après la fusion : `ingest-srd` (Features, Feats), relevé de couverture régénéré.

## Vigilant : l'échange d'Initiative (17 décembre)

Choix de l'auteur (esquisse v2, `/mnt/project-files/dernieres-aptitudes/esquisse-vigilant-v2.html`) : en solo, une question juste après le jet d'Initiative, avec tous les alliés (un Neutralisé grisé) et « Garder » ; à la table, une fenêtre chez la personne qui a le don, puis une demande d'accord chez l'allié ; le MJ peut aussi échanger lui-même depuis la ligne.

- Noyau : `src/core/rules/vigilant.ts` (fenêtre, partenaires, échange, clés `vigilant:offre` et `vigilant:demande`).
- L'offre se pose à l'entrée au combat (`addEntityParticipant`), en solo comme à la table.
- Table : `vigilantTable.ts`, route `POST .../combats/[combatId]/vigilant`, vue joueuse (`vigilant` dans la vue du combat), migration `20261217120000_echange_d_initiative_vigilant.sql` (changement signé `initiative`, seulement avant le premier tour).
- Solo : `vigilantSolo.ts`, scène `vigilant`, route `POST /api/solo/vigilant` ; les plus rapides attendent la réponse ; un jet lancé sans réponse vaut « Garder ».
- Écrans : `QuestionVigilant.tsx`, `FenetreVigilant.tsx`, `VigilantMj.tsx`.

Complété le 17 décembre (« Compléter d'abord ») : la fenêtre de la joueuse marque un allié PNJ « le MJ répond » ; en solo, l'ouverture en embuscade pose aussi la question, et une phrase jouée sans réponse vaut « Garder ».
