# ☑ V4-39 — La société : classes, institutions et savoirs · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La simulation connaît des villes, des États et des peuples, pas ce qui structure une société de l'intérieur. Une fois le ticket fait, une ville a des classes, des institutions et des savoirs qui naissent, pèsent et disparaissent, et que l'on rencontre en jouant.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` qui fixe le modèle, au plus simple.
- **Les classes** : quelques parts par ville (ceux qui possèdent, ceux qui travaillent, ceux qui prient, ceux qui portent les armes, ceux qu'on tient à l'écart), qui bougent avec la richesse, les guerres et les crises, et dont les tensions nourrissent les révoltes.
- **Les institutions** : guildes, ordres, écoles, conseils, nés des réponses aux crises (V4-36) ou de la richesse ; elles ont un poids, des intérêts, et peuvent s'opposer au pouvoir.
- **Les savoirs** : ce que V4-36 fait acquérir, tenu ici comme un état de la ville ou de l'État, qui se transmet et se perd.
- **De près** : le métier, le rang et l'appartenance d'une personne se tirent dans cette structure ; les institutions d'une ville ont une page au wiki quand le personnage les découvre, et servent aux intrigues (`specs/intrigues.md`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une ville riche et commerçante n'a pas les mêmes classes qu'une ville de garnison (test).
- [x] Une institution née d'une crise existe encore, ou a disparu pour une cause lisible, des siècles plus tard (test sur la graine).
- [x] En partie, une personne rencontrée a un rang et une appartenance cohérents avec sa ville.

**Dépend de.** V4-35, V4-36.

**Ce qui a été fait** (28 décembre 2026). Sans migration. Les décisions sont dans `specs/histoire-du-monde.md` §27.
- Une couche de plus dans l'histoire, `societe` : cinq classes recalculées, dix institutions qui naissent d'une crise ou d'un terreau, pèsent et finissent pour une cause écrite au journal et dans la frise.
- Les classes tendent les révoltes ; les institutions touchent la richesse, le crédit, les révoltes et l'usure des savoirs.
- En jeu : classe et appartenance de chaque personne, secret réservé au MJ, page de l'institution quand on découvre un de ses membres, lignes « Classes » et « Institutions » du bloc Ville, condition d'intrigue `institution` et gabarit « La mainmise ».

**Ce qui attend un autre ticket.** Les écoles et ordres de mages se brancheront sur la magie de V4-42 (`cibleDeMagie`, `sim/puissances.ts`) une fois les deux branches réunies. Une institution qui meurt pendant la partie attend le retour du jeu dans la simulation (V4-220) : sa page reste.
