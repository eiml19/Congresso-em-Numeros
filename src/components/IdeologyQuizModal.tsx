'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ExternalLink, X } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import {
  AXIS_METADATA,
  QUIZ_QUESTIONS,
  TWELVE_AXES_URL,
  formatAxisValue,
} from '@/lib/scoring';
import { IdeologyProfile } from '@/types/parliament';

export function IdeologyQuizModal() {
  const {
    isQuizOpen,
    closeQuiz,
    ideologyProfile,
    setIdeologyProfile,
    showToast,
  } = useAppContext();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<IdeologyProfile>(ideologyProfile);

  useEffect(() => {
    if (isQuizOpen) {
      setDraft({ ...ideologyProfile });
      setStep(0);
    }
  }, [isQuizOpen, ideologyProfile]);

  useEffect(() => {
    if (!isQuizOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeQuiz();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isQuizOpen, closeQuiz]);

  if (!isQuizOpen) return null;

  const question = QUIZ_QUESTIONS[step];
  const progressPct = ((step + 1) / QUIZ_QUESTIONS.length) * 100;
  const isLastStep = step === QUIZ_QUESTIONS.length - 1;
  const currentValue = draft[question.axis];

  const handleApply = () => {
    setIdeologyProfile(draft);
    closeQuiz();
    showToast('Perfil ideológico aplicado. O Match foi recalculado.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-[#1B2430]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeQuiz();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DDD6C7] px-6 py-4 dark:border-[#273649]">
          <div>
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
              Quiz de posicionamento · Eixo {step + 1} de {QUIZ_QUESTIONS.length}
            </p>
            <h2
              id="quiz-modal-title"
              className="mt-1 font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]"
            >
              {AXIS_METADATA[question.axis].label}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeQuiz}
            aria-label="Fechar quiz"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-[#57606A] hover:bg-[#E8EDF2] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:bg-[#1D2A3A] dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Thin progress line */}
        <div
          role="progressbar"
          aria-label="Progresso do quiz"
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={QUIZ_QUESTIONS.length}
          className="h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]"
        >
          <div
            className="h-full bg-[#1A6B70] transition-all duration-200 dark:bg-[#3DA5AC]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <h3 className="text-base font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            {question.prompt}
          </h3>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            {question.context}
          </p>

          <div className="mt-4 space-y-2">
            {question.options.map((opt) => {
              const selected = currentValue === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      [question.axis]: opt.value,
                    }))
                  }
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-sm border px-3.5 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[#DDD6C7] border-l-4 border-l-[#1A6B70] bg-[#E8EDF2] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#1D2A3A]'
                      : 'border-[#DDD6C7] bg-[#FAF8F3] hover:bg-[#FAFAFA] dark:border-[#273649] dark:bg-[#0E151D] dark:hover:bg-[#1D2A3A]'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex w-8 shrink-0 justify-center font-mono text-xs font-semibold tabular-nums ${
                      selected
                        ? 'text-[#1A6B70] dark:text-[#3DA5AC]'
                        : 'text-[#57606A] dark:text-[#94A3B8]'
                    }`}
                  >
                    {formatAxisValue(opt.value)}
                  </span>
                  <span className="flex-1 text-sm leading-snug text-[#1B2430] dark:text-[#E8EDF2]">
                    {opt.label}
                  </span>
                  {selected && (
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]" />
                  )}
                </button>
              );
            })}
          </div>

          <a
            href={TWELVE_AXES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex items-center justify-between gap-3 border-t border-b border-[#DDD6C7] bg-[#ECE7DC] px-3 py-2.5 text-xs text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
          >
            <span>
              Para um mapeamento político mais extenso (12 eixos), recomendamos o{' '}
              <strong className="font-semibold text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]">
                teste 12axes
              </strong>
              .
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#1A6B70] dark:text-[#3DA5AC]" />
          </a>

          <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {QUIZ_QUESTIONS.map((q, idx) => (
              <button
                key={q.axis}
                type="button"
                onClick={() => setStep(idx)}
                className={`cursor-pointer rounded-sm border px-2.5 py-1.5 text-left ${
                  idx === step
                    ? 'border-[#1A6B70] bg-[#E8EDF2] dark:border-[#3DA5AC] dark:bg-[#1D2A3A]'
                    : 'border-[#DDD6C7] bg-[#FAF8F3] hover:bg-[#FAFAFA] dark:border-[#273649] dark:bg-[#0E151D] dark:hover:bg-[#1D2A3A]'
                }`}
              >
                <div className="truncate text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                  {AXIS_METADATA[q.axis].label}
                </div>
                <div className="font-mono text-xs font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                  {formatAxisValue(draft[q.axis])}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#DDD6C7] bg-[#ECE7DC] px-6 py-3 dark:border-[#273649] dark:bg-[#0E151D]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs font-medium text-[#1B2430] hover:bg-[#E8EDF2] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Anterior</span>
          </button>

          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#1B2430] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1D2A3A] dark:bg-[#E8EDF2] dark:text-[#0E151D]"
            >
              <span>Próxima</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#1A6B70] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#145559]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Aplicar ao Ranking</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
