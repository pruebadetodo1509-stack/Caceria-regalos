import { useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Dices,
  Download,
  Flame,
  Printer,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { encodeClueQr, encodeGrinchQr, encodeSurpriseQr } from '../game/codec';
import {
  GRINCH_DEFAULT_CHALLENGES,
  SAMPLE_CLUES,
  TOTAL_CLUES,
  checkValidClueDrafts,
} from '../game/rules';
import type { ClueDraft, GrinchConfig } from '../game/types';
import {
  type PrintableQrItem,
  downloadQrSheetPng,
  renderQrDataUrl,
} from '../utils/qrGenerator';

interface QrCreatorViewProps {
  clues: ClueDraft[];
  grinchConfig: GrinchConfig;
  onCluesChange: (next: ClueDraft[]) => void;
  onGrinchChange: (next: GrinchConfig) => void;
  onTestAlarm: () => void;
  onResetLocal: () => void;
  onToast: (msg: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QrCreatorView({
  clues,
  grinchConfig,
  onCluesChange,
  onGrinchChange,
  onTestAlarm,
  onResetLocal,
  onToast,
}: QrCreatorViewProps) {
  const [includeGrinch, setIncludeGrinch] = useState(true);
  const [surpriseBoxCount, setSurpriseBoxCount] = useState(2);
  const [generated, setGenerated] = useState<PrintableQrItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<boolean[]>([false, false, false, false]);
  const generatedRef = useRef<HTMLDivElement | null>(null);

  const updateClue = (idx: number, patch: Partial<ClueDraft>) => {
    onCluesChange(clues.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
    if (validationMsg) setValidationMsg(null);
  };

  const updateOption = (clueIdx: number, optIdx: number, value: string) => {
    onCluesChange(
      clues.map((c, i) => {
        if (i !== clueIdx) return c;
        const o = [...c.o] as [string, string, string, string];
        o[optIdx] = value;
        return { ...c, o };
      })
    );
    if (validationMsg) setValidationMsg(null);
  };

  const loadSampleClues = () => {
    onCluesChange(
      SAMPLE_CLUES.map((c) => ({ q: c.q, o: [...c.o] as [string, string, string, string], c: c.c }))
    );
    setValidationMsg(null);
    onToast('6 pistas navideñas de ejemplo cargadas.');
  };

  const handleClearAll = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    setConfirmClear(false);
    onCluesChange(Array.from({ length: TOTAL_CLUES }, () => ({ q: '', o: ['', '', '', ''], c: -1 })));
    setGenerated([]);
    onToast('Preguntas borradas.');
  };

  const handleResetLocal = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    setConfirmReset(false);
    onResetLocal();
  };

  const handleGenerate = async () => {
    const check = checkValidClueDrafts(clues);
    if (!check.valid) {
      setValidationMsg(
        `Revisa la Pista ${check.firstInvalidIndex + 1}: falta la pregunta, alguna opción o marcar la correcta.`
      );
      return;
    }
    setValidationMsg(null);
    setIsGenerating(true);
    try {
      const items: PrintableQrItem[] = [];
      for (let i = 0; i < TOTAL_CLUES; i++) {
        const draft = clues[i];
        const payload = encodeClueQr({ i: i + 1, c: draft.c, q: draft.q, o: draft.o });
        const dataUrl = await renderQrDataUrl(payload);
        items.push({
          id: `clue-${i + 1}`,
          label: `Pista ${i + 1}`,
          subtitle: draft.q,
          payload,
          accentHex: '#163b2e',
          dataUrl,
        });
      }

      if (includeGrinch && grinchConfig.r.trim()) {
        const payload = encodeGrinchQr({
          x: Math.floor(Date.now() / 1000),
          s: grinchConfig.s,
          m: grinchConfig.r,
        });
        const dataUrl = await renderQrDataUrl(payload);
        items.push({
          id: 'grinch-bonus',
          label: 'Reto del Grinch',
          subtitle: `Opcional · ${grinchConfig.s}s (+1 comodín)`,
          payload,
          accentHex: '#2f7d32',
          dataUrl,
        });
      }

      const stamp = Date.now().toString(36);
      for (let b = 0; b < surpriseBoxCount; b++) {
        const payload = encodeSurpriseQr({
          id: `box-${b + 1}-${stamp}`,
          ev: 'santa',
          s: 10,
          m: '¡Encontraste una Caja Sorpresa aleatoria!',
        });
        const dataUrl = await renderQrDataUrl(payload);
        items.push({
          id: `box-${b + 1}`,
          label: `Caja Sorpresa ${b + 1}`,
          subtitle: 'Da 1 giro aleatorio en la ruleta',
          payload,
          accentHex: '#d99716',
          dataUrl,
        });
      }

      setGenerated(items);
      onToast(`${items.length} códigos QR listos para imprimir.`);
      window.setTimeout(() => {
        generatedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch {
      onToast('No se pudieron generar los códigos QR.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadPng = async () => {
    try {
      await downloadQrSheetPng(generated, 'caceria-regalos-nochebuena-qr.png');
      onToast('Hoja PNG descargada.');
    } catch {
      onToast('Error al exportar la hoja PNG.');
    }
  };

  const CHECK_ITEMS = [
    'Imprimir y recortar las 6 pistas',
    'Esconder los códigos QR del 1 al 6',
    'Probar la alarma en cada teléfono',
    'Confirmar que todos están en la misma sala',
  ];

  return (
    <div className="space-y-4">
      <div className="festive-card rounded-3xl p-4 space-y-4 no-print">
        <div>
          <h2 className="font-display text-3xl font-bold leading-none">
            Generador de QR
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-1">
            Compatible con tus códigos <code className="font-mono">N1.</code> anteriores.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={loadSampleClues}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#1f5a43] hover:bg-[#184835] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            Cargar ejemplo
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            className={`py-2.5 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
              confirmClear ? 'bg-[#b3202f] text-white' : 'festive-muted'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            {confirmClear ? 'Confirmar' : 'Borrar todas'}
          </button>
        </div>

        <div className="space-y-3">
          {clues.map((clue, idx) => (
            <div key={idx} className="festive-muted rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-bold text-[#d99716] leading-none">
                  Pista {idx + 1}
                </span>
                <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  {clue.c >= 0 ? `Correcta: ${OPTION_LETTERS[clue.c]}` : 'Marca la correcta'}
                </span>
              </div>

              <textarea
                id={`clue-q-${idx}`}
                rows={2}
                value={clue.q}
                onChange={(e) => updateClue(idx, { q: e.target.value })}
                placeholder={`Pregunta de la pista ${idx + 1}`}
                aria-label={`Pregunta de la pista ${idx + 1}`}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm resize-none leading-snug"
              />

              <div className="space-y-1.5">
                {clue.o.map((opt, optIdx) => {
                  const isCorrect = clue.c === optIdx;
                  return (
                    <div key={optIdx} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateClue(idx, { c: optIdx })}
                        aria-label={`Marcar opción ${OPTION_LETTERS[optIdx]} como correcta en pista ${idx + 1}`}
                        className={`w-8 h-8 rounded-lg border text-xs font-bold shrink-0 transition-colors ${
                          isCorrect
                            ? 'bg-[#1f5a43] border-[#1f5a43] text-white'
                            : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {OPTION_LETTERS[optIdx]}
                      </button>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => updateOption(idx, optIdx, e.target.value)}
                        placeholder={`Opción ${OPTION_LETTERS[optIdx]}`}
                        aria-label={`Opción ${OPTION_LETTERS[optIdx]} de la pista ${idx + 1}`}
                        className="flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="festive-muted rounded-2xl p-3.5 space-y-2.5">
          <label className="flex items-center gap-2 cursor-pointer font-semibold text-sm">
            <input
              type="checkbox"
              checked={includeGrinch}
              onChange={(e) => setIncludeGrinch(e.target.checked)}
              className="w-4 h-4 accent-[#2f7d32]"
            />
            <Flame className="w-4 h-4 text-[#2f7d32]" />
            Incluir QR del Reto del Grinch
          </label>
          {includeGrinch && (
            <div className="space-y-2">
              <input
                type="text"
                value={grinchConfig.r}
                onChange={(e) => onGrinchChange({ ...grinchConfig, r: e.target.value })}
                placeholder="Describe el reto en persona"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              />
              <div className="flex items-center gap-2">
                <label htmlFor="grinch-sec" className="text-xs text-[var(--ink-muted)]">
                  Segundos:
                </label>
                <input
                  id="grinch-sec"
                  type="number"
                  min={5}
                  max={60}
                  value={grinchConfig.s}
                  onChange={(e) =>
                    onGrinchChange({
                      ...grinchConfig,
                      s: Math.max(5, Math.min(60, Number(e.target.value) || 15)),
                    })
                  }
                  className="w-16 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next =
                      GRINCH_DEFAULT_CHALLENGES[
                        Math.floor(Math.random() * GRINCH_DEFAULT_CHALLENGES.length)
                      ];
                    onGrinchChange({ ...grinchConfig, r: next });
                  }}
                  className="ml-auto text-xs font-semibold text-[#1f5a43] dark:text-[#6fd3a7] hover:underline"
                >
                  Cambiar reto
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="festive-muted rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-semibold text-sm">
              <Dices className="w-4 h-4 text-[#d99716]" />
              QR extra de Caja Sorpresa
            </span>
            <select
              aria-label="Cantidad de QR de Caja Sorpresa"
              value={surpriseBoxCount}
              onChange={(e) => setSurpriseBoxCount(Number(e.target.value))}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs font-semibold"
            >
              <option value={0}>Ninguno</option>
              <option value={1}>1 extra</option>
              <option value={2}>2 extras</option>
              <option value={3}>3 extras</option>
              <option value={4}>4 extras</option>
            </select>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
            Opcional: cada QR sorpresa da un giro aleatorio extra en la ruleta.
          </p>
        </div>

        {validationMsg && (
          <p className="text-xs font-semibold text-[#b3202f] dark:text-[#ff9aa4]" role="alert">
            {validationMsg}
          </p>
        )}

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="btn-sheen w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#c82636] to-[#9b1a27] hover:from-[#b6202f] hover:to-[#891521] text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(179,32,47,0.38)] border border-[#f5c542]/25 active:scale-[0.98] transition-all"
        >
          <QrCode className="w-5 h-5" />
          {isGenerating ? 'Generando...' : 'Generar los QR'}
        </button>

        {generated.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#1f5a43] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Guardar PNG
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 px-3 rounded-xl festive-muted text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
          </div>
        )}
      </div>

      {generated.length > 0 && (
        <div ref={generatedRef} className="space-y-3 scroll-mt-16">
          <h3 className="font-display text-2xl font-bold no-print">
            Códigos generados ({generated.length})
          </h3>
          <div className="print-grid grid grid-cols-1 gap-3">
            {generated.map((item) => (
              <div
                key={item.id}
                className="print-card bg-white text-[#1a1206] rounded-2xl border-2 p-4 flex flex-col items-center text-center shadow-sm"
                style={{ borderColor: item.accentHex }}
              >
                <p
                  className="font-display text-2xl font-bold leading-tight"
                  style={{ color: item.accentHex }}
                >
                  {item.label}
                </p>
                <p className="text-xs text-[#5b4636] mt-0.5 line-clamp-2">{item.subtitle}</p>
                <img
                  src={item.dataUrl}
                  alt={`Código QR ${item.label}`}
                  className="w-44 h-44 object-contain my-2"
                />
                <p className="text-[10px] font-mono text-[#655040] break-all line-clamp-1 max-w-full no-print">
                  {item.payload}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="festive-card rounded-3xl p-4 space-y-2.5 no-print">
        <h3 className="font-display text-2xl font-bold">Lista antes de empezar</h3>
        <div className="space-y-1.5">
          {CHECK_ITEMS.map((label, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setChecklist((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
              className="w-full flex items-center gap-2.5 text-left py-1 text-xs"
            >
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  checklist[idx]
                    ? 'bg-[#1f5a43] border-[#1f5a43] text-white'
                    : 'border-[var(--border)]'
                }`}
              >
                {checklist[idx] && <Check className="w-3.5 h-3.5" />}
              </span>
              <span className={checklist[idx] ? 'line-through opacity-60' : ''}>{label}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2 pt-2 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={onTestAlarm}
            className="flex-1 py-2.5 rounded-xl bg-[#d99716] text-[#1a1206] font-bold text-xs inline-flex items-center justify-center gap-1.5"
          >
            <BellRing className="w-4 h-4" />
            Probar alarma
          </button>
          <button
            type="button"
            onClick={handleResetLocal}
            className={`flex-1 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
              confirmReset ? 'bg-[#b3202f] text-white' : 'festive-muted'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {confirmReset ? 'Confirmar' : 'Reiniciar'}
          </button>
        </div>
      </div>
    </div>
  );
}
