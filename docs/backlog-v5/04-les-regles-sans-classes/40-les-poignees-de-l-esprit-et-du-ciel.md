# ☑ V5-40 — Briques nouvelles : lire les pensées, effacer un souvenir, voir à travers, commander au ciel · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les poignées magiques qui manquent sur des systèmes déjà simulés (§7.6). Une fois le ticket fait, quatre familles de sorts deviennent composables.

**À faire.**
- Voir à travers : Révéler (C16) lit ce que la cible porte et ses passages dissimulés.
- Lire les pensées : révéler un secret ou l'attitude réelle d'un PNJ, contre sa Volonté. Effacer un souvenir : retirer un fait de ce qu'un PNJ sait du personnage.
- La météo : appeler ou chasser la pluie, le brouillard, la foudre, sur le lieu et pour une durée. Une brique par commit, chacune au catalogue (`docs/briques-de-regles.md`).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Voir à travers une cape révèle l'objet dissimulé dessous, sans jet de fouille (test).
- [x] Un souvenir effacé ne revient pas au rattrapage du monde (test).

**Dépend de.** V5-31.

**Ce qui a été fait**
- **Voir à travers** : `reveal` lit `concealed`. Tout ce que la cible porte de dissimulé, objets et signes, se découvre sans sauvegarde ni jet, et s'inscrit dans ce que le personnage sait d'elle.
- **Lire les pensées** : `reveal` lit `mind`, contre la Volonté. Le moteur dit ce que la cible pense du personnage et une chose qu'elle garde pour elle, son aspiration la plus forte d'abord (`src/core/psyche/pensees.ts`).
- **Effacer un souvenir** : effet `forget`, contre la Volonté. Le souvenir est celui que la phrase nomme, sinon le dernier appris. Rien n'est effacé en base : la scène garde l'oubli (`oublis`), et ce que le PNJ dit et raconte l'écarte. Comme la ligne reste, ni un second regard ni la même rumeur ne le lui rendent.
- **Commander au ciel** : effet `call_weather` (dégagé, pluie, brouillard, orage), sur le lieu, sa ville et ce qu'elle contient. La météo calculée reprend à la fin de la durée ou de la concentration (`src/core/weather/cielAppele.ts`). La pluie tombe en neige quand il gèle.
- Les quatre pouvoirs se composent (V5-31) et se jouent en solo ; « Annuler ce tour » défait les quatre. Aucune migration.

**Limites**
- À la table, l'app prend les points et demande la sauvegarde ; le MJ dit l'effet (V5-42). L'atelier qui les compose est V5-33.
- L'attitude du PNJ ne change pas quand il oublie : il garde l'impression sans en savoir la cause.
- Une créature sans page n'a ni pensée ni souvenir à lire.
- La foudre d'un orage appelé ne frappe personne : c'est du temps qu'il fait, pas une attaque.
- Jamais essayé contre la vraie base.
