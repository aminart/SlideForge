import React from "react";
import { ecartCascade } from "../GraphiquesDonnees";
import { MODELES_SVG_CUSTOM, MODELES_MERMAID, CHIP_BTN_CLASS } from "../outils";
import { type ChartDataItem, type Slide, type TableData } from "../SlideCanvas";
import { useLang } from "../i18n";

/* ==================== Éditeur SVG sur mesure & image_prompt (custom_visual) ==================== */

export const EditeurCustomVisual: React.FC<{
  uid: string;
  customSvg: string;
  imagePrompt: string;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ uid, customSvg, imagePrompt, onChange, onClose }) => {
  const { t } = useLang();
  const [copieOk, setCopieOk] = React.useState(false);

  const copierPrompt = async () => {
    if (!imagePrompt.trim()) return;
    try {
      await navigator.clipboard.writeText(imagePrompt);
      setCopieOk(true);
      setTimeout(() => setCopieOk(false), 1800);
    } catch {
      // Presse-papiers indisponible
    }
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-accent">{t.editors.customSvgTitle}</span>
          {MODELES_SVG_CUSTOM.map((m, i) => (
            <button key={m.label} type="button" onClick={() => onChange({ custom_svg: m.svg })} className={CHIP_BTN_CLASS}>
              + {t.editors.svgPresets[i] ?? m.label}
            </button>
          ))}
          {customSvg && (
            <button type="button" onClick={() => onChange({ custom_svg: null })} className={`${CHIP_BTN_CLASS} text-danger-text`}>
              {t.editors.clearSvg}
            </button>
          )}
        </div>
        {onClose && (
          <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeSvgAria}>
            ✕
          </button>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`svg-code-${uid}`} className="text-xs font-medium text-ink-muted">
          {t.editors.svgCodeLabel}
        </label>
        <textarea
          id={`svg-code-${uid}`}
          className="nn-input min-h-[120px] py-2 font-mono text-xs"
          value={customSvg}
          onChange={(e) => onChange({ custom_svg: e.target.value || null })}
          placeholder='<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">...</svg>'
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`img-prompt-${uid}`} className="text-xs font-medium text-ink-muted">
            {t.editors.imagePromptLabel}
          </label>
          <button
            type="button"
            disabled={!imagePrompt.trim()}
            onClick={() => void copierPrompt()}
            className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs"
          >
            {copieOk ? t.editors.copied : t.editors.copyPrompt}
          </button>
        </div>
        <input
          id={`img-prompt-${uid}`}
          type="text"
          className="nn-input text-xs"
          value={imagePrompt}
          onChange={(e) => onChange({ image_prompt: e.target.value || null })}
          placeholder={t.editors.imagePromptPh}
        />
      </div>
    </div>
  );
};

/* ==================== Éditeur de données chiffrées (scale_bars, donut_metric, sparkline_trend, column_chart, versus,
   stacked_share) ==================== */

