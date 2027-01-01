# Spécification — Moteur de jeu

**Version :** 0.1 — 2 septembre 2026
**Cible :** V3, avant le mode solo
**Statut :** Conception arrêtée pour les déclencheurs/conditions et le rejet de Lua (§3-4) ; économie d'action et état de scène (§5-6) à affiner en écrivant V3-A3/V3-A4
**Amende :** `specs/regles-couche.md` §4 · `specs/cible-locale-et-ia.md`

---

## 0. L'objectif

Un moteur qui résout **tout** ce qui est mécanique, pour qu'une IA locale n'ait plus qu'une tâche : raconter ce qui vient de se passer et inventer un récit cohérent.

L'objectif est juste, et il est presque atteint. Ce document dit ce qui manque, et tranche la question de Lua.

---

## 1. Ce qui existe déjà

Inventaire du dépôt au 2 septembre :

| Brique | Où | État |
|---|---|---|
| Formules en AST, parser fermé, RNG injecté | `src/core/formula`, `src/core/dice` | complet |
| Jets d'attaque, de caractéristique, de dégâts, avantage | `src/core/rules/action.ts` | complet |
| Initiative, ordre du tour, avancer/reculer | `src/core/rules/combat.ts` | minimal mais juste |
| Fiche dérivée, sept couches de modificateurs | `src/core/rules/sheet.ts` | complet |
| Cibles de modificateurs (16 cibles, 8 opérations) | `src/core/rules/modifierTargets.ts` | complet |
| Effets actifs avec modificateurs et durée | `ActiveEffect` dans `sheet.ts` | complet |
| Surcharge de règles, héritage, versions figées | `src/core/rules/resolve.ts` | complet |
| Blocs typés, primitives, validation Zod | `src/core/schemas/rule-blocks/` | complet |

**C'est déjà un moteur de règles.** Ce qui manque n'est pas une couche d'exécution : ce sont trois mécanismes précis.

---

## 2. Ce qui manque

| Manque | Exemple qu'on ne sait pas exprimer |
|---|---|
| **Déclencheurs** | « quand vous subissez des dégâts en concentration, jet de Constitution » |
| **Conditions** | « si la cible est à terre, avantage au corps à corps » |
| **Économie d'action** | action, action bonus, réaction, déplacement — le budget d'un tour |
| **État de scène** | qui est présent, où, depuis combien de temps, quelle heure il est |

Les deux premiers forment le sujet repoussé depuis la Phase 0 sous le nom de « déclencheurs » (`specs/regles-couche.md` §8). **C'est maintenant le bon moment** : des cas réels tirés de vraies parties existent, ce qui manquait pour concevoir sans deviner.

---

## 3. Lua : non, et voici pourquoi

L'intuition — « il faut un langage pour rendre les règles vraiment personnalisables » — vise le bon problème. La solution proposée est celle qui coûte le plus et rapporte le moins ici.

### Cinq raisons, par ordre d'importance

**1. Un modèle ne peut pas produire du Lua qu'on puisse valider.**

C'est l'argument décisif, et il est propre à ce projet. Toute l'architecture repose sur : le modèle propose → Zod valide la forme → la logique métier valide le sens → on applique. Cette chaîne fonctionne parce que les propositions sont des **données**.

Un script Lua généré par une IA ne se valide pas. On peut vérifier qu'il compile, pas qu'il fait ce qu'il prétend. Il faudrait l'exécuter pour le savoir — c'est-à-dire faire exactement ce qu'on cherche à éviter.

Ce projet veut que l'IA aide à créer des règles (V1-F2, V2-G7) **et** qu'elle mène des parties. Les deux exigent des règles vérifiables. Lua les rend invérifiables.

**2. L'auteur ne connaît pas Lua.**

Un système de personnalisation qui exige d'apprendre un langage sera utilisé par une seule personne, rarement, et abandonné à la première session où il faut jouer plutôt que déboguer. Le formulaire engendré par les schémas Zod, lui, est déjà utilisé.

**3. Ça inverse le principe qui a le mieux servi ce projet.**

« Aucun `eval`, grammaire fermée, exécution bornée » date de la Phase 0 (CLAUDE.md règle 7). C'est ce qui fait qu'aucune formule n'a jamais pu geler le serveur ni ouvrir une faille. Embarquer un interpréteur généraliste, c'est rouvrir cette porte volontairement.

**4. Le bac à sable coûte cher et n'est jamais fini.**

