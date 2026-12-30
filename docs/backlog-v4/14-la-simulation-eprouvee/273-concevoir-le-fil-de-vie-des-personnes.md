# ☐ V4-273 — Concevoir le fil de vie : les personnes rencontrées ont une vie qui avance · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre) : que les PNJ aient leur propre vie, leurs routines et leurs événements, et que leur condition matérielle compte : une personne qui perd son argent ne peut plus payer son logement ni ses repas, et change de conduite selon ses valeurs (voler, chercher du travail, se prostituer…). Aujourd'hui une personne ordinaire est recalculée d'après sa graine : rien ne lui arrive entre deux visites. La condition matérielle existe (V4-221 : pression, pentes, routine teintée), mais elle est une photographie tirée de la ville ; elle ne bouge pas avec ce qui arrive à la personne.

**À faire.**
- ADR et section de `specs/vie-du-monde.md`.
- **Qui a un fil** : les personnes que le personnage a rencontrées (elles ont une page ou une graine connue), les notables, les proches de ces personnes. Quelques dizaines par ville visitée, un plafond par partie. Les autres restent calculées.
- **Ce que porte un fil** : une bourse approchée (paliers, pas un compte au sou près), un toit (propriétaire, locataire, hébergé, à la rue), un travail, la santé, les liens (V4-238), et les faits de vie datés.
- **Le pas** : à la saison, avec rattrapage à l'arrivée du personnage, comme la ville (V3.2-201). Par saison, peu de tirages : ce qui arrive à sa ville (famine, épidémie, guerre, édit, V4-220) pèse d'abord, puis sa condition, puis sa psyché.
- **La chaîne matérielle**, déroulée cran par cran : perte de revenu, bourse qui baisse, loyer impayé, perte du toit, faim ; à chaque cran, les **pentes** de V4-221 (chercher du travail, emprunter, vendre ses biens, mendier, voler, se prostituer là où la coutume et la loi le permettent ou non, rejoindre une bande, partir, demander de l'aide) choisies par ses valeurs et ses lignes rouges. Et la remontée : un travail trouvé, une aide reçue, y compris du personnage.
- **Les événements de vie** : noces, naissance, deuil, maladie, blessure, promotion, ruine, départ, retour, mort (âge et longévité de V4-41). Chacun a une cause, et change la routine (`lifeArchetype`), l'agenda (`life_agenda`) et ce que la personne dit.
- **Qui tient à qui, et pourquoi** (repris de Caves of Qud) : une personne de renom est aimée ou haïe de quelques groupes pour une raison dite, tirée d'un fait de sa vie. Lui nuire ou l'aider déplace la réputation du personnage auprès de ces groupes (`src/core/reputation/`), et la raison se raconte.
- **Ce que le personnage a fait** pèse en premier : l'avoir payée, volée, blessée, aidée, dénoncée.
- **Ce qui se voit** : à la revisite, ce qui a changé se dit (« Elle ne tient plus l'auberge »), par les mêmes voies que le retour en ville ; le tamis du présent (V4-222) y puise.
- **Le rangement** : dire si `life_agenda` et le bloc de la personne suffisent, ou s'il faut une migration. S'il en faut une, le ticket s'arrête et la montre en entier à l'auteur.
- **Le gel** (V4-261) : ce n'est pas une couche du pas annuel ; le dire.
- Garde-fous de V4-49 : adultes seulement pour l'intime et la prostitution ; le réglage des contenus matures coupe la mise en scène.

**Critères d'acceptation**
- [x] ADR proposé, spec écrite, « Lignes directrices » dans V4-274.
- [x] Un exemple déroulé sur un an : une aubergiste dont la ville connaît une disette, dans deux versions selon ses valeurs.
- [x] Le coût par saison et par ville visitée est chiffré (lectures, écritures, octets).

**Dépend de.** V4-262 (le banc dira ce que coûte un rattrapage de saison aujourd'hui).

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/vie-du-monde.md` §20 : qui a un fil (trois cercles, quarante par ville, quatre cents par partie) ; ce qu'il porte ; le pas à la saison, **rejoué** à graine fixe et non gardé.
- La chaîne matérielle en six crans ; onze pentes (les sept existantes et quatre nouvelles, honnêtes, à seuil bas) ; la remontée, y compris par le personnage.
- Dix événements de vie avec leur cause ; qui tient à qui et pourquoi ; huit gestes du personnage qui pèsent d'abord ; ce qui se voit à la revisite.
- **Le rangement** : aucune migration proposée. Un fait dit est épinglé au journal de la partie et sur la page ; un état de présence va dans `life_agenda` (source `event`, déjà prévue). V4-274 s'arrête si cela ne suffit pas.
- Le gel : pas une couche du pas annuel, aucun agrégat de ville changé. Réglage de monde `vies` (`figees` par défaut).
- Le coût chiffré (§20.10) : aucune lecture de plus, trois écritures au plus par revisite, 150 octets par fait épinglé, 300 ko au plafond. **Estimé, non mesuré.**
- L'aubergiste et la disette, sur un an, en deux versions (§20.11).
- ADR 0211 (proposée). Lignes directrices écrites dans V4-274 ; un ticket d'écran de plus, V4-361.
- **Limites dites.** Aucune étude relue ; tous les seuils sont des choix maison. Le banc V4-262 n'a pas encore dit ce que coûte un rattrapage.
