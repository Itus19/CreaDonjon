# ☑ V4-346 — Les voix d'une ville, le régime de la parole et les versions d'un fait (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Coder le cœur de la conception [V4-287](287-concevoir-l-information-et-la-parole.md) : qui parle dans une ville, ce que le pouvoir fait de la parole, et quelle version d'un fait rend chaque voix (`specs/societes.md` §9.2 à §9.4, ADR 0207).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. `worldgen/voix.ts` : `VOIX` (sept), `voixDe(ville)` avec qui la tient, son public, sa langue.
2. `regimeDeLaParole(État)` : trois axes par tables ordonnées ; `sujetsInterdits(État)` parmi six.
3. Le délit `sedition`, **à la fin** de `DELITS`, avec sa peine dans `loiDeLaVille`.
4. `interetDuFait(événement, ville)` : une table par genre d'événement.
5. `BIAIS` (cinq) et `versionPar(fait, ville, voix)` : compose `versionDeLaNouvelle` (inchangée) et le biais ; une tournure par biais dans `src/i18n/`.
6. **Le test de la règle** : deux voix, deux phrases, le même événement au journal avant et après, rien d'écrit.
7. Le réglage de monde `parole` (`simple` par défaut).

À ne pas faire : garder une version ; donner à la censure ou à la propagande un effet sur la stabilité ; toucher `versionDeLaNouvelle`.

**Critères d'acceptation**
- [x] Le test de la règle passe.
- [x] En réglage `simple`, les nouvelles sont celles d'aujourd'hui.
- [x] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-277, V4-343 (qui lit). Attend le banc V4-262.

**Ce qui a été fait.** Noyau pur `worldgen/voix.ts`, tests d'abord (`voix.test.ts`) :
- `VOIX` (sept) et `voixDe(ville)` : chaque voix présente, qui la tient (`TENEURS`), son public et sa langue (le crieur, celle du pouvoir ; le prêche, celle de la foi ; le marché, celle du peuple d'ici ; les colporteurs, la langue de commerce). Le théâtre demande 3 000 âmes ou une fête.
- `regimeDeLaParole(État)` : `censorship`, `proclamation`, `watch`, chacun par la première ligne vraie de sa table. L'emprise se lit sur les crans d'`empriseDe` ; une légitimité est « basse » sous −20 (choix maison) ; une charte ramène la censure d'un cran. `sujetsInterdits` : rien sans censure, les six sous permis, sinon ce qui blesse la source de légitimité (la tradition, la succession ; une personne, elle-même et sa succession ; la foi, la foi ; la force, la défaite ; le peuple, la famine ; la loi, rien), plus le proscrit là où la trace `persecution` est posée.
- `interetDuFait(événement, regard)` : une ligne par genre (prise, traité, soulèvement, indépendance, chute, famine, épidémie, mort ou rappel d'un souverain, succession, schisme, religion d'État, révolte de l'impôt, mutinerie, banqueroute, monnaie rognée, rafle), sans tirage.
- `BIAIS` (cinq), `biaisDeLaVoix` (la table du §9.4) et `versionPar(fait, ici, voix, contexte)` : `versionDeLaNouvelle`, inchangée, composée avec le biais ; les lettres n'ont pas la déformation de la distance. La phrase : `src/i18n/voixFr.ts` (`phraseParLaVoix`, une tournure par biais, qui dit la nouvelle ; `null` pour une voix muette).
- Le délit `sedition`, à la fin de `DELITS` : toléré (donc absent de la page) sauf là où le pouvoir tait ; une amende sous des sujets interdits, la geôle sous permis, d'un cran plus lourd sous un tribunal de la foi ou un pouvoir sans partage (choix maison).
- Le réglage de monde `parole` (`simple` par défaut, ligne de l'écran des réglages). La page le sait par un drapeau `speech` du résumé, posé au seul réglage vivant ; rien n'entre dans l'instantané. Le dépôt lit aussi le réglage `finances`, qu'il oubliait.
- Le test de la règle : le crieur d'une capitale vaincue et les colporteurs d'une ville neutre rendent deux phrases différentes du même fait, le journal reste le même octet pour octet, rien n'est écrit.

Ce qui reste aux tickets suivants, comme prévu : la voix par laquelle une nouvelle est sue, le double délai du sujet tu, la langue comme barrière et le risque de dire (V4-347) ; les gestes sur la parole (V4-348).
