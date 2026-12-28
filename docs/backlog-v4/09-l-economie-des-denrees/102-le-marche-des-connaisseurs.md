# ☑ V4-102 — Le marché des connaisseurs : objets magiques, fossiles et pièces rares · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-l-economie-des-denrees](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Choix de l'auteur (9 décembre 2026) : les objets magiques ont un marché à part, « un peu comme l'art l'est pour nous », avec quelques collectionneurs et quelques personnes qui en connaissent le prix. Une fois le ticket fait, un objet magique n'a pas de prix affiché : il a une estimation que seuls des connaisseurs savent donner, et son prix se fait entre eux.

**À faire.**
- D'après `specs/economie-des-denrees.md` §6.1. **L'estimation** d'un objet vient des règles (sa rareté, V4-59) ; le moteur ne l'invente pas (règle 8).
- **Les connaisseurs** : quelques personnes par monde, tirées à graine fixe dans les villes grandes et riches (collectionneur, sage, marchand d'art, prêtre, mage), avec un goût (armes, reliques, fossiles, curiosités) et une bourse. Leur page naît au wiki à la découverte.
- **Vendre** : un connaisseur achète près de l'estimation, selon son goût et sa bourse ; un marchand ordinaire offre une fraction, ou ne voit qu'un objet ordinaire. Deux connaisseurs intéressés font monter le prix.
- **Acheter** : un connaisseur vend rarement ; il peut chercher une pièce sur commande, avec un délai.
- **Estimer soi-même** : Arcanes ou Histoire, DD d'après la rareté ; sans réussite, le personnage ignore ce que vaut l'objet. Savoir ce que fait l'objet est une autre affaire : V4-95 (identifier un objet).
- **Ce qui pèse** : la légende d'un artefact (V4-51), une provenance douteuse, un interdit sur la magie (V4-87, le marché passe dans l'ombre, V4-88), la monnaie (V4-48).
- Passent par ce marché : objets magiques, parchemins de sort, fossiles (V4-101), pièces de bêtes altérées (V4-100).
- Les rumeurs disent où vit un connaisseur ; la réputation du personnage ouvre ou ferme sa porte (`specs/reputation.md`).
- Interface : esquisses d'abord (consigne de l'auteur du 7 décembre) pour l'estimation et l'offre.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Le même objet magique se vend près de son estimation chez un connaisseur, et pour une fraction chez un marchand ordinaire (test).
- [x] Sans jet réussi ni connaisseur, l'estimation n'apparaît pas à l'écran ni dans le JSON envoyé au navigateur (test).
- [x] Deux connaisseurs au goût voisin font monter l'offre (test).
- [x] Sous un interdit sur la magie, aucun connaisseur n'achète au grand jour (test).

**Dépend de.** V4-59 (objets magiques jouables) ; V4-51, V4-87 et V4-88 l'enrichissent.

**Ce qui a été fait.** 27 décembre 2026, sans migration.
- **L'estimation** (`src/core/economie/connaisseurs.ts`) : la table « Raretés et valeurs des objets magiques » du SRD, ajoutée à `data/srd/fabrication-2024.json` ; moitié pour un consommable, prix de l'arme ou de l'armure en plus, double du coût d'écriture pour un parchemin de sort, « inestimable » pour un artefact. Elle ne part au navigateur que si le personnage la sait.
- **Les connaisseurs** : deux à huit par monde, trois au plus par ville, à graine fixe. On les trouve en demandant (« je cherche quelqu'un qui achète des objets magiques ») ; leur page naît à la rencontre, avec fiche et équipement. Ailleurs, une rumeur nomme la ville la plus proche qui en a. Ils reçoivent de 8 h à 20 h ; une ville qui méprise ou craint le personnage lui ferme leur porte.
- **Vendre** : 90, 75 ou 50 % de l'estimation selon leur goût, 10 points de plus par autre connaisseur **rencontré** de la ville que l'objet intéresse (deux au plus), jamais au-dessus de l'estimation, dans la limite de leur bourse, qui se refait en 30 jours. Un marchand ordinaire donne 5 à 15 %, ou n'y voit que l'arme.
- **Acheter** : une pièce certains mois (35 %), à 120 % ; une commande à 150 %, 7 à 60 jours selon la rareté, sans promesse. Le sort de la commande est tiré tout de suite et tu jusqu'au jour dit.
- **Estimer** : le meilleur d'Arcanes ou d'Histoire, DD 10 à 25 selon la rareté, un seul essai par objet ; un connaisseur présent le dit sans jet.
- **Écran** : esquisse A (`ObjetsRares.tsx`), une pastille « Objets rares » à côté des Denrées.

Les parts, les DD, les délais et les bourses sont des choix maison, réunis en tête de leurs sections dans `connaisseurs.ts`.

**Laissé à d'autres tickets.**
- L'interdit sur la magie est joué et testé dans le noyau (`magieInterdite`), mais aucun État n'a encore de loi : V4-87 le branche, V4-88 ouvre le marché de l'ombre.
- La provenance douteuse (V4-47, V4-88), la monnaie (V4-48), la légende d'un artefact (V4-51), les pièces de bêtes (V4-100) et les fossiles (V4-101) : le goût « fossiles » existe déjà.
- Une arme « +1 » ne se commande pas ni ne se trouve dans une réserve : la fiche du SRD est générique, il lui faut une arme.
