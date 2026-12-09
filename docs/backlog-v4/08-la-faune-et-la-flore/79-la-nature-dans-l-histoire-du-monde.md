# ☐ V4-79 — La nature dans l'histoire du monde : gibier, prédateurs, hivers des loups · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire du monde a un climat, des récoltes et des famines, mais la nature sauvage n'y joue aucun rôle. Une fois le ticket fait, une couche « nature » fait monter et descendre le gibier et les prédateurs de chaque pays au fil des siècles, pour des causes lisibles, et la partie commence avec des contrées qui en portent la trace.

**À faire.**
- **Fable d'abord** : la section de `specs/histoire-du-monde.md` (réglages, événements, causes), dans les règles communes du §12.
- Une couche annuelle dans `src/core/worldgen/history/sim/`, deux indices par ville (gibier, prédateurs), qui **réagit** aux autres couches (§12.6, pas de dé nu) : année froide ou sèche, famine (on chasse plus), guerre et épidémie (les campagnes se vident, le gibier revient), population.
- Des événements avec leur cause : gibier décimé, hiver des loups aux portes d'un village, forêt mise en défens par un État (une des réponses de V4-36 ; le braconnage rejoint V4-47).
- Au présent, les indices deviennent la pression de départ des contrées (V4-75) ; le rattrapage à l'arrivée dans une ville (V3.2-201) les met à jour.
- Le milieu qui s'abîme (forêt reculée, terre épuisée) reste à V4-40 : ne pas le refaire ici.
- Mesurer le temps avant et après (§12.9).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une famine est suivie d'une baisse du gibier dans le journal de la même ville (test).
- [ ] Un hiver des loups a toujours une cause écrite : gibier bas et prédateurs hauts (test).
- [ ] Sur Anteau à 2 000 ans, le temps ajouté tient dans le budget du §12.9, chiffres notés.
- [ ] Le présent de la carte est toujours tenu (test de convergence existant).

**Dépend de.** V4-75. V4-36 pour la mise en défens.

**Ce qui a été fait** (à remplir à la clôture).
