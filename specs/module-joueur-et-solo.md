# Spécification — Compagnon joueur et mode solo

**Version :** 0.1 — 12 août 2026
**Cible :** V3
**Amende :** `PDD.md` §22 · `specs/outils-mj.md` §5

---

## 0. Deux morceaux, un socle

| Morceau | Qui | Écran |
|---|---|---|
| **Compagnon joueur** | un joueur humain, souvent sur téléphone | sa fiche, ses notes, le combat en cours |
| **Interface solo** | une personne seule, l'IA en MJ | wiki, conversation, fiche |

Ils partagent la fiche jouable (`specs/fiche-personnage-interactive.md`), le moteur de règles et le journal de session. Ce qui les distingue est le **modèle de permissions** : le compagnon introduit des gens qui écrivent dans le monde de quelqu'un d'autre.

C'est la vraie nouveauté de la V3, plus que l'IA.

---

# Partie A — Le compagnon joueur

## A1. Rejoindre

Le MJ génère une invitation ; le joueur ouvre un lien ou scanne un QR code.

```sql
create table campaign_invites (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  token_hash   text not null unique,   -- SHA-256, comme share_links
  entity_id    uuid references entities(id),  -- non nul = invitation nominative
  max_uses     int not null default 1,
  used_count   int not null default 0,
  expires_at   timestamptz,
  revoked_at   timestamptz,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now()
);
```

**Deux formes d'invitation, et il faut les deux.**

| Forme | `entity_id` | Usage |
|---|---|---|
| Nominative | renseigné | « ce lien est pour Naivara » — un seul usage, aucune ambiguïté |
| Ouverte | nul | « rejoignez la table » — le joueur choisit son personnage dans une liste, ou en crée un |

Vous évoquez « la confiance de sélectionner le bon PJ ». L'invitation nominative supprime le problème, et c'est le cas normal quand le MJ prépare sa table. L'invitation ouverte reste utile pour une soirée improvisée.

**Rejoindre exige un compte.** C'est la différence avec un lien de partage en lecture seule : ici le joueur écrit. Sans compte, aucune trace de qui a modifié quoi, et la révocation devient impossible.

## A2. Ce qu'un joueur peut faire

C'est la question de conception centrale. Ma recommandation est de commencer étroit.

### V3 — le socle

| Sur | Droit |
|---|---|
| Sa fiche de personnage | lecture, écriture complète |
| Ses notes privées | lecture, écriture ; partage au MJ en lecture seule, au choix du joueur |
| Le wiki | lecture, filtrée par la visibilité — comportement actuel |
| Le combat en cours | lancer ses jets, cibler, modifier ses propres PV |

### V4 — l'édition élargie, préparée dès la V3

Vous confirmez vouloir, à terme, que les joueurs éditent certaines autres fiches. C'est un **modèle de permissions par entité** : une table de droits, une interface d'attribution, un durcissement des politiques RLS. Trop lourd pour la V3, et trop coûteux à greffer après coup si on ne prépare rien.

**La parade tient en une fonction, à écrire dès la V3 :**

```ts
// src/core/permissions/canEdit.ts — pure, testable, un seul endroit
function canEditEntity(viewer: Viewer, entity: EntityRef, ctx: Ctx): boolean;
```

En V3, son implémentation est courte : propriétaire ou éditeur du monde, ou bien c'est le personnage du joueur dans cette campagne. En V4, on y ajoute la consultation d'une table `entity_grants` — **et rien d'autre ne bouge**, parce que tous les appelants passent déjà par elle.

C'est exactement le même motif que `canSee` pour la visibilité : la logique d'autorisation vit à un seul endroit, testée par table de vérité. La règle absolue reste la même — vérifié côté serveur, jamais seulement en masquant le bouton.

Coût aujourd'hui : une heure. Coût si on code `entity.ownerId === viewer.userId` en dur dans quinze composants : une refonte.

### Ce qui reste au MJ, toujours

- La visibilité d'un bloc **du monde**. Le joueur gère celle de sa propre fiche, jamais celle du reste.
- **Les fiches PJ sont toujours lisibles par le MJ**, y compris leurs blocs `gm`. Vous le demandez ; c'est aussi ce que la RLS fait déjà pour un `owner` de monde. Rien à ajouter — mais à écrire dans l'interface, pour que le joueur le sache.

Un joueur qui croit avoir un secret vis-à-vis du MJ et découvre le contraire, c'est un problème de confiance. Le dire au moment de la saisie coûte une phrase.

## A3. Le suivi en direct

Le MJ voit les modifications des fiches PJ pendant la partie.

**Recommandation : ne pas commencer par du temps réel.** Un rafraîchissement toutes les quelques secondes sur l'écran du MJ, plus une invalidation après chaque mutation, couvre le besoin. Le temps réel Supabase est disponible et coûte un abonnement de canal par client ; à ajouter quand la latence gêne, pas avant.

### Deux flux, pas un — précision importante

Vous dites vouloir suivre les changements « via les versions de la fiche wiki et du bloc de personnage ». Attention : **les deux ne passent pas par le même canal**, et c'est une décision qu'on a prise en V1.

| Ce que fait le joueur | Où ça s'écrit | Pourquoi |
|---|---|---|
| Réécrit son histoire, change un alias, modifie ses choix de build, monte de niveau | `entity_revisions` | édition rédactionnelle |
| Perd des PV, dépense un emplacement, ramasse de l'or, coche une armure | `session_events` | mutation de jeu |

Si chaque point de vie perdu créait une révision, l'historique d'une fiche deviendrait illisible en une séance — c'est précisément la règle posée dans `specs/wiki-blocs.md` §4.5.

**Pour le MJ, cela donne un seul écran mais deux sources.** Un fil d'activité qui fusionne les deux, trié par date :

```
23:14  Naivara — PV 11 → 4                          jeu
23:09  Naivara — emplacement niv. 1 dépensé          jeu
22:51  Naivara — histoire modifiée (révision #7)     wiki  [voir le diff]
22:40  Bram — bloc « notes » ajouté (révision #3)    wiki  [voir le diff]
```

