# ☑ V4-151 — Les mots de pouvoir jouables et la seconde cible du Verbe de la création · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le barde de niveau 20 a mot de pouvoir guérisseur et mot de pouvoir mortel toujours préparés (V4-145), mais ces sorts n'ont pas de briques, et le Verbe de la création leur donne une seconde cible à 3 m de la première. Sorti de V4-145.

**À faire.**
- **Une brique « selon les points de vie de la cible »** (règle des trois : mot de pouvoir étourdissant 150, mortel 100, et les effets de monstres qui le disent) : la cible à N points de vie ou moins subit l'effet, sinon l'autre branche (12d12 psychiques pour le mortel ; pour l'étourdissant, le SRD 5.2.1 dit « sa Vitesse est de 0 jusqu'au début de votre prochain tour », c'est ce qui est joué).
- **Mot de pouvoir guérisseur** : tous les points de vie rendus, la fin de Charmé, Effrayé, Paralysé, Empoisonné et Étourdi, et se relever par sa Réaction.
- **La seconde cible du Verbe de la création** : quand le barde lance l'un des deux, une seconde créature à 3 m de la première, en solo par la phrase, à la table d'après le choix de plusieurs cibles de V4-144.
- Retirer la lacune `V4-151` de `bard-words-of-creation` dans `data/srd/playable-2024.json`.

**Critères d'acceptation**
- [x] Les trois mots de pouvoir se jouent en solo et à la table ; le relevé les donne jouables.
- [x] Un barde de niveau 20 lance mot de pouvoir mortel sur deux gobelins à 3 m l'un de l'autre : les deux meurent.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-145, V4-120 (le sort joué par l'exécuteur unique), V4-144 (plusieurs cibles à la table).

## Ce qui a été fait

Sur la branche de V4-145 (PR 331), à la demande de l'auteur (« Compléter d'abord », 12 décembre). Esquisse A choisie par l'auteur le 12 décembre (`/mnt/project-files/barde-complet/esquisses-mots-de-pouvoir.html`).

- **Noyau** (`triggers.ts`, `effectList.ts`) : la brique `hp_threshold` (« selon les points de vie de la cible » : `max`, `on_under`, `on_over`), lue dans les nombres de la cible (`hp.current`) ; PV inconnus, aucune branche, rien d'inventé. `kill` : la cible meurt, résolue en dégâts mortels (`lethal`) sans type, qui vident PV temporaires et PV et passent le maximum (un PJ meurt sur le coup, sans règle de chute à 0 PV qui le retienne). `heal.full` : tous les PV rendus, d'après le maximum de la cible. Les branches du seuil sont parcourues partout où celles d'une sauvegarde le sont (dés partagés, critique, lecture des briques). Genre de sort `threshold` (`spellCast.ts`).
- **Données** (`spell-effects-2024.json`, nouveau champ `payload` : une charge déjà en forme 2, lue par l'import) : Mot de pouvoir mortel (100 PV, sinon 12d12 psychiques), étourdissant (150 PV : Étourdi, sauvegarde de Constitution au DD du lanceur à la fin de chacun de ses tours ; sinon Vitesse 0 jusqu'au début du prochain tour du lanceur), guérisseur (tous les PV ; Charmé, Effrayé, Paralysé, Empoisonné, Étourdi levés ; À terre levé, le moteur relève la cible).
- **Verbe de la création** (`motsDePouvoir.ts`) : une seconde cible pour Mot de pouvoir guérisseur et mortel, à 3 m au plus de la première quand le plan les place ; joué en code, sa lacune retirée de `playable-2024.json`.
- **Solo** (`soloSpells.ts`) : les mots se jouent par l'exécuteur avec les PV des lignes de combat ; la seconde créature nommée dans la phrase est prise sous le Verbe, refusée au-delà de 3 m. Étourdi et Vitesse 0 sont posés comme effets qui durent.
- **Table, esquisse A** : bouton « Prononcer ▸ » dans la rangée d'initiative (et « Lancer » sur la fiche), qui ouvre l'outil de dés ; sous le Verbe, « Cibler » coche deux cibles au plus (`ciblesMax`). Route : jet ciblé `spell_effect` (MJ et joueuse), le serveur revérifie le nombre et les 3 m ; Mot de pouvoir guérisseur garde « Soin ▸ » et passe par le même chemin. Étourdi tenu par `poserTenues`. Catalogue : section `des` de `Ecrans.dc.html`.
- Pas de migration. Après fusion : réimport des sorts (`--only=Spells`, pour les trois charges) en plus de Features, Subclasses, Classes.

## Complété ensuite (même PR, « Compléter d'abord »)

- **Les PNJ et les monstres prononcent Mortel et Étourdissant** (la liche, le glabrezu) : `sortsJouables` les admet ; le PNJ ignore les PV de sa cible et vaut Mortel à ses 12d12 (78), Étourdissant passe d'abord tant que la cible n'est pas étourdie. `resoudreSortDePnj` lit les PV de chaque cible (`CibleDeSort.pv`) et rend `motDePouvoir` (dégâts résolus, effets posés). En solo, la mort passe par les dégâts massifs ; Étourdi tenu avec sa sauvegarde de Constitution ; Vitesse 0 posée jusqu'au prochain tour du lanceur. Même chose à la table, par l'action du monstre.
- **Se relever par sa Réaction** : `remove_condition` gagne `reaction` (vocabulaire) ; `trancherLesRelevers` (serveur) relève la cible à terre dont la Réaction est libre et la date, la laisse à terre sinon, ne fait rien si elle est debout. Solo et table.
- **Mot de pouvoir guérisseur lancé par un PNJ** (« Compléter d'abord » encore) : aucune créature du SRD ne l'a, mais un PNJ maison qui l'aurait le prononce en solo, par son action, sur l'allié le plus mal en point, lui compris (tombé à 0 PV et encore au combat, ou à la moitié de ses PV ou moins) : `lancerUnSoinTotal`. À la table, l'action du monstre le joue sur sa cible.

## Limites

- Le chemin de la table n'a pas encore de test contre la vraie base : les trois fiches n'y seront qu'après le réimport ; noyau, solo et outil de dés sont testés.

