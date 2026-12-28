# ☑ V4-216 — Les bandes et les compagnies : des groupes qui naissent d'une cause et vivent de la route · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les brigands et les pirates sont aujourd'hui un taux de rencontre tiré du régime : on les bat, d'autres reviennent, rien ne les relie à l'histoire. Une fois le ticket fait, des groupes armés naissent pour une cause, tiennent un territoire, vivent de ce qui passe, sont chassés, et ont une fin : une histoire qui se suit d'une rencontre à l'autre.

**À faire.**
- **Les genres de groupes**, liste fermée : bande de brigands, pirates d'une côte, compagnie de mercenaires, bande de contrebandiers (avec V4-88), groupe de pillards d'un peuple hostile.
- **Leur naissance a une cause**, jamais un dé nu : des déserteurs ou des soldats licenciés à la fin d'une guerre (V3.2-191), une famine, une persécution (V4-50), une ville ruinée, une route riche et mal gardée (V4-214).
- **Leur vie**, par agrégat dans le pas annuel et au rattrapage d'une ville : effectif, territoire (quelques liens), richesse, chef ; ils se nourrissent du trafic, font baisser le trafic qu'ils pillent, attirent la répression d'un État à forte emprise ; ils peuvent grossir, se disperser, être détruits, ou se faire seigneurs (une bande qui prend une ville faible).
- **Au présent** : une rencontre de brigands sur un lien de son territoire **est** cette bande (même chef, mêmes effectifs, même repaire) ; ses membres se matérialisent à graine fixe ; ses pertes comptent (V4-220) ; le repaire est un lieu d'aventure (V4-43). Les mercenaires sans contrat se louent (V4-97, les gages).
- **Ce qu'on en dit** : rumeurs et figures (le chef devient une figure, V3.2-200, s'il marque).

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/histoire-du-monde.md` §13.4.

*État ajouté* (clé facultative `bandes`) : une liste d'objets plats `{ id, genre, naissance, cause, because, origine, liens, effectif, butin, graine, sansContrat }`, soixante-quatre vivantes au plus ; `id` stable (`bande:année:ville d'origine`). Une bande finie quitte l'état une fois son événement écrit.

*Naissance.* Par région et par an, graine `history:bandes` : `0,004 × conditions`, où chaque condition présente multiplie (guerre perdue ou finie depuis moins de cinq ans ×6 ; famine ×3 ; persécution ×3 ; ville ruinée depuis moins de dix ans ×2 ; lien fréquenté de garde sous 0,4 ×3). Sans aucune condition : zéro (test « hors de ses conditions, jamais »). La cause écrite est la condition la plus lourde. Effectif de départ : 20 à 60, tiré. Le territoire : les liens de la ville d'origine au plus fort `trafic × (1 − garde)`.

*Chaque année.* Prise, croissance, pression sur l'ouverture des liens, répression, fins : §13.4. La pression s'applique au commerce de l'année suivante (la couche lit l'état, elle n'appelle pas l'économie). Un seul événement par bande, à sa fin (§12.2), genre `band`, famille `politique`, daté de sa naissance, avec son année de fin, sa cause de naissance et sa fin ; une bande encore vivante au présent s'écrit à la clôture avec `endYear: null`.

*Devenir seigneur.* Passer par la fonction qui fonde un État après une sécession (`sim/revoltes.ts`) : ne pas écrire une seconde façon de créer un État. Le chef devient une figure (V3.2-200).

*Au présent.* `bandeDuLien(instantané, lien)` ; `humeurDeLaBande` reçoit la graine de la bande au lieu de celle de la rencontre ; le chef et le repaire sortent de `deriveSeed(graine de la bande, "chef")` et `"repaire"`. Sans bande : les brigands d'aujourd'hui, à 0,3 fois leur taux. Les pertes infligées par le personnage sont le fait `bande_touchee` de V4-220 : ce ticket écrit le fait, V4-220 l'applique.

*Pièges.* Ne pas tirer les membres au loin (un nombre suffit). Ne pas laisser une bande fermer tout à fait un lien : l'ouverture ne descend pas sous 0,7 par son seul effet, sinon la ville s'affame et la couche des récoltes s'emballe. Une bande ne naît pas dans une région sans lien.

