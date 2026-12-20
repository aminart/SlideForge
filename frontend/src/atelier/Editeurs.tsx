import React from "react";
import { MODELES_SVG_CUSTOM, MODELES_MERMAID, CHIP_BTN_CLASS } from "../outils";
import { type ChartDataItem, type Slide } from "../SlideCanvas";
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

/* ==================== Éditeur de données chiffrées (scale_bars / donut_metric / sparkline_trend) ==================== */

export const EditeurChartData: React.FC<{
  uid: string;
  slide: Slide;
  onChange: (patch: Partial<Slide>) => void;
  onClose?: () => void;
}> = ({ uid, slide, onChange, onClose }) => {
  const { t } = useLang();
  const items: ChartDataItem[] = slide.chart_data ?? [];
  const pct = Math.max(0, Math.min(100, slide.target_percent ?? 75));

  const majItem = (idx: number, patch: Partial<ChartDataItem>) => {
    const suivants = items.map((it, i) => {
      if (i !== idx) return it;
      const merged = { ...it, ...patch };
      if (patch.value !== undefined && (it.display_value === String(it.value) || !it.display_value)) {
        merged.display_value = String(patch.value);
      }
      return merged;
    });
    onChange({ chart_data: suivants });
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
          label: slide.layout === "sparkline_trend" ? `Q${num}` : t.editors.defaultItemLabel(num),
          value: 50,
          display_value: "50",
          highlight: false,
        },
      ],
    });
  };

  return (
    <div onClick={(e) => e.stopPropagation()} className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-accent">
          {slide.layout === "donut_metric"
            ? t.editors.donutTitle
            : slide.layout === "scale_bars"
              ? t.editors.barsTitle
              : t.editors.sparkTitle}
        </span>
        <div className="flex items-center gap-2">
          {slide.layout !== "donut_metric" && items.length < 8 && (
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
                className="nn-input col-span-5 py-1.5 text-xs"
                value={it.label}
                onChange={(e) => majItem(idx, { label: e.target.value })}
                placeholder={t.editors.labelPh}
              />
              <input
                type="number"
                step="any"
                aria-label={t.editors.valueAria(idx + 1)}
                className="nn-input col-span-3 py-1.5 font-mono text-xs"
                value={it.value}
                onChange={(e) => majItem(idx, { value: Number(e.target.value) || 0 })}
                placeholder={t.editors.valuePh}
              />
              <input
                type="text"
                aria-label={t.editors.displayAria(idx + 1)}
                className="nn-input col-span-2 py-1.5 font-mono text-xs"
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
