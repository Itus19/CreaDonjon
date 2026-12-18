# ☐ V4-197 — Les 36 sous-classes du Manuel jouables à 100 %, en solo comme à la table · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur du 18 décembre 2026 : « rends aussi jouables à 100 % les sous-classes de mon manuel ». Les douze classes du SRD sont jouables de bout en bout avec leur sous-classe du SRD (V4-70 à V4-173), mais les 36 sous-classes du Manuel des joueurs 2024 importées dans « DnD 2024 » (V4-53, V4-62) n'ont que leur fiche : le moteur ne les joue pas. Une fois le ticket fait, chacune se joue du niveau 3 au niveau 20, en solo comme à la table, et un relevé de la variante le dit à 100 %.

**État mesuré le 18 décembre** (relevé de `assembleCoverage` lancé en lecture seule sur « DnD 2024 », une trentaine de lectures) : **0 sous-classe jouable sur 36** ; 176 aptitudes de sous-classe, dont **18 jouables** (presque toutes des listes de sorts toujours préparés, plus Briseur de sorts, Créatures fantasmagoriques, Maître télékinétique) et **158 à rendre jouables**.

| Classe | Sous-classes du Manuel | Aptitudes jouables |
|---|---|---:|
| Roublard | Âme acérée, Arnaqueur arcanique, Assassin | 0 / 11 |
| Paladin | Serment de gloire, de vengeance, des Anciens | 3 / 16 |
| Barde | Collège de la danse, de la vaillance, de la séduction | 0 / 8 |
| Guerrier | Chevalier occulte, Maître de guerre, Soldat psi | 1 / 18 |
| Druide | Cercle de la lune, des astres, des mers | 2 / 15 |
| Barbare | Voie de l'arbre-monde, du cœur sauvage, du zélateur | 0 / 14 |
| Clerc | Domaine de la guerre, de la lumière, de la ruse | 3 / 15 |
| Ensorceleur | Sorcellerie aberrante, mécanique, sauvage | 2 / 16 |
| Magicien | Abjurateur, Devin, Illusionniste | 2 / 15 |
| Moine | Credo de l'ombre, de la miséricorde, des éléments | 0 / 15 |
| Occultiste | Protecteur archifée, céleste, Grand Ancien | 3 / 17 |
| Rôdeur | Belluaire, Traqueur des ténèbres, Vagabond féerique | 2 / 16 |

**Deux trous de données à combler d'abord.** L'Arnaqueur arcanique n'a qu'une aptitude rattachée (ses sorts) et le Collège de la séduction aucune : ce sont les deux fiches saisies à la main en septembre puis remplacées par l'import (V4-62), et la conversion de V4-57 n'a pas recréé leurs aptitudes. Les compléter dans `regles-personnelles/sous-classes-mdj-2024.json` au format v2 (`subclass_features` en renvois `{feature, level}`), puis réimporter. Les aptitudes de la Séduction saisies à la main portaient des briques jouables (V4-53) mais ne sont plus dans « DnD 2024 » : les chercher dans `regles-personnelles/sauvegardes/sauvegarde-fiches-maison-remplacees-v4-62.json` et dans le ruleset maison avant de les ressaisir.

**À faire.**
- **Lire d'abord** : le skill `saisir-regles`, `specs/ruleset-personnel.md` §1 et §3, le catalogue de briques (V4-54) et le ticket « complet » de la classe visée (V4-70, 125, 129, 130, 134, 136, 145, 146, 167, 171, 172, 173) : chacun dit quelles briques et quels services existent déjà pour cette classe.
- **Un relevé pour la variante.** `scripts/couverture-srd.ts` ne lit que la base officielle. Lui ajouter `--ruleset=<id>` : pour un ruleset personnel, il écrit son rapport **hors de Git** (`data/personnel/couverture-<ruleset>.md`), puisque les noms et lacunes de ces fiches sont du contenu personnel. C'est la mesure de fin de chaque lot.
- **Rendre jouables les 158 aptitudes**, une classe par PR, dans l'ordre de priorité de l'auteur (10 décembre) : roublard, paladin, barde, guerrier, druide, puis barbare, clerc, ensorceleur, magicien, moine, occultiste, rôdeur. Pour chaque aptitude : d'abord une brique existante posée dans les blocs typés de la fiche (`modifiers`, `choices`, `granted_spells`, `feature_activation`, effets du vocabulaire unique de V4-61) ; seulement si aucune ne suffit, une brique générique nouvelle dans `src/core` (tests d'abord, données inventées), jamais un code propre à une aptitude quand une brique peut servir à trois.
- **Les pièces lourdes repérées**, à concevoir avant de coder (une note d'ADR si le choix engage le reste) : les manœuvres et dés de supériorité du Maître de guerre ; les dés psioniques (Soldat psi, Âme acérée, Sorcellerie aberrante) comme ressource partagée ; le compagnon primitif du Belluaire (s'appuyer sur la créature convoquée de V4-117 et le compagnon joué de V4-177) ; la table Bouffée de sorcellerie sauvage (table tirée G4 de V4-114) ; la Carte et la Forme stellaires ; les formes du Cercle de la lune (profil de Forme sauvage de V4-157) ; Présage et Troisième œil du Devin (dés gardés et substitués) ; le Vœu d'hostilité, l'Ange vengeur et les auras de serment (aura de V4-131) ; l'Égide arcanique.
- **La mécanique reste hors de Git.** Les blocs de ces fiches vivent en base et dans `data/personnel/` (ou `regles-personnelles/` du dossier du projet), importés par `importer-regles-personnelles.ts` ; dans Git n'entrent que le moteur générique, ses tests sur données inventées, et au besoin des clés dans `APTITUDES_JOUEES_EN_CODE`.
- **Interface.** Toute interface neuve à la table (choisir une manœuvre, dépenser un dé psionique, tirer la Bouffée) passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit, comme pour les classes du SRD.

**Sous-tâches Haiku** : relancer le relevé de la variante après chaque lot et rendre le compte par classe ; vérifier que `git status` ne montre aucun fichier de `data/personnel/`.

**Critères d'acceptation**
- [ ] L'Arnaqueur arcanique et le Collège de la séduction ont toutes leurs aptitudes rattachées dans « DnD 2024 ».
- [ ] Le relevé de la variante donne les 36 sous-classes jouables à 100 %, ou nomme chaque morceau sorti en ticket.
- [ ] Roublard : un Assassin, une Âme acérée et un Arnaqueur arcanique de niveau 17 jouent chacun un combat solo qui sollicite leurs aptitudes de sous-classe.
- [ ] Paladin : idem pour les trois serments au niveau 20.
- [ ] Barde : idem pour les trois collèges au niveau 14.
- [ ] Guerrier : idem pour les trois sous-classes au niveau 18.
- [ ] Druide : idem pour les trois cercles au niveau 14.
- [ ] Barbare, clerc, ensorceleur, magicien, moine, occultiste, rôdeur : idem au plus haut niveau d'aptitude de chaque sous-classe.
- [ ] À la table, chaque aptitude qui se déclenche ou se dépense a son geste (bouton, pastille ou réponse), aux esquisses choisies par l'auteur.
- [ ] Aucun contenu de règles hors SRD n'entre dans Git.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-53, V4-57, V4-62 (faits) ; les tickets « classe complète » de chaque classe (faits). Rien ne bloque le premier lot.

**Ce qui a été fait.** —