*Banc.* Les quatre lignes « bandes » du §13.9 ; chaque naissance a une cause ; aucune famine dont la seule cause est une bande.

*Budget.* Sous 30 ms sur Anteau à 2 000 ans.

*Migration.* Aucune.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Sur vingt graines, la fin d'une guerre fait naître des bandes dans les régions des vaincus plus souvent qu'ailleurs (test).
- [x] Deux rencontres de brigands sur le territoire d'une bande sont la même bande (test).
- [x] Une bande dont le personnage a tué le chef et la moitié des membres est plus faible, ou dispersée, à l'année suivante (test, avec V4-220).

**Dépend de.** V4-214, V4-220. Avec V4-47 (la loi), V4-43 (les lieux d'aventure).

**Ce qui a été fait** (28 décembre 2026, Opus). Aucune migration.

- **Dans l'histoire.** `sim/bandes.ts` (couche `bandes`, après `routes`) : naissance par région, prise, croissance, répression, fins. `sim/territoires.ts` : la pression sur l'ouverture des liens, relue de l'état par l'économie, sept dixièmes au moins. Une bande devient seigneur par `fonder` (`sim/revoltes.ts`), la même porte qu'une sécession. Un événement `band` par bande, avec sa cause ; il entre à la frise. Le chef d'une bande qui a compté cent personnes devient une figure.
- **Au présent.** `sim/bandeAuPresent.ts` : `bandeDuLien` rend le même chef, ses deux successeurs, le même repaire (une ruine de la région, sinon une cache près de la ville d'origine). Le tronçon du voyage la garde. Une embuscade sur ce tronçon est cette bande : la phrase nomme son chef, l'humeur et la rançon viennent de sa graine, et le chef de bande du tirage est ce chef, avec sa page, la même si on le recroise.
- **Les pertes comptent.** Fin du combat (`services/bandes.ts`) : les morts et le chef tombé s'écrivent en `bande_touchee`. La route en tient compte aussitôt, l'histoire au pas annuel suivant (`sim/faits.ts`) : sous dix, la bande finit, cause `personnage`. Un combat gagné apprend où est son repaire.
- **Les mercenaires.** Une compagnie sans contrat se croise sur ses routes et dans les auberges et tavernes de sa région : archétype `mercenaire`, qui se loue pour monter la garde (V4-97).
- **En ville.** `history_present.bands` : une bande des environs entre chaque semaine dans les faits que le tamis du présent peut montrer (V4-222), et pèse sur le crime de la ville (+8, §13.8).

**Écarts avec les lignes directrices**, réglés sur Anteau.
- Naissance `0,0018 × conditions` au lieu de 0,004, et 5 % par région et par an au plus : les conditions se cumulent après une guerre, et le monde comptait neuf bandes pour cent villes.
- Répression : une chance sur cinq au lieu d'une sur quatre. La bande battue perd aussi son butin et son meilleur lien ; sans lien, elle se disperse.
- Un camp vaincu donne surtout des déserteurs (une compagnie une fois sur dix), les autres des compagnies (une fois sur trois).
- Un personnage de bas niveau ne croise pas le chef lui-même (sa fiche dépasse le budget de la rencontre), seulement ses gens.

**Mesures** (Anteau, 681 villes, 2 000 ans). 6,5 bandes vivantes pour cent villes ; dix ans de vie médiane ; 52 % dispersées, 30 % détruites, 1,5 % devenues seigneurs, 17 % engagées ; 2,4 fois plus de naissances chez les vaincus ; aucune famine née d'une bande seule. Le petit monde d'essai du banc (cinq villes) est trop petit pour deux de ces lignes. La couche prend 110 à 140 ms, pour 30 visés : à reprendre en V4-233.

**Ce qui attend d'autres tickets** : la persécution comme cause (V4-50), la contrebande au marché noir (V4-88), le repaire comme lieu que l'on visite (V4-43), les raids qui font des captifs (V4-219).