Il faut une machine virtuelle (`wasmoon`, `fengari`), retirer `io`, `os`, `require`, `debug`, plafonner les instructions, couper les boucles infinies, borner la mémoire. Un script qui part en boucle bloque le serveur lui-même. C'est du travail réel, permanent, pour une fonctionnalité peu utilisée.

**5. 80 % de ce que Lua apporterait existe déjà.**

Formules, modificateurs, effets actifs, surcharges. Il manque les déclencheurs et les conditions — deux mécanismes précis, pas un langage.

### La règle des trois s'applique

Si, après avoir construit le système déclaratif ci-dessous, **trois règles des livres utilisés** restent inexprimables, alors la question d'une échappatoire se posera sérieusement. Pas avant.

Le pari : il n'y en aura pas trois.

---

## 4. Les déclencheurs, en données

Extension du modèle existant, dans le même esprit que les formules.

```json
{
  "id": "concentration",
  "when": { "event": "damage_taken", "subject": "self" },
  "if": {
    "op": "and",
    "args": [
      { "op": "has_condition", "who": "self", "key": "concentrating" },
      { "op": "gte", "args": [{ "ref": "event.damage" }, { "num": 1 }] }
    ]
  },
  "then": [
    {
      "action": "saving_throw",
      "who": "self",
      "ability": "con",
      "dc": { "op": "max", "args": [
        { "num": 10 },
        { "op": "floor", "args": [{ "op": "div", "args": [{ "ref": "event.damage" }, { "num": 2 }] }] }
      ]},
      "on_fail": [{ "action": "remove_condition", "key": "concentrating" }]
    }
  ]
}
```

### Le vocabulaire d'événements

`turn_start` · `turn_end` · `round_start` · `round_end` · `attack_hit` · `attack_miss` · `damage_taken` · `damage_dealt` · `save_passed` · `save_failed` · `condition_applied` · `condition_removed` · `spell_cast` · `movement` · `short_rest` · `long_rest` · `enters_area` · `dies`

**Fermé, comme le reste.** Ajouter un événement est une décision d'architecture consignée en ADR, pas un ajout à la volée.

### Les conditions réutilisent l'AST

Aucune grammaire nouvelle. Le `if` est un nœud d'AST, étendu de quelques opérations booléennes : `and`, `or`, `not`, `eq`, `gte`, `lte`, `has_condition`, `has_feature`, `in_range`.

Le contexte d'évaluation contient `event.*` (les données de l'événement) et l'accès aux fiches dérivées des participants.

### Les effets réutilisent le vocabulaire existant

`saving_throw` · `apply_modifier` · `apply_condition` · `remove_condition` · `deal_damage` · `heal` · `spend_resource` · `move` · `roll` · `narrate_hint`

`apply_modifier` produit exactement les `Modifier` que `sheet.ts` sait déjà empiler. **Rien de nouveau à écrire côté fiche.**

`narrate_hint` mérite mention : c'est ainsi qu'un déclencheur signale à l'IA ce qui mérite d'être raconté — « le baril d'huile est dans la zone » — sans lui donner à décider.

### Les bornes, obligatoires

| Borne | Valeur | Raison |
|---|---|---|
| Profondeur de chaînage | 4 | un déclencheur qui en réveille un autre, jusqu'à quatre |
| Déclencheurs par événement | 32 | au-delà, on rejette et on journalise |
| Un même déclencheur par chaîne | 1 fois | interdit A → B → A |
| Effets par déclencheur | 8 | |

Sans ces bornes, deux règles qui se répondent bloquent la partie. Avec elles, c'est impossible par construction — la propriété exacte que Lua ne peut pas offrir.

### Ce que ça donne, concrètement

Écrit une fois dans le moteur, tout ceci devient de la donnée saisissable au formulaire :

- Concentration rompue par les dégâts
- Attaque d'opportunité (`movement` + `in_range`)
- Sang froid, Second souffle, Action bonus de rage
- Poison qui inflige des dégâts au début du tour
- Résistances et immunités
- Aura de paladin (`apply_modifier` conditionné à `in_range`)
- Règles maison, sans écrire une ligne de code

---

## 5. Économie d'action

```ts
interface ActionBudget {
  action: number;        // 1
  bonus: number;         // 1
  reaction: number;      // 1, recharge au début du tour
  movement: number;      // en mètres, dérivé de la vitesse
  free: number;          // interactions gratuites
}
```

Consommé par `resolveAction`, remis à zéro par `turn_start`. Un déclencheur peut en accorder (Fougue du guerrier) ou en retirer.

