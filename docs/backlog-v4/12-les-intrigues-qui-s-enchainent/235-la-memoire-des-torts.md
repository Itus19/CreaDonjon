# ☑ V4-235 — La mémoire des torts : chaque fait grave laisse une trace datée · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une intrigue qui aboutit tue, ruine, emprisonne ou humilie quelqu'un, puis le monde l'oublie. Une fois le ticket fait, chaque fait grave écrit un **tort** : qui l'a subi, qui l'a commis, qui le sait, quand, et de quoi il découle. C'est la matière dont naissent les histoires suivantes.

**À faire.**
- Dans `src/core/intrigues`, tests d'abord, module pur : la nature d'un tort (liste fermée : mort, ruine, vol, humiliation, trahison, abandon, emprisonnement, blessure, déshonneur…), sa gravité, sa victime, son auteur, la liste de qui le sait, sa date, et le fait dont il découle (la chaîne des causes se suit d'un tort à l'autre).
- **Ce qui écrit un tort**, toujours le moteur (règle 9) : le dénouement d'une intrigue (`progress.ts`), un événement de la ville (`events.ts`, `cityWeeks.ts`), un combat, les faits de l'histoire que le tamis lit déjà (`sifting.ts` : ses rancunes deviennent des torts anciens).
- **Qui le porte** : la victime si elle vit, et ses proches d'après les relations et la famille (V4-238), chacun avec un poids tiré de sa psyché et de son lien.
- **L'usure** : un tort s'atténue avec les années, s'éteint par une réparation ou par la mort de son auteur, et se transmet affaibli à la génération suivante.
- Le stockage suit l'ADR de V4-234. Un besoin de schéma non prévu s'arrête et demande.
- Un tort est un secret de MJ tant que le personnage ne l'a pas appris (règle 5).
- Annuler un tour défait les torts que ce tour a écrits (relevés du journal, comme V3.2-145).

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §12 et §13.1, §13.3.

*Le format.* `src/core/intrigues/wrongs.ts` : `zWrong` (champs du §12.1), `WRONG_KINDS` (douze natures), `zWrongsBlockData` `{ __v: 1, live, past }`, enregistré au registre des blocs sous `wrongs`, visibilité MJ. Aucune table, aucune colonne.

*Les fonctions.* `tortDeLEffet(effet, distribution, semaine)` (un état voulu donne un tort) ; `tortDuHautFait` attend V4-237 ; `tortsDesRancunes(grudges)` (les rancunes du tamis deviennent des torts anciens) ; `porteursDuTort(tort, liens, semaine)` (§13.1) ; `usure(tort, semaine)` ; `eteindre(tort, statut, semaine)` ; `ajouterAuBloc(bloc, tort)` qui borne `live` à quarante et verse les éteints dans `past` ; `chaineDesTorts(bloc, id)` qui remonte par `cause.wrongId`.

*Le langage des gabarits.* L'effet `{ kind: "wrong", … }` entre dans `zIntrigueEffect` (`template.ts`), avec la vérification des rôles cités. Les vingt gabarits existants ne changent pas : leurs états suffisent à écrire leurs torts.

*Le serveur.* `src/server/services/intrigues.ts` écrit le tort dans l'écriture qui applique déjà les effets d'une étape ou d'une issue. Le bloc `wrongs` se lit dans la requête qui lit déjà `regime` (un type de plus dans `listBlocksByTypesForEntities`) : aucun chargement nouveau (`docs/QUOTAS.md`). L'annulation passe par le relevé `block_before` qui existe.

*Pièges.* Ne pas stocker les porteurs ni les poids (règle 16). Les liens de famille calculés (V4-238) arrivent par un paramètre `liens` : sans V4-238, seules les relations écrites comptent, et le module ne dépend pas de lui. Un tort dont la victime est un figurant sans graine ne s'écrit pas. `knownBy` ne contient jamais le personnage ni la victime morte. Une issue `fizzled` n'écrit rien.

*Tests en plus.* Le bloc ne dépasse jamais ses bornes. Un tort `marquant` passe aux enfants d'un porteur mort, à demi-poids ; un tort `notable` non. Un enfant porteur ne répond pas. Relire un bloc écrit par une version sans `past` ne casse rien.

*Budget.* `porteursDuTort` sous 0,2 ms pour un vivier de deux cents personnes.

*Migration.* Aucune. Mettre à jour `docs/SCHEMA.md` §7 (le type de bloc `wrongs`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une intrigue qui aboutit par une mort écrit un tort porté par les proches de la victime (test).
- [x] Un tort dont personne n'a vu l'auteur a un auteur inconnu de tous (test).
- [x] La chaîne des causes remonte d'un tort au fait qui l'a causé (test).
- [x] Un tort s'use, et une réparation l'éteint (tests).
- [x] Le même monde et la même graine donnent les mêmes torts (test).

**Dépend de.** V4-234.

**Ce qui a été fait** (22 décembre 2026).
- `src/core/intrigues/wrongs.ts`, pur, 25 tests (`wrongs.test.ts`) : `zWrong`, `zWrongTrace`, `WRONG_KINDS` (douze), `zWrongsBlockData` `{ __v: 1, live, past }` (`past` facultatif à la lecture), `usure`, `poidsDuTort`, `porteursDuTort` (victime vivante puis proches d'après les relations, la faction et la maison ; auteur et personnage jamais porteurs ; transmission aux enfants d'un porteur mort à demi-poids pour un tort marquant ou légendaire ; un mineur porte et attend), `eteindre`, `ajouterAuBloc` (borné à 40 et 60, les plus légers s'éteignent), `entretenirLeBloc` (auteur mort : `orphaned`, poids sous 0,2 : `faded`), `chaineDesTorts`, `renommerLesPersonnes` (un notable devenu page), `tortDeLEffet` et `tortsDeLEvenement`, `tortsDesRancunes`. Mesure : `porteursDuTort` sous 0,2 ms pour deux cents personnes (test).
- Le langage des gabarits gagne l'effet `{ kind: "wrong", wrong, victim, author, gravity? }`, avec la vérification des rôles cités (`template.ts`, `progress.ts`, `notables.ts`). Les vingt gabarits ne changent pas.
- Bloc `wrongs` au registre, réservé au MJ (`GM_ONLY_BLOCK_TYPES`), hors palette, jamais affiché comme bloc, écarté des liens de partage (`publicShare.ts` et son test de couverture).
- Serveur (`src/server/services/intrigues.ts`) : le bloc se lit avec `settlement` et `regime` (aucune lecture nouvelle) ; `appliquer` écrit les torts des événements d'intrigue et les rancunes du tamis en une écriture au plus, relevée (`block_before`, `block_created`) pour « Annuler ce tour ». Le chemin de la quête réussie (`contrecarrerIntrigueDeQuete`) écrit aussi les morts de l'échec ; il lit le personnage joué une fois, pour le tenir hors de `knownBy`.
- Règles fixées en codant, écrites au §12.2 de la spec : l'auteur d'un état et `knownBy` d'un tort d'intrigue ; la date stable d'un tort ancien.
- Reportés, sans choix de l'auteur à faire : les événements de la ville n'écrivent pas de tort tant que leurs victimes sont anonymes (V4-238) ; un combat écrit ses torts par ses hauts faits (V4-237). Aucune vue du bloc pour le MJ : elle demandera des esquisses.
- Aucune migration. `docs/SCHEMA.md` §7 à jour.
