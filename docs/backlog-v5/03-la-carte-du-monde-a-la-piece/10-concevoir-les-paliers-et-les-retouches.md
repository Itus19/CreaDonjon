# ☐ V5-10 — Concevoir les cinq paliers et les retouches du MJ : ADR, spécification, esquisses · `M` · sans modèle IA · Modèle conseillé : Fable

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
- [ ] ADR proposé, spec écrite, lignes directrices posées dans les tickets.
- [ ] Les esquisses sont dans les fichiers du projet, et le choix de l'auteur est noté ici.
- [ ] Les deux points des retouches sont posés à l'auteur en une carte.

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