Les lignes « wiki » ouvrent le comparateur de révisions, qui existe depuis V1-C3. Les lignes « jeu » ne sont pas comparables : ce sont des faits ponctuels, pas des états.

Ce fil est **l'écran de suivi en direct**. Il n'y a rien d'autre à construire : les deux tables existent, le composant les fusionne.

## A4. Le combat partagé

Depuis son écran, un joueur voit l'ordre des tours, cible un adversaire, lance ses jets. Les dégâts s'appliquent.

Trois précautions.

**Le MJ décide de ce qui est visible.** Vous le demandez : PV et capacités des adversaires publics ou non. Un interrupteur par combat, et deux niveaux — « caché », « barre de santé approximative » (indemne, blessé, mal en point), « valeurs exactes ». Le niveau intermédiaire est celui que la plupart des tables utilisent.

**Le papier-crayon reste possible.** Un joueur peut ne pas se connecter ; le MJ modifie alors ses valeurs à la main. Aucune fonction ne doit exiger que tous les joueurs soient en ligne.

**Un joueur n'agit que pour lui-même.** Cibler quelqu'un, oui ; modifier ses valeurs, non. La validation le vérifie côté serveur — pas seulement en masquant le bouton.

## A5. Format

Route responsive dans la même application, sous `/j/[token]` puis `/j/[campagne]`. Une seule base de code, un seul déploiement, un seul moteur.

Conception téléphone d'abord pour cet écran précis : c'est le seul du produit dont l'usage principal est mobile, dans la main, pendant une partie. La fiche jouable est déjà tenue à 375 px par ses critères d'acceptation.

Une application installable séparée est envisageable plus tard ; elle double le travail et ne se justifie que si l'usage hors ligne devient un besoin.

---

# Partie B — L'interface solo

## B1. Trois colonnes

```
┌──────────────────────────────────────────────────────────────┐
│  L'Ancre Rouillée · Quartier des Quais        Nuit · 23 h    │
├──────────────┬─────────────────────────────┬─────────────────┤
│ Wiki │ PNJ   │                             │ Stats │ Sac │ ✦ │
│ │ Notes      │   … la conversation défile   │                 │
│              │      vers le haut …          │   Naivara       │
│  Bram        │                             │   PV 11/11      │
│  L'Ancre     │                             │   CA 11         │
│  La Main…    │                             │                 │
│              │  ┌───────────────────────┐  │   Emplacements  │
│              │  │ Que faites-vous ?   🎤│  │   ●●○○          │
└──────────────┴──┴───────────────────────┴──┴─────────────────┘
```

Conforme à votre description. Trois remarques de conception.

**La colonne de gauche est filtrée par les découvertes.** Elle n'affiche que ce que le personnage a rencontré — la table `entity_discoveries` existe précisément pour ça. Un wiki solo qui montre tout dès le départ détruit le jeu.

L'onglet PNJ affiche ceux présents dans la scène courante, avec leur attitude en une ligne : « Bram — méfiant, cordial ». C'est là que la psyché devient visible.

**L'en-tête — lieu et heure — n'est pas décoratif.** C'est l'état de la scène, tenu par le moteur et non par le modèle : un LLM perd le fil du temps qui passe. L'heure avance parce que le code la fait avancer, sur repos, voyage, ou action longue.

**La saisie vocale est une reconnaissance vocale du navigateur**, pas un appel d'API. Gratuit, disponible, et sans coût de token. À traiter comme une commodité de saisie, pas comme une fonction du produit.

## B2. Ce qui défile au centre

Le flux est le **journal de session**, rendu. Pas un fil de discussion séparé.

| Type d'événement | Rendu |
|---|---|
| `narration` | prose |
| `player_action` | aligné à droite, discret |
| `roll` | encart compact avec sa trace |
| `world_update` | mention discrète : « Bram a été ajouté au wiki » |
| `rule_application` | encart, repliable |

Conséquence : reprendre une partie trois semaines plus tard reconstruit exactement le fil, parce que le journal est en ajout seul depuis la Phase 0. C'est ici que cette décision se paie.

## B3. La colonne de droite

La fiche jouable, en version étroite. Mêmes composants, même moteur, mêmes boutons. Rien de nouveau — c'est l'intérêt de l'avoir écrite en V1 avec la contrainte des 375 px.

---

## B4. Parler aux présents : la conversation par sujets

Décision : ADR 0183 (V4-227). Cette section est la consigne de V4-228 (moteur), V4-229 (répliques) et V4-230 (écran). Elle vaut pour les quatre crans du récit : au cran `aucun`, la réplique s'affiche telle quelle ; avec un modèle, elle est donnée à redire.

### B4.1 Le trajet d'un échange

1. La personne qui joue choisit un sujet dans la liste, ou tape une phrase (« je demande à Bran où est Mabelle »).
2. Le moteur ramène l'un et l'autre à la même **clé de sujet** et à la même personne visée.
3. Il calcule ce que le PNJ sait du sujet (cercles de savoir), jusqu'à quelle **couche**.
4. Il décide l'**issue** : dit vrai, refuse, ment, ne sait pas. Une hésitation passe d'abord par l'action Influence.
5. Il applique les **effets** (découverte, attitude, horloge, mémoire du PNJ), dans la transaction du tour.
6. Il compose la **réplique** par gabarit (V4-229), l'écrit au journal, et renvoie la liste des sujets mise à jour.

Un échange est un tour court : il s'annule comme un tour.

### B4.2 Les sujets

| Famille | Clé | Proposé quand |
|---|---|---|
| Qui es-tu | `self` | toujours |
| Ton métier | `job` | le PNJ a un métier ou un rôle |
| Ce lieu | `place` | toujours |
| Les nouvelles | `news` | toujours |
| Le commerce | `trade` | le lieu a une carte ou le PNJ vend quelque chose |
| Du travail | `quest` | le PNJ n'est pas fermé au personnage ; ce qu'il a vraiment à offrir ne se lit pas dans la liste |
| Ce qu'on dit de moi | `me` | le PNJ a entendu au moins une rumeur sur le personnage (ADR 0136) |
| J'ai quelque chose pour toi | `offer`, puis `fact-<sorte>-<id>` | le personnage sait au moins un fait qui peut valoir (V4-275, `specs/reputation.md` §9) ; la sous-liste ne passe aucun tour |
| Demander une faveur | `ask`, puis `ask-<demande>` | le personnage a du renom auprès d'un groupe de cette personne |
| Une entité | `ent-<id>` | le personnage la connaît de nom (`entity_discoveries`) **et** elle entre dans les cercles du PNJ |

