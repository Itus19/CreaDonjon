# ☑ V4-315 — Le voyage, le repos, le commerce et le temps long racontés · `L` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §2 et §8 · ADR 0198.

**Objectif.** Hors de la scène et du combat, les faits restent des lignes de journal : une étape de route, une nuit, un achat, une semaine qui passe. Une fois le ticket fait, ces familles passent au fait typé et la plume les raconte, avec le résumé qui convient à une longue durée.

**À faire.**
- Fait typé (V4-303) pour : les étapes d'un voyage et leurs rencontres (ADR 0139), le repos et le sommeil interrompu, la cueillette et la chasse, l'achat, la vente et le marchandage, la fabrication, le train de vie, les nouvelles apprises.
- Le temps long se résume : une semaine de route sans histoire tient en deux phrases tirées de la météo, du biome et de la saison (V4-307), un jour marquant se détache.
- Les nouvelles et l'histoire du monde gardent leurs phrases datées : la plume les introduit, elle ne les récrit pas.
- Chaque famille est une PR.

**Sous-tâches Haiku** : relever les familles de faits et leur nombre de tournures.

**Critères d'acceptation**
- [x] Dix jours de route donnent un texte de la longueur visée, et le détail jour par jour reste dépliable (test).
- [x] Un achat marchandé se raconte avec son prix exact dessous (test).
- [x] Le compteur de faits écrits en dur (V4-303) est à zéro pour ces familles.

**Dépend de.** V4-303, V4-304, V4-306.

**Ce qui a été fait, famille par famille.**

1. **La route** (30 décembre 2026).
   - Treize sortes de faits (`faits/routeFr.ts`) : départ, marche, passage sur la route, ville traversée, marche forcée, campement, relais, ce qui reste, demi-tour, nouveau cap, imprévu, arrivée, journée. Un prix, un refus ou un péage reste une ligne. `voyage.ts` n'écrit plus aucun fait hors du type.
   - Chaque jour se raconte en deux à quatre phrases, d'après le terrain, la mer, le passage et ce qui arrive en chemin (`tempsLong.ts`, `routeFr.ts`, aux trois personnes du récit). Ces phrases ouvrent la scène du tour et remplacent « huit heures passent ».
   - **Le carnet de route** (`Voyage.carnet`, dans la scène, sans migration) garde un jour par ligne : durée, terrain, temps qu'il faisait, imprévu. À l'arrivée, un voyage de deux jours ou plus tient en trois phrases : la durée, le temps qui a dominé, le jour marquant. Le détail jour par jour est dessous, dans les lignes du tour qui se déplient.
   - Une embuscade coupe la route : le chemin fait se raconte quand même, avant les coups.
   - Coût : le ciel du carnet se calcule sans lecture ; un tour de route lit une fois de plus les réglages de la partie.
2. **Le repos, la cueillette et la chasse** (30 décembre 2026).
   - Neuf sortes de faits (`faits/reposFr.ts`), et les trois approches d'une bête déjà typées. Les lignes gardent tous les chiffres.
   - Une nuit se raconte selon l'heure du réveil et selon qu'on dort en chemin ; un sommeil trop court, de trop, coupé ou hanté a ses mots. Ce qui réveille se dit avant le réveil. Une halte se dit aussi.
   - La cueillette suit ce qu'on cherchait. Une plante que le personnage ne reconnaît pas est comptée, jamais nommée ; un pays vide et un jet raté donnent le même fait.
   - Un repos que la base a refusé, une pause trop courte : la ligne suffit.
3. **Le commerce et la fabrication** (30 décembre 2026).
   - Un échange, son prix et ce qui l'explique passent au fait typé (`echangeDit.ts`). Le geste (V4-319) ouvre le texte, puis viennent l'issue du marchandage et la raison du prix. Le prix exact ne se lit que dans la ligne (test dans `presentsDuTour.test.ts`).
   - Des journées d'atelier se racontent selon l'atelier (forge, établi, alambic, écritoire) et disent elles-mêmes leurs nuits ; un ouvrage fini a ses phrases.
   - Un marchandage tranché au dé arrive au texte comme celui qui se passe de dé : la scène relit les faits typés du jet.
4. **Le train de vie et les nouvelles** (30 décembre 2026).
   - Une semaine se dit selon le palier vécu, ou plus bas que voulu ; plusieurs semaines rattrapées ne font qu'une phrase. Une personne à gages qui part a la sienne.
   - Une nouvelle garde sa phrase datée mot pour mot : la plume ne fait que l'amener. Annoncer une nouvelle se raconte aussi.

**Compteur (V4-303).** Plus aucun fait écrit en dur dans ces familles : voyage, brigands, repos, cueillette, chasse, commerce, fabrication, train de vie, gages, nouvelles. Une rencontre d'affaires (connaisseurs, marché noir) garde sa phrase, rangée comme une note que la plume ne reprend pas.

**Reste à vérifier.** Rien de tout cela n'a encore été lu dans une vraie partie ; c'est à faire avec les essais de fin de backlog.
