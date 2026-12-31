# ☐ V4-381 — Naissance et mort des langues : langues filles, parlers de port, langues mortes (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Des langues inventées par l'histoire : aujourd'hui la liste est celle des peuples de la carte, et la parenté celle que la carte donne (`specs/societes.md` §1.10 bis).

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. Noyau pur, tests d'abord, dans la couche de V4-380.
2. *Langue fille* : des villes dont la première langue n'a plus de chemin de route ouvert vers son foyer depuis trois siècles parlent une langue nouvelle (`from`). Sons : `langueFille` de `langue.ts`. Nom : tiré dans ses propres sons.
3. *Parler de port* : une ville de marché où deux langues tiennent chacune plus d'un tiers depuis deux siècles ; la langue née a deux mères (`from`, `mix`), qui la comprennent à demi. Une petite fonction mêle les deux jeux de sons.
4. *Mort* : plus aucune ville ne la parle. Elle reste dans la liste avec son année ; les livres des ruines des villes qui la parlaient à leur chute sont dans cette langue (`livresAnciens.ts`) ; une foi née dans cette langue garde son rite.
5. Une langue de règles liée à une espèce s'attache à la langue **racine** du peuple le plus ancien de l'espèce, vivante ou morte (`scholarly`).
6. Journal : `language_born` et `language_died`, avec leur cause.
7. Bornes : deux fois le nombre de peuples, soixante-quatre langues, deux naissances par siècle.
8. `Parler` gagne `mix` et `dead`, optionnels ; `comprend` lit les deux mères.

À ne pas faire : créer un peuple (un peuple reste une origine) ; changer un nom de ville ou de personne ; tirer une naissance au dé sans condition lue sur le monde.

**Critères d'acceptation**
- [ ] Aux crans `simple` et `rules`, l'histoire est identique à l'octet près.
- [ ] Sur dix graines, mille ans : entre la moitié et le double de langues vivantes par rapport aux peuples ; au moins une langue née et une langue morte sur l'ensemble des dix.
- [ ] Un livre d'une ruine est dans une langue morte dans une histoire au moins, et un scribe ne le traduit que là où quelqu'un la lit.
- [ ] Coût écrit dans le ticket, sous les cibles de V4-380.

**Choix maison validés le 31 décembre** : trois siècles, deux siècles, le tiers, les bornes.

**Dépend de.** V4-380.
