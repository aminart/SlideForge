import { type Lang } from "./i18n";
import { type Slide, type SlideLayout, type SlideTheme } from "./SlideCanvas";
import { MODELES_SVG_CUSTOM } from "./outils";

/** Les mises en page, rangées par usage, telles que le choix en vignettes les présente. */
export const FAMILLES_LAYOUTS: { id: "message" | "structure" | "visuel" | "chiffres"; layouts: SlideLayout[] }[] = [
  { id: "message", layouts: ["hero_title", "big_stat", "quote", "takeaway"] },
  { id: "structure", layouts: ["three_pillars", "contrast", "timeline"] },
  { id: "visuel", layouts: ["split_visual", "full_bleed_image", "custom_visual"] },
  {
    id: "chiffres",
    layouts: [
      "column_chart",
      "scale_bars",
      "sparkline_trend",
      "stacked_share",
      "donut_metric",
      "versus",
      "comparison_table",
    ],
  },
];

const PAYSAGE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice">' +
    '<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6E8FC9"/>' +
    '<stop offset="1" stop-color="#F3D9B8"/></linearGradient></defs><rect width="1280" height="720" fill="url(#c)"/>' +
    '<circle cx="930" cy="240" r="70" fill="#FFF3DC"/><path d="M0 520L300 270L520 460L760 230L1280 560V720H0Z" fill="#54688F"/>' +
    '<path d="M0 620L380 440L700 600L980 470L1280 620V720H0Z" fill="#2E3D5E"/></svg>',
)}`;

const barre = (label: string, value: number, display_value: string, highlight = false) => ({
  label,
  value,
  display_value,
  highlight,
});

/** Contenu fictif, réservé aux vignettes : il n'entre jamais dans une présentation. */
export const exempleDeSlide = (layout: SlideLayout, theme: SlideTheme, lang: Lang): Slide => {
  const fr = lang === "fr";
  const base: Slide = {
    layout,
    theme,
    kicker: "",
    headline: "",
    body_items: [],
    stat: null,
    image_query: null,
    image_data: null,
    speaker_notes: "",
  };
  const contenus: Record<SlideLayout, Partial<Slide>> = {
    hero_title: {
      kicker: fr ? "Comité 2026" : "Board 2026",
      headline: fr ? "Le titre de votre présentation" : "The title of your presentation",
      body_items: [fr ? "Un sous-titre court" : "A short subtitle"],
    },
    big_stat: {
      stat: "42 %",
      headline: fr ? "Un seul chiffre, celui qu'on retient" : "One number, the one people remember",
    },
    quote: {
      headline: fr ? "Une phrase forte, dite par quelqu'un." : "A strong line, said by someone.",
      body_items: [fr ? "Prénom Nom, fonction" : "First Last, role"],
    },
    takeaway: {
      headline: fr ? "Ce qu'il faut retenir" : "What to remember",
      body_items: fr ? ["Décider", "Lancer", "Mesurer"] : ["Decide", "Launch", "Measure"],
    },
    three_pillars: {
      headline: fr ? "Trois idées côte à côte" : "Three ideas side by side",
      body_items: fr
        ? ["Simplifier : moins d'étapes", "Former : toute l'équipe", "Mesurer : chaque mois"]
        : ["Simplify: fewer steps", "Train: the whole team", "Measure: every month"],
    },
    contrast: {
      headline: fr ? "Ce qui change" : "What changes",
      body_items: fr
        ? ["Avant : tout à la main", "Après : tout automatique"]
        : ["Before: all by hand", "After: all automatic"],
    },
    timeline: {
      headline: fr ? "Les étapes dans le temps" : "Steps over time",
      body_items: fr
        ? ["Janvier : cadrage", "Mars : pilote", "Juin : lancement"]
        : ["January: scoping", "March: pilot", "June: launch"],
    },
    split_visual: {
      headline: fr ? "Du texte à côté d'une image" : "Text next to an image",
      body_items: fr ? ["Un premier point", "Un deuxième point"] : ["A first point", "A second point"],
      image_data: PAYSAGE,
    },
    full_bleed_image: {
      headline: fr ? "Une image qui remplit l'écran" : "An image that fills the screen",
      image_data: PAYSAGE,
    },
    custom_visual: {
      headline: fr ? "Un schéma sur mesure" : "A custom drawing",
      custom_svg: MODELES_SVG_CUSTOM[0].svg,
    },
    column_chart: {
      headline: fr ? "Une évolution en colonnes" : "Change over time, in columns",
      chart_data: [barre("2023", 40, "40"), barre("2024", 55, "55"), barre("2025", 80, "80", true)],
    },
    scale_bars: {
      headline: fr ? "Un classement en barres" : "A ranking, in bars",
      chart_data: [barre("A", 90, "90", true), barre("B", 60, "60"), barre("C", 35, "35")],
    },
    sparkline_trend: {
      headline: fr ? "Une tendance en courbe" : "A trend, as a line",
      chart_data: [barre("T1", 20, "20"), barre("T2", 35, "35"), barre("T3", 30, "30"), barre("T4", 60, "60", true)],
    },
    stacked_share: {
      headline: fr ? "Les parts d'un tout" : "Parts of a whole",
      chart_data: [barre("A", 55, "55 %", true), barre("B", 30, "30 %"), barre("C", 15, "15 %")],
    },
    donut_metric: {
      headline: fr ? "Un pourcentage en jauge" : "A percentage, as a gauge",
      stat: "75 %",
      target_percent: 75,
    },
    versus: {
      headline: fr ? "Deux chiffres face à face" : "Two numbers, head to head",
      chart_data: [barre(fr ? "Avant" : "Before", 12, "12"), barre(fr ? "Après" : "After", 48, "48", true)],
    },
    comparison_table: {
      headline: fr ? "Des options, critère par critère" : "Options, criterion by criterion",
      table_data: {
        columns: ["", "A", "B"],
        rows: fr
          ? [["Rapide", "oui", "non"], ["Simple", "oui", "oui"], ["Prix", "10 €", "25 €"]]
          : [["Fast", "yes", "no"], ["Simple", "yes", "yes"], ["Price", "€10", "€25"]],
        highlight_column: 1,
      },
    },
  };
  return { ...base, ...contenus[layout] };
};
