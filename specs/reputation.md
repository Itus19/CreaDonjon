# La réputation du personnage

**Version :** 0.1 — 7 décembre 2026 (V3.2-165, ADR 0136)
**Demande de l'auteur** (6 et 7 décembre) : une réputation dans l'esprit de *Fable*. Les actes du personnage se savent et se propagent, rumeurs fausses comprises ; une ville ou une faction le juge. Choix de l'auteur : **les rumeurs vivent par ville et par faction, et l'on tire à la rencontre si un PNJ les a entendues** (option A). Ajout du 7 décembre : en entrant dans une ville nouvelle, la réputation précède **parfois** le personnage.

On reprend l'idée de *Fable*, pas son contenu : pas de jauge bien/mal unique, pas d'auréole. Chaque groupe juge selon ses convictions.

---

## 1. Les principes

1. **Un PNJ ne sait que ce qu'il a appris** (ADR 0122). Une ville n'a pas de jauge que chaque habitant lirait : elle a des rumeurs, plus ou moins répandues.
2. **Agrégat d'abord, matérialisé à la découverte** (ADR 0104). La rumeur vit au niveau de la ville ; c'est en rencontrant un PNJ qu'on tire, à graine fixe, s'il l'a entendue. Rien ne tourne en continu.
3. **Seul le haut fait est stocké.** La portée d'une rumeur, sa déformation, la renommée d'une ville se **recalculent** depuis les hauts faits, l'heure et les lieux (règle 16). Ce qu'un PNJ a retenu, lui, est figé dans `npc_knowledge` quand il l'apprend.
4. **Le moteur décide, l'IA raconte** (règle 8, ADR 0148). Le moteur lit l'acte sur la phrase et le résultat du tour, pose la gravité et tire le surnom ; l'IA ne propose plus rien (V4-23).
5. **Aucun nombre vers l'IA ni vers l'écran.** Portée, renommée et jugement sortent en bandes nommées (comme `specs/psyche-pnj.md` §1.5).

---

## 2. Le haut fait

Un acte notable du personnage, vu ou non. Table `pc_deeds` (V3.2-166, §8).

| Champ | Sens |
|---|---|
| `kind` | La nature, dans une liste fermée (§2.1) |
| `gravity` | `mineur`, `notable`, `marquant`, `legendaire` |
| `place_entity_id` | Où ; la ville s'en déduit (l'ancêtre du lieu qui porte un bloc `settlement`), jamais stockée |
| `occurred_hour` | L'heure de jeu absolue (même horloge que `life_agenda`) |
| `witness_ids` | Les présents à fiche qui l'ont vu ; `anonymous_witnesses` compte les figurants sans fiche |
| `victim_entity_id`, `faction_entity_id` | Qui l'a subi, et sa faction (`member_of`) quand elle existe |
| `named` | Les témoins savent-ils qui est le personnage (il s'est présenté, on l'a nommé) |
| `is_true` | Faux pour une rumeur inventée (`npc_rumour`, ADR 0122) qui entre dans la même réserve |
| `summary` | La phrase du moteur, d'après un gabarit par nature (jamais le texte de l'IA) |
| `origin`, `source_event_id`, `proposal_id` | `engine` ou `ai` ; le tour qui l'a créé (« Annuler ce tour » le retire) |

### 2.1 Les natures

`meurtre`, `agression`, `vol`, `escroquerie`, `menace`, `trahison`, `profanation`, `sauvetage`, `guerison`, `charite`, `protection`, `service_rendu` (quête accomplie), `complot_dejoue` (intrigue), `clemence` (épargner un vaincu), `liberation` (captifs), `monstre_vaincu`, `prodige` (sort lancé en public), `humiliation` (bagarre gagnée, affront public).

Chaque nature porte, en données pures (`src/core/reputation/natures.ts`) :
- un **vecteur de valeurs** sur les sept pôles de `worldview` (un meurtre heurte `miséricorde`, un vol `ordre` et `honneur`, une charité plaît à `collectif`…) et sur les centres d'intérêt des normes de ville (`regime.norms`) ;
- les **axes d'attitude** qu'elle touche chez qui l'apprend (peur, respect, confiance, amitié), avec leur sens ;
- la **gravité par défaut**.

### 2.2 D'où viennent les hauts faits

- **Le moteur, sans IA** : un coup du personnage qui met quelqu'un à terre (V3.2-166 : `meurtre` s'il a ouvert le combat, `victoire` s'il se défendait, `monstre_vaincu` pour une créature sans fiche) ; plus tard, un vol réussi vu (Escamotage) ou raté ; une quête accomplie ; une intrigue déjouée ; un sort lancé devant des présents ; un captif libéré.
- **Les gestes de la phrase** (V4-23, `src/core/psyche/gestesDuTour.ts`) : un lexique fermé reconnaît le geste, le jet du tour en décide l'issue, la table dit la nature et la gravité. Un geste sans destinataire sûr ne compte pas.
- **Les témoins** l'apprennent aussitôt : `npc_knowledge`, source `observation`, liée au tour.

---

## 3. La rumeur dans une ville

