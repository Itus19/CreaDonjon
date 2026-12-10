# ☐ V4-138 — Le Pacte de la chaîne et du grimoire au combat : le familier qui attaque, Engagement du maître des chaînes, Présent des sauveurs, Perception transférée · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les manifestations de l'occultiste qui passent par un autre que lui (son familier, ses alliés) se jouent. Sorti de V4-136 : le familier se convoque déjà sans emplacement avec ses formes spéciales (V4-122), mais il n'agit pas à l'ordre du lanceur.

**À faire.**
- **Pacte de la chaîne** : à l'action Attaque, renoncer à une attaque pour que le familier fasse l'une des siennes avec sa Réaction.
- **Engagement du maître des chaînes** (5) : vol ou nage de 12 m, Attaque du familier par une action Bonus du lanceur, dégâts radiants ou nécrotiques au lieu de contondants, perforants ou tranchants, le DD de sauvegarde des sorts du lanceur, et la Résistance aux dégâts subis par la Réaction du lanceur.
- **Présent des sauveurs** (9, Pacte du grimoire) : une page de noms (autant que le modificateur de Charisme, un au moins) ; la première de ces créatures qui tombe à 0 sans être tuée sur le coup reste à 1 point de vie, une fois par repos long (la brique `stay_at_1` existe, V4-109).
- **Perception transférée** (5) : par une action Bonus, percevoir par les sens d'une créature consentante jusqu'à la fin du tour suivant, avec ses sens spéciaux, et lancer un sort depuis son espace à 18 m ou moins.
- Esquisses à la table et choix de l'auteur avant de coder ; en solo, la phrase choisit.
- Retirer les manques `V4-138` de `data/srd/playable-2024.json` une fois joué.

**Critères d'acceptation**
- [ ] Le relevé donne ces quatre manifestations jouables.
- [ ] En solo, un occultiste du Pacte de la chaîne fait attaquer son familier (renoncement, puis action Bonus avec l'Engagement).
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-136, V4-122.
