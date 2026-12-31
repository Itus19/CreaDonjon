# ☑ V4-379 — L'interprète est une personne, et un compagnon traduit (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La spec (§9.2) dit qu'un interprète est une personne et qu'il a son intérêt ; le code en fait un forfait à la journée (`services/langues.ts`). Un compagnon qui parle la langue ne sert à rien.

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. L'interprète se choisit parmi les personnes d'ici qui parlent les deux langues (V4-377) ; s'il n'y en a pas de connue, le moteur en tire une comme un figurant (page du wiki à sa naissance). Engagée aux gages de V4-97 ; le seuil de mille âmes disparaît : il faut quelqu'un qui parle les deux.
2. Avec elle : à demi face à la foule, et face à une personne les sujets publics passent. **Pas de confidence devant elle.**
3. Elle appartient à un groupe (§2). Quand le sujet touche l'intérêt de ce groupe, sa traduction prend le biais du groupe : `versionPar` et `BIAIS` de V4-346, une vue calculée, rien de gardé.
4. Le personnage peut s'en apercevoir : Perspicacité passive contre sa Tromperie, lancée par le moteur ; s'il s'en aperçoit, un fait le dit.
5. Un compagnon (V4-354) qui parle la langue traduit sans gages et sans biais, et les confidences passent.
6. La carte « Tes langues » nomme l'interprète et propose de l'engager ou de la remercier (gestes existants de `CarteAGestes`).

À ne pas faire : garder une version traduite ; faire de l'interprète une combattante ; ajouter un écran.

**Critères d'acceptation**
- [x] Un interprète du groupe des marchands adoucit une nouvelle qui nuit aux marchands, et la même nouvelle passe entière par un compagnon.
- [x] Devant l'interprète, la couche « réservée » reste fermée.
- [x] Une partie en cours avec un interprète au forfait garde ses jours payés.

**Dépend de.** V4-377, V4-378.

**Ce qui a été fait** (31 décembre 2026). Aucune migration.
- **Engager** : « J'engage un interprète », ou « J'engage Mabelle comme interprète ». La personne nommée d'abord, sinon quelqu'un devant le personnage qui parle les deux langues, sinon une personne tirée à graine fixe (page, fiche, affaires). Rien n'est payé d'avance : ses gages (2 po par jour, au prix de la ville) tombent chaque soir avec ceux de V4-97 ; impayée, elle s'en va. Elle suit le personnage.
- **Qui traduit** : `traducteurDe` (`src/core/rules/langues.ts`). La personne est présente, parle la langue demandée et une langue du personnage. Compagnon : tout passe. Interprète : à demi, sans confidence.
- **Son intérêt** : `src/core/rules/traduction.ts` dit quels genres de nouvelle servent ou blessent les marchands, le pouvoir et la foi ; la tournure vient de `src/i18n/barriereFr.ts`. Une vue calculée : la phrase vraie reste au moteur et au MJ.
- **S'en apercevoir** : sa Tromperie contre l'Intuition passive ; le fait dit qu'on arrange, jamais ce qu'on a arrangé.
- **La carte** « Tes langues » nomme l'interprète, dit ses gages, propose de l'engager ou de la remercier, et nomme le compagnon qui traduit.
- **Anciennes parties** : un forfait payé garde ses jours, sans nom et sans biais.

**Coût** : à l'engagement, trois lectures et, si la personne est tirée, la création de sa page ; une lecture de fiches la première fois qu'un compagnon arrive dans une ville où l'on parle une langue. Rien ensuite, rien au réglage simple.

**Choix maison** : qui a appris une langue d'ici l'a apprise par le commerce, la cour ou le rite, et penche de ce côté ; un compagnon garde les langues du jour où on l'a entendu la première fois ; là où l'on n'entend aucune langue que le personnage parle, il n'y a pas d'interprète. `versionPar` lit un événement de l'histoire : pour une nouvelle du présent, le même biais se lit dans une table par genre.
