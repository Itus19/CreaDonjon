# ☑ V4-354 — Les compagnies : la sienne et les autres (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Former, rejoindre et perdre une compagnie ; faire vivre les compagnies rivales (`specs/societes.md` §11.7, §11.8).

**Lignes directrices** (Fable, 30 décembre). Tests d'abord :
1. La compagnie, gardée avec la partie : qui mène, membres, partage (quatre modes), caisse. **S'arrêter et demander** si cela exige un changement de schéma.
2. Les quatre façons d'en être ; l'accord d'une personne d'après son fil de vie, ses liens et sa condition.
3. La loyauté et ses quatre marches (suivre, refuser, partir, trahir), par `jugementDuHautFait`.
4. Trois compagnons au plus jouent leur tour (V4-177) ; les autres à la ville ou à la suite. **Mesurer** le temps par tour à quatre et l'écrire ici.
5. Les compagnies rivales tirées à graine fixe ; `issueDeLaQuetePrise` à l'échéance ; la quête `rescue` qui en naît.
6. La mort, la part de qui hérite, la relève (ADR 0130).

7. Laissé par V4-353 : remplir `perdues` dans `lireLeTableau` (l'affiche `rescue`), donner au comptoir le vrai rang et la vraie taille de la compagnie (`lireLeTableauDeLaGuilde`), et l'observation de l'épreuve du rang C.

À ne pas faire : un appel de modèle pour la décision d'un membre ; suivre des compagnies loin du personnage.

**Critères d'acceptation**
- [x] Former, rejoindre, quitter et perdre une compagnie se jouent de bout en bout, sans modèle.
- [x] Une quête prise par une autre compagnie change le monde à son échéance, par les règles existantes.
- [x] Le temps par tour à quatre est mesuré et écrit.

**Dépend de.** V4-353 ; à lire avec V4-274 (le fil de vie).

**Ce qui a été fait** (31 décembre, sans migration : tout tient dans la scène, donc « Annuler ce tour » rend tout).
- **La sienne** (`rules/compagnie.ts`, gestes dans `rules/gestesDeCompagnie.ts`) : fonder, inviter, clouer une annonce, postuler, changer le partage, verser à la caisse ou en tirer, laisser quelqu'un à la ville, renvoyer, quitter, dissoudre. Chaque geste se dit en une phrase ; la réponse vient du moteur. Une personne qui répond à une annonce reçoit une page et une fiche selon son rang, au moment où elle entre.
- **La loyauté** suit les parts payées, les quêtes réussies ou manquées, les gestes du personnage et ce que chaque membre pense de la quête prise. Sous 0,3 on part à la ville suivante ; sous 0,15, avec une dette ou l'appât du gain et une caisse pleine, on trahit.
- **Au combat**, trois membres au plus jouent leur tour dans le camp du personnage ; les autres, « à la suite », restent en dehors.
- **La mort** d'un membre : sa part va à sa famille, sinon au coffre de la guilde. À la mort du personnage, la compagnie continue avec le membre qui reprend ; un personnage neuf ne l'hérite pas.
- **Les autres** (`rules/compagniesRivales.ts`) prennent les affiches de leur rang, qui quittent le tableau. À l'échéance, une réussite détruit la menace, déjoue l'intrigue ou brise la bande. Un échec laisse la menace empirer par ses propres règles. Qui n'est pas rentré a une page là où la compagnie allait, une affiche `rescue`, et peut s'y retrouver.
- **Au comptoir** : le rang et la taille réels de la compagnie ; quand quelqu'un d'autre mène, c'est cette personne qui choisit l'affiche ; l'épreuve du rang C envoie quelqu'un observer (elle ne se passe plus sans cela).
- **Les gages** : au rang B et au-dessus, une personne à gages s'arrête, sauf si l'on promet une prime (trente jours de gages).
- Le câblage est dans `services/compagnies.ts`, une seule étape en fin de tour, et `services/partageDeCompagnie.ts`.

*Mesuré* (`jouerTourDesPnj`, base simulée, 200 tours, médiane) : 1,6 ms de calcul pour quatre adversaires et un personnage seul, **2,2 ms à quatre contre quatre** (95 % des tours sous 3,3 ms). Les écritures comptées ne changent pas : cinq par tour dans les deux cas. Aucun appel de modèle en plus. Le temps avec la vraie base n'est pas mesuré.

*Corrigé au passage* : `jugementDuHautFait` lisait les convictions à l'envers de l'échelle des fiches (une personne attachée à l'honneur approuvait une escroquerie). La même inversion a été corrigée ensuite dans `rules/combatMinds.ts` (piller, vouloir survivre) et `intrigues/approche.ts` (pardonner un aveu).

*Choix maison* : une compagnie libre part un jour sur quatre ; personne ne part le premier jour ; une affiche honorée n'est pas reclouée pendant 60 jours ; une compagnie perdue se cherche 90 jours ; les villes voisines comptent jusqu'à 60 km, trois au plus.

*Écarts, dits ici.*
- Le fil de vie (V4-274) n'est pas codé : une personne accepte d'après son amitié, sa confiance et sa condition, pas d'après ce qu'elle est en train de vivre.
- Les membres laissés à la ville ne prennent pas de quêtes de leur côté.
- La trahison est une désertion avec la caisse ; ni la loi ni la guilde ne poursuivent. Le scandale de la guilde (V4-352) attend donc toujours.
- Les hauts faits des compagnies de rang A et plus ne courent pas encore en rumeur, et la force d'une maison n'aide pas la ville loin du personnage (banc V4-262).
- Changer le partage ne demande l'avis de personne.
- Pas encore joué dans une partie réelle.