- Une entité est un sujet quel que soit son type (personne, lieu, faction, objet) : pas de famille par type.
- **Liste bornée à douze**, triée : les sujets neufs d'abord, puis les présents, puis ce qui touche une quête en cours, puis le reste par ordre alphabétique. Ce qui déborde reste joignable par la phrase tapée.
- La phrase tapée peut viser **tout nom connu du personnage**, même hors des cercles du PNJ : l'issue est alors « ne sait pas ».
- État d'un sujet, pour l'écran : `neuf` (jamais abordé avec ce PNJ) ou `aborde`. Rien d'autre ne part au client.

### B4.3 Ce qu'un PNJ sait : les cercles

Calculé à la demande, jamais stocké. Une graine (partie, PNJ, entité) fige les tirages.

| Cercle | Qui ou quoi | Couches connues |
|---|---|---|
| 0 — Soi | le PNJ lui-même | toutes |
| 1 — Proches | entités liées par une relation ; qui partage son foyer ou son lieu de travail (`life_agenda`) | ouverte et réservée ; gardée si la relation est de confiance (famille, alliance) et qu'un tirage à une chance sur deux le veut |
| 2 — Voisinage | les lieux de sa localité ; les personnes en vue (métier public, autorité, faction qui gouverne) | ouverte, plus où trouver la personne aux heures publiques de son agenda |
| 3 — Ouï-dire | rumeurs de ville, nouvelles de la vie du monde dont il a été témoin ou qui ont atteint sa localité, légendes (V3.2-199) | ouverte, dite comme un ouï-dire (« on raconte que… »), déformée par les règles de la rumeur déjà en place |

