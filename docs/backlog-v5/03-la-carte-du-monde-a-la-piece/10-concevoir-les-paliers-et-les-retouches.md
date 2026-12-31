# ☑ V5-10 — Concevoir les cinq paliers et les retouches du MJ : ADR, spécification, esquisses · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** La carte se parcourt aujourd'hui par deux vues qu'un bouton alterne, et il n'y a rien entre la cellule de 40 km et la ville (`docs/audit/2026-12-30-generation-de-carte.md` §4.5, §4.6, §4.8). Avant qu'Opus code, il faut un modèle commun : cinq paliers (Monde, Contrée, Ville, Lieu, Pièce), une seule règle de tirage, une seule mécanique de retouche. Choix de l'auteur (30 décembre) : des paliers, pas un zoom continu ; Azgaar pour la terre seule.

**À faire.**
- Un ADR qui étend l'ADR 0132 à toutes les échelles : tirage à la demande, à graine fixe, depuis le palier du dessus et le wiki ; rien de tiré n'est stocké ; seules les retouches le sont ; le wiki l'emporte ; le serveur n'envoie que le connu.
- `specs/generation-du-monde.md`, section nouvelle : la maille de chaque palier, ce qu'il reçoit du dessus, ce qu'il rend au dessous, comment ses bords se raccordent aux voisins.
- La contrée : la suite des bâtisseurs (terrain, occupation du sol, villages et hameaux, chemins, lieux connus de la simulation), leurs entrées, leurs cibles de réglage (combien de hameaux pour mille âmes rurales, quelle part de champs selon la fertilité), leur budget.
- Les retouches : le format d'une retouche par palier, le bloc réservé au MJ qui les range, et les deux points à trancher par l'auteur (ce que la simulation fait d'une ville retirée ; le sort d'une carte réimportée).
- Vérifier le lien entre l'empreinte d'un bâtiment et le plan de ses pièces, et dire comment les emboîter.
- Esquisses de l'écran : le sélecteur de palier dans l'onglet Carte, le passage d'un palier à l'autre, le mode retouche du MJ. Une forme de `specs/grammaire-des-mecaniques.md` si elle convient.
- **Regarder les six générateurs de watabou** (watabou.github.io, piste de l'auteur du 30 décembre) : Realm pour la contrée, Village, City, Cave/Glade, Dungeon, Dwelling pour l'intérieur d'un bâtiment. Ils couvrent nos paliers un par un. Seule une ancienne version de City est en code ouvert (GPL-3.0, déjà portée chez nous) ; les autres sont gratuits à l'usage mais fermés, donc on ne les embarque pas. À en tirer : la méthode et le rendu, comme références pour les bâtisseurs de V5-11, les villages de V5-13 et l'emboîtement des pièces ; et dire si un import de leur export JSON (City, Village, Dungeon) vaut un ticket pour le MJ, à côté de V5-14.
- Évaluer `maphub` (voluminor, MPL-2.0), qui réécrit plusieurs de ces générateurs : qualité, langage, ce qu'on pourrait en reprendre. Toute dépendance passe par `docs/SECURITE.md` §6 et le oui de l'auteur.
- Un bloc « Lignes directrices » dans V5-11 à V5-14.

**À lire aussi** (V4-291, 30 décembre). Un niveau de donjon est un **Lieu** de plus, relié au précédent par un escalier, et ses salles sont des **Pièces** (`specs/histoire-du-monde.md` §32.2) : la règle des paliers doit le couvrir sans sixième palier.

**Critères d'acceptation**
- [x] ADR proposé, spec écrite, lignes directrices posées dans les tickets.
- [x] Les esquisses sont dans les fichiers du projet, et le choix de l'auteur est noté ici.
- [x] Les deux points des retouches sont posés à l'auteur en une carte.

**Dépend de.** Rien.

**Ce qui a été fait** (31 décembre 2026, docs seulement, aucun code).
- **ADR 0222** (proposé) : cinq paliers, une règle ; l'unité de tirage ne dépend pas de la vue ; les bords se raccordent par une identité partagée ; une page fixe sa place ; un bloc `map_edits` pour les retouches, ancrées à un endroit ; une version de tirage par palier et des retouches orphelines montrées au MJ ; un niveau de donjon est un Lieu.
- **`specs/generation-du-monde.md` §12** : le tableau des paliers, la contrée (quadrillage d'un kilomètre, sept bâtisseurs, leurs raccords, les cibles de réglage, le budget, ce que le personnage connaît), le site rendu à la ville, le format des retouches, l'emboîtement des pièces, l'écran, les générateurs de watabou.
- **L'empreinte et les pièces, vérifié dans le code** : `batimentsDesLieux` ne regarde pas la taille du bâtiment (sauf pour un temple) et `drawSpacePlan` tire les dimensions dans la fourchette du gabarit sans connaître le bâtiment. Les deux ne se parlent pas : la règle d'emboîtement est au §12.6, à coder dans V5-13. Lu, pas mesuré sur un tirage.
- **Esquisses** : `/mnt/project-files/carte-paliers/esquisses.html` (et `.png`). Parcours : A (fil d'Ariane de lieux nommés), B (échelle à cinq crans), C (vignette du palier du dessus). Retouches : R1 (outil « Carte » de la barre du plan et liste des retouches, forme §2.3 de la grammaire), R2 (menu sur la chose touchée). **Choix : A et R1**, pris par le fil d'après l'autonomie du 27 décembre ; l'auteur corrige après coup.
- **Les deux points des retouches** posés à l'auteur en une carte dans le fil « V5-10 Concevoir la carte ». Défaut écrit dans l'ADR et dans V5-14 en attendant : une ville retirée devient une ruine datée, une carte réimportée garde le monde et ses retouches.
- **watabou** : rien n'est embarqué ; ce qu'on retient par palier est au §12.8. Import de leurs fichiers : non pour City et Village, oui pour Dungeon (ticket V5-63, petit, après V5-14).
- **`maphub`** : ce n'est pas une réécriture mais la version web compilée de watabou, modifiée ; sa licence MPL-2.0 ne peut pas couvrir un code jamais ouvert. On n'en reprend rien. Son dossier `src/js` n'a pas été lu fichier par fichier.
- **Lignes directrices** posées dans V5-11, V5-12, V5-13 et V5-14.
