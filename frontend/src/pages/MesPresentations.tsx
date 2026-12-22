import React from "react";
import { SlideCanvas } from "../SlideCanvas";
import { type HistoryEntry, type HistorySummary, type ModeOuverture } from "../types";
import { useLang } from "../i18n";

/** Page d'accueil : les présentations enregistrées, et le bouton pour en créer une. */
export const PagePresentations: React.FC<{
  revision: number;
  actifId: string | null;
  onCreer: () => Promise<void>;
  /** La présentation déjà ouverte : on y revient sans la relire, ses modifications en cours sont gardées. */
  onReprendre: (mode: ModeOuverture) => void;
  onOuvrir: (entry: HistoryEntry, mode: ModeOuverture) => Promise<void>;
  onSupprime: (id: string) => void;
}> = ({ revision, actifId, onCreer, onReprendre, onOuvrir, onSupprime }) => {
  const { lang, t } = useLang();
  const [items, setItems] = React.useState<HistorySummary[]>([]);
  const [chargement, setChargement] = React.useState(true);
  const [recherche, setRecherche] = React.useState("");
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [ouvertureId, setOuvertureId] = React.useState<string | null>(null);
  const [suppressionId, setSuppressionId] = React.useState<string | null>(null);

  const charger = React.useCallback(async () => {
    setChargement(true);
    setErreur(null);
    try {
      const rep = await fetch("/api/history");
      if (!rep.ok) throw new Error(t.history.errLoad);
      const data = await rep.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errLoad);
    } finally {
      setChargement(false);
    }
  }, [t.history.errLoad]);

  React.useEffect(() => {
    void charger();
  }, [charger, revision]);

  const formaterDate = (iso: string) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.toLocaleString(lang === "en" ? "en-US" : "fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const ouvrir = async (item: HistorySummary, mode: ModeOuverture) => {
    if (item.id === actifId) {
      onReprendre(mode);
      return;
    }
    setErreur(null);
    setOuvertureId(item.id);
    try {
      const rep = await fetch(`/api/history/${encodeURIComponent(item.id)}`);
      const data = await rep.json();
      if (!rep.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : t.history.errOpen);
      }
      await onOuvrir(data as HistoryEntry, mode);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errOpen);
    } finally {
      setOuvertureId(null);
    }
  };

  const supprimer = async (item: HistorySummary) => {
    if (!window.confirm(t.history.confirmDelete(item.title))) return;
    setErreur(null);
    setSuppressionId(item.id);
    try {
      const rep = await fetch(`/api/history/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!rep.ok) {
        const errJson = await rep.json().catch(() => ({}));
        throw new Error(typeof errJson.detail === "string" ? errJson.detail : t.history.errDelete);
      }
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      onSupprime(item.id);
      setToast(t.history.deletedToast(item.title));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : t.history.errDelete);
    } finally {
      setSuppressionId(null);
    }
  };

  const filtres = React.useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        (it.custom_theme_name || "").toLowerCase().includes(q),
    );
  }, [items, recherche]);

  return (
    <section className="flex flex-col gap-5">
      <div className="nn-page-head">
        <div>
          <h1 className="nn-page-title">{t.history.title}</h1>
          <p className="nn-page-subtitle">{t.history.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="nn-chip">{t.history.count(items.length)}</span>
          <button
            type="button"
            className="nn-btn nn-btn-secondary min-h-[40px] px-3.5 text-xs"
            disabled={chargement}
            onClick={() => void charger()}
          >
            {t.history.refresh}
          </button>
          {items.length > 0 && (
            <button
              type="button"
              className="nn-btn nn-btn-primary min-h-[40px] px-4 text-xs"
              onClick={() => void onCreer()}
            >
              {t.history.create}
            </button>
          )}
        </div>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded border border-danger bg-danger-soft px-4 py-3 text-sm text-danger-text">
          <span>{erreur}</span>
          <button type="button" className="nn-icon-btn" onClick={() => setErreur(null)} aria-label={t.head.closeError}>
            ✕
          </button>
        </div>
      )}

      {toast && (
        <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded border border-line bg-success-soft px-4 py-2.5 text-sm text-success-text">
          <span>{toast}</span>
          <button type="button" className="nn-icon-btn" onClick={() => setToast(null)} aria-label={t.head.closeToast}>
            ✕
          </button>
        </div>
      )}

      {items.length > 0 && (
        <div className="nn-card flex flex-wrap items-center gap-3 p-4">
          <label htmlFor="history-search" className="sr-only">
            {t.history.searchLabel}
          </label>
          <input
            id="history-search"
            type="search"
            className="nn-input flex-1 text-sm"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder={t.history.searchPlaceholder}
          />
        </div>
      )}

      {chargement && items.length === 0 ? (
        <div className="nn-card p-8 text-center text-sm text-ink-muted">{t.history.loading}</div>
      ) : items.length === 0 ? (
        <div className="nn-card flex flex-col items-center justify-center gap-3 p-10 text-center">
          <h2 className="m-0 text-base font-bold text-ink">{t.history.emptyTitle}</h2>
          <p className="m-0 max-w-md text-sm text-ink-muted">{t.history.emptyDesc}</p>
          <button type="button" className="nn-btn nn-btn-primary mt-1" onClick={() => void onCreer()}>
            {t.history.create}
          </button>
        </div>
      ) : filtres.length === 0 ? (
        <div className="nn-card p-8 text-center text-sm text-ink-muted">{t.history.noMatch}</div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtres.map((item) => {
            const estOuverte = actifId === item.id;
            const enOuverture = ouvertureId === item.id;
            const enSuppression = suppressionId === item.id;
            const labelPalette = item.custom_theme_name || t.styles[item.style]?.label || item.style;
            return (
              <article
                key={item.id}
                className={`nn-card flex flex-col gap-3 p-4 transition-colors ${
                  estOuverte ? "border-accent bg-accent-softer" : "bg-surface"
                }`}
              >
                <div className="overflow-hidden rounded border border-line">
                  <SlideCanvas
                    slide={item.preview_slide}
                    deckStyle={item.style}
                    customAccent={item.custom_accent ?? undefined}
                    customTheme={item.custom_theme ?? null}
                    subtitleFallback={item.subtitle}
                    footerText={item.footer_text}
                    footerImage={item.footer_image}
                    editable={false}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="m-0 truncate text-sm font-bold text-ink" title={item.title}>
                      {item.title}
                    </h2>
                    {estOuverte && <span className="nn-chip nn-chip-ia flex-none">{t.history.activeBadge}</span>}
                  </div>
                  {item.subtitle && (
                    <p className="m-0 truncate text-xs text-ink-muted" title={item.subtitle}>
                      {item.subtitle}
                    </p>
                  )}
                  <span className="text-[11px] text-ink-muted">{t.history.updatedAt(formaterDate(item.updated_at))}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="nn-chip">{t.step2.slidesCount(item.slide_count, item.appendix_count)}</span>
                  <span className="nn-chip">{item.duration_minutes} min</span>
                  <span className="nn-chip">{labelPalette}</span>
                  {item.audience_preset && (
                    <span className="nn-chip">{t.audiences[item.audience_preset].label}</span>
                  )}
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={enOuverture || enSuppression}
                      className="nn-btn nn-btn-primary min-h-[36px] px-3 text-xs"
                      onClick={() => void ouvrir(item, "studio")}
                    >
                      {enOuverture ? t.history.opening : t.history.openInStudio}
                    </button>
                    <button
                      type="button"
                      disabled={enOuverture || enSuppression}
                      className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs"
                      onClick={() => void ouvrir(item, "presenter")}
                    >
                      {t.history.present}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={enOuverture || enSuppression}
                    className="nn-btn nn-btn-secondary min-h-[36px] px-2.5 text-xs text-danger-text"
                    onClick={() => void supprimer(item)}
                  >
                    {enSuppression ? "…" : t.history.delete}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