Une rumeur est la diffusion d'un haut fait dans un **porteur** : une ville, ou une faction. Elle n'est pas stockée : `src/core/reputation/rumeur.ts` la calcule.

### 3.1 La portée dans la ville du haut fait

La **portée** est la part de la population qui l'a entendue, de 0 à 1.

- Elle monte vite puis plafonne : `portée(t) = plafond × (1 − e^(−t/τ))`, `t` en heures depuis l'acte.
- Le **plafond** dépend de la gravité (mineur 0,15 ; notable 0,4 ; marquant 0,8 ; légendaire 1) et des témoins (un témoin seul divise par deux ; cinq et plus, plein effet).
- `τ` dépend de la taille : un hameau sait tout en quelques heures, une capitale en quelques jours.
- Elle **s'éteint** ensuite : demi-vie d'une semaine (mineur), d'un mois (notable), de six mois (marquant) ; une légende ne s'éteint pas.
- Sans témoin, pas de rumeur : le haut fait existe, personne ne le sait (sauf si une victime survit et parle : elle compte comme témoin).

### 3.2 Le voyage

- Vers une autre ville, par l'arbre des lieux (`distanceEnSauts`, V3.2-35) : un délai d'un à deux jours par saut, une portée divisée par deux par saut. Quand la carte relie les deux villes, le délai est celui des routes et un saut vaut 36 heures de chemin (V4-46, `vie-du-monde.md` §8.1).
- Notable : les voisins seulement ; marquant : la région (trois sauts) ; légendaire : partout. Mineur : ne quitte pas la ville.
- **Une faction** l'apprend de ses membres : si la victime ou un témoin en est membre, la faction porte la rumeur avec une portée haute (0,8) après un jour, dans toutes les villes où elle a des membres.

### 3.3 La déformation

