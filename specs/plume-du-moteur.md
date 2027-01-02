# La plume du moteur

Comment le moteur raconte lui-même, sans modèle d'IA. Conçu par V4-302 (30 décembre 2026), décidé par l'ADR 0198. Les tickets sont au thème 15 du backlog V4 (`docs/backlog-v4/15-la-plume-du-moteur/`).

**Sommaire** : 0 le but · 1 la chaîne · 2 le fait typé · 3 le contexte du tour · 4 le plan du récit · 5 les déductions sensibles · 6 la grammaire de tournures · 7 l'accord · 8 les registres · 9 les voix · 9 bis le niveau de langue · 10 la mémoire · 11 le texte rendu · 12 l'atelier et les cibles · 13 trois tours suivis, le geste du personnage, la première vue, la vie du lieu · 14 écrire une tournure · 15 les dépendances · 16 ce qui reste ouvert

---

## 0. Le but

Un tour joué sans modèle se lit comme un récit : ordonné, lié, accordé, coloré par ce que le personnage perçoit, dans le ton de la partie, et sans redite sur des centaines d'heures.

Trois règles ne plient jamais.

1. **Déduire, jamais inventer.** Tout mot du texte a une cause dans l'état du jeu. La plume n'ajoute ni personne, ni objet, ni geste, ni sentiment que le moteur n'a pas décidé.
2. **Le texte ne revient jamais dans le moteur** (ADR 0148, point 4). Il n'est ni relu, ni analysé, ni comparé.
3. **Les chiffres restent lisibles.** Le récit se lit au-dessus ; le jet, le DD, les dégâts et le prix se lisent dessous, tels quels.

Ce que la plume n'est pas : un générateur d'histoires. Ce qui arrive est l'affaire du moteur (présents, intrigues, quêtes, combat). La plume ne fait que le dire.

## 1. La chaîne

```
état du jeu ─▶ faits typés ─▶ plan du récit ─▶ grammaire ─▶ accord ─▶ voix ─▶ texte rendu
               §2             §4               §6           §7        §9      §11
                                 ▲                ▲   ▲
                    déductions sensibles §5   registres §8   mémoire §10
```

Tout vit dans `src/core/plume/` : des fonctions pures, à graine fixe, sans base ni réseau (règle 19). Les tournures, les champs lexicaux et le lexique sont des données dans `src/i18n/plume/`. Le serveur ne fait que lire l'état, appeler `raconter(faits, contexte)` et ranger le résultat au journal.

| Brique | Fichier | Entre | Sort |
|---|---|---|---|
| Fait typé | `fait.ts` | ce que le moteur vient de décider | `FaitNarrable[]` |
| Plan | `plan.ts` | les faits, le contexte | `PhrasePrevue[]` |
| Sensible | `sensible.ts` | le contexte | `Touche[]` (au plus deux) |
| Grammaire | `grammaire.ts` | une phrase prévue, les touches, la mémoire | une tournure développée, avec ses cases |
| Accord | `accord.ts` | la tournure et ses cases | une phrase française juste |
| Voix | `voix.ts` | les segments d'une réplique, la voix de la personne | la réplique récrite |
| Mémoire | `memoire.ts` | les tournures employées | l'anneau mis à jour |

## 2. Le fait typé (V4-303)

Un fait dit ce qui s'est passé en données. Sa phrase d'aujourd'hui devient sa tournure par défaut.

```ts
interface FaitNarrable {
  id: string;                    // unique dans l'événement
  sorte: SorteDeFait;            // liste fermée, voir plus bas
  acteur?: Ref;
  cible?: Ref;
  moyen?: { cle: string; nom: string };   // une compétence, une arme, un sort, un geste
  issue?: "reussite" | "echec" | "critique" | "fumble" | "partielle";
  mesures?: Readonly<Partial<Record<Mesure, number>>>;   // total, dd, de, part_pv… (liste fermée)
  lien?: { vers: string; sorte: "cause" | "opposition" | "suite" | "simultane" };
  circonstances?: readonly Circonstance[];   // liste fermée : plein_soleil, piege_declenche…
  chiffres?: string;             // la ligne lisible du dé : « Dextérité +3 »
  seuil?: string;                // ce qui explique le seuil : « porte solide 13, pluie +2 »
  texte?: string;                // ce que la personne a écrit, ou la raison d'une règle, cité tel quel
}

// La phrase d'aujourd'hui se recalcule du fait, elle n'est pas stockée :
function phraseParDefaut(fait: Omit<FaitNarrable, "id">): string;
// L'assistant des services : range le fait dans `types` et rend sa phrase.
function fait(types: FaitNarrable[], f: Omit<FaitNarrable, "id">): string;

interface Ref {
  id: string;                    // l'entité
  nom: string;                   // le nom que le personnage connaît (ADR 0144), jamais le vrai nom caché
  genre: "f" | "m" | "n" | "inconnu";
  nombre: "s" | "p";
  reprises: readonly string[];   // « l'aubergiste », « la vieille » : seulement ce que le personnage sait
  estLePersonnage: boolean;
}
```

Règles.

- `Ref` est résolu **côté serveur, avec ce que le personnage sait** (règle 5). Une reprise absente ne se déduit pas dans la plume.
- `lien` n'existe que si le moteur porte ce lien : un coup qui fait tomber, une parole qui répond à un geste. La plume n'en devine aucun.
- La marge (total moins seuil) se recalcule (`margeDe`), elle ne se range pas (règle 16) ; `mesures.part_pv` (dégâts sur points de vie maximum) est donnée par le moteur.
- Un fait secret ne porte ni son issue ni son seuil : le fait typé part avec la réponse du tour, comme la phrase (règle 5).
- `phraseParDefaut(fait)` redonne la phrase d'aujourd'hui : si une tournure manque, le texte retombe dessus, sans trou.
- **Le poids au journal.** Le fait se range en clés courtes, sans sa phrase. Il est sous `types` dans le `payload` de l'événement, à côté des `facts` montrés, dont il garde le rang. Plafond : deux fois les octets d'un tour d'aujourd'hui ; un jet passe de 458 à 667 octets (× 1,46), et un test tient le plafond.

