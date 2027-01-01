# ☐ V4-389 — Écrire les tournures de l'intime, aux trois tons · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Dépend de** V4-388 pour les symboles et leurs cases. Les lignes directrices peuvent s'écrire avant.

**Objectif.** Donner à la plume de quoi dire la cour, le baiser, la déclaration, le refus, la nuit et le lendemain, aux tons pudique, romancé et cru, dans les trois registres du récit, sans redite sur une longue liaison.

**À faire.**
- Lignes directrices dans `specs/plume-du-moteur.md` : ce que chaque ton dit et ne dit pas ; l'accord sans genre supposé (la fiche décide) ; les trois personnes du récit ; aucun détail de corps que la fiche ne donne pas.
- Tournures du geste et de la réponse, pour chaque issue (accueille, tempère, refuse, s'offense), au moins douze moules par situation.
- La scène : ton pudique (le seuil, l'ellipse, le matin) ; ton romancé (le sentiment, le geste, le souffle) ; ton cru (les actes et les corps nommés simplement).
- Le lexique du corps et des actes, fermé, par ton : un mot par chose et par ton, pour que la grammaire accorde.
- Les lendemains, les revoyures, la rumeur, la jalousie.

**Ce que Fable écrit, et ce qui vient de l'auteur** (précisé le 31 décembre 2026). Fable écrit en entier les tons pudique et romancé, et un ton cru direct : les actes et les corps y sont nommés sans détour. Le niveau le plus explicite, anatomique et détaillé geste par geste, Fable ne l'écrit pas : c'est une limite de Fable, pas une question de droit ni de dépôt. L'auteur le fournit, écrit par lui ou par un autre outil, et Fable l'intègre : mise au format, cases, accords, vérificateur, banc. Ces tournures vivent dans le dépôt comme les autres (`src/i18n/plume/intimeCruFr.ts`), sauf si l'auteur préfère les garder dans `data/personnel/`.

**La référence de ton** (31 décembre 2026). L'auteur a remis des récits à lui : présent, deuxième personne, mots simples et anatomiques sans métaphore, montée lente par l'attente, regard porté sur le plaisir de l'autre, consentement dit à chaque étape. Ce sont des textes personnels : ils ne sont ni commités ni copiés ; les tournures qu'on en tire remplacent tout prénom par une case.

**La commande est écrite** : [389-commande-de-tournures.md](389-commande-de-tournures.md) liste les groupes de phrases qui manqueront sans doute, la façon de les écrire et la consigne pour un autre outil. À réviser quand V4-388 a fixé les symboles.

**Le gabarit à fournir à l'auteur**, dès que V4-388 a fixé les symboles : un fichier texte, une phrase par ligne, rangé par étape de la scène (approche, dévêtir, caresses, acte, fin, après) et par issue ; la liste des cases permises (`{nom:qui}`, `{sujet}`, `[tu|vous|il]`) ; les règles (adultes, consentement acquis, aucun genre ni anatomie supposés : une ligne par anatomie, marquée) ; et la quantité : douze phrases par étape pour commencer, soit une centaine, trois cents pour une longue liaison sans redite.

**Critères d'acceptation**
- [x] `npm run plume:banc` : aucune situation de l'intime sous douze moules.
- [x] Les tournures passent le vérificateur ; aucune ne suppose un genre ni une anatomie.
- [ ] Le gabarit et sa notice sont remis à l'auteur, et un premier fichier fourni par lui passe le vérificateur.
- [ ] L'auteur relit le ton sur la page de lecture.

**Les symboles, fixés par V4-388** (31 décembre 2026). Tout est dans `src/i18n/plume/intimeFr.ts` : `pc_intime_avance` (la demande), `pc_intime_reponse` (par `issue:` et `motif:`), `pc_intime_etape` (par `avance:` et `cran:`, seulement après un oui), `pc_intime_recue`, `_accord`, `_declin`, `_arret`, `_matin`, `_matin_seul`, `_jalousie`, `_a_plusieurs`, `_objet`, `_bref`. Cases : `{sujet}`, `{nom:qui}`, `{nom:autre}`, `{nom:temoin}`, `{objet}`. Les phrases de l'auteur vont dans `src/i18n/plume/intimeCruFr.ts`, avec les conditions `explicite`, `cran:raw` et `avance:…`. L'anatomie d'une personne n'arrive pas encore à la plume : une condition de plus à ouvrir (`conditions.ts`) quand les phrases la demandent, lue sur la fiche.

## Ce qui a été fait

### Premier lot — les trois tons (1er janvier 2027)

551 tournures de plus dans `src/i18n/plume/intimeFr.ts`, en fin de lot : la demande, l'accueil, l'attente, le refus et l'offense, chaque étape de la nuit aux tons romancé et cru, le premier pas de l'autre, l'accord, le refus et l'arrêt du personnage, le lendemain, la jalousie, et la phrase brève du réglage éteint. Le ton cru dit les choses sans détour, sans détail d'anatomie : le niveau le plus explicite reste celui que l'auteur fournit (`intimeCruFr.ts`, toujours vide).

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Moules de la situation la plus pauvre | 2 | 12 | 12 |
| Situations sous leur cible | 99 sur 99 | 0 | 0 |

- **Une parole entre guillemets ne dit jamais « tu » ni « vous »** : la plume ne sait pas si deux personnes se tutoient. Le vérificateur le refuse ; on tourne la phrase autrement (« C'est permis ? »).
- **Dans la grammaire** : après une parole finie (« Ne pars pas. »), le nom ou le pronom qui suit prend sa majuscule, comme après un point.
- Le banc (`npm run plume:banc`) compte maintenant l'intime, et un test refuse une situation sous douze moules.

**Ce qui reste.** Les phrases de l'auteur pour le niveau le plus explicite, et sa relecture du ton. Les registres âpre et soutenu n'ont qu'une à deux tournures à eux par situation : ils empruntent le reste au sobre.
