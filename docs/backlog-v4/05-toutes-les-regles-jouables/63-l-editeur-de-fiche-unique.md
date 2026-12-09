# ☐ V4-63 — L'éditeur de fiche unique : créer et modifier ses règles, toutes familles · `L` · sans modèle IA · Modèle conseillé : Opus (noyau et route ; lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut créer ses propres règles : sorts, dons, sous-classes, objets, créatures, puis ses classes. Il a choisi (9 décembre) de restructurer d'abord toutes les fiches (V4-55 à V4-60), et de bâtir l'outil ensuite, « pour le faire au mieux » : toutes les formes sont alors connues, et l'outil se fait une fois. Aujourd'hui il y a cinq formulaires et un éditeur de briques (`components/rules/`), et rien pour une espèce, un objet magique, une classe ou une créature. Une fois le ticket fait :
- un seul éditeur crée et modifie une fiche de n'importe quelle famille, dans la variante d'un monde ;
- ce qu'une règle fait se saisit avec les briques communes, sans JSON ;
- les cinq anciens formulaires ont disparu.

**À faire.**
- **Lire d'abord** : `specs/editeur-de-fiche.md` §4 (la forme de l'éditeur et ses lignes directrices), §5 et §6 ; ce que chaque ticket de V4-55 à V4-60 a listé dans « Ce qui a été fait » pour l'éditeur ; `.claude/rules/interface.md` ; `docs/CHARTE-UI.md` §9.
- **Esquisses d'abord**, et le choix de l'auteur avant tout code d'écran : la coquille (identité, blocs, aperçu, état jouable), l'ajout d'une brique d'effet, la saisie d'une portée, d'une zone et d'une durée.
- **La coquille et le registre d'éditeurs de bloc** : sortir les pièces de `PlayableBricksEditor` sans changer leur comportement ; un champ de saisie par primitive.
- **Une route d'enregistrement et un constructeur pur** dans le noyau, à la place des `homebrew*.ts` (tests d'abord). Créer écrit dans la variante active ; modifier une fiche héritée écrit une surcharge par bloc ; jamais dans l'officielle, vérifié par le serveur (règle 18).
- **Brancher les familles une à une**, dans l'ordre : sorts ; dons, aptitudes et états ; sous-classes ; espèces et historiques ; objets ; créatures ; puis la classe entière, en dernier. À chaque famille branchée, son ancien formulaire et sa route sont supprimés.
- **Garder** les citations de passages (V3.1-132) et le bouton « Proposer depuis le texte » (V3.2-270) ; l'éditeur marche sans modèle d'IA.
- Dire ce que l'éditeur consomme (`docs/QUOTAS.md`) ; mettre le catalogue à jour.

**Découpage conseillé** : une PR pour la coquille et les sorts, puis une PR par famille. Si le ticket se révèle trop gros, il se coupe par famille aux numéros libres suivants.

**Sous-tâches Haiku** : reporter les libellés dans `messages/` ; mettre à jour les planches du catalogue ; vérifier qu'aucun texte hors SRD n'entre dans Git.

**Critères d'acceptation**
- [ ] L'auteur a choisi les esquisses.
- [ ] L'éditeur crée, sans JSON, un sort jouable avec au moins deux briques différentes, un don avec un prérequis, une sous-classe dont les aptitudes apparaissent au bon niveau à la création de personnage, un objet magique à charges qui lance un sort, et une créature avec une action.
- [ ] Il modifie une fiche du SRD en surcharge dans la variante du monde ; l'officielle est intacte, et le serveur refuse d'y écrire.
- [ ] L'aperçu est le vrai rendu de la fiche.
- [ ] Les cinq formulaires `CreateHomebrew*Form` et leurs routes sont supprimés.
- [ ] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-55 à V4-60 (toutes les fiches restructurées) et V4-61.

**Ce qui a été fait** (à remplir à la clôture).
