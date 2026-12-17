# ☑ V4-95 — Malédictions, objets maudits, et identifier un objet magique · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** V4-59 rend jouable ce qu'un objet magique **fait**. Deux règles communes restent sans ticket : comment un personnage **apprend** ce qu'un objet fait, et les malédictions. Une fois le ticket fait, un objet trouvé ne livre ses propriétés qu'après un repos court passé à l'étudier ou le sort Identification, et une malédiction, d'objet ou de créature, suit la règle.

**Ce ticket ne refait pas** : la fiche d'objet, l'harmonisation, les charges, les objets intelligents (V4-59) ; le sort Malédiction et Lever une malédiction (V4-55) ; les artefacts de l'histoire du monde (V4-51) ; les indices et passages dissimulés du wiki (V3.2-81), dont il réutilise l'idée.

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Identifier** : un repos court au contact de l'objet, ou Identification ; goûter une potion. Avant, l'objet s'affiche par ce qu'on en voit, comme les inconnus de la scène (ADR 0144) ; ses propriétés ne partent pas au navigateur (règle 5).
- **Objets maudits** : la malédiction ne se révèle pas à l'identification ; elle se déclenche à l'usage ou à l'harmonisation ; on ne peut rompre le lien qu'après Lever une malédiction.
- **Malédictions** de créature, de lieu ou de récit : une donnée posée par le MJ ou par le moteur du monde, avec son effet dans le vocabulaire commun (V4-61) et sa condition de fin. Jamais inventée par l'IA.
- Esquisses d'abord pour l'affichage d'un objet non identifié (consigne du 7 décembre).

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] Un objet magique trouvé s'affiche sans ses propriétés, y compris dans le JSON envoyé au navigateur ; après un repos court à l'étudier, elles apparaissent (tests).
- [x] Identifier un objet maudit ne montre pas la malédiction ; s'y harmoniser la déclenche ; rompre le lien est refusé tant qu'elle tient (tests).
- [x] Une malédiction posée par le MJ sur une créature s'applique et finit par sa condition (test).
- [x] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [x] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-59 et V4-61.

**Ce qui a été fait** (17 décembre 2026, branche `claude/project-thread-63been`, sans migration).
- **Données** `data/srd/maledictions-2024.json` : moyens d'identifier (un objet par repos court, sort `identify`, goûter les potions), apparences par catégorie, les quatre objets maudits du SRD (déclencheur, révélation, modificateurs, fait en mots) et la possession démoniaque.
- **Noyau** `src/core/rules/identification.ts` (ligne vue par la personne qui joue, secrets remis à l'écriture, `identifier`) et `src/core/rules/maledictions.ts` (malédiction posée en effet durable marqué `curse` quand Délivrance la lève, déclenchée à l'harmonisation ou en enfilant, refus de rompre le lien ou d'ôter, sauvegarde au repos long). Champs du sac : `identified: false`, `curse_known`. Condition `when.other_item` (désavantage avec une autre arme que la hache). 30 tests.
- **Serveur** : le secret reste dans la ligne ; `sacPourLeNavigateur` déguise le sac pour tout le monde sauf le MJ d'une table (toujours en solo), `avantEcritureDuSac` remet les secrets et garde le lien maudit ; route `actions/identify` (repos court, goûter, Identification connue) ; l'équipement déclenche la malédiction et refuse de rompre (409) ; le Repos long rejoue la sauvegarde ; en solo, la phrase du tour (« j'étudie… », « je goûte… ») et le sort Identification ; Délivrance des malédictions rompt le lien. Le MJ maudit ou lève par les gestes des afflictions.
- **Écran** (esquisses A + D choisies par Gab) : pastille « non identifié »/« maudit » et boutons « Étudier », « Goûter » sur la ligne du sac (table et solo), case du MJ « inconnu de … », onglet « Malédiction » du formulaire « Exposer à… » et puce « Lever ».
- **« Compléter d'abord »** (Gab, 17 décembre), migration `20261217200000_secrets_des_objets_inconnus` : l'identité d'un objet inconnu quitte la ligne du sac pour `inventory_item_secrets`, lue par le MJ seul ; `reveal_inventory_item` la remet dans le sac d'un seul geste, appelée après la règle. S'en servir (l'enfiler, s'y lier) le fait connaître, sans sa malédiction, qui se déclenche ensuite. Armure démoniaque : Désavantage aux attaques contre un démon et aux sauvegardes contre ses sorts et capacités (condition `target_creature_type`, sous-types lus du bloc de stats : `etiquettesDeCreature`). Hache du berserker : blessé en combat par une autre créature, JS de Sagesse DD 15, sinon la conduite « Fureur » (`berserk`, C18) : à chaque tour, la créature la plus proche ; personne à 18 m ou fin du combat, elle retombe. Bouclier d'attraction des projectiles : en solo sur le plan, le tir d'un PNJ qui vise une créature à 3 m du personnage le vise à sa place.
- **Deuxième « Compléter d'abord »** (Gab, 17 décembre) : à la table aussi, un tir (arme à distance ou attaque à distance de monstre) qui vise une créature à 3 m d'un personnage au Bouclier d'attraction se rejoue contre lui avant tout jet (`resolveTargetedRoll`, `tirAttire`) ; un objet porté ou lié reste connu (le MJ ne peut le marquer inconnu : s'en servir le révèle), donc un objet inconnu n'a jamais de bonus à lire ; un PNJ du wiki lié (`attuned`) à une Hache du berserker fait aussi le JS contre la fureur quand on le blesse, et son tour en fureur va droit vers la créature la plus proche et l'attaque au contact.
- **Troisième « Compléter d'abord »** (Gab, 17 décembre) : en solo sans plan, le Bouclier attire le tir d'un PNJ qui vise une créature engagée avec le personnage (les zones se comptent depuis lui : « engagé », c'est au contact, dans les 3 m ; `attireeEnZones`). Un monstre sans fiche du wiki, qui n'a pas de sac, peut tenir un objet maudit : le MJ le choisit dans l'onglet « Malédiction » (« Objet maudit en main ») ; la malédiction se pose sur sa ligne de combat (objet `tenu:<clé>`, `tenirUnObjetMaudit`), Délivrance la lève sans ligne de sac à délier, et la Hache le rend furieux comme un PNJ du wiki.
- **Quatrième « Compléter d'abord »** (Gab, 17 décembre) : à la table sans positions, un tir à distance avertit le MJ pour chaque personnage du combat au Bouclier d'attraction (`bouclierSansPositions`).
- **Limites** : en solo, la personne qui joue est MJ de son monde et pourrait lire le secret en base (contre elle-même) ; à la table sans positions, le moteur ne sait pas qui est à 3 m : le résultat du tir le dit au MJ (« si X est à 3 m de la cible, rejouez ce tir contre X »), qui rejoue lui-même ; un objet trouvé n'est inconnu que si le MJ le coche ; la planche du catalogue n'a que sa ligne au §9 de la charte. Coût : une lecture du sac d'un PNJ du wiki blessé, à chaque coup.
