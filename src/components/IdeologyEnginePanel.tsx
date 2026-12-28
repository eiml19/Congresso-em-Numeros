'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { getKeyBills } from '@/services/parliamentApi';
import {
  ADVANCED_IDEOLOGY_PROFILES,
  AXIS_MAX,
  AXIS_METADATA,
  AXIS_MIN,
  IDEOLOGY_AXES,
  SIMPLE_IDEOLOGY_PRESETS,
  TWELVE_AXES_URL,
  describeAxisPosition,
  detectSimplePreset,
  formatAxisValue,
  getPresetLabel,
} from '@/lib/scoring';

interface IdeologyEnginePanelProps {
  compact?: boolean;
}

export function IdeologyEnginePanel({
  compact = false,
}: IdeologyEnginePanelProps) {
  const {
    ideologyProfile,
    activePreset,
    applyPreset,
    applyAdvancedProfile,
    updateAxis,
    userBillPositions,
    setBillPosition,
    clearBillPositions,
    openQuiz,
  } = useAppContext();
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeSimplePreset = detectSimplePreset(ideologyProfile);
  const keyBills = useMemo(() => getKeyBills(), []);
  const customBillCount = Object.keys(userBillPositions).length;

  return (
    <section
      aria-label="Motor de Match Ideológico"
      className="border-b border-[#DDD6C7] pb-6 dark:border-[#273649]"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-baseline lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                Perfil ideológico do leitor
              </h2>
              <span className="font-mono text-xs font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                [{getPresetLabel(activePreset)}]
              </span>
            </div>
            <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
              Altera apenas o{' '}
              <strong className="text-[#1A6B70] dark:text-[#3DA5AC]">Match</strong>{' '}
              (projetos-chave + 8 eixos). A{' '}
              <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
                Nota objetiva
              </strong>{' '}
              é fixa e idêntica para todos os cidadãos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <button
              type="button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#1B2430] underline decoration-[#94A3B8] underline-offset-4 hover:decoration-[#1B2430] dark:text-[#E8EDF2] dark:decoration-[#57606A] dark:hover:decoration-[#E8EDF2]"
            >
              <span>
                {showAdvanced
                  ? 'Ocultar personalização'
                  : customBillCount > 0
                    ? `Personalizar (12 correntes, 8 eixos e ${customBillCount} ${customBillCount === 1 ? 'projeto' : 'projetos'})`
                    : 'Personalizar (12 correntes, 8 eixos e projetos-chave)'}
              </span>
              {showAdvanced ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={openQuiz}
              className="cursor-pointer font-medium text-[#1A6B70] underline decoration-[#1A6B70]/40 underline-offset-4 hover:decoration-[#1A6B70] dark:text-[#3DA5AC] dark:decoration-[#3DA5AC]/40"
            >
              Responder quiz rápido
            </button>
          </div>
        </div>

        {/* Simple Mode: 5 Presets */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Presets ideológicos simples"
            className="inline-flex flex-wrap gap-1.5"
          >
            {SIMPLE_IDEOLOGY_PRESETS.map((option) => {
              const isSelected = activeSimplePreset === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => applyPreset(option.key)}
                  title={option.description}
                  className={`min-h-9 cursor-pointer rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[#1A6B70] bg-[#1A6B70] text-white dark:border-[#3DA5AC] dark:bg-[#1A6B70] dark:text-white'
                      : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:border-[#A8A29E] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:border-[#57606A] dark:hover:text-[#E8EDF2]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <a
            href={TWELVE_AXES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#57606A] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
          >
            <span>Quer mapear seu espectro com precisão?</span>
            <span className="font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]">
              Teste 12axes
            </span>
            <ExternalLink className="h-3 w-3 text-[#1A6B70] dark:text-[#3DA5AC]" />
          </a>
        </div>
      </div>

      {/* Advanced Mode */}
      {showAdvanced && (
        <div className="mt-6 space-y-6 border-t border-[#DDD6C7] pt-5 dark:border-[#273649]">
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                12 correntes pré-definidas
              </h3>
              <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                Selecione uma corrente para ajustar os 8 eixos automaticamente
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {ADVANCED_IDEOLOGY_PROFILES.map((item) => {
                const isSelected = activePreset === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => applyAdvancedProfile(item.key)}
                    className={`flex h-full cursor-pointer flex-col items-start rounded-sm border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#DDD6C7] border-l-4 border-l-[#1A6B70] bg-[#ECE7DC] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#1D2A3A]'
                        : 'border-[#DDD6C7] bg-[#FAF8F3] hover:bg-[#ECE7DC]/70 dark:border-[#273649] dark:bg-[#151F2B] dark:hover:bg-[#1D2A3A]'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="text-xs leading-snug font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        {item.label}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] font-medium tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                        {item.group}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#57606A] dark:text-[#94A3B8]">
                      {item.shortDescription}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                Ajuste fino nos 8 eixos (−3 a +3)
              </h3>
              <span className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                Cálculo de Match via distância L1 normalizada
              </span>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-4 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#273649] dark:bg-[#151F2B]">
              {IDEOLOGY_AXES.map((axis) => {
                const meta = AXIS_METADATA[axis];
                const value = ideologyProfile[axis];
                return (
                  <div key={axis} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`slider-${axis}-${compact ? 'c' : 'f'}`}
                        className="text-xs font-medium text-[#1B2430] dark:text-[#E8EDF2]"
                      >
                        {meta.label}
                      </label>
                      <span className="font-mono text-xs font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                        {formatAxisValue(value)}
                      </span>
                    </div>

                    <input
                      id={`slider-${axis}-${compact ? 'c' : 'f'}`}
                      type="range"
                      min={AXIS_MIN}
                      max={AXIS_MAX}
                      step={1}
                      value={value}
                      aria-valuetext={`${formatAxisValue(value)}: ${describeAxisPosition(axis, value)}`}
                      onChange={(e) => updateAxis(axis, Number(e.target.value))}
                      className="ideology-slider"
                    />

                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      <span>{meta.leftLabel}</span>
                      <span>{meta.rightLabel}</span>
                    </div>
                    <p className="text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      {describeAxisPosition(axis, value)}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Posição explícita nos Projetos-Chave */}
          <div>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="text-[11px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                  Sua posição nos Projetos-Chave ({keyBills.length})
                </h3>
                {customBillCount > 0 && (
                  <span className="font-mono text-[10px] font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
                    {customBillCount}{' '}
                    {customBillCount === 1
                      ? 'posição definida'
                      : 'posições definidas'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px]">
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  Marcar Concordo ou Discordo tem prioridade direta no Match
                </span>
                {customBillCount > 0 && (
                  <button
                    type="button"
                    onClick={clearBillPositions}
                    className="cursor-pointer font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                  >
                    Limpar posições
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {keyBills.map((bill) => {
                const explicit = userBillPositions[bill.id] ?? null;
                const axisLabel = AXIS_METADATA[bill.eixo].label;
                return (
                  <div
                    key={bill.id}
                    className={`flex flex-col justify-between gap-2.5 rounded-sm border p-3 sm:flex-row sm:items-center ${
                      explicit
                        ? 'border-[#1A6B70]/40 bg-[#ECE7DC]/70 dark:border-[#3DA5AC]/35 dark:bg-[#1D2A3A]'
                        : 'border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-semibold text-[#1A6B70] dark:text-[#3DA5AC]">
                          {bill.codigo}
                        </span>
                        <span className="text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                          · {axisLabel} · {bill.data}
                        </span>
                      </div>
                      <p
                        className="text-xs leading-snug font-medium text-[#1B2430] dark:text-[#E8EDF2]"
                        title={bill.resumo}
                      >
                        {bill.titulo}
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label={`Posição sobre ${bill.codigo}`}
                      className="inline-flex shrink-0 items-center overflow-hidden rounded border border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#0E151D]"
                    >
                      <button
                        type="button"
                        aria-pressed={explicit === 'SIM'}
                        onClick={() =>
                          setBillPosition(
                            bill.id,
                            explicit === 'SIM' ? null : 'SIM'
                          )
                        }
                        className={`cursor-pointer px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          explicit === 'SIM'
                            ? 'bg-[#1F7A54] text-white dark:bg-[#1F7A54] dark:text-[#DCFCE7]'
                            : 'text-[#57606A] hover:bg-[#ECE7DC] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:bg-[#1D2A3A] dark:hover:text-[#E8EDF2]'
                        }`}
                      >
                        Concordo
                      </button>
                      <button
                        type="button"
                        aria-pressed={explicit === null}
                        onClick={() => setBillPosition(bill.id, null)}
                        className={`cursor-pointer border-x border-[#DDD6C7] px-2 py-1.5 text-[11px] font-medium transition-colors dark:border-[#273649] ${
                          explicit === null
                            ? 'bg-[#ECE7DC] text-[#1B2430] dark:bg-[#1D2A3A] dark:text-[#E8EDF2]'
                            : 'text-[#57606A] hover:bg-[#ECE7DC] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:bg-[#1D2A3A]'
                        }`}
                      >
                        Neutro
                      </button>
                      <button
                        type="button"
                        aria-pressed={explicit === 'NAO'}
                        onClick={() =>
                          setBillPosition(
                            bill.id,
                            explicit === 'NAO' ? null : 'NAO'
                          )
                        }
                        className={`cursor-pointer px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          explicit === 'NAO'
                            ? 'bg-[#B33A3A] text-white dark:bg-[#7F1D1D] dark:text-[#FEE2E2]'
                            : 'text-[#57606A] hover:bg-[#ECE7DC] hover:text-[#1B2430] dark:text-[#94A3B8] dark:hover:bg-[#1D2A3A] dark:hover:text-[#E8EDF2]'
                        }`}
                      >
                        Discordo
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
