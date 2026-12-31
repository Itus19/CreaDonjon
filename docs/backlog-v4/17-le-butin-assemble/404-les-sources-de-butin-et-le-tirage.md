# ☑ V4-404 — Ce que portent les gens et ce que gardent les lieux est tiré pièce par pièce · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, l'arme d'une personne, le contenu d'une salle et le tas d'un monstre sont des objets assemblés, tirés à la découverte d'après qui les possède, et un réglage de partie choisit entre les objets du Manuel et les objets assemblés.

**À faire.**
- `tirerUnObjet(source, graine)` (spec §8) : base, matière, facture, enchantements, défauts, en appelant les fonctions de V4-401 et V4-402.
- Les sources : l'inventaire d'une personne à la création de sa page (son niveau donne une arme à sa mesure), les salles des lieux d'aventure (V4-356), les monstres qui amassent, les récompenses (plafond de V4-351). Une bête ne donne que des restes (V4-100).
- Le réglage du monde `butin` (`manual`, `assembled`) : l'ajouter à `REGLAGES_DU_MONDE` (`src/server/repos/blocks.ts`), sinon il se lit toujours à sa valeur par défaut ; il s'inscrit au registre des réglages de V4-417 (thème 18, le début de partie) si ce ticket est fait avant, et prend place dans l'écran des réglages du monde, à la préparation et en cours de partie.
- La récompense d'une quête suit son rang (`rangDeLaQuete`, V4-353) : valeur à dépenser et niveau de facture montent avec le rang, sous le plafond de V4-351. Décision de l'auteur du 31 décembre : le butin ne suit jamais le niveau du personnage, mais la difficulté de la quête oui.
- L'outil « Butin » du MJ (V4-259) propose le tirage assemblé.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Même source, même graine : même objet (test).
- [x] Sur mille personnes tirées, la valeur de l'arme suit la fortune et le niveau (test).
- [x] Aucun objet tiré ne dépend du niveau du personnage (revue du code : la fonction ne le reçoit pas).
- [x] Changer le réglage en cours de partie ne change aucun objet déjà tiré (test).
- [x] Une affiche de rang C de la guilde donne en moyenne une récompense de plus grande valeur qu'une affiche de rang E (test).
- [x] Le tirage ne coûte aucune requête de plus par tour.

**Dépend de.** V4-403.

**Ce qui a été fait** (31 décembre 2026). Aucune migration.
- `src/core/butin/bases.ts` et `data/butin/bases.json` : les 62 bases que le moteur assemble (armes, armures, bouclier, bijoux, étoffes, focaliseurs), prix et propriétés du SRD.
- `src/core/butin/tirage.ts` : `tirerUnObjet(source, graine)`, une graine par étape ; `tirerSousLaValeur` pour une somme à ne pas dépasser. Le niveau et la fortune de qui porte l'objet choisissent son artisan ; une ville sans magie n'enchante pour personne.
- `src/core/butin/sources.ts` : l'équipement d'une personne (`assemblerLeSac`), un trésor (`assemblerLeTresor`, au compte juste), la récompense d'une affiche (`recompenseEnObjet`, prise sur la prime : la moitié au plus en objet, le plafond de V4-351 tient), l'outil du MJ (`tirerDeRarete`).
- Le réglage du monde `butin` : schéma, lecture, écran des réglages (préparation et cours de partie). Le registre de V4-417 n'existe pas encore.
- Dans le jeu : `giveNpcGear` assemble l'arme et l'armure à la création de la page (une lecture des réglages, une fois par personne armée ; rien par tour) ; le tableau de la guilde annonce la somme et l'objet, la réussite remet les deux.
- L'outil « Butin » a une section « Objets assemblés », neuve à chaque tirage, sous la rareté choisie.
- Un objet dont la magie n'est pas reconnue entre dans un sac `identified: false` : le navigateur n'en reçoit que la matière, la facture et ce qui est reconnu ; le reste (propriétés, défauts, nom, origine, graine) suit le rangement à part de V4-95. L'étudier, l'identifier ou l'enfiler reconnaît tout d'un coup ; V4-407 le fera propriété par propriété.

**Ce qui attend un autre ticket.** Les trésors des lieux profonds ne se ramassent pas encore en partie : `assemblerLeTresor` se branche là où V4-359 remettra leur contenu (pour un monstre qui amasse, la provenance est la ville de sa victime).
