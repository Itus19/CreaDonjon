# ☑ V4-364 — Le présent décidé : près du personnage, les personnes qui pèsent choisissent pour de bon (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Proposition de l'auteur (30 décembre) : une fois en jeu, les personnes et les familles importantes ne penchent plus un tirage, elles décident, et leur vie avance (`specs/histoire-du-monde.md` §33.2 bis, ADR 0212).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. Le cercle : les titulaires de siège de l'État du personnage et de ses voisins, leurs héritiers, les chefs de leurs grandes maisons ; soixante au plus, en constante nommée. Entrer et sortir du cercle.
2. Pour eux, le tirage penché (V4-268) est remplacé par le choix calculé de V4-301, à la saison, sur les leviers de leur fonction (V4-293, V4-298).
3. Leur fil de vie (V4-274) part de leur vie remontée (V4-362) : aucune couture au premier jour.
4. Leurs décisions s'écrivent comme des faits qui pèsent, lus par le pas annuel. **Aucune entrée dans `COUCHES`.**
5. Le banc court : dix années jouées sans personnage, sur dix graines, avec ses fourchettes ; l'écrire dans le banc V4-262.
5 bis. Les trois garde-fous de §33.2 bis : la raison exigée (un fait du journal fonde toute grande décision), le budget d'un grand fait par État et par année, le frein de retour. Un test par garde-fou.
6. Le réglage `personnes` au cran `vivent`. Aux autres crans, rien ne change (test).

À ne pas faire : un appel de modèle ; suivre des personnes hors du cercle ; allumer le cran sans banc court au vert.

**Critères d'acceptation**
- [x] Deux titulaires aux caractères opposés, même situation : des décisions différentes, chacune avec sa raison au journal.
- [x] Une succession ouverte en jeu vient d'une mort du fil de vie, pas d'un tirage.
- [x] Le banc court tient ses fourchettes sur dix graines, ou l'écart est expliqué.
- [x] Le temps par saison est mesuré et écrit.

**Dépend de.** V4-362, V4-268, V4-274, V4-301, V4-262.

**Ce qui a été fait** (31 décembre). Tout vit au cran « Elles vivent » du réglage « Les figures de l'histoire » (`personnes: vivent`). Pas de migration : le cercle se garde dans l'instantané de l'histoire. Aucune entrée dans `COUCHES`.
- **Le cercle** : `src/core/worldgen/history/sim/vivants.ts`. Les trônes du royaume où est le personnage et de ses voisins, qui commande leurs armées, qui héritera, puis leurs grandes maisons, de la plus grande ville à la plus petite ; soixante au plus (`CERCLE_MAX`). Hors de tout royaume, ceux des villes proches. Qui en sort revient au tirage penché, avec une fin de règne à la mesure de ce qui lui reste à vivre.
- **Décider.** Chaque personne porte des envies (la guerre contre tel voisin, manquer à sa parole, disputer le trône, un édit, une union). L'envie monte chaque année de ce que le taux de l'histoire valait pour elle, avec sa situation, son caractère et ses rancunes. Quand elle dépasse sa patience, la personne décide, à une saison donnée. Aucun dé : sur beaucoup de gens, la cadence reste celle de l'histoire.
- **Leur vie** part de la vie remontée (même graine, même âge, règne daté par la frise) et avance de quatre saisons par an par le fil de vie, sans la chaîne de la gêne. Noces, naissances et maladies d'un trône se lisent à la frise. Leur mort est un fait qui pèse, et c'est elle qui ouvre la succession ; un coup de force renverse toujours. L'enfant qui hérite garde son caractère et son âge ; « sans héritage » et « trop jeune » se lisent sur la famille, plus sur un tirage.
- **Les garde-fous**, un test chacun : une grande décision (guerre, trahison, trône disputé, persécution) demande un fait du journal ; une seule par royaume et par an ; un royaume en guerre, ruiné ou deux fois trop grand se retient, et le trop grand inquiète ses voisins.
- **La raison** est au journal avec la décision. Le MJ la lit dans la section « Histoire » de la page du royaume (« En été, la personne qui règne décide la guerre contre X, pour venger une défaite. Ce qui lui donne raison : … »). Elle ne va jamais à la frise.
- **Le personnage sur un trône** décide seul : personne n'y décide à sa place.

**Mesuré** (`npm run apercu:present`, une minute et demie : dix graines d'Anteau, trente cercles, dix années jouées, contre les mêmes années où les personnes penchent un tirage) :

| | décident | penchent | fourchette |
|---|---|---|---|
| guerres | 58 | 55 | au plus le double |
| fins de règne | 40 | 46 | de la moitié au double |
| trônes disputés | 20 | 21 | au plus le double |
| villes prises | 30 | 35 | au plus le double |
| plus forte croissance d'un royaume | ×1,21 | ×1,26 | au plus ×2 |
| grandes décisions sans raison, ou de trop | 0 | | 0 |

Temps : 0,6 ms de plus par saison jouée. Aux trois autres crans, l'histoire et la suite sont les mêmes à l'octet près (Anteau et le monde d'essai, réglages simples et vivants).

**Écart aux lignes directrices.** La décision se prend au pas de l'année, là où chaque couche regarde déjà si le fait est possible, et porte sa saison ; elle signe le fait au lieu de l'annoncer par un `decision_publique` séparé. Les conditions d'une guerre ne sont ainsi écrites qu'une fois. En jeu, comme toute l'histoire, elle s'apprend au changement d'année.

**Choix maison.** Tenir un trône ou une armée ajoute 1,3 % de risque de mourir par saison, réglé pour que les règnes durent comme dans l'histoire ; sans cela ils duraient deux fois trop.

**Trouvé en route et corrigé.** Le caractère d'une personne se gardait par siège : l'enfant monté sur le trône prenait celui d'une autre. Le test « dix fois un an valent dix ans » l'a montré.

**Limites.** Une fondation née de la richesse ou d'une coutume penche encore un tirage, comme les prêches (les fois ne sont pas du cercle). Aucune personne n'a encore joué ce cran.

**Ajouté ensuite** (31 décembre) : ce que V4-301 renvoyait ici.
- **Le fief convoité** (`src/core/intrigues/fiefs.ts`, au cran « Elles vivent ») : une personne noble de la ville, âpre ou avide, tient le fief du personnage pour le sien. C'est un tort, une seule fois par fief ; les réponses ordinaires (se plaindre, demander réparation, faire chanter, se venger) font le reste.
- **Les intendances** : la règle du personnage (`intendantDUnPnj`) gère le domaine de chaque personne noble de la ville. En temps de guerre, quand personne ne regarde les comptes, il peut manquer de l'argent : la victime le sait, personne ne sait qui l'a pris. En paix, rien ne manque.
- **Les bêtes au village** (là où les vies avancent) : dans une ville de moins de cinq mille personnes, qui vit de ses bras ou se repose et n'est pas dans le besoin élève quelques bêtes, par la même règle que le personnage. Une mauvaise saison, des petits vendus par besoin ou un troupeau perdu entrent dans sa vie et se racontent au retour ; tout perdre coûte un cran d'aisance.
Ces trois-là se montrent par ce qui existe déjà : les intrigues et les nouvelles des gens. L'abondance de bétail d'une ville ne lit pas encore ces troupeaux.
