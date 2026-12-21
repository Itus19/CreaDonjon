# ☐ V4-235 — La mémoire des torts : chaque fait grave laisse une trace datée · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une intrigue qui aboutit tue, ruine, emprisonne ou humilie quelqu'un, puis le monde l'oublie. Une fois le ticket fait, chaque fait grave écrit un **tort** : qui l'a subi, qui l'a commis, qui le sait, quand, et de quoi il découle. C'est la matière dont naissent les histoires suivantes.

**À faire.**
- Dans `src/core/intrigues`, tests d'abord, module pur : la nature d'un tort (liste fermée : mort, ruine, vol, humiliation, trahison, abandon, emprisonnement, blessure, déshonneur…), sa gravité, sa victime, son auteur, la liste de qui le sait, sa date, et le fait dont il découle (la chaîne des causes se suit d'un tort à l'autre).
- **Ce qui écrit un tort**, toujours le moteur (règle 9) : le dénouement d'une intrigue (`progress.ts`), un événement de la ville (`events.ts`, `cityWeeks.ts`), un combat, les faits de l'histoire que le tamis lit déjà (`sifting.ts` : ses rancunes deviennent des torts anciens).
- **Qui le porte** : la victime si elle vit, et ses proches d'après les relations et la famille (V4-238), chacun avec un poids tiré de sa psyché et de son lien.
- **L'usure** : un tort s'atténue avec les années, s'éteint par une réparation ou par la mort de son auteur, et se transmet affaibli à la génération suivante.
- Le stockage suit l'ADR de V4-234. Un besoin de schéma non prévu s'arrête et demande.
- Un tort est un secret de MJ tant que le personnage ne l'a pas appris (règle 5).
- Annuler un tour défait les torts que ce tour a écrits (relevés du journal, comme V3.2-145).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une intrigue qui aboutit par une mort écrit un tort porté par les proches de la victime (test).
- [ ] Un tort dont personne n'a vu l'auteur a un auteur inconnu de tous (test).
- [ ] La chaîne des causes remonte d'un tort au fait qui l'a causé (test).
- [ ] Un tort s'use, et une réparation l'éteint (tests).
- [ ] Le même monde et la même graine donnent les mêmes torts (test).

**Dépend de.** V4-234.

**Ce qui a été fait** (à remplir à la clôture).
