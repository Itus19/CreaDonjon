# ☐ V5-15 — La météo se déplace, et la saison ferme des passages · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Chaque ville a son ciel tiré à part : un orage ne passe pas d'une ville à sa voisine, le vent n'a pas de direction (`docs/audit/2026-12-30-generation-de-carte.md` §4.4). Une fois le ticket fait, les fronts glissent sur la carte dans le sens du vent, et l'hiver ferme les cols.

**À faire.**
- Tests d'abord. Les fronts se tirent par région du monde et avancent dans le sens du vent dominant (V5-9) ; chaque lieu lit le front qui passe au-dessus de lui, corrigé par son altitude et son versant. `weatherAt` garde sa forme.
- Le vent a une direction, donnée au récit et à la mer (durée d'une traversée).
- Le voyage lit la saison et le relief : col fermé par la neige, gué fermé par la crue, fleuve gelé qu'on traverse à pied. Ce sont des lectures, pas une couche annuelle.
- Le ciel d'une partie en cours changerait : garder l'ancien tirage pour les parties commencées avant, par une version dans les réglages de la partie.

**Critères d'acceptation**
- [ ] Deux villes à moins de 30 km ont presque toujours le même front le même jour, décalé de quelques heures.
- [ ] Le versant sous le vent d'une chaîne est plus sec que l'autre sur une année.
- [ ] Une partie commencée avant garde son ciel.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-9.

**Ce qui a été fait** (à remplir à la clôture).