export const EditeurChartData: React.FC<{
  uid: string;
  slide: Slide;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ uid, slide, onChange, onClose }) => {
  const { t } = useLang();
  const items: ChartDataItem[] = slide.chart_data ?? [];
  const pct = Math.max(0, Math.min(100, slide.target_percent ?? 0));
  const maxItems = { versus: 2, stacked_share: 6, kpi_grid: 6, funnel: 6, scatter_plot: 10 }[slide.layout as string] ?? 8;
  // Deux valeurs par donnée : au choix pour les colonnes et le tableau de bord, toujours pour les deux autres.
  const seriesAuChoix = slide.layout === "column_chart" || slide.layout === "kpi_grid";
  const avecSeries = seriesAuChoix || slide.layout === "dual_line" || slide.layout === "scatter_plot";
  const deuxSeries =
    slide.layout === "column_chart"
      ? items.length > 0 && items.every((it) => it.compare_value != null)
      : slide.layout === "kpi_grid"
        ? items.some((it) => it.compare_value != null)
        : avecSeries;
  const nuage = slide.layout === "scatter_plot";
  const principalPh = nuage ? t.editors.axisXPh : t.editors.seriesMainPh;
  const referencePh = nuage ? t.editors.axisYPh : t.editors.seriesComparePh;
  const aide = t.editors.dataHints[slide.layout as keyof typeof t.editors.dataHints];
  const cascadeFausse = slide.layout === "waterfall" && ecartCascade(items) !== 0;
  const series = slide.series_labels ?? [];

  const majItem = (idx: number, patch: Partial<ChartDataItem>) => {
    const suivants = items.map((it, i) => {
      if (i !== idx) return it;
      const merged = { ...it, ...patch };
      if (patch.value !== undefined && (it.display_value === String(it.value) || !it.display_value)) {
        merged.display_value = String(patch.value);
      }
      if (patch.compare_value != null) {
        // Pas de champ « affiché » pour cette valeur : son texte suit, unité gardée (« 91 % » → « 85 % »).
        const [, nombre = "", unite = ""] = /^([-+]?\d+(?:[.,]\d+)?)(\D*)$/.exec(it.compare_display_value ?? "") ?? [];
        const memeEchelle = nombre !== "" && Number(nombre.replace(",", ".")) === it.compare_value;
        merged.compare_display_value = String(patch.compare_value) + (memeEchelle ? unite : "");
      }
      return merged;
    });
    onChange({ chart_data: suivants });
  };

  const basculerSeries = (active: boolean) => {
    onChange({
      chart_data: items.map((it) =>
        active
          ? { ...it, compare_value: it.compare_value ?? 0, compare_display_value: it.compare_display_value ?? "" }
          : { ...it, compare_value: null, compare_display_value: "" },
      ),
      series_labels: active ? [series[0] ?? "", series[1] ?? ""] : series.slice(0, 1),
    });
  };

  const majSerie = (idx: 0 | 1, nom: string) => {
    const suivantes = [series[0] ?? "", series[1] ?? ""];
    suivantes[idx] = nom;
    onChange({ series_labels: suivantes });
  };

  const supprimerItem = (idx: number) => {
    onChange({ chart_data: items.filter((_, i) => i !== idx) });
  };

  const ajouterItem = () => {
    const num = items.length + 1;
    onChange({
      chart_data: [
        ...items,
        {
          label: slide.layout === "sparkline_trend" || slide.layout === "dual_line" ? `Q${num}` : t.editors.defaultItemLabel(num),
          value: 0,
          display_value: "",
          highlight: false,
          ...(deuxSeries ? { compare_value: slide.layout === "column_chart" ? 0 : null, compare_display_value: "" } : {}),
        },
      ],
    });
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-accent">
          {
            {
              donut_metric: t.editors.donutTitle,
              scale_bars: t.editors.barsTitle,
              column_chart: t.editors.columnsTitle,
              versus: t.editors.versusTitle,
              stacked_share: t.editors.shareTitle,
              kpi_grid: t.layouts.kpi_grid,
              dual_line: t.layouts.dual_line,
              waterfall: t.layouts.waterfall,
              funnel: t.layouts.funnel,
              scatter_plot: t.layouts.scatter_plot,
            }[slide.layout as string] ?? t.editors.sparkTitle
          }
        </span>
        <div className="flex items-center gap-2">
          {slide.layout !== "donut_metric" && items.length < maxItems && (
            <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs" onClick={ajouterItem}>
              {t.editors.addData}
            </button>
          )}
          {onClose && (
            <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeDataAria}>
              ✕
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-ink-muted">
        {t.editors.dataSourceHint} {aide}
      </p>
      {cascadeFausse && (
        <p role="status" className="text-xs font-semibold text-danger-text">
          {t.editors.waterfallMismatch}
        </p>
      )}

      {avecSeries && (
        <div className="flex flex-col gap-2">
          {seriesAuChoix && (
            <label className="flex items-center gap-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                className="accent-primary"
                checked={deuxSeries}
                onChange={(e) => basculerSeries(e.target.checked)}
              />
              {slide.layout === "kpi_grid" ? t.editors.kpiReference : t.editors.secondSeries}
            </label>
          )}
          {deuxSeries && (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                aria-label={referencePh}
                className="nn-input py-1.5 text-xs"
                value={series[1] ?? ""}
                onChange={(e) => majSerie(1, e.target.value)}
                placeholder={referencePh}
              />
              <input
                type="text"
                aria-label={principalPh}
                className="nn-input py-1.5 text-xs"
                value={series[0] ?? ""}
                onChange={(e) => majSerie(0, e.target.value)}
                placeholder={principalPh}
              />
            </div>
          )}
        </div>
      )}

      {slide.layout === "donut_metric" ? (
        <div className="grid items-center gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1 sm:col-span-2">
            <label htmlFor={`donut-range-${uid}`} className="text-xs font-medium text-ink-muted">
              {t.editors.targetPctLabel} <strong className="text-accent">{pct} %</strong>
            </label>
            <input
              id={`donut-range-${uid}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({ target_percent: v, stat: `${v} %` });
              }}
              className="w-full accent-primary"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`donut-stat-${uid}`} className="text-xs font-medium text-ink-muted">
              {t.editors.centerTextLabel}
            </label>
            <input
              id={`donut-stat-${uid}`}
              type="text"
              className="nn-input py-1.5 font-mono text-xs"
              value={slide.stat ?? `${pct} %`}
              onChange={(e) => onChange({ stat: e.target.value || null })}
              placeholder={t.editors.centerTextPh}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <input
                type="text"
                aria-label={t.editors.labelAria(idx + 1)}
                className={`nn-input ${deuxSeries ? "col-span-3" : "col-span-5"} py-1.5 text-xs`}
                value={it.label}
                onChange={(e) => majItem(idx, { label: e.target.value })}
                placeholder={t.editors.labelPh}
              />
              {deuxSeries && (
                <input
                  type="number"
                  step="any"
                  aria-label={t.editors.compareAria(idx + 1)}
                  className="nn-input col-span-2 py-1.5 font-mono text-xs"
                  value={it.compare_value ?? (slide.layout === "column_chart" ? 0 : "")}
                  onChange={(e) =>
                    majItem(
                      idx,
                      e.target.value === "" && slide.layout !== "column_chart"
                        ? { compare_value: null, compare_display_value: "" }
                        : { compare_value: Number(e.target.value) || 0 },
                    )
                  }
                  placeholder={nuage ? "Y" : t.editors.comparePh}
                />
              )}
              <input
                type="number"
                step="any"
                aria-label={t.editors.valueAria(idx + 1)}
                className={`nn-input ${deuxSeries ? "col-span-2" : "col-span-3"} py-1.5 font-mono text-xs`}
                value={it.value}
                onChange={(e) => majItem(idx, { value: Number(e.target.value) || 0 })}
                placeholder={t.editors.valuePh}
              />
              <input
                type="text"
                aria-label={t.editors.displayAria(idx + 1)}
                className={`nn-input ${deuxSeries ? "col-span-3" : "col-span-2"} py-1.5 font-mono text-xs`}
                value={it.display_value}
                onChange={(e) => majItem(idx, { display_value: e.target.value })}
                placeholder={t.editors.displayPh}
              />
              <div className="col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => majItem(idx, { highlight: !it.highlight })}
                  title={t.editors.highlightTitle}
                  aria-label={t.editors.highlightAria(it.label || String(idx + 1))}
                  className={`nn-btn min-h-[36px] px-2.5 text-xs ${it.highlight ? "nn-btn-primary" : "nn-btn-secondary"}`}
                  aria-pressed={it.highlight}
                >
                  ★
                </button>
                <button
                  type="button"
                  className="nn-icon-btn text-danger-text"
                  disabled={items.length <= 2}
                  onClick={() => supprimerItem(idx)}
                  aria-label={t.editors.deleteDataAria(idx + 1)}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ==================== Éditeur du tableau comparatif (comparison_table) ==================== */

// La première colonne nomme les lignes.
const TABLE_COLONNES_MAX = { comparison_table: 5, stacked_columns: 5, heatmap: 7 };
const TABLE_LIGNES_MAX = 6;

export const EditeurTableau: React.FC<{
  slide: Slide;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ slide, onChange, onClose }) => {
  const { t } = useLang();
  const genre = slide.layout === "stacked_columns" || slide.layout === "heatmap" ? slide.layout : "comparison_table";
  const chiffree = genre !== "comparison_table";
  const lignePh = chiffree ? t.editors.rowPh : t.editors.criterionPh;
  const colonnePh = (n: number) => (chiffree ? t.editors.columnPh(n) : t.editors.optionPh(n));
  const table: TableData = slide.table_data ?? { columns: [], rows: [], highlight_column: null };
  const colonnes = table.columns.length >= 3 ? table.columns : [chiffree ? "" : t.editors.criterionPh, "", ""];
  const largeur = colonnes.length;
  const lignes = (table.rows.length ? table.rows : [[""], [""]]).map((l) =>
    [...l, ...Array(largeur).fill("")].slice(0, largeur),
  );
  const forte = table.highlight_column ?? null;
  const explications = lignes.map((l, i) => l.map((_, j) => table.explanations?.[i]?.[j] ?? ""));

  const ecrire = (patch: Partial<TableData>) =>
    onChange({ table_data: { columns: colonnes, rows: lignes, highlight_column: forte, explanations: explications, ...patch } });

  const majColonne = (j: number, texte: string) => ecrire({ columns: colonnes.map((c, i) => (i === j ? texte : c)) });
  const majCellule = (i: number, j: number, texte: string) =>
    ecrire({ rows: lignes.map((l, li) => (li === i ? l.map((c, cj) => (cj === j ? texte : c)) : l)) });
  const ajouterColonne = () =>
    ecrire({
      columns: [...colonnes, ""],
      rows: lignes.map((l) => [...l, ""]),
      explanations: explications.map((l) => [...l, ""]),
    });
  const retirerColonne = (j: number) =>
    ecrire({
      columns: colonnes.filter((_, i) => i !== j),
      rows: lignes.map((l) => l.filter((_, i) => i !== j)),
      explanations: explications.map((l) => l.filter((_, i) => i !== j)),
      highlight_column: forte === j ? null : forte !== null && forte > j ? forte - 1 : forte,
    });
  const ajouterLigne = () => 
    ecrire({
      rows: [...lignes, Array(largeur).fill("")],
      explanations: [...explications, Array(largeur).fill("")],
    });
  const retirerLigne = (i: number) => 
    ecrire({
      rows: lignes.filter((_, li) => li !== i),
      explanations: explications.filter((_, li) => li !== i),
    });

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-accent">{t.layouts[genre]}</span>
        <div className="flex items-center gap-2">
          {largeur < TABLE_COLONNES_MAX[genre] && (
            <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs" onClick={ajouterColonne}>
              {chiffree ? t.editors.addTableColumn : t.editors.addColumn}
            </button>
          )}
          {lignes.length < TABLE_LIGNES_MAX && (
            <button type="button" className="nn-btn nn-btn-soft min-h-[36px] px-3 text-xs" onClick={ajouterLigne}>
              {chiffree ? t.editors.addTableRow : t.editors.addRow}
            </button>
          )}
          {onClose && (
            <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeDataAria}>
              ✕
            </button>
          )}
        </div>
      </div>
      <p className="text-xs text-ink-muted">
        {t.editors.dataSourceHint} {chiffree ? t.editors.dataHints[genre] : t.editors.tableYesNoHint}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              {colonnes.map((col, j) => (
                <th key={j} className="text-left align-bottom font-medium">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      aria-label={j === 0 ? lignePh : colonnePh(j)}
                      className="nn-input min-w-[6rem] py-1.5 text-xs font-semibold"
                      value={col}
                      onChange={(e) => majColonne(j, e.target.value)}
                      placeholder={j === 0 ? lignePh : colonnePh(j)}
                    />
                    {j > 0 && (
                      <>
                        {genre !== "heatmap" && (
                        <button
                          type="button"
                          onClick={() => ecrire({ highlight_column: forte === j ? null : j })}
                          title={t.editors.highlightColumnTitle}
                          aria-label={t.editors.highlightAria(col || colonnePh(j))}
                          aria-pressed={forte === j}
                          className={`nn-btn min-h-[32px] px-2 text-xs ${forte === j ? "nn-btn-primary" : "nn-btn-secondary"}`}
                        >
                          ★
                        </button>
                        )}
                        <button
                          type="button"
                          className="nn-icon-btn text-danger-text"
                          disabled={largeur <= 3}
                          onClick={() => retirerColonne(j)}
                          aria-label={t.editors.deleteColumnAria(j)}
                        >
                          ✕
                        </button>
                      </>
                    )}
                  </div>
                </th>
              ))}
              <th aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {lignes.map((ligne, i) => (
              <tr key={i}>
                {ligne.map((cellule, j) => (
                  <td key={j}>
                    <input
                      type="text"
                      aria-label={j === 0 ? `${lignePh} ${i + 1}` : t.editors.cellAria(i + 1, j)}
                      className={`nn-input min-w-[6rem] py-1.5 text-xs ${j === 0 ? "font-semibold" : ""}`}
                      value={cellule}
                      onChange={(e) => majCellule(i, j, e.target.value)}
                      placeholder={j === 0 ? lignePh : t.editors.cellPh}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="nn-icon-btn text-danger-text"
                    disabled={lignes.length <= 2}
                    onClick={() => retirerLigne(i)}
                    aria-label={t.editors.deleteRowAria(i + 1)}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ==================== Éditeur de schéma vivant Mermaid / SVG ==================== */

export const EditeurDiagramme: React.FC<{
  uid: string;
  code: string;
  onChange: (val: string) => void;
  onClose?: () => void;
}> = ({ uid, code, onChange, onClose }) => {
  const { t } = useLang();
  return (
  <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-2 rounded-md border border-line bg-surface-2 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`mermaid-${uid}`} className="text-xs font-bold text-accent">
          {t.editors.mermaidTitle}
        </label>
        {MODELES_MERMAID.map((m, i) => (
          <button key={m.label} type="button" onClick={() => onChange(m.code)} className={CHIP_BTN_CLASS}>
            + {t.editors.mermaidPresets[i] ?? m.label}
          </button>
        ))}
        {code && (
          <button type="button" onClick={() => onChange("")} className={`${CHIP_BTN_CLASS} text-danger-text`}>
            {t.editors.clear}
          </button>
        )}
      </div>
      {onClose && (
        <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeMermaidAria}>
          ✕
        </button>
      )}
    </div>
    <textarea
      id={`mermaid-${uid}`}
      className="nn-input min-h-[82px] py-2 font-mono text-xs"
      value={code}
      onChange={(e) => onChange(e.target.value)}
      placeholder={"flowchart LR\n  A[Collecte] --> B[Analyse IA]\n  B --> C[Décision]"}
    />
  </div>
  );
};

/* ==================== Panneau de reformulation ciblée d'une slide ==================== */

export const PanneauReformulation: React.FC<{
  uid: string;
  enCours: boolean;
  consigne: string;
  onConsigneChange: (val: string) => void;
  onSubmit: (val?: string) => void;
  onClose: () => void;
}> = ({ uid, enCours, consigne, onConsigneChange, onSubmit, onClose }) => {
  const { t } = useLang();
  return (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}
    onClick={(e) => e.stopPropagation()}
    className="flex flex-col gap-2.5 rounded-md border border-accent bg-accent-softer p-3"
  >
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={`rewrite-${uid}`} className="text-xs font-bold text-accent">
        {t.editors.rewriteTitle}
      </label>
      <button type="button" className="nn-icon-btn" onClick={onClose} aria-label={t.editors.closeRewriteAria}>
        ✕
      </button>
    </div>
    <div className="flex flex-wrap gap-2">
      <input
        id={`rewrite-${uid}`}
        type="text"
        className="nn-input flex-1 text-xs"
        value={consigne}
        onChange={(e) => onConsigneChange(e.target.value)}
        placeholder={t.editors.rewritePh}
        disabled={enCours}
        autoFocus
      />
      <button type="submit" className="nn-btn nn-btn-primary min-h-[38px] px-3.5 text-xs" disabled={enCours || !consigne.trim()}>
        {enCours ? t.editors.rewriteBusy : t.editors.rewriteApply}
      </button>
    </div>
    <div className="flex flex-wrap gap-1.5">
      {t.editors.rewriteSuggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          disabled={enCours}
          onClick={() => {
            onConsigneChange(suggestion);
            onSubmit(suggestion);
          }}
          className={CHIP_BTN_CLASS}
        >
          {suggestion}
        </button>
      ))}
    </div>
  </form>
  );
};