**Signaler, ne pas interdire.** Une action sans budget est marquée « hors budget » et reste jouable. Les tables dérogent en permanence ; un outil qui bloque devient un outil qu'on contourne.

---

## 6. État de scène

C'est ce qui manque le plus pour le solo, et c'est simple.

```ts
interface SceneState {
  locationId: string;
  presentEntities: { entityId: string; disposition?: string }[];
  time: { day: number; hour: number; minute: number };
  lighting: 'bright' | 'dim' | 'dark';
  activeCombatId: string | null;
  recentEvents: SessionEventRef[];   // les 5 derniers
}
```

**Tenu par le moteur, jamais par le modèle.** Un LLM perd le fil du temps qui passe et de qui est présent — c'est la première cause d'incohérence en jeu solo. L'heure avance parce que le code la fait avancer, sur repos, voyage ou action longue.

Le modèle **reçoit** cet état ; il ne le modifie que par proposition validée.

### Les distances sans grille tactique

> **Amendé par l'ADR 0059 (13 octobre 2026)** : le moteur tient des distances réelles en mètres entre créatures, toujours sans grille ; les trois zones ci-dessous deviennent une lecture de ces distances.

Pour `in_range` et les zones, une grille de combat n'est pas nécessaire. Trois zones abstraites suffisent et couvrent l'immense majorité des cas :

`engaged` (contact) · `near` (même mêlée, ~9 m) · `far` (à portée de vue)

C'est le modèle qu'emploient plusieurs systèmes narratifs, il se joue sans plateau, et il se code en une journée. Une vraie grille reste possible plus tard ; commencer par là serait construire une table virtuelle, ce que le hors-périmètre exclut depuis le début.

---

## 7. Ce que le modèle reçoit

Un tour de jeu solo, une fois tout ceci en place :

```
Entrée du joueur
  ↓
Le moteur interprète l'intention, résout, applique les déclencheurs
  ↓
Le modèle reçoit :
    l'état de scène (~80 tokens)
    les PNJ présents avec leur psyché (~60 tokens chacun)
    le résultat mécanique du tour (~140 tokens)
    les indices de narration
  ↓
Il raconte. Il ne calcule rien, ne lance rien, ne décide d'aucune règle.
```

Environ **400 à 500 tokens d'entrée par tour**, contre plusieurs milliers dans une approche par empilement de prompt. C'est ce qui rend un modèle local viable — et ce que le spike S1 devait vérifier (ADR 0009 : verdict repli sur le MJ assisté, le lien fait-mécanique → narration reste à reboucler de bout en bout).

---

## 7 bis. Le moteur dit la scène (V4-226)

> **Amendé par l'ADR 0198** (30 décembre 2026). La suite de ce texte est `specs/plume-du-moteur.md` : un détail d'ambiance est permis s'il a une cause dans l'état du jeu, et un nom s'accorde quand son genre est connu. Les règles ci-dessous valent tant que le code de la plume (V4-303 à 311) ne les a pas remplacées.

Quand aucun modèle ne raconte le tour (cran « sans récit », fournisseur absent, réponse manquée), le moteur compose lui-même un court texte à partir de ce qu'il vient de décider. À la manière de Dwarf Fortress : des tournures tirées à graine fixe, plus sèches qu'un récit, plus vivantes qu'un journal.

**Le ton.** Des phrases courtes, au présent, qui constatent. Une tournure ne dit que ce que le moteur a décidé : ni odeur, ni bruit, ni objet, ni sentiment ajoutés pour l'ambiance. Le texte ne s'adresse à personne (ni « tu », ni « vous ») : il tient quelle que soit la personne choisie pour le récit.

**La longueur.** De deux à cinq phrases en entrant quelque part. Ensuite, seulement ce qui a bougé : une phrase peut suffire, et un tour où rien ne bouge n'a pas de texte. Au-delà de cinq, les phrases sortent dans cet ordre : l'heure, le compte des gens, la lumière, le décor, la météo, le temps passé, les gestes. Ce qui se dit et ce qui arrive ou part reste.

**Les sortes de phrases**, dans l'ordre où elles se lisent :

