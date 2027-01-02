# Architecture de CreaDonjon

**À quoi sert ce document.** C'est la carte du code : quel dossier fait quoi, qui a le droit d'appeler qui, et le chemin d'une action du clic jusqu'à la base. Il **renvoie** aux autres documents au lieu de les recopier :

- les tables sont dans [`SCHEMA.md`](SCHEMA.md) ;
- le « pourquoi » de chaque choix est dans [`adr/`](adr/) ;
- le comportement attendu est dans [`PDD.md`](PDD.md) ;
- l'interface est dans [`CHARTE-UI.md`](CHARTE-UI.md) ;
- l'ordre des écrans, les appels et les goulets d'étranglement, en schémas, sont dans [`FLUX.md`](FLUX.md).

**Le code fait foi.** Si ce document et le code divergent, c'est le document qui a tort. Un ticket qui déplace une frontière décrite ici le met à jour dans le même commit.

---

## 1. L'idée centrale

CreaDonjon n'a pas « un wiki » et « un moteur de règles » côte à côte. Il a **un seul modèle** :

- une **entité** (`entities`) est n'importe quoi du monde : personnage, lieu, faction, objet ;
- ce qu'elle *est* vient des **blocs** qu'on lui attache : un bloc de texte narratif, un bloc `character` qui lui donne des statistiques, un bloc d'inventaire…

C'est pourquoi le code ne demande jamais « est-ce un personnage ? » mais « a-t-elle un bloc `character` ? ». Voir [ADR 0007](adr/0007-moteur-fiche-derivee.md) et [ADR 0023](adr/0023-enregistrement-des-blocs.md).

## 2. Les couches

Une application web se découpe en **couches** : chacune a un rôle, et chacune n'appelle que celles qui sont « en dessous ». Ça évite le plat de spaghettis où tout dépend de tout. Une couche du dessous ne connaît jamais celle du dessus.

```mermaid
flowchart TD
    N["Navigateur"] --> APP
    subgraph Next["Next.js : ce que l'utilisateur atteint"]
        APP["app/<br/>pages, routes API, server actions"]
        CMP["components/<br/>l'interface (React)"]
    end
    APP --> CMP
    CMP -- "fetch /api/…" --> APP
    APP --> LIB["lib/<br/>schémas Zod des entrées,<br/>clients Supabase"]
    APP --> SVC
    subgraph Serveur["src/server : jamais envoyé au navigateur"]
        SVC["services/<br/>la logique métier : autoriser, orchestrer"]
        AI["ai/<br/>seul endroit qui parle à une IA"]
        REPO["repos/<br/>seul endroit qui écrit des requêtes"]
    end
    SVC --> AI
    SVC --> REPO
    AI --> REPO
    REPO --> DB[("Supabase<br/>PostgreSQL + RLS")]
    CORE["src/core/<br/>noyau pur : calculs, règles, formules"]
    SVC --> CORE
    CMP --> CORE
    APP --> CORE
```

