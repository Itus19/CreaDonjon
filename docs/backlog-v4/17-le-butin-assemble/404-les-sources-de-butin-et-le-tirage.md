# ☐ V4-404 — Ce que portent les gens et ce que gardent les lieux est tiré pièce par pièce · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, l'arme d'une personne, le contenu d'une salle et le tas d'un monstre sont des objets assemblés, tirés à la découverte d'après qui les possède, et un réglage de partie choisit entre les objets du Manuel et les objets assemblés.

**À faire.**
- `tirerUnObjet(source, graine)` (spec §8) : base, matière, facture, enchantements, défauts, en appelant les fonctions de V4-401 et V4-402.
- Les sources : l'inventaire d'une personne à la création de sa page (son niveau donne une arme à sa mesure), les salles des lieux d'aventure (V4-356), les monstres qui amassent, les récompenses (plafond de V4-351). Une bête ne donne que des restes (V4-100).
- Le réglage `butin` (`manual`, `assembled`), dans l'écran de préparation et en cours de partie.
- L'outil « Butin » du MJ (V4-259) propose le tirage assemblé.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Même source, même graine : même objet (test).
- [ ] Sur mille personnes tirées, la valeur de l'arme suit la fortune et le niveau (test).
- [ ] Aucun objet tiré ne dépend du niveau du personnage (revue du code : la fonction ne le reçoit pas).
- [ ] Changer le réglage en cours de partie ne change aucun objet déjà tiré (test).
- [ ] Le tirage ne coûte aucune requête de plus par tour.

**Dépend de.** V4-403.

**Ce qui a été fait** (à remplir à la clôture).
