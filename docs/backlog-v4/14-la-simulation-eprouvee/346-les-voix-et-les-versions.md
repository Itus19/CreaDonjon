# ☐ V4-346 — Les voix d'une ville, le régime de la parole et les versions d'un fait (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Le test de la règle passe.
- [ ] En réglage `simple`, les nouvelles sont celles d'aujourd'hui.
- [ ] Rien n'est ajouté à l'instantané.

**Dépend de.** V4-277, V4-343 (qui lit). Attend le banc V4-262.

**Ce qui a été fait** (à remplir à la clôture).