| Dossier | Son rôle | Il a le droit d'importer |
|---|---|---|
| `app/` | Les **pages** (ce qu'on voit à une adresse), les **routes API** (`app/api/…/route.ts`, appelées par `fetch`) et les **server actions** (`app/actions.ts`). C'est la porte d'entrée : on y valide l'entrée et on vérifie la connexion. | `lib/`, `src/server/services/`, `src/core/`, `components/` |
| `components/` | L'**interface** en React, rangée par domaine (`blocks/`, `rules/`, `shell/`, `solo/`…). Un composant client (`"use client"`) ne touche **jamais** la base : il passe par une route API. | `src/core/`, `lib/` (schémas), autres composants |
| `lib/` | Les **schémas Zod** des entrées (`lib/<domaine>/schemas.ts`) et les **clients Supabase** (`lib/supabase/`). | `src/core/` |
| `src/server/services/` | La **logique métier** : qui a le droit, dans quel ordre on fait les choses. Un service assemble des repos et des calculs du noyau. | repos, `ai/`, `src/core/`, d'autres services (sans boucle, V3.1-120) |
| `src/server/repos/` | Les **requêtes Supabase**, et rien d'autre (règle absolue 20). Un repo ne décide rien : il lit ou écrit. | `src/core/` (types) |
| `src/server/ai/` | Les **appels d'IA** (règle 12) : `callAi.ts` journalise chaque appel, `fileLocale.ts` n'en laisse partir qu'un à la fois vers un modèle local, le récit d'abord, `provider.ts` définit l'interface `AiProvider`, `adapters/` branche un fournisseur. | repos, `src/core/` |
| `src/core/` | Le **noyau pur** : fiche dérivée, déclencheurs, formules, visibilité, permissions. **N'importe rien** de Next, de React, de Supabase ni du réseau (règle 19, vérifiée par ESLint). C'est là que vit la logique difficile, testée en millisecondes. | rien d'extérieur |

Autour :

- `messages/` et `src/i18n/` tiennent les **libellés** ;
- `supabase/migrations/` tient l'**historique du schéma** (une migration appliquée ne se modifie jamais) ;
- `src/types/database.ts` contient les **types générés** depuis la base ;
- `scripts/` contient les **scripts d'import** (SRD, traductions) ;
- `poste/` contient la **fenêtre et l'installateur** de l'app installée (§4) ;
- `proxy.ts` rafraîchit la session à chaque requête et, sur l'app installée, renvoie au portail ce qui demande un secret du serveur.

> **Pourquoi `src/core` est si strict ?** Parce qu'un calcul de règle qui ne dépend ni de la base ni du réseau se teste instantanément, se réutilise partout (serveur, interface, IA), et se lit sans contexte. C'est l'investissement qui rend le moteur fiable.

## 3. Le trajet d'une action : « Repos long »

Exemple réel, à suivre dans le code. Une joueuse clique sur « Repos long » sur sa fiche.

```mermaid
sequenceDiagram
    autonumber
    participant UI as Fiche (components/)
    participant R as Route API (app/api/…/long-rest)
    participant S as Service (characterActions.ts)
    participant C as Noyau (src/core/rules)
    participant Rep as Repos (src/server/repos)
    participant DB as Base (RLS)
    UI->>R: POST { campaignId }
    R->>R: Zod (longRestSchema) + utilisateur connecté ?
    R->>S: takeLongRest(supabase de l'utilisateur, …)
    S->>Rep: lire la fiche, le ruleset, l'état de jeu
    Rep->>DB: SELECT (filtré par la RLS)
    S->>C: characterSheet() : PV max, dés de vie…
    S->>C: déclencheurs « long_rest » → applyRestEffects()
    S->>Rep: écrire le nouvel état + journal de session
    Rep->>DB: UPSERT (refusé si la RLS l'interdit)
    S-->>R: { ok: true }
    R-->>UI: 200 → la fiche se recharge
```

Fichiers à ouvrir dans l'ordre :

1. `app/api/entities/[id]/actions/long-rest/route.ts`
2. `src/server/services/characterActions.ts` (`takeLongRest`)
3. `src/core/rules/sheet.ts` (`characterSheet`)
4. `src/core/rules/restEffects.ts`
5. `src/server/services/runtimeState.ts`

Trois choses à remarquer :

- **La route valide, le service décide, le noyau calcule, le repo écrit.** Chacun son métier.
- **Le serveur utilise le client Supabase *de l'utilisateur*.** La base applique donc ses propres règles d'accès, la **RLS** (*Row Level Security* : chaque table dit qui peut lire ou écrire chaque ligne). C'est la dernière barrière, même si le code se trompe. *Limite connue* : l'état de jeu est aujourd'hui modifiable par tout membre du monde ; c'est V3.1-108 (ADR 0043).
- **Les valeurs dérivées ne sont jamais stockées** (règle 16). Les PV max, la CA et les jets sont recalculés par `characterSheet()` à chaque fois. Seul l'état qui change en jouant (PV actuels, emplacements utilisés…) est enregistré.

## 4. La sécurité en trois barrières

1. **À l'entrée** : chaque route et chaque server action valide son entrée avec un schéma Zod (règle 4).
2. **Dans le service** : les vérifications de droit.
   - `canEditEntity` (`src/core/permissions/`) pour écrire une entité ;
   - `isWorldAdmin`, `canUserEditEntityById` (`src/server/services/permissions.ts`) ;
   - `canActOnMemberAccount` (`src/core/accounts/`) pour agir sur le compte d'autrui.
3. **Dans la base** : la RLS, activée sur toutes les tables, refus par défaut.

**La visibilité** (qui voit un bloc, un segment, une entité) se décide **côté serveur, avant l'envoi**, avec `src/core/visibility/` (`canSee`, `filter`). Un secret de MJ n'arrive jamais au navigateur, même caché. Voir [ADR 0002](adr/0002-modele-visibilite.md).

**Trois fichiers seulement passent outre la RLS** (le client *service role*), chacun confiné par une règle ESLint :

| Fichier | Pourquoi | ADR |
|---|---|---|
| `src/server/services/publicShare.ts` | lire une page partagée publiquement, sans compte ; calculer les prix d'un lieu pour qui ne voit pas la carte du monde (seuls les prix sortent) | [0018](adr/0018-visibilite-publique-anonyme.md), [0185](adr/0185-les-prix-d-ici-pour-qui-ne-voit-pas-la-carte.md) |
| `src/server/services/accountProvisioning.ts` | rattacher un compte à une campagne, « voir comme » | [0015](adr/0015-provisioning-comptes-invites.md), [0052](adr/0052-agir-sur-le-compte-d-un-membre.md) |
| `src/server/services/accountAuth.ts` | tout ce qui touche un mot de passe | [0031](adr/0031-comptes-tag-et-mots-de-passe-natifs.md) |

**Un client anonyme, à l'inverse** (`lib/supabase/anon.ts`, V3.1-84) : sans cookie ni session, il voit exactement ce que voit un visiteur non connecté, jamais plus. Il sert aux seules lectures publiques par nature, mises en cache entre les requêtes : l'identité de l'application ([ADR 0061](adr/0061-l-identite-de-l-application.md)).

Un quatrième chemin privilégié : les changements signés du moteur ([ADR 0041](adr/0041-ecritures-du-moteur-au-nom-d-un-joueur.md), V3.1-104).

**Le portail et le poste** (V4-4, [ADR 0187](adr/0187-le-poste-n-a-aucun-secret.md)) : la même app tourne en ligne (le **portail**) ou installée sur l'ordinateur de qui mène ou joue en solo (le **poste**, `MODE_POSTE=1`, `lib/poste/mode.ts`). Un poste n'a que l'adresse et la clé publique de la base.

| Ce qui demande un secret | Portail | Poste |
|---|---|---|
| Partage, invitations, comptes, mots de passe (clé service-role) | les trois fichiers ci-dessus | renvoie au portail (`proxy.ts`) |
| Aperçu public de son propre monde | clé service-role | session de la personne, mêmes filtres (`publicShare.ts`) |
| Clés d'API des fournisseurs d'IA | en base, chiffrées par `AI_SECRETS_KEY` | fichier chiffré de la machine (`src/server/ai/clesDuPoste.ts`) |
| Signatures du moteur | sa clé (`engineSigning.ts`) | côté table, demandées au portail (`signatureAuPortail.ts`) ; côté machine, la clé de la machine |

**Deux bases, deux adresses** (V5-72, [ADR 0238](adr/0238-deux-origines-une-app.md), [`specs/deux-bases-une-app.md`](../specs/deux-bases-une-app.md)). Sur un poste, `http://127.0.0.1:P` lit la table en ligne et `http://solo.localhost:P` la base de la machine. L'hôte demandé décide, une fois, dans `lib/poste/cote.ts` ; `lib/supabase/cote.ts` est le seul endroit qui construit les clients du serveur. Un client garde son côté ; une mémoire de module passe par `cleParCote` ; rien ne lit les deux bases à la fois. On passe de l'un à l'autre par la porte (`app/auth/machine`, puis `app/auth/poste`), qui ne porte que l'identité de la personne. La base elle-même (`poste/src/base/` : Postgres, PostgREST et l'aiguilleur qui parle comme Supabase) s'ouvre et se ferme avec l'app. Ce qui passe d'un côté à l'autre voyage par un jeton à usage unique (`lib/poste/passage.ts`) : l'identité, les parties solo et leurs images (V5-74, [ADR 0240](adr/0240-descendre-une-partie-par-la-sauvegarde.md), `src/server/services/descente.ts`) ; l'app installée les tient ensuite à jour dans les deux sens (V5-5, [ADR 0241](adr/0241-la-partie-la-plus-recente-remplace-l-autre.md), `poste/src/noyau/synchro.ts` et `src/server/services/synchro.ts`) ; et les règles personnelles (V5-73, [ADR 0239](adr/0239-copier-ses-regles-en-sens-unique.md), `src/server/services/copieDesRegles.ts`).

**La fenêtre du poste** (V4-5, [ADR 0188](adr/0188-l-installateur.md)) vit dans `poste/`, avec ses propres dépendances. Elle démarre le serveur de l'app, l'affiche et l'arrête ; rien du jeu n'y est. `poste/src/noyau/` est pur et testé avec le reste ; `poste/src/electron/` est le seul endroit qui importe Electron (ESLint). Rien hors de `poste/` ne l'importe.

## 5. Les grands sous-systèmes

Pour chacun, le point d'entrée dans le code et l'ADR qui l'explique.

| Sous-système | Ce qu'il fait | Où commencer | Pourquoi |
|---|---|---|---|
| **Entités et blocs** | Le modèle unifié : une entité, des blocs typés, chacun avec sa visibilité. | `src/core/schemas/blocks/`, `src/server/services/entities.ts` | [0007](adr/0007-moteur-fiche-derivee.md), [0023](adr/0023-enregistrement-des-blocs.md) |
| **Rulesets et surcharges** | Une base officielle (SRD) jamais modifiée ; une variante hérite de son parent et ne stocke que ses **surcharges** (`ruleset_overrides`). Lire une règle, c'est remonter la chaîne. | `src/server/services/rules.ts` (`walkRulesetChain`, `resolveEntryBlocksInRuleset`), `src/server/services/resolvedRuleset.ts` | [0030](adr/0030-ecriture-du-ruleset-actif-reservee-au-createur.md), `specs/regles-couche.md` |
| **Fiche dérivée** | De l'espèce, de l'historique, des classes et des choix, calcule toute la fiche : caractéristiques, compétences, CA, PV. Fonction pure. | `src/core/rules/sheet.ts` (`characterSheet`) | [0007](adr/0007-moteur-fiche-derivee.md) |
| **Formules** | `2d6 + mod(str)` : un analyseur fermé, jamais d'`eval` (règle 7). | `src/core/formula/` | [0004](adr/0004-ast-formules.md) |
| **Déclencheurs** | « Quand tel événement, si telle condition, alors tels effets », dans un vocabulaire fermé. Le noyau évalue ; le serveur fait partir les événements. | `src/core/rules/triggers.ts` (`runTriggers`), `src/server/services/triggerRuntime.ts`, `combatTriggers.ts` | [0027](adr/0027-conditions-de-declencheur-hors-de-l-ast-numerique.md), [0028](adr/0028-evenements-de-test-et-discrimination-des-evenements.md), [0050](adr/0050-effet-accorder-l-inspiration.md) |
| **Effets de règle** | Un seul vocabulaire pour « ce que la règle fait » (qui est visé, effets, ce qui dure, variantes), quelle que soit la famille. Une seule exécution : `runEffectList` résout la liste (une fois par cible, dés du serveur) et ancre les effets qui durent ; `applyEffects` applique les effets résolus à l'état du tour. Une fiche écrite dans une ancienne forme de bloc est relue par version avant d'être lue. | `src/core/schemas/rule-blocks/effectVocabulary.ts`, `src/core/rules/effectList.ts`, `src/core/rules/turn.ts` (`applyEffects`), `src/core/schemas/rule-blocks/blockVersions.ts` | [0060](adr/0060-la-fondation-des-regles-jouables.md), [0152](adr/0152-un-seul-vocabulaire-d-effets.md) |
| **Tour de jeu solo** | Intention du joueur → jets par le serveur → effets appliqués → narration par l'IA. En combat, le tour du personnage est une suite de gestes payés sur le budget de la table ; les PNJ jouent à sa fin. | `src/server/services/turnLoop.ts` (`playTurn`), `src/core/rules/turn.ts`, `src/core/rules/tourSolo.ts` | [0009](adr/0009-viabilite-solo.md), [0151](adr/0151-le-tour-solo-en-plusieurs-gestes.md), `specs/moteur-de-jeu.md` |
| **Résolution ciblée** | Le cœur commun du solo et de la table : un jet contre un participant du combat (attaque, dégâts, sort, soin) lancé par le serveur, tranché par le moteur, appliqué et journalisé. Le solo lui confie la partie « appliquer » (`applyResolvedEffects`). | `src/server/services/targetedRoll.ts` (`resolveTargetedRoll`), `src/core/rules/targeting.ts` | [0042](adr/0042-cibler-et-resoudre.md) |
| **Réactions (jet suspendu)** | Entre le dé et ses conséquences : si quelqu'un peut réagir (Esquive instinctive, Bouclier, Mots cinglants), le serveur fige le jet, attend les réponses (ou « Continuer » du MJ), puis l'auteur du jet le reprend et la résolution est rejouée avec le jet modifié, sans relancer de dé. Personne ne peut réagir : rien ne change. | `src/core/rules/rollWindow.ts` (pur), `src/server/services/rollWindows.ts` (ouverture), `rollWindowResume.ts` (réponse, reprise) | [0075](adr/0075-intervenir-sur-un-jet.md), [0041](adr/0041-ecritures-du-moteur-au-nom-d-un-joueur.md) |
| **Plan du combat et conditions de jeu** | Les jetons posés en mètres, sans grille : distances, zones (cône, ligne, sphère, cube), portées, auras reçues, défenses aux dégâts appliquées d'office, conditions d'équipement. Le MJ déplace tout le monde, une joueuse son PJ (`set_own_position`) ; le mouvement se compte pendant son tour. Rien n'est stocké hors des positions. | `src/core/rules/geometry.ts`, `auras.ts`, `patches.ts` (purs), `src/server/services/combatPositions.ts` (déplacer), `combatAuras.ts` (auras reçues), `turnBudgetWrite.ts` (mouvement) | [0077](adr/0077-conditions-de-jeu-et-distances.md) |
| **Plume du moteur** | Le moteur raconte sans modèle. Un symbole (« arrivee », « replique.refuser ») se développe en une tournure choisie selon la situation, à graine fixe, qui peut en emboîter d'autres. Les tournures sont des données dans `src/i18n/plume/`, vérifiées par les tests ; une tournure n'emploie que les cases que son symbole reçoit. Le texte s'ouvre sur le geste du personnage (V4-319), relu de sa phrase par un lexique fermé, à la personne du récit. Ce qui se voit pour la première fois se décrit d'après sa fiche (V4-320, `premiereVue.ts`) ; la facette `seen` retient que c'est dit. Où il y a du monde, une phrase vraie s'entend à la table voisine et s'apprend avec sa source (V4-321, `vieDuLieu.ts`). Il s'écrit dans l'un de trois tons (V4-308, `recit.registre_plume` ; `src/i18n/plume/registres/`), qui règle aussi sa longueur ; l'écran des réglages en montre un exemple écrit dans le navigateur (V4-316, `apercu.ts`). Le récit se souvient (V4-311, `memoire.ts`) : les tournures lues se relisent du journal, les actes du personnage de ses hauts faits. Rouvrir une partie en rappelle les derniers jours, et chaque journée finie a sa page dans les notes (V4-322, `recapitulatif.ts` et le service du même nom) : recomposés à la lecture, jamais stockés. Une réplique suit aussi le niveau de langue de qui parle et le rang prêté au personnage (V4-318) : tu, vous, un titre. Composée, elle passe ensuite par l'accent de la personne si elle n'est pas d'ici (V4-310) et par sa façon de prononcer (V4-309), qui ne touche ni nom, ni nombre, ni le récit autour. | `src/core/plume/` (`fait.ts` : le fait typé, que les services rangent par `dire(…)`, dans le recueil du tour (`src/server/services/recueilDesFaits.ts`), et que le journal garde sous `types` ; `plan.ts` : ce qui se raconte, dans quel ordre, fondu ou lié à quoi, et comment nommer chacun (V4-306), `grammaire.ts`, `accord.ts` : article, élision, genre, conjugaison, la seule règle pour « de » et « à » devant un nom, `conditions.ts`, `symboles.ts`, `verifier.ts`, `voix.ts`, `accents.ts`, `niveauDeLangue.ts`, `gesteDuPersonnage.ts`, `combat.ts` : un tour de combat en trois phrases au plus, les chiffres restant dans les lignes du journal (V4-313 ; `combatAuJournal.ts` : ce qui reste à raconter), `tempsLong.ts` : la route et ce qui prend des heures ou des jours, en tête de la scène du tour (V4-315 ; `src/core/voyage/carnet.ts` : un jour par ligne, puis tout le voyage en trois phrases), `sensible.ts` : ce qu'un état du jeu permet de voir, d'entendre et de sentir, `banc.ts` : `npm run plume:banc`), `src/server/services/accents.ts`, `niveauDeLangue.ts`, `ceQuiSeSent.ts`, `faitsDuCombat.ts`, `combatRaconte.ts` (le texte du combat, écrit après le geste et après le tour des PNJ, sous `combat_de`), `src/core/rules/texteDeScene.ts`, `repliques.ts` | [0198](adr/0198-la-plume-du-moteur.md), `specs/plume-du-moteur.md` |
| **Météo** | Calculée à la lecture, jamais stockée ni simulée : climat du lieu (bloc `settlement` du monde, biome, climat par défaut), saison d'après le calendrier (`coldestMonth`), temps à graine fixe, puis ce que le personnage en perçoit selon l'exposition de sa pièce (dedans, à l'abri, dehors). Les fronts glissent sur la carte dans le sens du vent ; la route en lit ses cols et ses gués fermés (V5-15). | `src/core/weather/` (purs, fronts : `front.ts`), `src/core/worldgen/frontsDeLaCarte.ts` (pose des repères), `src/core/voyage/saisonDeLaRoute.ts` (passages fermés, vent en mer), `src/core/ai/weatherText.ts` (texte pour l'IA), `src/server/services/sceneWeather.ts` (lecture du contexte) | [0116](adr/0116-la-meteo-se-calcule.md), [0225](adr/0225-des-fronts-poses-sur-la-carte.md), `specs/meteo.md` |
| **Économie des denrées** | L'abondance de chaque famille de denrées et de chaque denrée nommée dans chaque ville, au présent : production du biome et du relief, besoin de la ville, apports par les routes (ouvertes ou coupées par l'histoire). Le prix d'une offre suit l'abondance de sa famille dans la ville ; les lots en gros, la revente, le marchandage et les rumeurs de prix s'y appuient. Quelques villes en terre à forte empreinte magique produisent une denrée altérée (V4-103), une denrée nommée comme une autre dont les effets sont ceux des plantes altérées ; l'histoire lit la même liste. Les objets magiques ont leur marché à part, celui des connaisseurs (V4-102) : une estimation tirée de la rareté, qui ne part au navigateur que si le personnage la sait. Calculés à la lecture, jamais stockés. | `src/core/economie/` (purs : `familles.ts`, `abondance.ts`, `objets.ts`, `plats.ts`, `prix.ts`, `negoce.ts`, `comptoir.ts`, `connaisseurs.ts`, `production.ts`, `alterees.ts`, `denreesAlterees.ts`, `memoire.ts`), `src/server/services/marche.ts`, `src/server/services/comptoir.ts`, `src/server/services/connaisseurs.ts` | [0150](adr/0150-les-prix-suivent-la-rarete-des-denrees.md), [0186](adr/0186-le-negoce-souvenirs-dates-et-ventes-recentes.md), `specs/economie-des-denrees.md` |
| **Butin assemblé** | La recette d'un objet (matière, facture, traits) vit sur la ligne du sac (`made`) ; ses chiffres, sa valeur, son poids et sa casse se recalculent d'après les tables. L'arme d'une ligne se lit toujours par `armeDuSac`, jamais par `weaponByKey` directement : un trait peut changer ses propriétés. Sa magie se lit par `proprietesDe`, qui compte celle de la gemme sertie (V4-430). | `src/core/butin/` (purs), `data/butin/`, `src/server/services/casseDArme.ts` | [0218](adr/0218-l-objet-assemble.md), `specs/butin-procedural.md` |
| **Ce qu'une personne tient** | Neuf fonctions (une maison, un bien, une affaire, des gens, une compagnie, un corps, une charge, un fief, un État), leurs leviers, ce que la loi du lieu exige, et un seul compte par saison, à graine fixe, qui ne sait pas si c'est le personnage ou un PNJ. Un PNJ : cela se déduit. Le personnage : cela se garde dans la scène, les comptes se recalculent. Posséder (V4-294 : `posseder.ts`, `services/biens.ts`) : acheter, louer, perdre, hériter ; `services/registreDesBiens.ts` est la seule porte par où le registre et le logis changent ensemble. Employer (V4-296 : `employer.ts`, `services/emploi.ts`) : une équipe à la saison, sa loyauté, ses départs. Tenir un commerce (V4-295 : `tenir.ts`, `services/commerceDuPersonnage.ts`) : produire, vendre, répondre au voisin ; il se règle dans l'onglet Atelier. Confier (V4-297 : `deleguer.ts`, `services/delegation.ts`) : `parSonDelegue` enveloppe la règle propre de chaque fonction ; un détournement non découvert ne sort jamais du serveur. Gouverner (V4-298 : `gouvernement.ts`, `gouverner.ts`, `paroleDePouvoir.ts`, `services/gouverner.ts`) : briguer, faire campagne, prendre une loi, répondre à la colère, perdre sa charge ; `villeGouvernee` pose ses lois sur la page de la ville, et `loisDEtat` les écrit dans l'histoire au pas de l'année. Élever (V4-385 : `economie/troupeau.ts`, `elever.ts`, `services/troupeauDuPersonnage.ts`) : un troupeau est un bien compté en têtes, qui naît, vieillit et se perd chaque saison. Le volet « Mes charges » (V4-299) lit tout cela en une route, `solo/charges` : le compte attendu vient de `charges.ts`, dans une ville où rien n'arrive. Peser (V4-300 : `tableau.ts`, `services/tableauDuPouvoir.ts`) : chaque décision possible et ce qu'elle change pour chaque groupe, par les fonctions que le jeu applique ; le MJ le lit par `solo/pouvoir`. Les PNJ (V4-301 : `choisir.ts`, appelé par `rules/viesDesGens.ts`) : une vie suivie qui tient quelque chose règle les mêmes leviers, une fois par saison, avec sa raison ; le voisin d'un commerce peut être l'une d'elles. | `src/core/fonctions/` (purs : `fonction.ts`, `ville.ts`, `comptes.ts`, `registre.ts`), `src/server/services/fonctions.ts` | [0213](adr/0213-une-fonction-un-calcul.md), `specs/societes.md` §12 |
| **Présent décidé** | Au cran « vivent », une fois la partie commencée, au plus soixante personnes de pouvoir autour du personnage vivent quatre saisons par an et décident au lieu de pencher un tirage. Un service du pas annuel, pas une couche : les couches demandent `qui.veut(…)` (`decideurs.ts`), la vie et le cercle sont dans `vivants.ts`, gardés dans l'instantané. La vraie raison ne va qu'au MJ. | `src/core/worldgen/history/sim/vivants.ts`, `decideurs.ts`, `src/server/services/mondeApresLePresent.ts` | [0212](adr/0212-les-personnes-qui-pesent-sont-des-sieges.md), `specs/histoire-du-monde.md` §33.2 bis |
| **Terre** | Ce que chaque cellule de la carte nourrit : chaleur, eau du sol, pente, eau proche (`fertiliteDe`, `accueilDe`, `src/core/worldgen/milieu.ts`), et le pays que chaque ville atteint au moindre effort (`terreDeLaCarte.ts`). Lu une fois à la création du monde et à l'ouverture d'une contrée, jamais par la simulation, qui n'en reçoit que le résumé (`land` d'une ville ou d'un emplacement libre, drapeau `terreLibre` ; ADR 0227). Sans `land`, l'ancien calcul, à l'octet près. Dans un monde généré, cette terre place aussi les villes, leurs liens et les peuples (`azgaar/nosEmplacements.ts`, V5-68 et V5-81, ADR 0233) : de la carte, on ne lit plus aucune société |
| **Chemins** | Dans un monde généré, l'histoire les trace, les entretient et les efface (`history/sim/chemins.ts`, `routes.ts`) : `links` ne porte que les chemins tracés, `possibleLinks` ce que le relief permet encore ; `worldgen/liens.ts` lit les deux. Leur dessin ne se garde pas, il se recalcule du relief (`worldgen/cheminsDeLaCarte.ts`) quand une carte s'ouvre ou qu'un voyage part ; les cols, les gués et les ponts s'y lisent (`src/core/voyage/ouvrages.ts`) et naissent en pages au premier passage (`src/server/services/voyage.ts`). V5-18, ADR 0227 |
| **Contrée** | Le pays autour d'une ville, au kilomètre : terrain, eau, voies, sol, villages, chemins, lieux connus. Tiré de la carte par cellule du monde, à graine fixe, jamais stocké ; le serveur garde les cellules tirées en mémoire (`src/server/services/contree.ts`). La vue envoyée ne contient que le connu. `src/core/worldgen/contree/`, ADR 0222 |
| **Site, bâtiment, pièces** | Ce que la carte dit d'une ville (`settlement.site`, écrit une fois) choisit son plan ; chaque lieu qui a une page y garde sa place (`settlement.places`) ; ses pièces se rangent dans l'enveloppe de son bâtiment, que la scène emporte (`batiment`). `src/core/worldgen/ville/`, `src/core/worldgen/lieu/`, specs §12.4 et §12.6 |
| **Nature** | Le catalogue des plantes et des bêtes des treize biomes et leur abondance de base : de la donnée du dépôt, sans migration, validée à la lecture. La réserve d'une contrée (cinq niveaux par famille) se calcule à la lecture d'après le biome, le relief, la saison, la météo récente, l'année et la population ; seule la pression des prélèvements se garde, dans la scène. Ce que l'histoire du monde a laissé de gibier et de prédateurs (V4-79, `sim/nature.ts`) y entre comme un facteur, lu dans le résumé du monde. Récolter (V4-76) : la phrase, le DD, l'espèce du jour et la quantité se décident dans le noyau ; le service lance le dé, remplit le sac et écrit les pages d'espèce et de lieu. La carte d'une auberge et l'étal d'un marché suivent la semaine et le pays (V4-80, `carteDuPays.ts`), puis passent au prix de la ville (`marche.ts`). Reconnaître et s'en servir (V4-77) : ce que le personnage croit tenir est sur la ligne du sac, la vraie plante dans le secret de la ligne ; un secret écrit ne change jamais, une ligne dont la composition change prend un nouvel id. Les bêtes (V4-78) : celles de la route et de la nuit viennent de la contrée et de sa réserve ; une traque passe par le combat ordinaire, la scène retenant quelles créatures sont des bêtes et où reposent les carcasses. L'empreinte magique d'une contrée (V4-98) se recalcule de la carte et de son histoire ; `terreMarquee.ts` n'en laisse sortir que ce que le personnage apprend. Une plante altérée (V4-99) a une propriété fixe par monde et par espèce ; ses effets passent par le vocabulaire commun et l'exécuteur, et `piedsAlteres.ts` garde son secret jusqu'à ce qu'on la reconnaisse. Les bêtes altérées (V4-100, `betesAlterees.ts`) sont des fiches du SRD : la route, la nuit et la traque les tirent d'après l'empreinte. Les terres perdues et les fossiles (V4-101) se recalculent de la graine et du relief ; `avecSesBetesPerdues` marque la contrée, et l'espèce d'un os ne sort du noyau que comprise. | `data/nature/`, `src/core/nature/` (purs : `catalogue.ts`, `reserve.ts`, `memoire.ts`, `lexique.ts`, `recolte.ts`, `carteDuPays.ts`, `portions.ts`, `nomDuMonde.ts`, `reconnaitre.ts`, `sac.ts`, `usages.ts`, `pays.ts`, `betes.ts`, `traque.ts`, `empreinte.ts`, `sourcesMagiques.ts`, `aRaconter.ts` (ce que le récit peut dire de la nature, V4-81), `terreMarquee.ts`, `alterations.ts`, `reglesDesPlantes.ts`, `betesAlterees.ts`, `terresPerdues.ts`, `fossiles.ts`), `src/server/services/recolte.ts`, `traque.ts`, `terreMarquee.ts`, `plantes.ts`, `piedsAlteres.ts`, `fossiles.ts`, `pagesDeLaNature.ts`, `components/blocks/NatureViews.tsx`, `PlanteDuSac.tsx` | [0149](adr/0149-la-nature-en-reserves-par-contree.md), `specs/faune-et-flore.md` |
| **Ce qui naît où** | Une rencontre tirée par le budget des règles devient parfois une créature assemblée (gabarit, traits, âge) que sa terre explique, ou l'une des quelques créatures uniques du monde. Une clé est une recette, le bloc se refait à la lecture ; la scène garde la page, la clé et la mort des uniques | `src/core/nature/naissance.ts`, `uniques.ts`, `src/core/rules/assemblerCreature.ts`, `ageDeCreature.ts`, `creatureUnique.ts`, `src/server/services/creatureAssemblee.ts`, `naissanceDesCreatures.ts`, `uniquesEnJeu.ts` | [0228](adr/0228-les-creatures-uniques-vivent-dans-le-code.md), `specs/creatures-uniques.md` |
| **Le temps, la matière, la ville ravagée** | Ce que les sorts composés défont hors du combat ordinaire : le round repris relit le journal, le sac se transmute au lancer, les années et la catastrophe se jouent une fois le tour écrit, chaque page relevée d'abord | `src/core/rules/retourDUnRound.ts`, `catastrophe.ts`, `horsDuTemps.ts`, `src/core/economie/transmuter.ts`, `src/server/services/reprendreLeRound.ts`, `poigneesEnSolo.ts` | [0230](adr/0230-une-catastrophe-entre-dans-les-faits.md), `specs/poignees-du-temps-et-de-la-matiere.md` |
| **IA** | L'IA raconte, le code arbitre (règle 8). Chaque appel est journalisé ; une modification proposée par l'IA passe par `ai_proposals` avant d'être appliquée. | `src/server/ai/callAi.ts`, `src/server/services/aiProposals.ts` | `specs/cible-locale-et-ia.md` |
| **Comptes et invitations** | Comptes « tag » (sans email réel), liens d'invitation, « voir comme ». | `src/server/services/accountAuth.ts`, `campaignInvites.ts`, `viewAs.ts` | [0031](adr/0031-comptes-tag-et-mots-de-passe-natifs.md), [0051](adr/0051-retour-de-voir-comme-par-jeton.md), [0052](adr/0052-agir-sur-le-compte-d-un-membre.md) |
| **Fichiers** | Images et pièces jointes, derrière une interface (cible locale, règle 24). | `src/server/services/storage.ts` | [0017](adr/0017-cartes-modele-et-stockage.md) |

## 6. Où mettre du code nouveau

| Je veux… | Ça va dans… |
|---|---|
| un calcul de règle, une formule, une décision « a-t-il le droit ? » sans base | `src/core/<domaine>/`, **tests d'abord** à côté (`*.test.ts`) |
| lire ou écrire une table | une fonction dans `src/server/repos/<table>.ts` |
| enchaîner lecture, droits, calcul et écriture | un service dans `src/server/services/` |
| une adresse que l'interface appelle | `app/api/<chemin>/route.ts`, entrée validée par un schéma de `lib/<domaine>/schemas.ts` |
| un écran ou un élément d'interface | `components/<domaine>/`, après la charte et le catalogue ; libellés dans `messages/` ; ses données suivent les règles de câblage de [`CABLAGE.md`](CABLAGE.md) (chargées avec la page, une fois par écran) |
| une nouvelle colonne ou table | une **nouvelle** migration dans `supabase/migrations/`, puis `SCHEMA.md` et les types régénérés |
| un long calcul du noyau dans le navigateur (V3.2-197) | un générateur rendu par tranches dans `src/core/`, mené par un Web Worker de `lib/<domaine>/*.worker.ts` (`new Worker(new URL("./x.worker.ts", import.meta.url))`, que Turbopack compile), avec un repli par tranches dans la page : exemple `lib/histoire/` |
| un outil tiers à faire tourner dans le navigateur (V4-244) | une copie figée dans `public/<outil>/<version>/`, un cadre `sandbox` sans `allow-same-origin`, un pont par `postMessage` et un lecteur dans `lib/<domaine>/` (modèle : `lib/monde/genererLaCarte.ts`, ADR 0191) |
| un appel d'IA | `src/server/ai/`, par `runAiCompletion` |
| la saisie d'un type de bloc de règle dans l'éditeur de fiche (V4-63, ADR 0181) | un éditeur de bloc dans `components/rules/editeur/`, inscrit dans `registre.tsx` ; le type de fiche dans `BLOCS_SAISIS` (`lib/ui/editeurDeFiche.ts`), et dans `BLOCS_OUVERTS` s'il faut ouvrir une carte d'emblée. Aucune route nouvelle : tout passe par `/api/worlds/[slug]/rules/sheet` |
| une règle de jeu (sort, don, sous-classe…) | **pas dans le code** : en base, ou dans `data/personnel/` (ignoré par Git) |

**Aucun cycle d'import** dans `src/` et `components/` (V3.1-120) : la règle ESLint `import/no-cycle` fait échouer le lint. Si deux services ont besoin l'un de l'autre, appeler le repo quand le service ne fait que le relayer, sinon descendre la fonction partagée dans un module « feuille » qui n'importe aucun service (exemples : `worldLookup.ts`, `campaignSummary.ts`, `sessionJournalTree.ts`), réexporté par son ancien fichier. Quand la boucle est réelle (des dégâts qui en causent d'autres), le module du dessus s'enregistre au chargement dans une feuille, et les routes concernées le branchent (`suitesAutomatiques.ts`, `eclatsDesConvoques.ts`). Jamais un `import()` dynamique, jamais une requête dupliquée. Côté composants, même idée : quand deux composants s'affichent l'un l'autre, un troisième les réunit (`FicheAvecMontee.tsx`, V3.1-177 : la fiche jouable et l'assistant, qui montre la fiche en aperçu). Une fonction enveloppée dans `React.cache()` se déplace, elle ne se remplace pas par l'appel au repo : la mémoïsation par requête serait perdue.

## 7. Les tests

- `*.test.ts`, à côté du fichier testé. `npm run test:core` lance ceux du noyau, en quelques secondes.
- `*.integration.test.ts` touchent une vraie base Supabase. Ils sont sautés quand aucune base n'est configurée.
- Avant de dire qu'une tâche est finie : `npm run typecheck && npm run lint && npm run test`.
