import React from "react";
import { useLang } from "./i18n";
import { cleCellule, cleDonnee, type ProprietesChiffre } from "./explications";
import type { ChartDataItem, Slide } from "./SlideCanvas";

/* Graphiques de comparaison de l'atelier (column_chart, versus, stacked_share, comparison_table). Même dessin que
   deck.html ; les valeurs se modifient dans le panneau « Données ». Sans données : un emplacement, jamais de
   valeurs d'exemple. */

export const LAYOUTS_COMPARAISON = ["column_chart", "versus", "stacked_share", "comparison_table"] as const;

const OUI = new Set(["oui", "yes", "✓", "✔"]);
const NON = new Set(["non", "no", "✗", "✕"]);

interface PropsGraphique {
  slide: Slide;
  /** Rend un chiffre cliquable (son explication) ; clé de explications.ts. */
  propsChiffre: (cle: string) => ProprietesChiffre;
}

const texteValeur = (it: ChartDataItem) => it.display_value || String(it.value);

export const PasDeDonnees: React.FC = () => {
  const { t } = useLang();
  return (
    <div className="sf-visual-placeholder sf-chart-empty">
      <span className="sf-visual-badge">{t.canvas.noDataBadge}</span>
      <p className="sf-visual-query">{t.canvas.noDataHint}</p>
    </div>
  );
};

const Colonnes: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = (slide.chart_data ?? []).slice(0, 8);
  if (items.length < 2) return <PasDeDonnees />;
  const double = items.every((it) => it.compare_value != null);
  const valeurs = items.map((it) => Math.abs(it.value));
  if (double) valeurs.push(...items.map((it) => Math.abs(it.compare_value ?? 0)));
  const max = Math.max(...valeurs, 1e-9);
  const hauteur = (v: number) => `${Math.max(2, Math.min(100, (Math.abs(v) / max) * 100))}%`;
  const series = (slide.series_labels ?? []).filter((s) => s.trim());
  return (
    <>
      {double && series.length >= 2 && (
        <div className="sf-chart-legend">
          <span>
            <i className="sf-serie-0" />
            {series[1]}
          </span>
          <span>
            <i className="sf-serie-1" />
            {series[0]}
          </span>
        </div>
      )}
      <div className="sf-columns-panel">
        {items.map((it, idx) => (
          <div key={idx} {...propsChiffre(cleDonnee(idx))} className={`sf-column-group${it.highlight ? " is-highlight" : ""}${double ? " is-double" : ""}`}>
            <div className="sf-column-bars">
              {double && (
                <div className="sf-column-bar">
                  <span className="sf-column-value">{it.compare_display_value || String(it.compare_value)}</span>
                  <div className="sf-column-fill sf-serie-0" style={{ height: hauteur(it.compare_value ?? 0) }} />
                </div>
              )}
              <div className="sf-column-bar">
                <span className="sf-column-value">{texteValeur(it)}</span>
                <div className="sf-column-fill sf-serie-1" style={{ height: hauteur(it.value) }} />
              </div>
            </div>
            <div className="sf-column-label">{it.label}</div>
          </div>
        ))}
      </div>
    </>
  );
};

const FaceAFace: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = slide.chart_data ?? [];
  if (items.length !== 2) return <PasDeDonnees />;
  const max = Math.max(Math.abs(items[0].value), Math.abs(items[1].value), 1e-9);
  let fort = items.findIndex((it) => it.highlight);
  if (fort < 0) fort = Math.abs(items[0].value) >= Math.abs(items[1].value) ? 0 : 1;
  const carte = (it: ChartDataItem, idx: number) => (
    <div {...propsChiffre(cleDonnee(idx))} className={`sf-versus-card${idx === fort ? " is-highlight" : ""}`}>
      <span className="sf-versus-label">{it.label}</span>
      <span className="sf-versus-value">{texteValeur(it)}</span>
      <div className="sf-versus-track">
        <div className="sf-versus-fill" style={{ width: `${Math.max(4, (Math.abs(it.value) / max) * 100)}%` }} />
      </div>
    </div>
  );
  return (
    <div className="sf-versus-grid">
      {carte(items[0], 0)}
      <div className="sf-versus-badge" aria-hidden="true">
        vs
      </div>
      {carte(items[1], 1)}
    </div>
  );
};

const Repartition: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const parts = (slide.chart_data ?? [])
    .slice(0, 6)
    .map((it, position) => ({ ...it, position }))
    .filter((it) => it.value > 0);
  const total = parts.reduce((somme, it) => somme + it.value, 0);
  if (parts.length < 2 || total <= 0) return <PasDeDonnees />;
  return (
    <>
      <div className="sf-share-bar">
        {parts.map((it, idx) => (
          <div
            key={idx}
            onClick={propsChiffre(cleDonnee(it.position)).onClick}
            className={`sf-share-seg sf-tone-${idx}${it.highlight ? " is-highlight" : ""}`}
            style={{ width: `${(it.value / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="sf-share-legend">
        {parts.map((it, idx) => (
          <div key={idx} {...propsChiffre(cleDonnee(it.position))} className={`sf-share-item${it.highlight ? " is-highlight" : ""}`}>
            <span className={`sf-share-swatch sf-tone-${idx}`} />
            <span className="sf-share-label">{it.label}</span>
            <span className="sf-share-value">{texteValeur(it)}</span>
          </div>
        ))}
      </div>
    </>
  );
};

const Tableau: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const table = slide.table_data;
  const colonnes = table?.columns ?? [];
  const lignes = (table?.rows ?? [])
    .map((cellules, position) => ({ cellules, position }))
    .filter(({ cellules }) => cellules.some((c) => c.trim()));
  if (colonnes.length < 3 || lignes.length < 2) return <PasDeDonnees />;
  const forte = table?.highlight_column ?? null;
  const cellule = (texte: string) => {
    const repli = texte.trim().toLowerCase();
    if (OUI.has(repli))
      return (
        <span className="sf-cell-yes" aria-label={texte}>
          ✓
        </span>
      );
    if (NON.has(repli))
      return (
        <span className="sf-cell-no" aria-label={texte}>
          ✕
        </span>
      );
    return <span className="sf-cell-text">{texte}</span>;
  };
  return (
    <div className="sf-compare-table-wrap">
      <table className="sf-compare-table">
        <thead>
          <tr>
            {colonnes.map((col, idx) => (
              <th key={idx} scope="col" className={forte === idx && idx > 0 ? "is-highlight" : undefined}>
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map(({ cellules: ligne, position }) => (
            <tr key={position}>
              <th scope="row">{ligne[0]}</th>
              {colonnes.slice(1).map((_, j) => (
                <td key={j} {...propsChiffre(cleCellule(position, j + 1))} className={forte === j + 1 ? "is-highlight" : undefined}>
                  {cellule(ligne[j + 1] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const GraphiqueComparaison: React.FC<PropsGraphique> = (props) => {
  switch (props.slide.layout) {
    case "column_chart":
      return <Colonnes {...props} />;
    case "versus":
      return <FaceAFace {...props} />;
    case "stacked_share":
      return <Repartition {...props} />;
    case "comparison_table":
      return <Tableau {...props} />;
    default:
      return null;
  }
};
