# ☐ V4-362 — Les sièges, leurs titulaires et le mobile après coup (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Premier temps de la conception [V4-267](267-concevoir-les-personnes-qui-pesent.md) : donner un nom, un caractère et un mobile aux faits de l'histoire, **sans changer aucune histoire** (`specs/histoire-du-monde.md` §33.3, §33.4, §33.7, ADR 0212).

**Lignes directrices** (Fable, 30 décembre). Noyau pur, tests d'abord :
1. **Compter d'abord** les sièges d'Anteau, par genre, et l'écrire ici ; régler l'ordre de priorité si le budget de trois cents est dépassé.
2. `SIEGES` (huit) ; `titulaireDe(siège, année)` sur le modèle de `sim/chefs.ts` : graine du siège, rang, rien de gardé.
3. Ce que porte une personne : nom, genre, espèce, âge, maison, quatre pôles tirés autour des mœurs de sa ville (± 0,3), une ambition parmi cinq.
4. `mobileDe(fait, personne)` et ses quatre versions (la vraie, celle du pouvoir, celle de l'adversaire, celle des conteurs), calculées à la lecture.
4 bis. `vieDe(siège, rang)` : la vie **remontée à rebours** depuis les faits du journal (§33.2 bis) : naissance, parents, jeunesse marquée par les faits de sa ville, union, prise du siège, fin. Contrainte par le journal, recalculée, jamais gardée. Test : aucune étape ne contredit un fait du journal, sur toutes les figures d'Anteau.
5. `figuresOf` rend ces personnes pour les faits qui ont un siège ; il garde son tirage pour les autres.
6. Le réglage de monde `personnes`, crans `effacees` (défaut) et `mobiles`.

À ne pas faire : toucher à un taux ou à un tirage de la simulation ; une entrée dans `COUCHES` ; écrire quoi que ce soit dans l'instantané.

**Critères d'acceptation**
- [ ] L'instantané et le journal d'Anteau sont identiques avant et après, à l'octet près.
- [ ] Le nombre de sièges d'Anteau est compté et écrit.
- [ ] La page d'une figure raconte une vie entière, et la même à chaque ouverture.
- [ ] Un même fait rend quatre versions, et la vraie n'est jamais envoyée à qui joue.

**Dépend de.** V4-267. N'attend pas le banc.

**Ce qui a été fait** (à remplir à la clôture).