Tirée à graine fixe (haut fait, porteur) ; plus probable loin de la source et quand les témoins sont peu nombreux. Liste fermée :
- `exageree` (la gravité racontée monte d'un cran) ; `attenuee` ;
- `mauvais_coupable` (« un étranger ») : le PNJ ne relie pas l'acte au personnage ;
- `mobile_invente` (« pour de l'argent », « par vengeance ») ;
- `fidele`.

La version racontée est une phrase du moteur (gabarit par nature et par déformation). La véracité reste connue du MJ.

---

## 4. La rencontre

À chaque tour, pour chaque PNJ à fiche de la pièce (même moment que `observePcAtSight` ; la portée monte avec le temps, un PNJ revu plus tard peut avoir entendu entre-temps), pour chaque rumeur de sa ville et de ses factions qu'il ne sait pas déjà :

1. **A-t-il entendu ?** Tirage à graine fixe (PNJ, haut fait) contre `portée × bavardage`. Le bavardage vient de l'archétype de vie (V3.2-37) : aubergiste, marchand, garde, prêtre entendent davantage ; ermite, érudit moins.
2. **Relie-t-il l'acte au personnage ?** Oui si la rumeur nomme le personnage (`named`) ou le décrit (apparence vue), non pour `mauvais_coupable`.
3. Ce qu'il a entendu entre dans `npc_knowledge` (source `rumour`, `is_true` gardé, `claim` = la version racontée).
4. **Il juge** : le produit du vecteur de valeurs de la nature par ses pôles `worldview` (à défaut, les normes de la ville) donne le signe ; la gravité racontée donne l'ampleur (barème de §1.5 de la psyché). Un souvenir `attitude_events`, origine `system`, résumé « A entendu dire que… », amorti comme les autres.
5. `known_as` (« celui qui a tué le garde ») quand il relie l'acte au personnage.

Le même PNJ a toujours entendu, ou non, la même rumeur.

### 4.1 La réputation qui précède

En entrant dans une ville en venant d'ailleurs (passer d'une rue à une taverne de la même ville n'est pas arriver ; une fois par jour d'arrivée), le moteur regarde les rumeurs qui y sont arrivées. Si l'une a une portée d'au moins « on en parle », il tire à graine fixe (ville, haut fait) si elle **se manifeste dès l'arrivée** : un garde qui dévisage, un aubergiste qui sait déjà le nom, des murmures. Une chance sur trois environ pour une rumeur répandue, jamais plus d'une manifestation par arrivée, jamais quand rien n'est arrivé. La narration le reçoit comme un fait établi de l'arrivée, avec la version racontée.

---

## 5. La renommée et le jugement d'un porteur

- **Renommée** : `1 − Π(1 − portée_i × poids_gravité_i)`, en bandes : `inconnu` (< 0,1), `on_en_parle`, `connu`, `celebre`, `legendaire` (≥ 0,85).
- **Jugement** : la moyenne des jugements des rumeurs, pondérée par leur portée, d'après les normes de la ville ou les convictions de la faction : `adore`, `admire`, `partage`, `craint`, `meprise`, `deteste`. Calculé, jamais stocké.

---

## 6. Ce qui part au prompt

- **Secrets du MJ** (ADR 0117, règle 11) : ce que chaque présent a entendu, vrai ou faux, avec sa source ; déjà fait par `knowledgeSecrets` (ADR 0122). Encadré (règle 10).
- **Contexte public de la scène** : une ligne « la rue » (V3.2-170) : ce que la ville pense, en bandes, et le surnom quand il existe ; à l'arrivée, la réputation qui précède (§4.1).
- **Jamais** une portée, une graine, un chiffre.

---

## 7. Ce que voit la personne qui joue

Seulement ce que le personnage a **entendu dire de lui** : une rumeur racontée devant lui, un PNJ qui l'a reconnu, la réputation qui l'a précédé. Une facette de la ville, `rumour:<deed_id>` dans `entity_facet_discoveries` (aucune table de plus), avec la version entendue. L'écran (V3.2-169) montre par ville et faction la renommée telle qu'il la devine et ce qu'il a entendu, déformations comprises. Jamais la véracité ni la portée (règle 5).

---

## 8. Données

| Table | Ticket | RLS |
|---|---|---|
| `pc_deeds` | V3.2-166 | MJ du monde ou de la partie seulement, lecture et écriture ; aucune mise à jour ; retrait par « Annuler ce tour » |
| `ai_proposals.kind` + `set_deed` | V3.2-166 | inchangée |
| `pc_titles` (surnom par ville) | V3.2-170 | MJ seulement ; lisible des joueurs une fois entendu, par la facette `title:<id>` de la ville |

Aucune table pour les rumeurs, la renommée ni le jugement : ils se recalculent (règle 16).

**Coût** (`docs/QUOTAS.md`) : une lecture des hauts faits de la partie à l'arrivée dans une ville et à une rencontre (une partie solo en compte quelques dizaines) ; une écriture par haut fait ; par PNJ rencontré qui a entendu, une écriture groupée de savoir et un souvenir. Aucun sondage, aucun temps réel.

---

## 9. Le savoir comme monnaie (V4-275)

Ce que le personnage apprend se donne ou se vend à qui le cherche ; le renom gagné auprès d'un groupe s'y dépense. Noyau : `src/core/reputation/savoirVendu.ts` ; en jeu : `src/server/services/monnaieDuSavoir.ts`. Chaque chiffre est un choix de la maison.

- **Un fait** est une chose que le moteur tient déjà et que le personnage sait : un secret percé, un tort et son auteur, une nouvelle pas encore arrivée, un lieu ou un artefact situé, la version vraie d'un récit disputé, un trafic. Jamais un texte de l'IA.
- **Qui le cherche** se calcule et ne se dit pas d'avance (règle 5) : la victime et sa maison, un rival, une institution, une faction, la garde, un temple, une bande, les marchands, les gens de métier. « J'ai quelque chose pour toi » montre tous les faits connus, à tout le monde ; c'est la réponse qui apprend si la personne est preneuse.
- **Le prix** : de 1 à 3 selon le groupe, 5 po par point pour qui paie en pièces (victime, rival, bande, marchands), un point de renom par point pour les autres. Un secret perd la moitié de sa valeur en 91 jours, une nouvelle vaut selon l'avance qu'elle garde, et chaque autre groupe déjà informé ôte quatre dixièmes. Le même groupe n'achète jamais deux fois ; un membre des siens refuse et prévient la personne visée.
- **Les suites** : l'acheteur sait désormais le fait. La personne vendue l'apprend ou non, à graine fixe (de 30 à 70 % selon le groupe) ; si oui, c'est une trahison, donc un tort, et peut-être une intrigue.
- **Le renom** (`renomAupresDe`) ne se stocke pas (règle 16) : les ventes, plus les hauts faits envers les siens, moins ce qui est dépensé.
- **« Demander une faveur »** : une adresse (1), un secret du groupe (2), une recette (3), faire classer une affaire (3). Une même personne n'accorde jamais plus de 5 en tout.
- **Une recette** est un objet magique commun ou peu commun : le personnage en trouve alors toujours les matières chez un marchand. Elle ne dispense ni des outils, ni de la maîtrise, ni du temps.
- **Un enseignement** (coût 5) se demande dans un jeu de règles sans classes (V5-29) : la personne enseigne ensuite ce qu'elle sait sans rien demander, même si elle n'aimait pas le personnage. Avec les règles de 2024, la demande ne paraît pas ; le rite d'accueil attend V4-269.

Le registre (`scene_states.state.savoir` : ventes, dépenses, recettes) part avec la scène : « Annuler ce tour » le rend, et il disparaît à la mort du personnage.

---

## 10. Critères d'ensemble

- [ ] Un meurtre vu sur la place d'un bourg est su d'une grande partie du bourg en deux jours ; un larcin vu d'un seul témoin reste confidentiel.
- [ ] Une même graine donne les mêmes rumeurs, déformations, rencontres et arrivées.
- [ ] Un prêtre attaché à la miséricorde et un mercenaire attaché à la force jugent le même meurtre en sens contraire.
- [ ] En entrant dans une ville où une rumeur forte est arrivée, la réputation précède parfois le personnage ; jamais dans une ville où rien n'est arrivé.
- [ ] La personne qui joue ne lit jamais une rumeur que son personnage n'a pas entendue, ni une portée, ni une véracité.
