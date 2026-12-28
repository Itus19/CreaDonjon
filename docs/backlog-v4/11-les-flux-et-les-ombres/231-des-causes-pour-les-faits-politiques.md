# ☑ V4-231 — Une cause pour chaque fait politique : naissances et chutes d'États, soulèvements, capitales, religions · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le banc de cohérence (V4-223) trouve, sur Anteau et sur le monde d'essai, environ 1 % des événements sans cause hors des racines admises : `state_birth`, `state_fall`, `uprising`, `capital_moved`, `state_religion` et `schism`. La chaîne des causes s'y arrête, et la page MJ d'un événement ne pourra pas dire pourquoi un royaume est tombé. Une fois le ticket fait, chacun de ces genres porte sa cause structurée (`specs/histoire-du-monde.md` §12.5, §12.6).

**À faire.**
- À l'écriture, dans `guerres.ts`, `revoltes.ts`, `politique.ts` et `religions.ts` : le facteur qui a pesé le plus (une stabilité basse et depuis quand, la guerre perdue, la capitale prise, la sécession, l'annexion) et `because` (la paix, la prise de ville ou l'effondrement d'où il découle). Les genres de cause nouveaux s'ajoutent à `Cause` dans `sim/journal.ts`.
- `town_taken` porte déjà `guerre`, mais sans identifiant : lui donner celui de sa guerre (attention, la liste des camps peut changer avant la paix ; garder l'identifiant fixé à l'ouverture).
- Aucun tirage nouveau, aucune constante changée : seul le journal gagne ses causes.

**Critères d'acceptation**
- [x] `npm run apercu:coherence` : `evenements_sans_cause` à 0 sur Anteau et sur les vingt graines.
- [x] La chaîne des causes d'une chute d'État remonte au moins à sa cause et à la cause de sa cause (test).

**Dépend de.** V4-223.

**Ce qui a été fait** (27 décembre).
- Causes nouvelles dans `sim/journal.ts` : `instabilite` (le facteur le plus lourd de la stabilité, et depuis quelle année l'État est au plus bas), `annexion` (le suzerain, l'année de la vassalité), `conquete`, `capitale_perdue`, `chute`, `cour_deplacee`, `conversion`. Un fait que la carte impose dans la fenêtre de convergence porte `limite` (le plan) ou `reglement`, comme les fondations et les ruines.
- `town_taken` nomme sa guerre. La guerre s'écrit à la paix, avec les camps de ce jour-là : son identifiant se fixe donc une seule fois, en tête de `faireLaPaix`, et sert à la prise de ville, à la guerre et à la paix. Le fixer à l'ouverture aurait nommé un événement absent du journal quand un allié disparaît en route.
- Une famine ou une guerre s'écrit à sa fin, souvent après la chute qu'elle explique : `relierLesCauses` relie donc après la simulation la défaite, la famine, l'épidémie, la crise ou la conquête derrière une instabilité, la paix derrière une annexion, la guerre derrière un schisme. Une chute ne s'explique jamais par la paix qu'elle entraîne la même année.
- La frise dit la cause écartée avec les bons mots : « après la guerre perdue de… », « après la chute d'un royaume en… », « depuis le schisme de… ».
- Contrôle : sur Anteau, vingt graines du monde d'essai et `grandMonde()`, le journal sans ses causes et l'état final sont identiques, à l'octet près, à ceux d'avant. `evenements_sans_cause` : 0 % (avant : 0,98 % et 1,1 %) ; `causes_introuvables` : 0.
- Ce qui reste une racine, et c'est voulu : un facteur sans événement derrière lui (un État né lointain ou mêlé), et le plan du présent.
