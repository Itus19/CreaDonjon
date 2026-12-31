# ☐ V4-414 — Les gemmes, de la mine au chaton · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut des gemmes (31 décembre), « mais il faut aussi penser à tout ce que cela implique : métier, matériaux, vente, achat ». Une fois le ticket fait, une gemme a une origine, une taille, un prix qui suit le pays, et se sertit dans un objet.

**À faire.**
- `data/butin/gemmes.json` et son schéma : huit à douze sortes, valeur de base (celles du SRD, 10 à 5 000 po), capacité, élément accordé (`specs/butin-procedural.md` §17).
- Le gisement : quelles sortes sortent de quelle contrée, à graine fixe, d'après la production de la famille de denrées `precious`.
- La taille : `factureDuJet` avec Joaillerie ou les outils de joaillier (brute, taillée, fine, parfaite) ; une taille ratée fêle la pierre. Dans l'Atelier (V4-408).
- Le commerce : les joailliers achètent et vendent, le prix suit l'abondance (V4-85) ; une gemme sert de paiement chez les connaisseurs (V4-102) et de butin (V4-404).
- Le sertissage : dans un objet au trait « à chaton », et le retrait sans perte ; la propriété de la gemme compte dans la rareté et la capacité de l'objet.
- Écran : la gemme sur la carte de butin et la fiche (V4-406), le geste « Sertir » ; Sonnet, d'après le brief d'Opus.
- Lire d'abord `specs/butin-procedural.md` §17 et l'ADR 0218.

**Sous-tâches Haiku** : libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Une sorte de gemme coûte moins cher dans une contrée qui la produit qu'ailleurs (test).
- [ ] Le même personnage sort une meilleure taille en moyenne quand sa Joaillerie monte ; une taille ratée divise la valeur (test).
- [ ] Sertir puis retirer une gemme rend l'objet et la gemme tels qu'avant (test).
- [ ] La propriété d'une gemme sertie compte dans la rareté de l'objet, et un sertissage qui dépasserait la capacité est refusé avec la raison en mots (test).
- [ ] Acheter une gemme à un joaillier pour la revendre à un autre de la même ville ne rapporte jamais (test).

**Dépend de.** V4-401, V4-402 ; V4-408 pour l'Atelier ; l'enchantement d'une gemme est dans V4-412.

**Ce qui a été fait** (à remplir à la clôture).
