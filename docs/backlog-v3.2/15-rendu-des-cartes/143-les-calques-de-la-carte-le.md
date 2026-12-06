# ☑ V3.2-143 — Les calques de la carte : le groupe, le brouillard de guerre, la météo, le jour et la nuit · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [15-rendu-des-cartes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le groupe à sa position ; le brouillard de guerre adouci (inconnu noir, déjà vu voilé, en vue net) ; les nuages et la pluie ou la neige de la météo du moment (ADR 0116) ; la nuit, les villes éclairées.
- Tout se calcule dans le navigateur à partir de ce que V3.2-142 a envoyé : aucune requête de plus.

**Critères d'acceptation**
- [x] Ce qui est sous le brouillard reste illisible : rien de l'inconnu n'est envoyé (V3.2-142), il reste noir, et son bord s'estompe.
- [x] Changer l'heure ou la météo ne relance aucune requête : les calques viennent de la scène déjà chargée avec la page (`lib/carte/calques.ts`), un changement ne fait que redessiner.

*Fait (6 décembre)* : le groupe se pose sur la ville dont la page est le lieu de la scène, sinon sur celle qui porte le nom du lieu englobant (une auberge dans sa ville). En vue : 70 km autour du groupe ; la météo porte à 250 km, sur le pays connu seulement. Nuit de 21 h à 5 h, une heure et demie de crépuscule de chaque côté.

**Dépend de.** V3.2-142.
