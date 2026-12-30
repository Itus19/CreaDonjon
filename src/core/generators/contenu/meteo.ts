import type { GeneratorData } from "../types";
import { table } from "./ecrire";

/** V4-259 — Le contenu fourni de l'outil « Météo » : un temps entier par entrée (ciel, vent et froid ne se contredisent jamais), puis ce qu'il devient et ce qu'on en remarque. */

export const SECTIONS_METEO: readonly GeneratorData[] = [
  {
    key: "meteo-condition",
    slots: [
      { key: "temps", table: "temps-meteo" },
      { key: "evolution", table: "evolutions-meteo" },
      { key: "signe", table: "signes-meteo" },
    ],
    template: "{temps} {evolution}\n{signe}",
  },
];

export const TABLES_METEO = [
  table(
    "temps-meteo",
    `
      Grand ciel bleu, air sec, soleil franc.
      Quelques nuages ronds, une brise tiède, une journée facile.
      Ciel voilé, lumière blanche, pas un souffle.
      Nuages bas et gris d'un bord à l'autre, temps doux.
      Bruine fine qui ne mouille personne et finit par tremper tout le monde.
      Pluie régulière et froide, sans vent.
      Averses courtes, coupées de grandes éclaircies.
      Pluie battante : on ne voit pas à cinquante pas.
      Brouillard épais au ras du sol, silence de coton.
      Brume matinale qui s'accroche aux creux.
      Vent fort et ciel de lavis, tout ce qui n'est pas attaché s'envole.
      Orage qui gronde au loin, air lourd, bêtes nerveuses.
      Orage juste au-dessus : éclairs, trombes et tonnerre sans pause.
      Grêle brutale, des grains gros comme des noisettes.
      Chaleur écrasante, l'horizon tremble.
      Chaleur moite, sans un souffle, les vêtements collent.
      Vent sec et poussiéreux qui pique les yeux.
      Matin glacé, givre sur les herbes, ciel d'un bleu dur.
      Froid vif et ciel bas, il pourrait neiger.
      Neige fine qui tombe droit, sans bruit.
      Neige épaisse et vent de face, les traces s'effacent en quelques minutes.
      Neige fondue, boue partout, moral en baisse.
      Redoux soudain : tout goutte, tout glisse.
      Gel profond, l'eau des gourdes prend en glace.
      Arc-en-ciel double sous une pluie ensoleillée.
      Vent tournant, qui change d'avis et de température.
      Ciel jaune et air immobile, comme si le jour retenait son souffle.
      Crépuscule précoce sous un plafond de nuages noirs.`,
  ),
  table(
    "evolutions-meteo",
    `
      Cela tiendra jusqu'au soir.
      Cela tournera avant la fin de la journée.
      Le temps change dans l'heure.
      Rien ne bougera pendant deux jours.
      La nuit sera nettement plus froide.
      Le vent se lèvera au coucher du soleil.
      L'après-midi sera plus clément que le matin.
      Le pire est encore à venir.
      Le plus dur est passé.
      Personne au village n'est d'accord sur la suite.
      Demain ressemblera à aujourd'hui.
      Une accalmie viendra vers le milieu de la nuit.`,
  ),
  table(
    "signes-meteo",
    `
      Les hirondelles volent si bas qu'il faut baisser la tête.
      Les vaches se sont toutes couchées du même côté.
      La fumée des cheminées retombe au lieu de monter.
      Les vieilles blessures se réveillent, et leurs propriétaires en parlent.
      Un halo entoure le soleil, ou la lune, la nuit venue.
      Les corbeaux se taisent tous en même temps.
      Les routes sont presque vides, et les auberges pleines.
      Le linge a été rentré partout, sauf à une fenêtre.
      Les sons portent très loin : on entend une cloche à deux lieues.
      Une odeur de terre mouillée monte du sol.
      Les chevaux refusent d'avancer face au nord.
      Des enfants courent dehors, malgré tous les avertissements.
      Les nuages dessinent un dragon, dit quelqu'un ; ou un canard.
      Les traces au sol se lisent mieux que d'habitude.
      Les fourmis déménagent en colonne serrée.
      La rivière a changé de couleur depuis hier.
      Le feu prend mal et fume beaucoup.
      Un sorcier du coin assure qu'il n'y est pour rien, sans qu'on lui demande.
      Les girouettes ne s'accordent pas entre elles.
      Les abeilles ne sortent pas de la ruche.`,
  ),
];
