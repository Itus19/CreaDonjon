# ☑ V4-271 — Les coutumes se voient et se vivent en partie (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-269 côté jeu : la personne qui joue voit les coutumes d'un pays, peut y manquer, et en subit les suites.

**À faire.** D'après les lignes directrices que V4-269 écrira ici : ce que portent les présents, les lieux nés des coutumes, la loi, la réaction à qui manque à l'usage (attitude, scandale, peine), « demander les coutumes », la page de la ville, la phrase du récit, le jeu sans IA. Tout écran nouveau passe par des esquisses (le fil choisit et code, l'auteur corrige après).

**Lignes directrices** (Fable, 30 décembre, d'après `specs/societes.md` §1.12 à §1.14).

Dans l'ordre :
1. **Le réglage `coutumes`** (discrètes, vivantes) dans les réglages de la partie ; *discrètes* par défaut, et tout ce qui suit ne s'active qu'en *vivantes*. Le réglage `langues` attend V4-287.
2. **La tenue** : `tenueDe(personne, ville, météo, fête)` pour les personnes calculées (pure, rien de gardé) ; pour le personnage, quatre faits déduits de son équipement, et le geste « Changer de tenue » (rangée d'action, esquisses d'abord). Aucun fait de tenue pour une personne mineure ou d'âge inconnu.
3. **`suiteDuManquement`** (`worldgen/coutumesEnVille.ts`), sur le modèle de `suiteDUneLiaison` : rien, regards, scandale, peine. Ne juger que les manquements du tableau du §1.12 ; un par commit, en commençant par la tenue (c'est le critère d'acceptation). L'excuse de l'étranger est un fait de la partie (une facette par ville), pas une donnée nouvelle.
4. **Les suites** passent par ce qui existe : `premierAbord`, un genre de haut fait de plus pour le scandale de coutume (`specs/reputation.md`), `reputation/justice.ts` pour la peine. La ligne de résultat (ADR 0146) prévient avant la peine.
5. **« Demander les coutumes »** : étendre aux pratiques (`custom:<pratique>`) ; quatre marquantes, plus celles auxquelles le personnage manque ; la seconde demande donne le reste et les fêtes.
6. **Les lieux** nés des coutumes (bains, champ des morts, maison des hôtes, champ clos), sur le modèle de `lieuxDuVice.ts`.
7. **Les fêtes dans la partie** : `fetesDeLAnnee` lue à la date du jour ; échoppes fermées, ardoise, foule, événement de la ville. À brancher sur `events.ts` et `cityWeeks.ts`, à relire avant de choisir l'endroit.
8. **Le rite d'hospitalité** (une demande), et le lien d'hôte comme fait de relation.
9. **Le récit et la plume** : trois coutumes, la fête du jour, la tenue de deux présents ; réglage des contenus matures coupé, les mêmes faits en une phrase sobre. Compter les mots ajoutés au cran de V4-17.
10. **Le bloc « Ville »** : valeurs en puces, coutumes groupées par cran, portraits, fêtes, fiche de singularité ; les trois champs écrits par le MJ, qui l'emportent partout. Esquisses d'abord, le fil choisit.

À ne pas faire : montrer un nombre ; juger ce que le moteur ne sait pas sans IA ; décrire un corps quand le réglage est coupé ; garder une tenue ailleurs que dans l'équipement.

**Sous-tâches Haiku** : libellés, planche du catalogue.

**Critères d'acceptation**
- [x] Dans un pays naturiste, le personnage habillé est remarqué, et dans un pays pudique le personnage nu encourt la peine de la loi (tests du noyau et du tour ; à voir à l'écran dans une vraie partie).
- [x] Le réglage des contenus matures coupé : les mêmes faits, dits sobrement.
- [x] Aucune coutume ne se montre en nombre.

**Dépend de.** V4-270.

**Ce qui a été fait** (31 décembre 2026).

Aucune migration : ce que la ville a vu du personnage vit dans l'état de la scène (champ facultatif `coutumes`), et « Annuler ce tour » le défait ; sa tenue vit dans son équipement et nulle part ailleurs. Au réglage « Coutumes » *discrètes* (défaut), rien ne change.

- **Les règles** (`worldgen/coutumesEnVille.ts`, `rules/tenue.ts`) : la tenue du personnage déduite de son sac ; celle d'une personne présente, jamais pour une personne mineure ou d'âge inconnu ; les fêtes du jour ; à quoi le personnage manque, et ce qui s'ensuit : rien, regards, excuse, scandale, avertissement, peine.
- **Le tour** (`services/coutumes.ts`) : « Je retire mes vêtements », « Je me couvre la tête », « Je range mes armes » changent l'équipement ; la ville relève un manquement par tour, une fois par jour chacun ; la peine passe par la même justice que l'ombre des lois. Le rite d'hospitalité s'offre, s'accepte, se refuse, et le lien d'hôte garde l'amitié.
- **Demander les coutumes** : quatre marquantes et celles auxquelles le personnage manque, puis le reste et les fêtes.
- **Les lieux** (`worldgen/lieuxDesCoutumes.ts`) : étuve, champ des morts (ou columbarium, tour, grève), maison des hôtes, champ clos. Deux sortes de lieux de plus, l'étuve et le lieu des morts ; à l'étuve, seul l'usage du bain juge.
- **Les fêtes** : dites au premier tour du jour, au récit et à la carte. Un jour chômé, marché et marchands ferment là où vendre est au moins mis au ban ; ailleurs on vend, et cela se remarque. Une carte ne propose pas la bête interdite là où la manger se punit.
- **L'écran** : la carte « Ta tenue et l'usage » en tête de « Ta réputation » (`CarteAGestes`), et dans le bloc « Ville » du MJ les valeurs en puces, les coutumes par jugement, le portrait, la tenue, les fêtes, ce que la ville a de propre ; le MJ écrit une coutume, un portrait, des fêtes, et ce qu'il écrit l'emporte partout. Pas d'esquisse : les formes existaient.

**Choix maison** (à régler au jeu). Un scandale refroidit de 8 pendant un jour, de 20 pendant sept ; on prévient une heure avant de punir une tenue ou une arme ; un pays ouvert excuse une fois qui n'y habite pas ; l'hôte y gagne 15 d'amitié et en perd 40 à être trahi ; un bâton n'est pas une arme visible ; un lieu de coutume demande cinq cents âmes, sauf celui des morts.

**Écarts.** Le scandale reprend le haut fait `profanation`, avec sa phrase à lui : un genre de plus demandait une migration. La garde ne vient que si la loi connaît un délit ; sinon une coutume « punie » fait scandale. Le lien d'hôte vit dans la partie, pas dans un bloc de relation.

**Limites.** « Vaut pour tout l'État » n'est pas fait : le MJ écrit chaque ville. La foule et l'événement de la ville ne changent pas un jour de fête : la fête est dite, elle n'est pas un événement de `events.ts`. Le premier tour d'un jour chômé, l'étal peut encore paraître ouvert (la fête se lit pendant ce tour). `foreign_tongue` attend V4-287 ; tuer qui se rend, le duel et les trophées ne sont pas jugés ; l'ivresse ne se lit que dans la phrase. Pas encore joué dans une vraie partie.
