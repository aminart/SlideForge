import React from "react";
import { exempleDeSlide, FAMILLES_LAYOUTS } from "../exemplesMiseEnPage";
import { useLang } from "../i18n";
import { SlideCanvas, type CustomTheme, type DeckStyle, type SlideLayout, type SlideTheme } from "../SlideCanvas";
import { Icone } from "./Petits";

/** Choix de la mise en page en vignettes, dessinées avec les couleurs et les polices de la présentation. */
export const ChoixMiseEnPage: React.FC<{
  layout: SlideLayout;
  theme: SlideTheme;
  deckStyle: DeckStyle;
  customAccent: string;
  customTheme: CustomTheme | null;
  onChoisir: (layout: SlideLayout) => void;
}> = ({ layout, theme, deckStyle, customAccent, customTheme, onChoisir }) => {
  const { lang, t } = useLang();
  const dialogueRef = React.useRef<HTMLDialogElement | null>(null);
  const [ouvert, setOuvert] = React.useState(false);

  React.useEffect(() => {
    if (!ouvert) return;
    dialogueRef.current?.showModal();
    dialogueRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [ouvert]);

  const fermer = () => dialogueRef.current?.close();

  return (
    <>
      <button type="button" className="nn-btn nn-btn-secondary" aria-haspopup="dialog" onClick={() => setOuvert(true)}>
        <span className="text-ink-muted">{t.ui.layoutLabel}</span>
        {t.layouts[layout]}
        <Icone nom="chevronBas" taille={14} />
      </button>
      {ouvert && (
        <dialog
          ref={dialogueRef}
          aria-labelledby="titre-mises-en-page"
          className="nn-card m-auto max-h-[88vh] w-[min(1080px,94vw)] overflow-y-auto p-0 text-ink-body backdrop:bg-black/50"
          onClose={() => setOuvert(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) fermer();
          }}
        >
          <div className="flex flex-col gap-6 p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="titre-mises-en-page" className="m-0 text-[19px] font-bold text-ink">
                  {t.layoutPicker.title}
                </h2>
                <p className="m-0 mt-1 text-sm text-ink-muted">{t.layoutPicker.subtitle}</p>
              </div>
              <button type="button" className="nn-icon-btn" aria-label={t.layoutPicker.close} onClick={fermer}>
                <Icone nom="fermer" />
              </button>
            </div>
            {FAMILLES_LAYOUTS.map((famille) => (
              <section key={famille.id} className="flex flex-col gap-3">
                <h3 className="m-0 text-sm font-bold text-ink">{t.layoutPicker.families[famille.id]}</h3>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {famille.layouts.map((l) => {
                    const actif = l === layout;
                    return (
                      <button
                        key={l}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => {
                          if (!actif) onChoisir(l);
                          fermer();
                        }}
                        className="group flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none block w-full rounded-xl border-2 ${
                            actif ? "border-accent" : "border-line group-hover:border-line-strong"
                          }`}
                        >
                          <SlideCanvas
                            slide={exempleDeSlide(l, theme, lang)}
                            deckStyle={deckStyle}
                            customAccent={customAccent}
                            customTheme={customTheme}
                            editable={false}
                          />
                        </span>
                        <span className={`text-sm font-medium ${actif ? "text-accent" : "text-ink"}`}>
                          {t.layouts[l]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </dialog>
      )}
    </>
  );
};
