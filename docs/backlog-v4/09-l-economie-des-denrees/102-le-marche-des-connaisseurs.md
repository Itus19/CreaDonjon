# ☐ V4-102 — Le marché des connaisseurs : objets magiques, fossiles et pièces rares · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Le même objet magique se vend près de son estimation chez un connaisseur, et pour une fraction chez un marchand ordinaire (test).
- [ ] Sans jet réussi ni connaisseur, l'estimation n'apparaît pas à l'écran ni dans le JSON envoyé au navigateur (test).
- [ ] Deux connaisseurs au goût voisin font monter l'offre (test).
- [ ] Sous un interdit sur la magie, aucun connaisseur n'achète au grand jour (test).

**Dépend de.** V4-59 (objets magiques jouables) ; V4-51, V4-87 et V4-88 l'enrichissent.

**Ce qui a été fait** (à remplir à la clôture).
