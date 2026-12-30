# ☐ V4-271 — Les coutumes se voient et se vivent en partie (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Dans un pays naturiste, le personnage habillé est remarqué, et dans un pays pudique le personnage nu encourt la peine de la loi (tests du noyau, puis à l'écran).
- [ ] Le réglage des contenus matures coupé : les mêmes faits, dits sobrement.
- [ ] Aucune coutume ne se montre en nombre.

**Dépend de.** V4-270.

**Ce qui a été fait** (à remplir à la clôture).
