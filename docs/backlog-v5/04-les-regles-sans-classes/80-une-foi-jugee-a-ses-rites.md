# ☑ V5-80 — Une foi jugée à ses rites : méfiance, persécution, réputation des fidèles · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Décision de l'auteur du 1er janvier 2027 : une foi peut valoriser le meurtre ou le sacrifice, et c'est le monde qui y répond, pas la règle de magie. Aujourd'hui le mépris et la persécution d'une foi naissent des rapports de pouvoir, jamais de ce que la foi demande. Une fois le ticket fait, une foi dont les rites sont des crimes là où elle se pratique attire la méfiance, puis la persécution, jusqu'à disparaître ; et se dire de cette foi pèse sur la réputation.

**À faire.**
- Lire d'abord `specs/regles-sans-classes.md` §7.7, `specs/histoire-du-monde.md` §25 (attitudes envers une foi, conversions, lieu caché, guerre de foi) et la doctrine de V4-384.
- **Dans l'histoire** : comparer les actes que la doctrine valorise à la loi du lieu (`worldgen/lois.ts`). Plus ils sont des délits, plus l'attitude glisse de l'entente vers le mépris, puis la persécution. Réutiliser les attitudes et leurs effets existants, sans mécanique nouvelle ; la cause est écrite dans le fait, pour le récit et le wiki. Une foi que la cour pratique elle-même n'est pas jugée ainsi : c'est la loi qui plie.
- **Dans les deux sens** (précision de l'auteur du 1er janvier 2027) : tout dépend du lieu et de sa politique. Comparer aussi les valeurs de la doctrine à celles du peuple et du régime (`specs/societes.md`, les pôles de valeurs ; l'humeur guerrière de l'État). Un pays belliqueux accueille une foi de la guerre et du sang, l'entente y monte ; le même pays se méfie d'une foi de la paix et du pardon. Aucune foi n'est mauvaise en soi : seul l'écart avec le lieu compte.
- **En jeu** : être connu comme fidèle d'une foi méprisée ou persécutée change l'attitude de départ des présents et la réputation, par ce que chaque PNJ sait du personnage (il faut qu'il le sache : un signe porté, un rite vu, une rumeur). Un rite qui est un délit se juge comme tout délit.
- **Cacher sa foi** : le personnage peut la taire ou la dissimuler, par les règles de dissimulation existantes.
- Mesurer au banc de cohérence : sur dix graines, la part des fois éteintes et des persécutions ne doit pas sortir des fourchettes sans qu'on le décide ; tenir le budget de temps de l'histoire.
- Le réglage du monde qui coupe les rites durs (contenu mature) continue de s'appliquer.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] À graine fixe, une foi qui valorise le meurtre est plus souvent méprisée ou persécutée qu'une foi qui valorise le don, dans les villes où le meurtre est un délit (test, chiffres écrits).
- [x] La même foi violente est mieux reçue dans un État guerrier que dans un État paisible, et une foi de paix y est moins bien reçue (test, chiffres écrits).
- [x] La même foi, dans un État dont la cour la pratique, n'est pas persécutée pour ses rites (test).
- [x] Un PNJ qui ignore la foi du personnage ne change pas d'attitude (test).
- [x] Avec le réglage des fois « simple », l'histoire est identique à l'octet (test).

**Dépend de.** V5-34 (les genres d'actes d'une foi).

**Ce qui a été fait**
- **Un seul jugement** pour l'histoire et pour le jeu (`src/core/worldgen/foiJugee.ts`) : l'accord des actes de la foi avec les valeurs du lieu, moins ceux que sa loi punit.
- **L'histoire** : la note s'ajoute au rapport entre les fois ; la foi de la cour n'est pas jugée ; la mise hors la loi est un fait daté, avec l'acte en cause, que l'extinction cite. Réglage du monde « Les fois », « simple » par défaut.
- **Le jeu** : qui sait quelle est la foi du personnage (`src/core/rules/foiEnVue.ts`, `src/server/services/foiEnVue.ts`), le signe, la parole, le rite vu, le bruit ; la prière en cachette ; le sacrilège d'une foi pourchassée.
- **L'écran** : une ligne et ses gestes dans la carte « Ta tenue et l'usage » (forme existante, pas d'esquisse) ; côté MJ, ce qu'on pense de chaque foi de la ville.
- **Règles écrites** : `specs/histoire-du-monde.md` §25.8.

**Chiffres**
- Sur 400 cours tirées au hasard où le meurtre est un délit : la foi du sang est pourchassée par 227, celle du don par 53 ; méprisée ou pourchassée par 399 contre 310.
- La même foi du sang : 0,06 chez un peuple guerrier, −0,7 chez un peuple paisible. La foi sans armes : −0,46 et 0,35.
- Anteau, dix graines, 1 000 ans : persécutions de 35 % des rapports en moyenne à 38 %, fois éteintes de 83 à 100 en tout, même temps de calcul.

**Limites**
- Les parties déjà commencées gardent leur monde « simple » : le réglage se choisit avec l'histoire.
- Le chemin est testé sur une base simulée, jamais joué dans une vraie partie.
- En solo seulement ; à la table, le MJ voit ce que la ville pense de chaque foi et le joue.
