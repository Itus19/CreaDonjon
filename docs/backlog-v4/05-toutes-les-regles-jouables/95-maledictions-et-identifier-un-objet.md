# ☐ V4-95 — Malédictions, objets maudits, et identifier un objet magique · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un objet magique trouvé s'affiche sans ses propriétés, y compris dans le JSON envoyé au navigateur ; après un repos court à l'étudier, elles apparaissent (tests).
- [ ] Identifier un objet maudit ne montre pas la malédiction ; s'y harmoniser la déclenche ; rompre le lien est refusé tant qu'elle tient (tests).
- [ ] Une malédiction posée par le MJ sur une créature s'applique et finit par sa condition (test).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-59 et V4-61.

**Ce qui a été fait** (à remplir à la clôture).
