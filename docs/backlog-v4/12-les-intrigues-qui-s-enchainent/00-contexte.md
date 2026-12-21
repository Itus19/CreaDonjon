# Backlog V4 — 12. Les intrigues qui s'enchaînent

Demande de l'auteur (21 décembre 2026, fil « Évaluer le moteur d'intrigues émergentes ») : des histoires qui naissent par émergence (meurtres, histoires de famille « à la Trône de Fer », morts qui se relèvent), des intrigues qui en enchaînent d'autres, et un personnage qui « fait partie de l'univers et peut produire lui-même des intrigues malgré lui » : il tue quelqu'un dans la rue, l'enfant de la victime cherche le meurtrier et devient protagoniste.

## Ce qui existe

- **L'histoire du monde**, année par année (`src/core/worldgen/history/sim/`) : guerres, famines, épidémies, maisons régnantes, usurpations, exils.
- **Le tamis de l'histoire** (`src/core/intrigues/sifting.ts`) : quatre sortes de rancunes tirées du passé.
- **Vingt gabarits d'intrigue** (`gabarits.ts`), distribués à des PNJ réels d'après leur motif, leurs relations et leur ville (`casting.ts`), qui avancent d'une étape par semaine et donnent des quêtes (`specs/intrigues.md`, ADR 0127).
- **Les hauts faits et la réputation** du personnage (`src/core/reputation/`, ADR 0136).

## Ce qui manque, et que ce thème ajoute

1. **Rien ne relie une intrigue à la suivante** : une issue laisse une haine ou un mort, qu'un tirage suivant peut employer par hasard (V4-235, V4-236).
2. **Le personnage ne déclenche rien** : un meurtre gratuit change sa réputation, pas l'histoire de la ville (V4-237).
3. **Pas de famille au présent** : ni héritier, ni fratrie, ni enfant pour pleurer un passant (V4-238, V4-239).
4. **Aucune menace non humaine** au présent (V4-240).
5. **Un catalogue court**, sans meurtre franc (V4-241).

## Les règles qui tiennent

- **Le moteur seul écrit un tort**, d'après ses propres faits ; le récit n'en crée jamais (règle 9, ADR 0148).
- **Une cause pour chaque histoire** : une intrigue de suite garde le tort dont elle naît, et la chaîne se remonte.
- **Émergent, pas scénarisé**, et **amorti** : une chaîne peut s'éteindre, et aucune n'embrase toute une ville.
- **Tout est à graine fixe**, dans `src/core`, tests d'abord.
- **Les secrets restent au serveur** (règles 5 et 11) : un tort, une famille cachée, une menace qui couve sont des secrets de MJ jusqu'à leur découverte.
- **Annuler un tour défait ce qu'il a fait naître.**
- **Jouable sans IA** : chaque étape est un fait du moteur, lisible tel quel (V4-225).

## Ordre

```
V4-234 (conception) ─▶ V4-235 (torts) ─▶ V4-236 (enchaînement) ─▶ V4-237 (le personnage à l'origine)
                  └─▶ V4-238 (familles) ─▶ V4-239 (querelles de maisons)       ▲ (a besoin de V4-238)
                  └─▶ V4-240 (menaces, après V4-235) · V4-241 (gabarits, à tout moment)
```

Liens avec les autres thèmes : V4-220 (ce qui se passe en jeu revient dans la simulation), V4-222 (le tamis du présent choisit ce qui vient au-devant du personnage), V4-42 à V4-44, V4-47 et V4-49 (monstres dans l'histoire, lieux d'aventure, succession, loi, mariage).

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-234](234-concevoir-les-intrigues-qui-s-enchainent.md) | ☐ | Fable | sans | Concevoir les intrigues qui s'enchaînent : ADR et spécification |
| [V4-235](235-la-memoire-des-torts.md) | ☐ | Opus | sans | La mémoire des torts : chaque fait grave laisse une trace datée (lignes directrices : Fable) |
| [V4-236](236-une-intrigue-nait-d-un-tort.md) | ☐ | Opus | sans | Une intrigue naît d'un tort : les histoires s'enchaînent (lignes directrices : Fable) |
| [V4-237](237-le-personnage-a-l-origine-d-une-intrigue.md) | ☐ | Opus | sans | Le personnage à l'origine d'une intrigue, malgré lui (lignes directrices : Fable) |
| [V4-238](238-les-familles-au-present.md) | ☐ | Opus | sans | Les familles au présent : parents, enfants, héritiers, alliances (lignes directrices : Fable) |
| [V4-239](239-les-querelles-de-maisons.md) | ☐ | Opus | sans | Les querelles de maisons : successions, mariages et enfants cachés (lignes directrices : Fable) |
| [V4-240](240-les-menaces-nees-de-l-histoire.md) | ☐ | Opus | sans | Les menaces nées de l'histoire : morts qui se relèvent, repaires, fléaux (lignes directrices : Fable) |
| [V4-241](241-de-nouveaux-gabarits-d-intrigue.md) | ☐ | Opus | sans | De nouveaux gabarits d'intrigue : le meurtre, l'adultère, la dette de sang (lignes directrices : Fable) |
