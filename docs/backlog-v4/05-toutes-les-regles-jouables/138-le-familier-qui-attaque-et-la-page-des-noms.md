# ☑ V4-138 — Le Pacte de la chaîne et du grimoire au combat : le familier qui attaque, Engagement du maître des chaînes, Présent des sauveurs, Perception transférée · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Le relevé donne ces quatre manifestations jouables.
- [x] En solo, un occultiste du Pacte de la chaîne fait attaquer son familier (renoncement, puis action Bonus avec l'Engagement).
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-136, V4-122.

**Ce qui a été fait** (13 décembre 2026, esquisses A + A + A choisies par l'auteur).
- Noyau `src/core/rules/pacteDeLaChaine.ts` : paiement du familier (attaque cédée ou action Bonus), attaque investie (type radiant ou nécrotique, DD du lanceur), page des noms, Perception transférée et origine d'un sort lancé depuis l'espace lié (18 m).
- Solo : « mon familier attaque… » joue l'attaque du familier sur le budget du tour ; « je regarde par les yeux de… » pose l'effet ; « j'inscris … sur la page des noms » tient la page.
- Table : pastilles de paiement et de type sur la carte de la créature pilotée, Résistance par la Réaction du lanceur (sujet `damage_against_familiar`), carte « Page des noms » sur la fiche, pastille « Depuis » au jet de sort et bandeau du lien sur l'écran de combat.
- Chute à 0 : le Présent des sauveurs garde la créature inscrite à 1 point de vie, une fois par repos long, payé par l'occultiste.

**Complété** (« Compléter d'abord », 13 décembre 2026). En solo, un sort « depuis » la créature liée mesure son abri depuis elle (18 m au plus), et le familier touché ouvre la fenêtre des dégâts de son maître (la Résistance par sa Réaction). 

**Complété encore** (2e « Compléter d'abord »). Le bloc de stats du familier investi, lu au combat (carte pilotée, caractéristiques du MJ), porte le vol de 12 m, ou la nage si la forme vole déjà aussi vite. En solo et en combat, écrire son propre nom coûte l'action de l'occultiste, effacer un nom son action Magie ; un autre écrit le sien une fois le calme revenu.

**Complété une 3e fois.** À la table, l'attaque d'un familier sans paiement est refusée pour tout le monde, MJ compris.

**Complété une 4e fois.** À la table, la sauvegarde qu'une attaque de créature impose à la touche (briques `play` ou texte du SRD) est demandée à la cible comme celle d'un sort, dégâts lancés par le serveur ; un familier investi impose le DD des sorts de son maître (`src/core/rules/sauvegardeALaTouche.ts`).

**Complété une 5e fois.** En solo, sur le plan, le familier rejoint à son tour l'ennemi le plus proche de son maître, à la meilleure de ses vitesses (le vol ou la nage de 12 m de l'Engagement compris), et n'aide qu'au contact ; sinon il approche. Au passage, une vitesse écrite « 1,5 m, vol 18 m » se lit avec sa virgule décimale.

**Limites.** Le plan ne sépare pas encore l'air et l'eau du sol : voler ou nager se joue comme une marche plus rapide ; c'est le travail de V4-182 (l'état en vol, la chute, l'eau sur le plan).