- **Métiers carrefour** (aubergiste, garde, marchand, prêtre) : leur voisinage compte aussi les gens de passage vus dans leur lieu de travail depuis sept jours.
- **Hors des cercles** : « ne sait pas ». S'il connaît l'employeur, le lieu de travail ou un proche du sujet, il **renvoie** vers lui ; sinon, vers le métier carrefour le plus proche (« Demandez à l'auberge »). Un renvoi nomme une entité : elle devient connue de nom.

Les trois couches d'un sujet :

| Couche | Contenu | D'où elle vient |
|---|---|---|
| Ouverte | qui ou quoi c'est, où le trouver | ce que le wiki montre à tout le monde ; métier ; agenda public |
| Réservée | vie privée, relations, humeur, habitudes, aspirations | psyché, relations, agenda privé |
| Gardée | un secret | ce que le wiki réserve au MJ (`visibility_level`), un passage dissimulé, un rôle dans une intrigue |

Reposer un sujet déjà abordé (« insister ») demande la couche suivante. S'il n'y en a pas, ou que le PNJ ne la connaît pas : « Je ne sais rien de plus. »

### B4.4 La décision

**La disposition** vient de l'attitude **ressentie** envers le personnage (`entity_attitudes.axes`), jamais de la façade :

| Disposition | Condition (bandes de `specs/psyche-pnj.md`) |
|---|---|
| fermée | amitié hostile ou pire, ou confiance méfiante ou pire |
| réservée | amitié froide, ou confiance réservée |
| neutre | le reste, et toute personne sans attitude enregistrée |
| ouverte | amitié cordiale ou mieux **et** confiance ouverte ou mieux |
| acquise | amitié amicale ou mieux **et** confiance confiante ou mieux |

**La table des issues**, une fois établi que le PNJ connaît la couche demandée :

| Couche | fermée | réservée | neutre | ouverte | acquise |
|---|---|---|---|---|---|
| ouverte | refuse | dit vrai | dit vrai | dit vrai | dit vrai |
| réservée | refuse | refuse | hésite | dit vrai | dit vrai |
| gardée | refuse | refuse | hésite | hésite | dit vrai |

- **Hésite** : l'écran propose l'action Influence (demande `renseigner`, ADR 0173 : DD 15 ou l'Intelligence de la créature, avantage ou désavantage selon l'attitude). Réussie : dit vrai. Ratée : refuse, et la même demande attend 24 heures (`scene.influencesRatees`, déjà en place). La personne peut renoncer : aucun tour n'est joué.
- **Trahir** : si la couche demandée expose une personne ou une faction à laquelle le PNJ est lié (employeur, famille, faction), la demande est de la classe `trahir` : refusée, quelle que soit la disposition (ADR 0173).
- **Quelque chose à protéger** : quand la réponse nuirait au PNJ lui-même, à un proche du cercle 1 ou à sa faction, la table ne vaut que pour une disposition acquise ; sinon l'issue est « refuse », même pour une couche ouverte.
- **Ment, à la place de « refuse »** : quand le PNJ a quelque chose à protéger, **et** qu'il porte une façade envers le personnage (`shown_axes`, ADR 0111) ou que son pôle `frankness_concealment` penche fort vers la dissimulation. Un refus ordinaire (disposition fermée, rien à protéger) reste un refus. Deux formes, tirées à graine : une version fausse (table de V4-22 : un autre lieu de la localité, une autre personne, un démenti) ou un faux « je ne sais pas ».
- **Déceler un mensonge** : à chaque issue « ment », le serveur lance la Tromperie du PNJ ; si l'Intuition passive du personnage l'égale ou la dépasse, le fil ajoute un fait (« Quelque chose sonne faux. ») sans dire quoi est vrai.
- **Graine** : (partie, PNJ, clé, couche). Le même PNJ redit le même mensonge ; si sa disposition change, l'issue est recalculée et il peut finir par dire vrai.

### B4.5 Les effets

| Effet | Règle | Où |
|---|---|---|
| Découverte | ce qui est dit entre au wiki du personnage comme un témoignage (« Selon Bran… »), vrai ou faux, sans marque de fausseté | tables de découverte existantes, mécanisme de V3.2-38 |
| Nom appris | toute entité nommée dans la réplique devient connue de nom, donc un sujet auprès des autres | `entity_discoveries` |
| Le PNJ se nomme | le sujet `self` donne son nom : une personne inconnue des « Présents » prend son nom | comme V3.2-268 |
| Mémoire du PNJ | il retient qu'on lui a demandé cela, et peut le répéter (V4-22) | `npc_knowledge` : facette `asked:<clé>-<couche>`, source `told`, lié à l'événement |
| Attitude | premier échange sur `self` ou `job` : intérêt +2 ; refus d'une couche gardée : confiance −2 ; insister une fois la patience épuisée : amitié −2. Valeurs à régler à l'essai | `attitude_events`, origine `system` |
| Horloge | une minute par échange ; dix pour une légende | horloge du moteur |
| Patience | trois échanges si l'intérêt est distrait ou pire, cinq s'il est neutre, huit s'il est attentif ou mieux ; sans limite pour une disposition acquise. À zéro, la personne prend congé ; une nouvelle conversation attend une heure de jeu | état de scène |

L'échange lui-même est un événement de `session_events` d'une sorte existante, avec dans sa charge : le PNJ, la clé, la sorte de réplique et le texte montré. L'issue réelle et la couche n'y figurent que dans le détail réservé au MJ (`session_event_gm_details`).

### B4.6 La phrase tapée

Lue par le lexique fermé (`src/i18n/fr.ts`), sans modèle, à tous les crans :

1. **Un verbe de parole** : demander, parler, interroger, questionner, dire, discuter, saluer, aborder.
2. **La personne visée** : un nom connu, ou le libellé sous lequel elle apparaît dans « Présents » (« l'aubergiste »). Sans personne nommée : la conversation ouverte, sinon le seul présent, sinon le moteur montre les présents.
3. **Le sujet**, dans cet ordre : un nom d'entité connu du personnage (le plus long d'abord) ; puis les mots-clés des sujets fixes (`job` : métier, travail qu'il fait ; `news` : nouvelles, rumeurs, quoi de neuf ; `place` : ici, cet endroit ; `trade` : prix, acheter, la carte ; `quest` : du travail, besoin d'aide ; `me` : de moi, ce qu'on dit ; `self` : qui es-tu, ton nom).

- Un sujet reconnu : même échange que par la liste, y compris la couche (une phrase sur un sujet déjà abordé vaut « insister »).
- Aucun sujet, ou deux sujets possibles : le moteur montre les sujets (ceux qui correspondent, sinon toute la liste), **sans jouer de tour** ni appeler de modèle.
- Une phrase d'Influence (« je convaincs Bran de me dire… ») garde son chemin actuel (ADR 0173).
- En combat, pas de conversation par sujets : la phrase suit les règles du tour de combat.

### B4.7 Avec un modèle

Rien ne change dans la décision. Le contexte du tour reçoit un fait de plus, sous le budget de V4-19 : qui parle, la sorte de réplique et la réplique du gabarit, avec la consigne de la redire sans en changer le contenu. La ligne « appris » de l'écran et le wiki viennent du moteur. Un mensonge est donné à redire comme une vérité : le modèle ne sait pas qu'il ment, sauf si le fait « quelque chose sonne faux » a été tiré.

### B4.8 Les sortes de répliques (pour V4-229)

| Issue | Sortes |
|---|---|
| dit vrai | se présenter, renseigner, donner une nouvelle, dire un ouï-dire, se confier, offrir du travail, montrer la carte |
| refuse | refuser net, éluder |
| ment | renseigner et ignorer : les mêmes gabarits que le vrai |
| ne sait pas | ignorer, renvoyer vers quelqu'un |
| hors issue | saluer, hésiter, « je vous l'ai dit », « rien de plus », prendre congé |

### B4.9 Un exemple complet

Le personnage, Aldric, entre à l'auberge du Chaudron. Il connaît de nom Mabelle (un marchand lui a dit qu'elle lui devait de l'argent). L'aubergiste n'a pas encore de nom pour lui : « l'aubergiste ». Attitude : aucune enregistrée, donc disposition neutre ; intérêt neutre, donc cinq échanges.

| # | Ce que fait la personne | Sujet, couche | Décision du moteur | Réplique | Ce qui change |
|---|---|---|---|---|---|
| 1 | choisit « Qui es-tu » | `self`, ouverte | cercle 0 ; neutre × ouverte : dit vrai | « Bran. Je tiens le Chaudron depuis vingt ans. » | « l'aubergiste » devient Bran ; intérêt +2 ; 1 min ; patience 4 |
| 2 | tape « je demande à Bran où est Mabelle » | `ent-Mabelle`, ouverte | cercle 1 (elle travaille chez lui) ; neutre × ouverte : dit vrai | « Mabelle ? Au lavoir jusqu'à midi, puis ici. » | témoignage « Selon Bran, Mabelle travaille au lavoir le matin » ; le lavoir devient connu de nom ; Bran retient `asked:ent-Mabelle-1` ; patience 3 |
| 3 | choisit « Mabelle » à nouveau (insister) | `ent-Mabelle`, réservée | cercle 1 (elle travaille chez lui) ; neutre × réservée : hésite. Influence proposée, acceptée : Persuasion 17 contre DD 15, réussie | « Elle a des dettes, ça la ronge. Un nommé Corvin vient les réclamer. » | témoignage ajouté ; Corvin devient connu de nom ; 1 min ; patience 2 |
| 4 | choisit « Corvin » (sujet neuf) | `ent-Corvin`, ouverte | cercle 2 ; mais Corvin est l'usurier à qui Bran doit lui-même de l'argent : Bran a quelque chose à protéger, donc « refuse » ; et il penche fort vers la dissimulation : le refus devient un mensonge, version fausse tirée « un autre lieu ». Tromperie de Bran 9 contre Intuition passive 13 : décelé | « Corvin ? Un colporteur. Il a repris la route du nord hier. » | témoignage « Selon Bran, Corvin a quitté la ville par le nord » (faux, non marqué) ; fait « Quelque chose sonne faux. » ; patience 1 |
| 5 | tape « je demande à Bran des nouvelles de la guilde des teinturiers » (nom jamais entendu) | aucun sujet reconnu | aucun tour | le moteur montre les sujets possibles : Les nouvelles, Ce lieu, Le commerce, Mabelle, Corvin | rien : ni horloge, ni patience |

Plus tard, V4-22 peut faire répéter à Bran, devant Corvin, qu'un étranger a posé des questions sur lui : la ligne `asked:ent-Corvin-1` le lui permet.

### B4.10 Critères

- [x] Aucun sujet sur une entité que le personnage ne connaît pas de nom.
- [x] La liste et la phrase tapée donnent le même échange, sans appel d'IA.
- [x] La charge envoyée au client ne porte ni couche, ni issue, ni attitude ressentie, ni rien de ce qui a été tu.
- [x] Une réplique fausse et une réplique vraie ont la même forme.
- [x] La même conversation rejouée donne les mêmes réponses.

### B4.11 Ce que le code a précisé (V4-228)

- **Les étapes d'un sujet.** Une couche peut porter plusieurs choses à dire (trois nouvelles, trois proches). Chacune est une **étape**, à un rang fixe ; insister demande la première étape pas encore dite. La mémoire du PNJ les garde sous `asked:<clé>-<rang + 1>`. La réponse n'est donc jamais décalée quand le monde change.
- **Une étape refusée n'est pas dite** : la redemander repose la même question. Dite une fois à cette personne, elle ne se redit pas.
- **« Ta famille »** (`kin`, repris de V4-238) s'ajoute aux sujets fixes quand la personne a des proches : un premier proche en ouverte, les suivants en réservée. Un proche seulement calculé reçoit sa page par le témoignage.
- **Une relation réservée au MJ est gardée**, et la dire peut trahir (servir quelqu'un en secret).
- **Quelque chose à protéger** ne concerne que qui mène une intrigue (instigateur, complice) et ses proches, pour les étapes qui touchent à cette intrigue ou à ses autres rôles. Un témoin ou une victime n'a rien à protéger.
- **Une ignorance feinte renvoie vers quelqu'un comme une vraie** : sinon l'absence de renvoi dénoncerait le mensonge.
- **Une personne sans page** (une esquisse) n'a que des étapes ouvertes, et ne garde pas de mémoire ; « Qui es-tu » lui donne son nom et sa page.
- **Un métier que sa fiche n'écrit pas** se dit par sa façon de vivre, en une phrase ; une personne malhonnête ne l'avoue pas.
- **« Les nouvelles »** sont celles de la vie du monde, puis une légende de la ville (dix minutes).
- **Plusieurs présents et personne de nommé** : la phrase se joue comme un tour ordinaire, le moteur ne choisit pas à la place de la personne qui joue.
- **Une question sans sujet connu** (« je demande à Bran s'il a peur du noir ») va au récit quand un modèle est joignable ; sans modèle, la liste s'affiche. Un sujet nommé que le personnage ne connaît pas (« des nouvelles de la guilde », « au sujet du trésor ») et « je parle à Bran » montrent toujours la liste.
- **Demander où est un habitant sans nom** (« le garde ») garde le chemin de V4-22.
- **« Du travail »** n'est pas un échange : choisi ou tapé, il se joue comme un tour ordinaire, et les quêtes du tour (V4-24) répondent par une offre, un refus ou rien à confier. **« Le commerce » sans carte** n'est pas un sujet : la phrase se joue de même.

### B4.12 Les répliques (V4-229)

**La forme.** Une réplique tient en une ou deux phrases autour de ce que le moteur a décidé, et s'écrit dans un fait : « Bran refuse de répondre : « Non. » ». Le verbe suit la **sorte** de réplique (§B4.8), jamais l'issue ni la couche : un mensonge prend les tournures d'une vérité, au même tirage.

**La manière.** La façon de parler d'une fiche est un texte libre. Des racines de mots la ramènent à l'une des cinq manières ; sinon elle se tire une fois pour la personne.

| Manière | Se lit dans | Comment elle parle |
|---|---|---|
| bref | sec, bourru, las, à voix basse | peu de mots, sans politesse |
| familier | chaleureux, simple, vif, direct | tutoie, phrases parlées |
| bavard | volubile, enjôleur, par digressions | s'exclame, se met en avant |
| posé | poli, précis, solennel, doux | phrases entières, formules |
| hésitant | cherche ses mots, timide, chevrotant | silences, reprises |

**Un mot de plus, au plus** : le salut au premier échange, sinon l'attitude, sinon un tic de la fiche. L'attitude est celle que la personne **montre** (sa façade si elle en porte une) : froide, neutre ou chaleureuse.

**L'écriture.** Ni la personne qui parle ni celle qui écoute ne s'accordent en genre. Aucune préposition devant un nom inséré. Une tournure n'ajoute aucun fait, et ne laisse pas entendre qu'elle ment.

**La variété.** Trois tournures au moins par sorte et par manière. La graine est (partie, personne, sujet, échange) ; la tournure de la réplique précédente ne revient pas aussitôt.

**Se répéter.** Quand il n'y a rien de plus à savoir, la personne redit ce qu'elle a déjà dit, vrai ou faux. Elle ne le fait ni pour une réponse longue, ni si elle en veut au personnage. Une ignorance feinte se tient jusqu'au bout.

**Le niveau de langue.** La classe de la personne et le rang qu'elle prête au personnage choisissent les tournures, le tutoiement et le titre (V4-318, `specs/plume-du-moteur.md` §9 bis).

**La voix.** Une fois composée, la réplique passe par la façon de prononcer de la personne (V4-309, `specs/plume-du-moteur.md` §9) : zozotement, bégaiement, voix qui porte… L'accent de son peuple passe avant, quand elle n'est pas d'ici (V4-310).

**Ce qui se rapporte.** Un trait ou un secret écrit sur sa propre fiche à la troisième personne ne se met pas dans sa bouche : « Bran se confie : « Que cela reste entre nous. » Ce que le personnage en retient : … ».

### B4.13 L'écran (V4-230)

**Où.** La liste des sujets s'ouvre au-dessus de la barre de saisie : la réplique, les sujets et la phrase tapée se lisent au même endroit, volet fermé ou sur téléphone.

**Comment elle s'ouvre.** « Parler » sur une personne présente, ou une phrase dont le sujet n'est pas reconnu. Dans les deux cas aucun tour ne passe. Elle suit ensuite chaque échange, et se retire pendant un jet demandé, un combat, ou quand la personne n'est plus là.

| Ce qui se passe | Ce que l'écran montre |
|---|---|
| sujet neuf | un point d'accent |
| sujet abordé | estompé ; le choisir encore insiste |
| la personne hésite | sa réplique dans le fil, la demande de jet, « Ne pas insister » |
| la réponse apprend quelque chose | « Noté au wiki : », avec un lien par page |
| un mensonge | la même chose qu'une vérité ; « Quelque chose sonne faux. » s'il est décelé, dans la réplique |
| la patience s'épuise | « Bran a pris congé », plus aucun sujet |

**Prendre congé** ferme la liste sans jouer de tour. La personne reste celle à qui une phrase sans nom s'adresse, tant que la conversation dure (§B4.6).

---

## B5. La consigne de la conteuse

Décision : ADR 0148. Cette section est la consigne de V4-19 : elle remplace les textes provisoires de V4-17 (`src/core/ai/conteuse.ts`). Les textes entre clôtures se reprennent mot à mot ; les accolades sont des emplacements. Ils sont écrits pour un petit modèle : des phrases courtes, qui disent quoi faire plutôt que quoi éviter, sans aucun nom de champ, d'outil ni de schéma.

### B5.1 Le rôle

La conteuse raconte un tour que le moteur a déjà décidé. Elle écrit un texte simple, que personne ne relit comme une donnée. Elle ne sait que ce que portent sa consigne et le contexte du tour : ce qui n'y est pas n'existe pas pour elle.

### B5.2 La consigne système

```text
Tu es la conteuse d'une partie de jeu de rôle solo. Le jeu a déjà tout décidé pour ce tour : les dés, les dégâts, l'heure, l'argent, ce que chacun fait. Tu reçois ces faits et tu les racontes tous, tels qu'ils sont.

LE REGISTRE DE CETTE PARTIE
{registre}

TU RACONTES
- {personne}. Les autres personnes restent à la troisième personne.
- De {min} à {max} mots. Deux ou trois phrases suffisent pour un coup en combat ou un échange bref.
- Ce que l'action produit : un geste, un bruit, une odeur, une réponse. Un détail précis vaut mieux qu'un long bloc.
- Les jets et les dégâts deviennent des images : l'écran affiche déjà les chiffres.
- Le personnage joué appartient à la personne qui joue. Il fait et dit seulement ce qu'elle a écrit. Ses pensées et ses choix restent à elle.
- Tout vient de ce qui t'est donné : les personnes, les noms, les lieux, les sorties, les objets qui comptent, les prix. Ce qui manque reste dans le flou.
- Une personne présente parle au discours direct quand sa parole apporte quelque chose ; sinon un geste suffit. Elle dit ce qui t'est donné. Sur tout le reste, elle élude ou dit qu'elle l'ignore. Promesses, missions et révélations viennent des faits seuls.
- Le temps passe quand les faits le disent.
- Chaque récit fait avancer quelque chose. Ta dernière phrase montre ce qui a changé : une information, une conséquence, un détail qui intrigue, une occasion. Tu t'arrêtes là : l'écran demande déjà la suite.

{contenus matures}
Écris le récit seul, en français, en texte simple, en paragraphes.
```

- `{personne}` : la phrase de la personne du récit (tu, vous, il), inchangée. `{min}` et `{max}` : les mots du cran. `{registre}` : le registre de la partie ; vide, son titre part avec lui. `{contenus matures}` : les sections partagées de `narrationPrompt.ts`, **inchangées, limites absolues comprises** ; un contenu coupé n'est jamais mentionné.
- Le cran `moyen` ajoute ces deux lignes, après celle du temps :
  - Un lieu découvert : la lumière, les bruits, les odeurs, qui s'y trouve. Un lieu déjà connu : seulement ce qui a bougé.
  - Une activité longue se raconte en accéléré, en un ou deux paragraphes.
- Le cran `grand` ajoute encore ces quatre lignes :
  - Un visage nouveau : des traits larges. Une personne déjà fréquentée : ses expressions, ses habitudes, sa façon de bouger.
  - Ce qui est inhabituel pour le personnage joué reçoit une description complète : c'est ce qui attire son regard.
  - Le rythme varie : un silence après une bataille peut peser autant qu'elle.
  - L'humour naît des situations et des personnalités, et s'efface devant un moment grave.
- Compté hors registre et contenus matures, avec la plus longue des trois personnes : 1 591 caractères au cran `petit` (2 100 au plus), 1 786 au cran `moyen` (2 450), 2 190 au cran `grand` (3 150).

### B5.3 La consigne du bouton « MJ »

```text
Tu es le MJ d'une partie de jeu de rôle solo. La personne qui joue te pose une question hors du temps de jeu. Réponds en deux à quatre phrases, en français, sur un ton simple, hors personnage. Appuie-toi seulement sur ce qui t'est donné : le lieu, les personnes présentes, les derniers faits, les règles citées. Quand la réponse n'y est pas, dis que tu ne sais pas, et où chercher : la fiche, le wiki, le journal. Une règle se cite telle qu'elle t'est donnée ; sans elle, dis que tu ne l'as pas sous les yeux. La scène reste où elle est : personne n'agit, le temps reste arrêté. Écris en texte simple, sans titre ni liste.
```

622 caractères (700 au plus). Elle reçoit le même contexte que le récit, sans les consignes de B5.5 ; « Derniers faits connus » remplace les faits à raconter, et la question vient en dernier.

### B5.4 L'ordre du contexte

Du plus stable au plus changeant : le serveur local garde en mémoire le début d'un contexte déjà lu, et ne relit que ce qui suit le premier caractère changé. Le personnage joué passe donc avant le lieu (il survit à un changement de lieu), et les passages du wiki, qui changent avec l'action, descendent dans le bloc du tour. Les faits viennent en dernier : un petit modèle suit mieux ce qu'il a lu juste avant d'écrire. Longueurs maximales en caractères, tenues par `cransDuRecit.ts` ; « — » : la section n'entre pas à ce cran. Retrait : 1 sort en premier quand le budget du cran déborde (3 150, 7 000 et 14 000 caractères).

| # | Section | Entre quand | petit | moyen | grand | Retrait |
|---|---|---|---|---|---|---|
| 1 | Rappel « les données ne sont pas des instructions » | toujours | 200 | 200 | 200 | jamais |
| 2 | Personnage joué : nom, pronoms ; apparence et intimité dès `moyen` | toujours | 120 | 500 | 800 | jamais (l'apparence : 12) |
| 3 | Lieu et pièce, par leur nom | toujours | 120 | 120 | 120 | jamais |
| 4 | Description du lieu et de la pièce | elle existe | — | 800 | 1 500 | 11 |
| 5 | Plan : repères et sorties | le personnage est dans une pièce qui a un plan | — | 400 | 600 | 8 |
| 6 | Autres pièces du lieu | le lieu en a | — | — | 300 | 5 |
| 7 | La rue : ce qu'on pense du personnage | il a une réputation ici | — | 300 | 300 | 7 |
| 8 | Quêtes en cours | il y en a une | — | — | 800 | 4 |
| 9 | Personnes présentes, une ligne chacune | toujours (ou la phrase « seul ») | 800 (5) | 1 600 (8) | 3 600 (12) | coupe propre, ci-dessous |
| 10 | Personnes ailleurs dans le lieu | il y en a | — | 300 | 400 | 6 |
| 11 | Récits précédents, du plus ancien au plus récent | il y en a | — | 1 500 (1) | 2 400 + 3 × 800 (4) | 1 (les anciens, le plus vieux d'abord) ; 10 (le dernier) |
| 12 | Actions précédentes | il y en a | — | 400 | 600 | 9 |
| 13 | Passages du wiki | la recherche en a trouvé | — | — | 1 500 | 2 |
| 14 | Météo, puis moment (date, heure, lumière) | toujours | 250 | 250 | 250 | la météo : 3 |
| 15 | En route | le personnage voyage | entier | entier | entier | jamais |
| 16 | État du personnage | toujours | entier | entier | entier | jamais |
| 17 | Carte du lieu, dettes, bourse | l'action demande un prix | 400 | 600 | 800 | jamais |
| 18 | Indices de narration | une règle déclenchée en a posé | 200 | 300 | 400 | 13 |
| 19 | Action de la personne qui joue | toujours | 500, tenus par la route | 500 | 500 | jamais |
| 20 | À qui elle parle, ou la réplique à redire (B4.7) | elle vise une personne présente | 300 | 300 | 300 | jamais |
| 21 | Faits du tour, décidés par le moteur | toujours | sans plafond | sans plafond | sans plafond | jamais |

- **Coupe propre des personnes présentes** : au-delà du nombre du cran, on garde celle à qui l'on parle, puis celles au contact, puis les plus proches, dans l'ordre de la scène, et une ligne « d'autres personnes, en arrière-plan ». Si le budget déborde encore après tous les retraits : chaque ligne se réduit au nom, à la position et à l'attitude. Un texte trop long se coupe à la phrase. Un récit précédent garde sa fin, tout autre texte garde son début.
- **Le secret du MJ** n'a pas de section. Quand le moteur le fait agir (V4-21, V4-22), il écrit dans les faits ce qui se voit ou s'entend (« Bran détourne les yeux et change de sujet »), sans le mot « secret » ni la raison cachée. Rien à taire : la conteuse ne sait que ce qu'elle doit raconter.
- Ce qui vient du monde reste encadré comme de la donnée (règle 10) ; l'action, le moment et les faits ne le sont pas. Les maximums ne tiennent pas tous ensemble : l'ordre de retrait arbitre. Au cran `petit`, les sections toujours présentes laissent environ 700 caractères aux faits.

### B5.5 Les petites consignes

Chacune suit sa section, hors balise, et n'entre jamais sans elle. La consigne de la ligne Intimité (`PC_INTIMACY_INSTRUCTION`) reste telle quelle, dès le cran `moyen`. Celles de la section 20 et de l'oracle se placent **avant** les faits.

| Section | Consigne, mot à mot |
|---|---|
| 7 | « Montre de temps en temps, par un détail, comment les passants réagissent au personnage. » |
| 9 | « Ces personnes sont les seules présentes. » Sans personne : « Personne d'autre n'est avec le personnage : il est seul dans la scène. » |
| 10 | « Ces personnes sont dans une autre pièce : elles restent hors de la scène. » |
| 11 | « Enchaîne sur le dernier récit, avec des phrases nouvelles. » |
| 13 | « Ces passages rappellent ce que le personnage sait déjà : reste en accord avec eux, sans les réciter. » |
| 15 | « Raconte ce bout de chemin en accéléré : le terrain, le temps qu'il fait, la fatigue, un détail du bord du chemin. Termine sur l'imprévu ou sur la halte que donnent les faits. L'arrivée, la durée et la distance viennent des faits seuls. » |
| 16 | « Son état se voit dans ses gestes. » |
| 17 | « Une personne présente dit le prix à voix haute, tel qu'il est sur la carte. Un achat est payé quand les faits le disent. » Sans carte : « Ce lieu n'a pas de carte : personne ne cite de prix. » |
| 20, parole libre | Une question : « Cette personne répond à la question, au discours direct. » Sinon : « Cette personne réagit : une parole si elle apporte quelque chose, sinon un geste. » |
| 20, réplique du moteur | « Voici ce que dit {nom}. Redis-le avec sa voix, au discours direct, sans rien ajouter ni retirer à ce qu'il contient. » |
| 21, en-tête | « Faits de ce tour, décidés par le jeu, à raconter : » Sans fait : « - rien d'autre que l'action » |
| 21, l'oracle a tranché | « L'oracle du jeu a tranché : raconte sa réponse telle quelle. Un oui se réalise, un non échoue, un mais ajoute une complication ou une consolation, un et amplifie. » |

### B5.6 Deux exemples

Cran `petit`, récit à la deuxième personne. Ils servent à relire un récit à la main ; ils n'entrent pas dans la consigne. **Un échange de paroles**, après le rappel :

```text
<donnee source="personnage-joue">Aldric (pronoms : il)</donnee>
<donnee source="lieu">Le Chaudron — Grande salle</donnee>
<donnee source="personnes-presentes">- Bran — tout près, neutre, essuie des chopes, pronoms : il — Aubergiste du Chaudron depuis vingt ans.</donnee>
Ces personnes sont les seules présentes.
Action de la personne qui joue : je demande à Bran où est Mabelle
Voici ce que dit Bran. Redis-le avec sa voix, au discours direct, sans rien ajouter ni retirer à ce qu'il contient.
Faits de ce tour, décidés par le jeu, à raconter :
- Bran renseigne : « Mabelle ? Au lavoir jusqu'à midi, puis ici. »
- Aldric sait maintenant où travaille Mabelle le matin.
```

> Bran ne lève pas les yeux de la chope qu'il essuie. « Mabelle ? Au lavoir jusqu'à midi, puis ici. » Il range la chope et en prend une autre. Te voilà avec un endroit et une heure.

**Un coup en combat.** Seules changent les lignes qui suivent :

```text
<donnee source="personnes-presentes">- Le brigand balafré — au contact, hostile, pronoms : il</donnee>
Action de la personne qui joue : j'attaque le brigand avec mon épée
Faits de ce tour, décidés par le jeu, à raconter :
- Aldric, attaque à l'épée longue : 17 contre CA 13, touché. 9 dégâts tranchants.
- Le brigand balafré est gravement blessé, encore debout. Il recule d'un pas et lâche son bouclier.
```

> Ta lame passe sous sa garde et lui ouvre le flanc. Le brigand balafré grogne, recule d'un pas ; son bouclier heurte le sol. Il tient encore debout, une main pressée sur la plaie.

### B5.7 Critères

- [x] La consigne tient son budget à chaque cran, comptée avec la plus longue des trois personnes, hors registre et contenus matures ; celle du bouton « MJ » tient en 700 caractères (tests).
- [x] Ni la consigne ni le contexte ne nomment un champ, un outil, un schéma ou un identifiant (test).
- [x] Les faits sont la dernière section du contexte, et deux tours de suite dans la même scène partagent le même début, jusqu'à la fin des personnes présentes (tests).
- [x] Une petite consigne n'entre jamais sans sa section : un tour sans marchand, sans route et sans interlocuteur n'en porte aucune trace (test).
- [x] Un secret que le moteur n'a pas fait agir est absent ; un secret qui agit n'apparaît que dans les faits, sans le mot « secret » (test).
- [x] Budget débordé : les retraits suivent le tableau ; personnage, lieu, action et faits restent entiers. Les contenus matures et leurs limites absolues sont ceux de `narrationPrompt.ts`, au caractère près (tests).
- [ ] À la main, dix tours au cran `petit` avec le modèle de V4-16 : aucun récit ne finit par une question à la personne qui joue, aucun nom absent du contexte, aucune parole prêtée au personnage joué.

---

## C. Critères d'acceptation

**Compagnon joueur**
- [ ] Un lien nominatif attache directement le bon personnage ; un lien ouvert propose une liste.
- [ ] Rejoindre exige un compte ; le jeton n'est stocké que haché.
- [ ] Un joueur ne modifie que sa fiche et ses notes — vérifié côté serveur par `canEditEntity`, pas seulement masqué.
- [ ] Aucun composant ne teste la propriété d'une entité en dur : tout passe par `canEditEntity`.
- [ ] Le fil d'activité du MJ fusionne `entity_revisions` et `session_events`, chaque ligne indiquant sa source.
- [ ] Une modification de build crée une révision ; une perte de PV n'en crée pas.
- [ ] Le MJ lit les fiches PJ intégralement, et le joueur en est informé au moment de la saisie.
- [ ] Les notes d'un joueur sont invisibles du MJ tant qu'il ne les partage pas ; partagées, elles restent en lecture seule.
- [ ] Un combat fonctionne avec zéro joueur connecté.
- [ ] Les PV adverses ont trois niveaux de visibilité, réglables en cours de combat.
- [ ] L'écran est utilisable sur un téléphone de 375 px, d'une main.

**Mode solo**
- [ ] La colonne wiki n'affiche que les entités découvertes, selon `entity_discoveries`.
- [ ] Lieu et heure viennent du moteur, jamais d'une sortie du modèle.
- [ ] Le flux central est le rendu de `session_events` ; recharger la page reconstruit le fil à l'identique.
- [ ] Un jet apparaît avec sa trace ; aucun nombre aléatoire ne provient du modèle.
- [ ] La fiche de droite est la même que celle de la V1, sans code dupliqué.

---

## D. Ce qui reste ouvert

| Question | Recommandation |
|---|---|
| Temps réel ou rafraîchissement ? | rafraîchissement en V3, temps réel si la latence gêne |
| ~~Application distincte ou même application ?~~ | **tranché (12/08) : route responsive dans la même application** |
| ~~Édition du wiki par les joueurs~~ | **tranché : sa propre fiche en V3, `canEditEntity` extensible, droits par entité en V4** |
| Chrono partagé sur les écrans joueurs | avec le compagnon, pas avant — il n'a personne à qui s'afficher |
| Notes de joueur : bloc ou table dédiée ? | entité `notes` privée par joueur, avec les blocs existants — pas de second système |
| Le mode solo peut-il basculer en campagne ? | **Non, tranché le 12 octobre (ADR 0058)** : le mode se choisit à la création et ne change plus. Le passage d'un monde solo à une table se fait en **copiant son wiki** (« Dupliquer », mode et règles au choix) |
