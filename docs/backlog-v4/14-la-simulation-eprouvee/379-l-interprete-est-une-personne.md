# ☐ V4-379 — L'interprète est une personne, et un compagnon traduit (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un interprète du groupe des marchands adoucit une nouvelle qui nuit aux marchands, et la même nouvelle passe entière par un compagnon.
- [ ] Devant l'interprète, la couche « réservée » reste fermée.
- [ ] Une partie en cours avec un interprète au forfait garde ses jours payés.

**Dépend de.** V4-377, V4-378.
