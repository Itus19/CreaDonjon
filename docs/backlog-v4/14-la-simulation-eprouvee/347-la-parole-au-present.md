# ☑ V4-347 — La parole au présent : ce qui arrive au personnage, par quelle voix, et ce qu'il risque à dire (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Brancher les voix sur le jeu : chaque nouvelle arrive par une voix, dans une langue, avec son biais ; un sujet interdit arrive plus tard ; dire a un risque (`specs/societes.md` §9.4 à §9.6).

**Lignes directrices** (Fable, 30 décembre).
1. Les nouvelles sues gagnent la voix par laquelle elles sont sues (champ optionnel). **S'arrêter et demander** si cela exige un changement de schéma.
2. Un sujet interdit ne passe ni par le crieur ni par les lettres, et met le double du délai.
3. Sous `watch`, la voix `market` rend la version officielle à qui n'a pas la confiance (V4-339) ; la version vraie est du niveau du MJ tant qu'elle n'a pas été dite (règles 5 et 11).
4. La barrière de la langue, en réglage `langues` « par peuple ».
5. La rumeur sur le personnage selon que le pouvoir le sert ou le craint.
6. `risqueDeDire(ville, sujet, voix)` ; l'écran prévient quand le personnage sait le sujet interdit.
7. Les groupes usent des voix : le placard au deuxième degré de la contestation, le prêche d'une foi lésée, la fête d'un pouvoir.

L'écran est délégué à Sonnet après esquisses.

**Critères d'acceptation**
- [x] La défaite du §9.8 se joue : deux villes, deux versions, et la troisième à qui a la confiance.
- [x] Aucune version cachée n'est envoyée au client avant d'avoir été dite.

**Dépend de.** V4-346 ; V4-339, V4-46.

**Ce qui a été fait** (31 décembre, sans migration). Vérifié par des tests, pas encore dans une vraie partie. Tout attend le réglage `parole` vivant ; en « simple », rien ne change.
- **Par quelle voix** (`worldgen/paroleEnVille.ts`) : chaque rumeur de la semaine et du présent de l'histoire prend une voix de la ville, à graine fixe, avec son biais. Un sujet tu ne passe que par le marché et les colporteurs, au double du délai. Une correction n'arrive pas là où tout est officiel.
- **Une ville qui change de maître** devient une nouvelle du présent (`rules/voixDuLieu.ts`), lue au résumé de l'histoire : « un repli en bon ordre » chez qui l'a perdue, la chute de la ville ailleurs.
- **La version vraie** attend dans la scène, au serveur. On la dit dans une conversation, au sujet « Les nouvelles », comme une confidence : à qui a la confiance de la personne. Le personnage peut alors la porter ailleurs, et il sait que c'est puni.
- **Dire a un risque** (`risqueDeDire`) : annoncer ce que le pouvoir tait, en nommant la ville, peut valoir une dénonciation et une affaire de sédition. Qui lui fait confiance ne le dénonce pas.
- **L'écran** (`ATaireIci.tsx`) : une ligne au-dessus de la barre de saisie, dans la forme de la ligne de voyage (donc sans esquisse, ADR 0179), dès que le personnage connaît cette loi. S'il l'ignore, rien ne le lui signale.
- **Sa renommée** : recherché dans cet État, son nom circule deux fois moins vite et tout bas, et un placard donne son signalement ; s'il l'a servi, le crieur l'annonce, deux fois plus vite et grossi.
- **Les groupes** : un placard dès la supplique, le prêche d'une foi lésée, la fête que paie un pouvoir au récit officiel.

*Choix maison* (Gab peut les ajuster) : une chance sur deux d'être dénoncé sous des délateurs si personne n'est de confiance, à coup sûr sous des lettres ouvertes ; un placard par saison et par cause ; une émeute, un complot ou un impôt refusé touchent au sujet « qui gouverne ».

*Reste* : la barrière de la langue. Le réglage `langues` n'existe pas encore (§1.10) et aucun ticket ne le portait : c'est V4-375. L'erreur du pouvoir sur sa propre légitimité (§9.5) est du ressort de l'histoire simulée, pas de ce ticket.