| Sorte | Quand | D'où elle vient |
|---|---|---|
| Le temps qui passe | une heure de jeu ou plus depuis le dernier texte | l'horloge de la scène |
| L'arrivée | le personnage entre dans une pièce ou un lieu | le nom du lieu et de la pièce |
| L'heure et la lumière | en entrant, ou après une longue durée | la scène |
| La météo | en entrant, ou quand ce qu'on en perçoit a changé | le temps calculé : le ciel dehors, ce qui traverse les murs dedans |
| Le décor | en entrant | deux repères et une sortie du plan (V4-21) |
| Combien de monde | en entrant, si le compte est juste | les présents ; il se tait quand il y a aussi une bête, un compagnon ou quelqu'un d'inconscient |
| Les allées et venues | une fois | la vie du lieu ; au-delà de trois noms, « plusieurs personnes » |
| Ce que font les présents | selon le tirage de V4-21 | leur geste, leur air, leur voix la première fois |
| Ce qu'ils disent | selon le tirage de V4-22 | la phrase du moteur, telle quelle |

**Les accords.** Le genre d'un nom est inconnu : aucune tournure ne l'accorde, et aucune ne met « de », « à », « le » ou « la » devant lui, ce qui réglerait mal une élision (« d'Anna ») ou une contraction (« au Fanal »). Une personne qui agit puis parle ne se nomme qu'une fois : « Mabelle essuie une chope, puis refuse le rendez-vous. »

**La variété.** La graine est (partie, tour, sorte de phrase) : le même tour redit donne le même texte. Au moins trois tournures par sorte, six pour un geste ; celles du texte précédent ne reviennent pas tant qu'il en reste d'autres.

**La place.** Le texte se lit juste après la phrase de la personne qui joue, avant les faits, ou sous le jet quand il y en a un. Il est composé à tous les crans et gardé au journal avec les faits des présents ; le fil ne le montre que si aucun récit n'a raconté le tour, et un récit redemandé prend sa place. Il n'est jamais relu comme une donnée (ADR 0148, point 4). Au cran « reformulé » (V4-317), il est donné à un modèle, encadré comme une donnée, qui le récrit ; un garde vérifie le résultat (`specs/plume-du-moteur.md` §11). Le combat garde ses phrases.

**Le code.** `src/core/rules/texteDeScene.ts` (pur), sur la grammaire de `src/core/plume/` depuis V4-304, les tournures dans `src/i18n/plume/sceneFr.ts`, les lectures dans `src/server/services/sceneDite.ts`.

---

## 8. Découpage

| Ticket | Contenu | Taille |
|---|---|---|
| **V3-A1** | Schéma des déclencheurs, évaluateur, bornes — `src/core/rules/triggers.ts`, **tests d'abord** | `L` |
| **V3-A2** | Vocabulaire d'événements branché sur `resolveAction` et le combat | `M` |
| **V3-A3** | Économie d'action | `M` |
| **V3-A4** | État de scène et zones abstraites | `M` |
| **V3-A5** | Éditeur de déclencheurs au formulaire, avec bac à sable | `L` |
| **V3-A6** | Conversion des règles SRD 2024 qui ont des déclencheurs | `L` |

**A1 est le cœur.** Fonction pure, sans base ni réseau, testable exhaustivement. Tests avant le code : les cas dorés sont les règles réelles des parties jouées.

---

## 9. Critères d'acceptation

- [ ] Les déclencheurs sont des données validées par Zod, jamais du code exécuté.
- [ ] Deux déclencheurs qui se répondent s'arrêtent à la profondeur 4, avec une erreur explicite.
- [ ] Un déclencheur ne peut pas apparaître deux fois dans une même chaîne.
- [ ] La concentration rompue par les dégâts est exprimée **entièrement en données**, sans code spécifique.
- [ ] Une règle maison créée au formulaire se déclenche en jeu sans redémarrage.
- [ ] L'état de scène est tenu par le moteur ; aucun champ n'est écrit depuis une sortie de modèle sans validation.
- [ ] Un tour complet envoie moins de 600 tokens au modèle.
- [ ] `src/core/rules/triggers.ts` n'importe rien de `next`, `react` ni `@supabase`.

---

## 10. Ce qui reste ouvert

| Question | Recommandation |
|---|---|
| Faut-il une grille tactique ? | non — mais des distances réelles en mètres entre créatures (ADR 0059) ; les trois zones en sont une lecture |
| Les déclencheurs peuvent-ils appeler l'IA ? | non. `narrate_hint` lui passe l'information, le déclencheur ne l'attend pas |
| Que faire d'une règle inexprimable ? | tranché par l'ADR 0059 : toute règle est jouable à 100 % ; une mécanique nouvelle devient une brique de données, jamais une lecture par le modèle |
| Concurrence de deux déclencheurs sur le même événement | ordre déclaré par priorité, comme les couches de modificateurs |
