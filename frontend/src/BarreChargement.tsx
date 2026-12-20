import React from "react";
import { useLang } from "./i18n";

export type ModeChargement = "extraction" | "storyboard" | "rendu";

// Les trois passes de la génération, annoncées par /api/storyboard/stream.
export type EtapeGeneration = "plan" | "slides" | "relecture";
export const ETAPES_GENERATION: EtapeGeneration[] = ["plan", "slides", "relecture"];
// Part de la barre occupée par chaque passe (début, fin) et sa durée typique.
export const BANDES_ETAPES: Record<EtapeGeneration, { debut: number; fin: number; dureeMs: number }> = {
  plan: { debut: 4, fin: 28, dureeMs: 9000 },
  slides: { debut: 28, fin: 78, dureeMs: 22000 },
  relecture: { debut: 78, fin: 96, dureeMs: 12000 },
};

/** Lit le flux NDJSON de la génération : chaque étape est signalée, puis le storyboard (ou l'erreur) est renvoyé. */
export async function lireGenerationEnDirect(
  reponse: Response,
  onEtape: (etape: EtapeGeneration) => void,
): Promise<any> {  // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!reponse.ok || !reponse.body) {
    const donnees = await reponse.json().catch(() => ({}));
    throw new Error(typeof donnees.detail === "string" ? donnees.detail : "Could not generate slides.");
  }
  const lecteur = reponse.body.getReader();
  const decodeur = new TextDecoder();
  let tampon = "";
  for (;;) {
    const { value, done } = await lecteur.read();
    tampon += decodeur.decode(value ?? new Uint8Array(), { stream: !done });
    const lignes = tampon.split("\n");
    tampon = done ? "" : (lignes.pop() ?? "");
    for (const ligne of lignes) {
      if (!ligne.trim()) continue;
      const evenement = JSON.parse(ligne);
      if (ETAPES_GENERATION.includes(evenement.etape)) onEtape(evenement.etape);
      else if (typeof evenement.erreur === "string") throw new Error(evenement.erreur);
      else if (evenement.storyboard) return evenement.storyboard;
    }
    if (done) break;
  }
  throw new Error("Could not generate slides.");
}

export const DUREE_CHARGEMENT_MS: Record<ModeChargement, number> = {
  extraction: 4500,
  storyboard: 24000,
  rendu: 2500,
};

export const BarreChargement: React.FC<{
  mode: ModeChargement;
  etape?: EtapeGeneration | null;
  modeleIA?: string;
  onCancel?: () => void;
}> = ({ mode, etape, modeleIA, onCancel }) => {
  const { t } = useLang();
  const config = t.loading[mode];
  const dureeEstimeeMs = DUREE_CHARGEMENT_MS[mode];
  const [ecouleMs, setEcouleMs] = React.useState(0);
  // Moment où l'étape en cours a commencé, pour faire avancer la barre dans la part qui lui revient.
  const [debutEtapeMs, setDebutEtapeMs] = React.useState(0);
  const ecouleRef = React.useRef(0);
  ecouleRef.current = ecouleMs;
  React.useEffect(() => {
    setDebutEtapeMs(ecouleRef.current);
  }, [etape]);
  const conteneurRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    conteneurRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const debut = Date.now();
    setEcouleMs(0);
    const id = window.setInterval(() => {
      setEcouleMs(Date.now() - debut);
    }, 150);
    return () => window.clearInterval(id);
  }, [mode]);

  const bande = etape ? BANDES_ETAPES[etape] : null;
  const pourcentage = bande
    ? Math.round(
        bande.debut +
          (bande.fin - bande.debut) * (1 - Math.exp((-2.2 * (ecouleMs - debutEtapeMs)) / bande.dureeMs)),
      )
    : Math.min(94, Math.round(8 + 86 * (1 - Math.exp((-2.2 * ecouleMs) / dureeEstimeeMs))));
  const indexPhase = Math.min(config.phases.length - 1, Math.floor((pourcentage / 95) * config.phases.length));
  const secondes = Math.floor(ecouleMs / 1000);
  const messagePhase = etape
    ? t.loading.steps[etape].detail
    : secondes >= 30 && mode === "storyboard"
      ? t.loading.longAiNote
      : config.phases[indexPhase];
  const indexEtape = etape ? ETAPES_GENERATION.indexOf(etape) : -1;

  return (
    <div ref={conteneurRef} className="nn-card flex flex-col gap-3 border-accent bg-accent-softer p-5" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
          <span className="text-sm font-bold text-ink">{config.titre}</span>
          {mode === "storyboard" && modeleIA && <span className="nn-chip nn-chip-ia">{modeleIA}</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-ink-muted">{secondes} s</span>
          <span className="font-mono text-xs font-bold text-accent">{pourcentage} %</span>
          {onCancel && (
            <button type="button" className="nn-btn nn-btn-secondary min-h-[36px] px-3 text-xs" onClick={onCancel}>
              {t.loading.cancel}
            </button>
          )}
        </div>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-3"
        role="progressbar"
        aria-label={config.titre}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pourcentage}
      >
        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${pourcentage}%` }} />
      </div>

      {mode === "storyboard" && etape && (
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t.loading.stepsLabel}>
          {ETAPES_GENERATION.map((e, i) => {
            const statut = i < indexEtape ? "fait" : i === indexEtape ? "en-cours" : "a-venir";
            return (
              <li
                key={e}
                aria-current={statut === "en-cours" ? "step" : undefined}
                className={`nn-chip ${statut === "en-cours" ? "nn-chip-ia" : ""} ${statut === "a-venir" ? "opacity-60" : ""}`}
              >
                {statut === "fait" ? "✓" : `${i + 1}.`} {t.loading.steps[e].label}
              </li>
            );
          })}
        </ol>
      )}

      <p className="m-0 text-xs text-ink-muted">{messagePhase}</p>
    </div>
  );
};