- **Le recueil.** Pendant un tour, un service écrit `dire({...})` (`src/server/services/recueilDesFaits.ts`) : la phrase va où elle allait, le fait se range dans le recueil du tour, et l'événement garde ceux dont il montre la phrase. Un module du noyau, lui, reçoit ou rend ses `types`, et le service les verse par `recevoir`.
- **La liste codée** est `PHRASES_DES_FAITS` (`src/i18n/plume/faits/`, un fichier par famille, 174 sortes) : elle fait foi sur les noms ci-dessous, donnés à titre d'intention pour ce qui reste à convertir.

Les sortes, par familles (la liste exacte est fixée par V4-303, famille par famille) : la scène (`arrivee`, `moment`, `lumiere`, `meteo`, `decor`, `presences`, `venue`, `depart`, `passage`), les présents (`geste_present`, `air`, `replique`), les jets et les gestes hors combat, **codés** (`action_libre`, `jet`, `reussite_evidente`, `reussite_automatique`, `echec_automatique`, `sans_jet`, `tentative`, `tentative_secrete`, `piste_effacee`, `desamorcage`, `desamorcage_vain`, `rien_a_desamorcer`, `degagement`), le combat (`attaque`, `sort`, `sauvegarde`, `deplacement`, `reaction`, `etat_pose`, `etat_leve`, `chute_a_zero`, `mort`, `fuite`, `reddition`), les ressources (`soin`, `repos`, `depense`), le voyage (`etape`, `rencontre`, `bivouac`), le commerce (`achat`, `vente`, `marchandage`, `fabrication`), le savoir (`decouverte`, `nouvelle`, `quete`).

## 3. Le contexte du tour

Ce que toutes les briques lisent. Rien n'y est stocké qui se recalcule (règle 16).

```ts
interface ContexteDePlume {
  graine: number; tour: string;
  moment: MomentDuJour; saison: Saison;
  lumiere: Lighting; flamme: boolean;       // une lumière allumée (lumieres.ts) ou un repère du plan qui brûle
  meteo: { percue: readonly WeatherCue[]; exposition: Exposure } | null;
  lieu: { sorte: string; rang: "pauvre" | "modeste" | "aise" | "riche"; biome: string };
  foule: "vide" | "seul" | "peu" | "du_monde" | "plein";   // présents rapportés à la taille de la pièce
  combat: boolean;
  registre: Registre; personne: "tu" | "vous" | "il";
  voix: "marquees" | "legeres" | "non";
  memoire: Memoire;
}
```

Une **condition** de tournure ou de déduction est une clé de ce contexte ou du fait : `moment:nuit`, `lumiere:dim`, `flamme`, `foule:plein`, `issue:echec`, `marge:de_loin`. La liste des clés est fermée et typée ; une clé inconnue fait échouer les tests (V4-312).

Les mesures se rangent en crans nommés, pour que les tournures n'aient pas de nombres à lire :

| Mesure | Crans |
|---|---|
| `marge` d'un échec | `de_peu` (1 ou 2), `net` (3 à 5), `de_loin` (6 et plus) |
| `marge` d'une réussite | `de_justesse` (0 à 2), `net` (3 à 7), `haut_la_main` (8 et plus) |
| `part_pv` d'un coup | `egratignure` (moins de 10 %), `leger` (10 à 24 %), `serieux` (25 à 49 %), `terrible` (50 % et plus) |

## 4. Le plan du récit (V4-306)

Le plan choisit ce qui se raconte et dans quel ordre. Il ne produit aucun mot.

