# ☐ V5-72 — La table en ligne, le solo sur la machine : deux bases dans une app · `L` · sans modèle IA · Modèle conseillé : Opus, lignes directrices : Fable

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'adresse de la base est aujourd'hui figée à la construction, une seule pour tout. Une fois le ticket fait, la même app lit la table en ligne et les parties solo de la machine, et la personne voit toujours de quel côté elle est.

**À faire.**
- Fable d'abord : où se décide la base d'une requête, ce que deviennent la session, les pages qui mêlent les deux, et ce que voit la personne. Un ADR.
- Aucune donnée d'une base n'entre dans l'autre par accident.
- Sans Internet, l'app s'ouvre sur les parties de la machine au lieu de s'arrêter.
- L'interrupteur de V5-67 s'allume ici.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une partie solo entière se joue câble débranché.
- [ ] La table en ligne marche comme avant.
- [ ] Un test échoue si une requête part vers la mauvaise base.

**Dépend de.** V5-69 à V5-71, V5-76.

**Ce qui a été fait** (à remplir à la clôture).
