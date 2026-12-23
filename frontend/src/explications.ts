import type React from "react";
import type { Slide } from "./SlideCanvas";

/* Explication d'un chiffre (« pourquoi ce chiffre ? ») : saisie dans le studio, ouverte au clic pendant la
   présentation et dans la page web exportée. Chaque chiffre a une clé : "stat", "donnee:2", "cellule:1:3". */

export const EXPLICATION_MAX = 600;
export const CLE_STAT = "stat";
export const cleDonnee = (index: number) => `donnee:${index}`;
export const cleCellule = (ligne: number, colonne: number) => `cellule:${ligne}:${colonne}`;

export interface ChiffreExplique {
  cle: string;
  libelle: string;
  valeur: string;
  texte: string;
}

// Mêmes limites d'affichage que les graphiques.
const NB_AFFICHES: Partial<Record<Slide["layout"], number>> = {
  scale_bars: 6,
  sparkline_trend: 8,
  column_chart: 8,
  versus: 2,
  stacked_share: 6,
  kpi_grid: 6,
  dual_line: 8,
  waterfall: Infinity,
  funnel: 6,
  scatter_plot: 10,
};

/** Les chiffres affichés par la slide qu'on peut expliquer, dans l'ordre de lecture. */
export const chiffresDeLaSlide = (slide: Slide, libelleStat: string): ChiffreExplique[] => {
  if (slide.layout === "big_stat" || slide.layout === "donut_metric") {
    const valeur = slide.stat || (slide.layout === "donut_metric" && slide.target_percent != null ? `${Math.round(slide.target_percent)} %` : "");
    return valeur ? [{ cle: CLE_STAT, libelle: libelleStat, valeur, texte: slide.stat_explanation ?? "" }] : [];
  }
  if (slide.layout === "comparison_table" || slide.layout === "stacked_columns" || slide.layout === "heatmap") {
    const { columns = [], rows = [], explanations = [] } = slide.table_data ?? {};
    return rows.flatMap((ligne, i) =>
      columns.slice(1).flatMap((colonne, k) => {
        const valeur = ligne[k + 1]?.trim();
        if (!valeur) return [];
        const libelle = [ligne[0], colonne].filter(Boolean).join(" · ");
        return [{ cle: cleCellule(i, k + 1), libelle, valeur, texte: explanations[i]?.[k + 1] ?? "" }];
      }),
    );
  }
  const items = (slide.chart_data ?? []).slice(0, NB_AFFICHES[slide.layout] ?? 0);
  const double = (slide.layout === "column_chart" || slide.layout === "dual_line") && items.every((it) => it.compare_value != null);
  return items.flatMap((it, i) => {
    if (slide.layout === "stacked_share" && it.value <= 0) return [];
    const valeur = it.display_value || String(it.value);
    if (slide.layout === "scatter_plot") {
      if (it.compare_value == null) return [];
      const mesures = `${valeur} · ${it.compare_display_value || it.compare_value}`;
      return [{ cle: cleDonnee(i), libelle: it.label, valeur: mesures, texte: it.explanation ?? "" }];
    }
    const reference = double ? `${it.compare_display_value || it.compare_value} → ` : "";
    return [{ cle: cleDonnee(i), libelle: it.label, valeur: reference + valeur, texte: it.explanation ?? "" }];
  });
};

/** Le changement à appliquer à la slide pour enregistrer l'explication d'un chiffre. */
export const ecrireExplication = (slide: Slide, cle: string, texte: string): Partial<Slide> => {
  if (cle === CLE_STAT) return { stat_explanation: texte };
  const [genre, a, b] = cle.split(":");
  if (genre === "donnee") {
    return { chart_data: (slide.chart_data ?? []).map((it, i) => (i === Number(a) ? { ...it, explanation: texte } : it)) };
  }
  const table = slide.table_data;
  if (!table) return {};
  const explanations = table.rows.map((ligne, i) =>
    ligne.map((_, j) => (i === Number(a) && j === Number(b) ? texte : table.explanations?.[i]?.[j] ?? "")),
  );
  return { table_data: { ...table, explanations } };
};

const texteExplication = (slide: Slide, cle: string): string => {
  if (cle === CLE_STAT) return slide.stat_explanation ?? "";
  const [genre, a, b] = cle.split(":");
  if (genre === "donnee") return slide.chart_data?.[Number(a)]?.explanation ?? "";
  return slide.table_data?.explanations?.[Number(a)]?.[Number(b)] ?? "";
};

export interface ProprietesChiffre {
  "data-explique"?: "true";
  "data-chiffre-actif"?: "true";
  role?: "button";
  tabIndex?: number;
  "aria-label"?: string;
  onClick?: (e: React.SyntheticEvent) => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}

/** Propriétés d'un chiffre dans la slide : repère s'il est expliqué et, dans le studio, clic pour l'expliquer. */
export const proprietesChiffre = (
  slide: Slide,
  cle: string,
  options: { actif: string | null; titre: string; onExpliquer?: (cle: string, saisir: boolean) => void },
): ProprietesChiffre => {
  const { actif, titre, onExpliquer } = options;
  const chiffre = onExpliquer ? chiffresDeLaSlide(slide, "").find((ch) => ch.cle === cle) : undefined;
  const props: ProprietesChiffre = {
    "data-explique": texteExplication(slide, cle) ? "true" : undefined,
    "data-chiffre-actif": actif === cle ? "true" : undefined,
  };
  if (!onExpliquer || !chiffre) return props;
  const ouvrir = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    onExpliquer(cle, true);
  };
  return {
    ...props,
    // Une cellule de tableau garde son rôle, et l'anneau de la jauge contient un champ de saisie.
    role: cle.startsWith("donnee") ? "button" : undefined,
    tabIndex: cle === CLE_STAT ? undefined : 0,
    "aria-label": cle.startsWith("donnee") ? `${chiffre.libelle} ${chiffre.valeur}. ${titre}` : undefined,
    onClick: ouvrir,
    onKeyDown: (e) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      ouvrir(e);
    },
  };
};