1. **Peser.** Chaque sorte de fait a un poids (une mort 10, un coup qui porte 6, un geste de présent 3, l'heure 1). Un fait lié à un autre hérite du poids le plus fort.
2. **Borner.** La longueur visée vient du registre et de la situation (§8). Les faits les plus légers sortent d'abord ; trois faits semblables écartés se résument en un (« trois autres coups ne portent pas »). Le journal garde tout.
3. **Ordonner.** Le temps qui passe, l'arrivée, le décor et la lumière, les gens, les gestes, ce qui se dit ; en combat, l'ordre d'initiative.
4. **Fondre.** Deux faits vont dans la même phrase s'ils ont le même acteur, ou un `lien`. Jamais plus de deux.
5. **Lier.** Le lien choisit la famille de liaison : `cause` (« si bien que », deux-points), `opposition` (« mais », « pourtant »), `suite` (« puis »), `simultane` (« tandis que »). Sans lien, pas de liaison : un point.
6. **Reprendre.** La première mention d'une personne est son nom ; la suivante, un pronom si le genre est connu et s'il n'y a pas d'ambiguïté, sinon une reprise de `Ref.reprises`, sinon le nom.

7. **Rythmer.** Deux phrases de suite n'ont pas la même attaque (un nom en tête, un complément de temps, une liaison) : le plan passe à la grammaire l'attaque de la phrase d'avant, qui écarte les tournures de même attaque tant qu'il en reste. Une phrase de plus de vingt mots est suivie d'une courte.

```ts
interface PhrasePrevue {
  faits: readonly [FaitNarrable] | readonly [FaitNarrable, FaitNarrable];
  liaison: "cause" | "opposition" | "suite" | "simultane" | null;
  mentions: Readonly<Record<string, "nom" | "pronom" | "reprise">>;
}
```

**Codé (V4-306)** : `src/core/plume/plan.ts` rend des éléments fondus ou seuls ; `direLaScene` les écrit l'un après l'autre et choisit alors les mentions, parce qu'elles dépendent de la phrase écrite juste avant. Une tournure jamais lue passe avant l'attaque différente.

**Au combat (V4-313).** Le service compose sa ligne de chiffres et la donne au fait (`texte`) : la phrase d'origine d'un fait de combat, c'est elle, et elle ne s'écrit pas deux fois au journal. La plume n'en relit rien ; elle raconte d'après la marge, la part des points de vie et les circonstances. Ce qui a arrêté un coup (abri, bouclier, armure) ne se dit que si le total aurait suffi sans. Le texte est un événement à part, accroché au jet du tour, qui porte la mémoire des tournures récentes.

**Le temps long (V4-315).** Une famille par service (`tempsLong.ts`, table `LECTURES`) : une sorte de fait y dit son symbole, son rang et son poids ; une sorte absente reste une ligne. Les phrases ouvrent la scène du tour et disent elles-mêmes le temps passé. Leur mémoire remonte aux derniers tours, pas au seul texte d'avant : dix jours de route sont dix tours. Une longue durée ne se redit pas jour par jour : le moteur tient un carnet, la fin en tire trois phrases, et le détail reste en lignes.

## 5. Les déductions sensibles (V4-307)

Une déduction dit : « dans cet état, ce champ lexical est permis ».

```ts
interface Deduction {
  champ: string;                 // « penombre », « brouhaha », « tambourinement »
  sens: "vue" | "ouie" | "odorat" | "toucher";
  si: readonly Condition[];      // toutes vraies
  cause: string;                 // dite à qui la demande : « nuit, et une flamme allumée »
}
```

| Champ | Sens | Conditions |
|---|---|---|
| pénombre | vue | `lumiere:dim` et `flamme` |
| noir | vue | `lumiere:dark` |
| contre-jour | vue | `lumiere:bright`, intérieur, `moment:soir` ou `aube` |
| tambourinement | ouïe | pluie ou grêle perçue, intérieur |
| brouhaha | ouïe | `foule:plein`, lieu où l'on parle (taverne, marché) |
| silence | ouïe | `foule:vide` ou `seul`, `moment:nuit` |
| froid qui mord | toucher | température sous le seuil du danger (V4-92), extérieur |
| marée, saumure | odorat | étal de poisson présent, ou lieu de port |

**Codé par V4-307** : `src/core/plume/sensible.ts` (les règles, 38 champs) et `src/i18n/plume/champsFr.ts` (les mots, un millier d'entrées). Un champ offre des noms, des adjectifs, des verbes, des images, et des **fonds** : un complément qui se glisse dans une autre phrase (« dans la pénombre »). N'importe quel nom d'un champ va avec n'importe lequel de ses verbes. Le tri par registre viendra avec V4-308.

- **L'état se lit** dans `src/server/services/ceQuiSeSent.ts`, en entrant ou quand l'heure change, avec la météo. Entre deux, le texte n'a pas de touche.
- **Une flamme éclaire** : dans une pièce où un âtre ou une torche brûle, la nuit n'est plus « noire » mais faible, et le texte ne dit plus « on n'y voit rien ».
- **Une touche remplace** la phrase de lumière ou de temps qu'elle redirait.
- **Une touche ne fait pas un texte** : un tour où rien ne bouge reste muet.
- **Pas d'ivresse** : aucun état du moteur ne la porte encore. **La blessure** ne se dit que si elle est sérieuse à coup sûr, sans relire la fiche.

**Le corps du personnage** est un champ comme les autres : fatigue, faim, soif, froid, chaleur, blessure, ivresse, peur, quand un état ou une jauge du moteur les porte (« tes jambes pèsent », pour un cran d'épuisement).

Par texte, **deux touches au plus** (en entrant ou après un long moment ; sinon une, une fois sur trois), de deux sens et de deux causes différents, et pas celles du texte précédent (§10). Une touche se dit seule, par le symbole `touche` et ses cases (`{nom}`, `{adjectif}`, `{verbe}`, `{image}`), ou entre dans une arrivée ou un geste par la case `{fond}`.

## 6. La grammaire de tournures (V4-304)

```ts
interface Lot {                  // des tournures écrites ensemble
  lot: string;                   // court et stable : « moment-nuit »
  symbole: Symbole;              // ce qu'elles disent : « arrivee », « attaque.touche », « liaison.cause »
  si?: readonly Condition[];     // plus il y en a, plus elles sont précises
  registre?: Registre;           // absente : vaut pour tous (V4-308)
  textes: readonly string[];
}
```

**Codé par V4-304** (`src/core/plume/`). Une tournure est nommée par son lot et son rang (« moment-nuit:2 ») : on ajoute toujours à la fin d'un lot. La liste des symboles, avec les cases que le moteur donne à chacun, est dans `symboles.ts` ; celle des conditions dans `conditions.ts`. Une case hors du contrat de son symbole est refusée par le vérificateur (`verifier.ts`) : la tournure affirmerait un fait qu'elle n'a pas reçu.

Les cases d'un texte :

| Case | Ce qu'elle fait |
|---|---|
| `{cle}` | un texte déjà fait, donné par le fait (`{geste}`, `{duree}`), tel quel |
| `{#symbole}` | développe un autre symbole (emboîtement, profondeur bornée à 4) |
| `{nom:x}` | le nom de `x`, ou « tu », « vous » quand le récit lui parle ; la reprise vient avec le plan (V4-306) |
| `{il:x}` | le pronom : « il », « elle », « iel », « tu », « vous » |
| `{le:x}` `{un:x}` `{de:x}` `{a:x}` | l'article ou la préposition, élidés et contractés |
| `{v:verbe:x}` | le verbe au présent, accordé avec `x` ; `{v.imparfait:…}`, `{v.passe:…}` pour les deux autres temps |
| `{adj:mot:x}` | l'adjectif ou le participe accordé avec `x` |
| `{fond}` | une touche sensible en complément : « dans la pénombre » (§5) |
| `{chiffre:mot:cle}` | un nombre exact et ce qu'il compte : « une heure », « seize jours », « 24 jours » |

Le choix, à graine fixe (partie, tour, identifiant du fait) :

1. garder les tournures du symbole dont toutes les conditions sont vraies et dont le registre convient ;
2. écarter celles de l'anneau de mémoire, tant qu'il en reste ;
3. parmi les restantes, tirer avec un poids de `1 + 2 × nombre de conditions` : la plus précise l'emporte souvent, pas toujours, pour que la tournure générale revienne aussi ;
4. une tournure à qui il manque une case, ou dont un symbole emboîté n'a rien à dire, laisse sa place à une autre ;
5. s'il ne reste rien, `phraseParDefaut(fait)`.

Une tournure qui accorde une personne (`{adj:…:x}`, pronom genré) n'est gardée à l'étape 1 que si le genre de `x` est connu. **Chaque symbole doit donc avoir au moins une tournure qui n'accorde personne** : c'est elle qui sert pour un genre inconnu. Le neutre est un genre connu : il a ses formes au lexique.

## 7. L'accord (V4-305)

**Codé** (`src/core/plume/accord.ts`). La grammaire lui donne chaque case accordée et le nom `x` que l'appelant fournit (`noms`) ; il rend la forme, ou rien, et la grammaire prend alors une autre tournure. Au contrat d'un symbole, un nom accordé s'écrit `@x`.

- **Noms** : le lexique donne genre, pluriel, initiale (voyelle, h muet, h aspiré). Un nom se lit tel qu'il est écrit, sans rien stocker : son article dit son genre et son nombre (« Le Fanal », « une rousse ») ; sans article, son premier mot s'il est au lexique (« Auberge du Pont ») ; sinon le genre de la fiche. L'initiale se déduit de l'orthographe et d'une liste de h aspirés.
- **Élision et contraction** : `le`, `la`, `de`, `que`, `ne`, `je`, `se` devant voyelle ou h muet ; `à le` → `au`, `de les` → `des`, etc.
- **Le pronom devant son verbe** (V4-386) : `{lui:x}` (« lui », « leur », « te », « vous ») et `{cod:x}` (« le », « la », « l' », « les », « te », « vous »), élidés devant ce qui suit. Un genre inconnu refuse « le » et « la », jamais « lui » ni « l' ».
- **Adjectifs et participes** : quatre formes au lexique, plus la forme neutre choisie par le projet (point médian) quand le genre est `n`.
- **Verbes** : présent, imparfait, passé composé. Le récit est au présent (comme le texte de scène d'aujourd'hui) ; l'imparfait et le passé composé servent aux rappels (§10) et aux résumés. Les verbes réguliers se conjuguent par règle, les irréguliers sont listés au lexique.
- **La personne du récit** : `tu`, `vous` ou `il` pour le personnage ; une case `{nom:x}` dont `x` est le personnage rend le bon pronom et accorde le verbe.
- **La ponctuation** : majuscule en tête (déjà posée par qui compose la phrase) ; les espaces insécables se posent au rendu du texte (V4-306).

Le lexique (`src/i18n/plume/lexiqueFr.ts`) ne contient que les mots employés par les tournures. Un mot employé et absent fait échouer les tests.

## 8. Les registres (V4-308)

| Registre | Ton | Exemple pour la même arrivée |
|---|---|---|
| `sobre` | constate, phrases courtes | « Le Fanal. Il fait nuit, la salle est mal éclairée. » |
| `apre` | concret, rude, sans fioriture (le réglage « Récit » de l'auteur) | « Le Fanal pue la suie et la laine mouillée. La nuit est tombée. » (si l'odeur est déduite) |
| `soutenu` | ample, imagé | « Le Fanal s'ouvre sur une salle que la nuit a gagnée, où la pénombre tient lieu de tenture. » |

Le registre de la partie est dans `table_settings.recit`. Le lieu ne change pas de registre : il change de **champs** (un bouge et un temple n'offrent pas les mêmes mots), par sa sorte et son rang.

Longueurs visées, en phrases :

| Situation | sobre | apre | soutenu |
|---|---|---|---|
| Arrivée dans un lieu | 2 à 3 | 3 à 4 | 4 à 5 |
| Tour calme | 0 à 1 | 1 à 2 | 1 à 2 |
| Jet | 1 | 1 à 2 | 2 |
| Tour de combat (tous les acteurs) | 2 | 2 à 3 | 3 à 4 |
| Voyage | 1 à 2 | 2 à 3 | 3 à 4 |
| Repos | 1 | 1 à 2 | 2 à 3 |
| Temps passé d'un coup | 2 à 3 | 3 à 4 | 4 à 5 |

Un tour où rien ne bouge n'a toujours pas de texte.

En place depuis V4-308 : le réglage est `recit.registre_plume` (âpre par défaut), à part du champ libre `registre`, la consigne du modèle. `sobre` n'a pas de condition : c'est le repli de tout symbole sans tournure du ton. Un voyage demande une phrase de plus que prévu, parce que son résumé en a trois (V4-315). Le récapitulatif, les paroles entendues et les répliques gardent un seul ton.

**Les réglages** (V4-316) : la longueur « courte » (`recit.richesse_plume: breve`) retire une phrase à chaque ligne du tableau, une au moins, et tait les touches sensibles (§5). `recit.causes_plume` montre leur cause sous la scène. Le tour d'exemple de l'écran (`apercu.ts`) passe par la vraie plume, dans le navigateur.

## 9. Les voix (V4-309, V4-310)

Une réplique passe par `segmenter`, qui la découpe en **segments** `{ texte, protege }` avant tout filtre. Sont protégés, et sortent tels quels : les noms que le moteur connaît (la personne, les entités, les sujets de conversation, l'endroit où elle renvoie), les nombres en chiffres ou en lettres avec leur pièce (« 4 pc »), et tout mot à majuscule au milieu d'une phrase ou suivi d'un autre. Limite connue : un nom d'un seul mot, en tête de phrase et absent du wiki, n'est pas reconnu.

La **façon de prononcer** est un seul trait, `personality.speech.voice`, tiré une fois avec la façon de parler (`faconDeParler`, graine de la partie et de la personne) : douze personnes sur cent en ont une, et jamais une que leur façon de parler contredit (« à voix basse » et une voix qui porte). Une esquisse garde la sienne en devenant une fiche. Le MJ la change dans le bloc Personnalité. L'accent d'un peuple s'y ajoutera, calculé et jamais stocké (V4-310).

| Façon | Clé | Règle d'écriture | Exemple |
|---|---|---|---|
| zozotement | `lisp` | `s`, `ss`, `ç`, `c` doux, `j`, `g` doux → `z` | « Ze vous zure que z'ai rien vu. » |
| chuintement | `hushing` | `s`, `ss`, `ç`, `c` doux → `ch` | « Ch'est pas moi, cheigneur. » |
| bégaiement | `stutter` | la première consonne d'un mot redoublée, un mot sur cinq au plus, à graine fixe | « Je ne sais p-pas. » |
| nasillement | `nasal` | dit en incise seulement (aucune écriture lisible) | « C'est dit du nez. » |
| mots mangés | `clipped` | finales en `-re`, `-le` après consonne tombent ; `ne` tombe ; `je` et `le` se collent | « J'peux pas vous l'rendre. » |
| débit haché | `halting` | une virgule devient un point | « Non. Pas ici. Pas ce soir. » |
| voix qui porte | `loud` | majuscules, deux phrases au plus | « PAS ICI ! » |
| murmure | `whisper` | dit en incise, points de suspension en tête | « … pas ici. » |

Le `s` final, le plus souvent muet, et le `s` entre deux voyelles, qui sonne déjà `z`, ne bougent pas.

**L'accent d'un peuple** (V4-310, `accents.ts`) est du même moule : deux ou trois règles d'une liste fermée de treize (`src/i18n/plume/accentsFr.ts` : le r roulé « rr », « w » pour « v », « ch » pour « j », « ou » pour « u », un h soufflé, une finale avalée…), tirées de la graine du monde, plus souvent celles que sa langue de nommage porte (V4-37). Deux peuples d'un monde n'ont jamais les mêmes. Un mot prend une règle au plus. Rien n'est stocké.

L'accent ne s'écrit que s'il est étranger ici : la personne n'habite pas cette ville (elle a sa place dans une autre, ou elle loge ou passe), et son peuple n'est pas le plus nombreux du lieu. Sur la route, ou quand on ne sait pas d'où elle vient, rien. Une personne qui passait, ancrée puis retrouvée ailleurs, n'a plus d'attache connue et perd son accent.

Chaque peuple a aussi quatre mots de chez lui (un salut, un juron, « oui », « l'étranger »), nommés dans sa langue. Qui parle familièrement les laisse échapper : au salut toujours, ailleurs une réplique sur trois (une sur six en `legeres`), à une place où le sens se devine.

L'accent et la façon de prononcer partagent la limite de lisibilité : à deux, l'accent en prend la moitié. Au réglage `non`, l'incise dit « L'accent n'est pas d'ici. ».

**La limite de lisibilité** : un mot touché sur trois dans une réplique (arrondi au-dessus, pour qu'une phrase courte garde la voix) ; au-delà, les mots les plus longs sont épargnés d'abord. Au réglage `legeres`, un mot sur six, un bégaiement sur dix, une virgule sur deux et une seule phrase criée. Au réglage `non`, la réplique est intacte et une phrase sans accord suit les guillemets (« C'est dit en zozotant. »), à la première réponse d'une conversation seulement.

Le réglage vit dans `table_settings.recit.voix`, marqué par défaut, et vaut à tous les crans. La façon s'apprend comme le reste : dite la première fois qu'on entend la personne, avec sa façon de parler (facette `speech`). Ce qui entre au wiki ou dans la mémoire des PNJ est le contenu net, jamais la réplique récrite.

L'ordre des filtres : accent, puis façon, puis volume.

## 9 bis. Le niveau de langue et l'adresse (V4-318)

Deux déductions de plus, pour les répliques seulement. Le récit garde le registre de la partie (§8).

**Le niveau de langue** de qui parle : `populaire`, `courant`, `soigne`, `soutenu`. Il part de la classe de la personne (V4-39), monte d'un cran pour un métier de lettres ou de culte, descend d'un cran sous la colère ou l'ivresse quand le moteur les porte. C'est une condition de tournure et un rang du lexique : « bouffer », « manger », « se restaurer », « souper ».

**L'adresse** envers le personnage :

| Écart de rang (celui qui parle, face au rang qu'il prête au personnage) | Attitude amicale | Attitude neutre | Attitude hostile |
|---|---|---|---|
| Parle à plus haut que soi | « messire », vous, déférence | vous, titre | vous, sec, sans titre |
| Parle à un égal | tu ou vous selon le niveau, « l'ami » | vous | tu, sans égard |
| Parle à plus bas que soi | tu, bienveillant | tu ou vous distant | tu, « toi là » |

Le rang du personnage est celui qu'on **lui prête** : sa tenue, ses armes, sa réputation, une charge connue. Jamais sa fiche. Les usages d'un peuple peuvent déplacer la table quand ses mœurs le disent.

**Tel que codé** (`src/core/plume/niveauDeLangue.ts`). Quatre rangs : à l'écart, qui travaille, qui possède ou sert le temple, la noblesse. Le rang prêté est le plus haut de ce que disent le train de vie vécu, une tenue ou une armure de prix, un surnom qui honore, une charge connue ; sans rien, on prend le personnage pour quelqu'un qui travaille. La colère demande une hostilité montrée et une nature impulsive. Un titre se dit au premier échange, puis une fois sur trois, jamais devant la réponse elle-même ni devant une exclamation ; un parler soigné se passe de « toi, là ». Une tournure n'a pas à déclarer son pronom : il se lit dans le texte, et un test refuse celle qui mêle les deux.

Le niveau se croise avec la manière de parler (hésitant, bavard, posé, bref, familier, V4-229) et avec la voix (§9) : les trois sont indépendants. Rien n'est stocké.

## 10. La mémoire (V4-311)

- **L'anneau** : les 256 dernières tournures et touches employées, par identifiant court. Il n'est pas gardé à part : il se relit des soixante derniers textes du journal (`SceneAuJournal.tournures`), une lecture d'environ 5 Ko par tour. Ce qui n'a pas servi passe d'abord ; quand tout a servi, la plus ancienne tournure revient (`src/core/plume/memoire.ts`).
- **Les rappels** ne sont pas stockés : ils se lisent sur le journal, borné à ce que le personnage a vécu ou appris. Trois sortes pour commencer : le lieu revu (« plus vide que la veille »), la personne revue après un fait marquant (« Bran boite encore »), le geste répété (« pour la troisième fois »).
- **Les premières fois** se disent : premier passage dans un lieu, première neige de la partie, premier mort.

- **Le récapitulatif** (V4-322) : quand on rouvre la partie, de trois à six phrases disent ce qui s'est passé de plus lourd, où l'on était, avec qui et ce qui pressait ; chaque journée finie a sa page. Le passé composé n'emploie que l'auxiliaire « avoir », parce que le genre du personnage peut être inconnu. Le texte se recompose à la lecture (`src/core/plume/recapitulatif.ts`).

## 11. Le texte rendu

```ts
interface TexteDePlume {
  segments: readonly { sorte: "recit" | "replique"; texte: string; de?: string }[];
  chiffres: readonly string[];        // les lignes lisibles, dans l'ordre des faits
  tournures: readonly string[];       // pour la mémoire
  causes: readonly string[];          // pour le mode de vérification : chaque touche et sa cause
}
```

Le fil affiche les segments, puis les chiffres dessous, puis le détail dépliable des faits. Le texte est composé à tous les crans et gardé au journal ; un récit d'IA prend sa place quand il existe. Le texte peut aussi être **donné** à un modèle pour reformulation (encadré comme une donnée, règle 10) ; il n'est toujours jamais **relu** par le moteur.

**Le cran « reformulé »** (V4-317, `src/core/plume/reformulation.ts`, `src/server/ai/soloReformulation.ts`). Le moteur raconte seul, exactement comme au cran « sans récit » ; son texte s'affiche tout de suite, puis un modèle minuscule le récrit. Un garde compare les deux avant que la version du modèle prenne la place au fil. Il refuse :

- un nom perdu ou ajouté (les mots que les tournures emploient elles-mêmes ne comptent pas pour des noms) ;
- un nombre perdu, changé ou ajouté, en chiffres ou en lettres ;
- une parole entre guillemets qui manque, s'ajoute ou change de place ; simplement mal recopiée, elle reprend son texte exact ;
- une longueur sous 60 % ou au-dessus de 160 % de l'original, une autre personne du récit, un mot d'anglais.

Un refus, une panne ou un fournisseur absent ne se voient pas : le texte de la plume reste. Le garde ne comprend pas le sens : un verbe retourné avec les mêmes noms et les mêmes nombres passerait. Les faits et les chiffres, lisibles sous le récit, restent la référence.

## 12. L'atelier et les cibles (V4-312)

Trois outils, sans base ni modèle.

- **Le vérificateur** (dans `npm run test:unit`) : cases, symboles et conditions connus ; mots au lexique ; une tournure sans accord par symbole ; aucune tournure qui nomme un fait qu'elle ne reçoit pas ; pas de « tu » ni de « vous » en dur.
- **Le compteur** : pour chaque situation (symbole × registre × conditions courantes), le nombre de textes distincts possibles.
- **Le banc de lecture** (`npm run plume:banc`) : des milliers de tours tirés, lus heure par heure.

Un **moule** est une phrase sans ses noms ni ses cases : c'est lui que l'on compte, parce que c'est lui que l'œil relit. Codé par V4-312 (`src/core/plume/banc.ts`) ; les premières mesures sont dans le ticket.

Cibles :

| Mesure | Cible |
|---|---|
| Moules par situation ordinaire | 12 au moins |
| Moules par situation fréquente (geste de présent, coup porté, coup raté, arrivée, jet raté) | 40 au moins |
| Même phrase relue à moins de vingt tours | jamais, tant qu'une autre convient |
| Phrases déjà lues telles quelles dans les dix dernières heures de jeu | moins de 5 % |
| Temps de composition d'un tour | moins de 5 ms |

Une heure de jeu compte pour 40 tours dans le banc, tant qu'aucune partie réelle ne dit mieux.

## 13. Trois tours suivis

### a. Une arrivée de nuit

**État.** Le personnage entre au Fanal (auberge modeste), 22 h. `lumiere: dim`, l'âtre du plan brûle (`flamme`). Il pleut dehors, on l'entend (`percu: pluie`). Six présents, salle moyenne (`foule: du_monde`). Mabelle (genre `f`, connue comme « l'aubergiste ») essuie une chope, l'air las.

**Faits.** `arrivee(lieu: Le Fanal)`, `moment(nuit)`, `lumiere(dim)`, `meteo(pluie perçue)`, `presences(6)`, `geste_present(Mabelle, essuie une chope, air: las)`.

**Plan** (registre `apre`, 3 à 4 phrases). `arrivee` + `moment` fondus ; `lumiere` ; `meteo` ; `presences` + `geste_present` fondus (suite). `moment` aurait sauté le premier s'il avait fallu couper.

**Sensible.** `penombre` (vue : nuit, et une flamme allumée) ; `tambourinement` (ouïe : pluie, sous un toit). `brouhaha` n'est pas permis : la salle n'est pas pleine.

**Texte.** « Le Fanal, à la nuit tombée. La salle baigne dans la pénombre ; l'âtre fait bouger les ombres. La pluie tambourine sur le toit. Six personnes s'y tiennent, et Mabelle essuie une chope, l'air las. »

Tout y a une cause : « l'âtre » vient du plan, « les ombres » du champ `penombre`, « sur le toit » du champ `tambourinement`.

### b. Un jet raté

**État.** Le personnage crochète la serrure du cellier. Escamotage, total 9 contre DD 15.

**Fait.** `jet(acteur: le personnage, moyen: outils de voleur, cible: la serrure du cellier, issue: echec, marge: -6)`, chiffres « Escamotage : 9 contre DD 15, échec ».

**Plan.** Une phrase. **Conditions** : `issue:echec`, `marge:de_loin`.

**Texte** (personne `tu`). « La serrure du cellier ne veut rien savoir : tu en es loin. »
Dessous : « Escamotage : 9 contre DD 15, échec. »

Avec une marge de 1, la tournure tirée aurait été de la famille `de_peu` : « Il s'en faut d'un rien, mais la serrure du cellier tient. »

### c. Un coup en combat

**État.** Bran (genre `m`, voix qui porte, but de combat : arrêter sans tuer) frappe le personnage à la hache : 17 contre CA 15, 8 dégâts tranchants, il reste 11 points de vie sur 30. Le moteur décide ensuite qu'il somme le personnage de se rendre.

**Faits.** `attaque(acteur: Bran, cible: le personnage, moyen: hache, issue: reussite, marge: +2, part_pv: 27 %)` ; `replique(Bran, sommation)` avec `lien: suite` vers l'attaque.

**Plan** (combat, 2 à 3 phrases). Les deux faits ont le même acteur : fondus, liaison `suite`.

**Texte.** « La hache de Bran passe ta garde de justesse et mord profond. « RENDS-TOI ! » »
Dessous : « Attaque : 17 contre CA 15, 8 dégâts tranchants (11/30 PV). »

« De justesse » vient de la marge, « mord profond » du cran `serieux`, les majuscules de la voix de Bran. Au cran sobre, aucune partie du corps n'est nommée (§13 quinquies).

### 13 bis. Le geste du personnage (V4-319)

Le texte d'un tour s'ouvre sur ce que le personnage fait, redit par le moteur d'après ce qu'il a **lu** de la phrase tapée : un verbe reconnu, une cible, un moyen. Aucun mot tapé n'entre dans le récit hors des guillemets d'une parole. Ce qui n'a pas été lu n'est pas raconté.

**Fait (V4-319).** Les règles tenues par `gesteDuPersonnage.ts` : la tournure dit le geste **entrepris**, jamais son résultat ; l'issue est une phrase à part (`pc_issue`), tirée de l'épreuve et de la marge, et se tait pour une recherche ou une discrétion ; un déplacement ne se raconte que s'il a eu lieu ; après un geste raté, la suite de la phrase se tait. Une tournure du personnage s'écrit une fois pour les trois personnes : « {sujet} [pousses|poussez|pousse] {cible} », sans aucun accord avec le personnage.

### 13 ter. La première vue (V4-320)

La première fois qu'un lieu, une personne, une créature ou un objet est perçu, deux ou trois phrases le décrivent d'après sa fiche : les traits les plus rares d'abord, ce qui est porté à découvert, puis une touche sensible. Ensuite, seulement ce qui a changé. Rien de caché n'y entre.

Fait (30 décembre 2026) : `src/core/plume/premiereVue.ts`. La rareté d'un trait vient des poids du tirage (`worldgen/traits.ts`). Ce qui a été décrit se garde en facettes découvertes (`seen`, `seen:<quoi>`), écrites seulement pour les phrases restées dans le texte. Deux personnes au plus en entrant, une par tour ensuite ; dans le noir sans lumière, rien ne se voit, sauf pour qui a la vision dans le noir : en gris, sans aucune couleur.

Regarder quelqu'un exprès (« je regarde Mira », « j'examine le garde ») décrit cette personne, même déjà vue, et personne d'autre ; si sa page vient de naître, ses traits se tirent ce tour-ci (`quiEstRegarde`).

### 13 quater. La vie du lieu (V4-321)

Là où l'on parle et où il y a du monde, un sujet que le moteur porte déjà (nouvelle, rumeur, prix, loi) s'entend de temps en temps, au plus un par texte. Ce qui est entendu est su, avec sa source, par le même chemin que ce qu'un présent dit.

**Fait.** Les sources sont une liste fermée et publique (`src/core/plume/vieDuLieu.ts`) : événement visible des deux derniers jours, loi, édit, cours du marché d'ici. Une intrigue, une quête ou un événement étouffé n'y entrent pas. Une source nouvelle s'ajoute là, avec sa façon d'être apprise dans `src/server/services/vieDuLieu.ts`.

### 13 quinquies. La violence (V4-390)

Trois crans, lus par `cranDeViolence` : `modest` dit l'issue, `romantic` nomme la blessure (« une entaille à la gorge »), `raw` la montre (« la gorge tranchée »). Le réglage `violence_crue` éteint vaut `modest` : jamais de sang ni d'organe.

- Une tournure n'écrit aucune partie du corps. Elle reçoit `{atteinte}` (ce que fait le coup : « tranche la gorge ») ou `{plaie}` (ce qu'on en voit), que `anatomie.ts` compose d'après la forme de la créature, l'arme et la gravité. Les mots sont dans `src/i18n/plume/violenceFr.ts`.
- La zone n'est pas une règle et ne se stocke pas : elle se recalcule du coup. La lame et la masse n'ont aucune zone mortelle en commun, sur aucune forme (test).
- Une créature sans fiche lisible n'a pas de zone : on ne la devine pas.
- Une plaie connue se dit toujours : une tournure qui l'oublierait est écartée.
- La scène garde les corps et les blessures graves (`scene.blessures`). Un corps se décrit une fois (facette `seen:body_…` sur le lieu), d'après sa cause et son âge.

### 13 sexies. L'intime (V4-388)

Une avance est une **demande** : un geste, de quelqu'un à quelqu'un. Le noyau y répond (`src/core/psyche/avances.ts`), la plume raconte ensuite. Adultes seulement, d'âges connus (règle de V4-49) : sinon, aucun fait `intime` n'existe, dans aucun sens.

- **L'échelle** : `regard`, `cour`, `contact`, `baiser`, `declaration`, `invitation`, `nuit` ; puis, dans une nuit accordée, `approche`, `devetir`, `caresses`, `actes`, `jouissance`, `apres`. Chaque étape se demande et s'accorde à son tour ; « je continue » demande la suivante.
- **La réponse** sort sans aucun dé, dans cet ordre : refus déjà donné, rancune, orientation, union en cours, lien (des seuils qui montent avec le geste, à dix points près selon la pudeur et la légèreté), présence de témoins, puis ce qu'on ralentit une fois. Quatre issues : `reussite`, `partielle` (« pas ici », « pas encore », « plus lentement », « autre chose »), `echec`, `fumble` (offense). La cause est au journal (`seuil` du fait).
- **Un refus arrête**, sans rancune, jusqu'au lendemain. Y revenir blesse, laisse un haut fait et se juge selon la loi du lieu.
- **La symétrie** : une personne éprise fait le premier pas quand on lui parle, une fois par jour, et seulement un geste qu'elle accepterait. Réglage éteint, elle n'en fait pas.
- **À trois**, chaque personne répond pour soi, et chacune doit l'admettre (son style, ou l'usage du lieu). Un accessoire ne se dit que s'il est dans le sac.
- **Les suites** : souvenirs (une fois par geste et par jour), conjoint présent, rumeur là où les usages y voient un scandale, garde là où la loi punit ces unions. Aucun lien n'est écrit au wiki : l'union reste à la demande en mariage.
- **Le ton** (`cran:`) : `modest` s'arrête à la porte et reprend au matin, les étapes ne s'y jouent pas ; `romantic` et `raw` les racontent. Éteint : une phrase. Une tournure d'étape (`pc_intime_etape`) ne se demande qu'à un fait accordé, et toute réponse porte sa condition `issue:` (tests).
- **Le niveau explicite** a son fichier (`src/i18n/plume/intimeCruFr.ts`, vide tant que l'auteur n'a rien remis) et son réglage, qui ne se montre que s'il y a des phrases ; il se replie sur le cru direct.
- **Ce qui n'y est pas** : hors d'un lieu habité, l'âge adulte des espèces n'est pas connu, donc rien n'a lieu. L'anatomie n'est pas donnée à la plume (V4-389). Un enfant ne vient pas d'une nuit : c'est une demande à part, dite et accordée (V4-387).

## 14. Écrire une tournure (V4-314)

1. Trouver le symbole au compteur : c'est lui qui dit où la plume est pauvre.
2. Écrire d'abord la tournure sans condition et sans accord, celle qui sert quand rien d'autre ne convient.
3. Puis les tournures précises, une condition à la fois : la nuit, la pluie, l'échec de peu.
4. Ne rien affirmer que les cases ne portent pas. « Mabelle soupire » est interdit si le fait ne dit pas qu'elle soupire ; « l'air las » est permis parce que `air` le dit.
5. Une image par phrase au plus ; pas de comparaison qui nomme une chose absente du monde (ni horloge, ni poudre, si le monde n'en a pas).
6. Lancer le vérificateur, puis le banc, et lire la page de lecture.

Un fichier par famille dans `src/i18n/plume/` : `sceneFr.ts`, `jetsFr.ts`, `combatFr.ts`, `repliquesFr.ts`, `voyageFr.ts`, `commerceFr.ts`, `rappelsFr.ts`, `liaisonsFr.ts`, `champsFr.ts`, `lexiqueFr.ts`.

## 15. Les dépendances

**Aucune dépendance nouvelle, ni à l'exécution ni au développement, pour commencer** (ADR 0198).

- La grammaire et le plan : quelques centaines de lignes, et aucun paquet n'offre la graine fixe, les conditions typées et la mémoire ensemble (`tracery-grammar`, ISC, 29 Ko ; `improv`, MIT).
- L'accord : `jsrealb` (3,9 Mo) et `rosaenlg` (70 Mo) embarquent un lexique entier du français ; le nôtre ne porte que nos mots.
- **À rouvrir** si le lexique passe cinq cents mots ou si la conjugaison écrite à la main coûte plus de fautes qu'elle n'en évite : `lefff-helper` (paquet Apache-2.0, 4,3 Mo, données Lefff sous LGPL-LR), en dépendance de développement, pour vérifier le lexique. Le ticket qui le propose s'arrête et demande.
- JeuxDeMots et le thésaurus de Grammalecte servent de lecture à qui écrit les champs lexicaux. Aucune de leurs données n'est copiée dans le dépôt : la licence de JeuxDeMots n'a pas pu être confirmée le 30 décembre 2026.

## 16. Ce qui reste ouvert

- Les poids du plan et les crans des mesures sont des valeurs de départ ; le banc les réglera.
- Le passé simple n'est pas au lexique. À rouvrir si le registre `soutenu` le réclame à la lecture.
- La troisième personne (`il`) pour le personnage demande son genre ; il vient de sa fiche.
- Les langues autres que le français ne sont pas prévues : l'accord est écrit pour le français.
