'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Info,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import type {
  LiveVoteDetail,
  LiveVoteIndividual,
  LiveVoteListItem,
} from '@/lib/liveVotesClient';
import { formatFormalOrientationLabel } from '@/lib/voteAlignment';
import { getHouseLabel, getVoteLabel } from '@/lib/scoring';
import type { FormalOrientationValue, HouseType } from '@/types/parliament';

interface VoteDetailModalProps {
  target: {
    casa: HouseType;
    id: string;
    preview?: LiveVoteListItem;
  } | null;
  onClose: () => void;
}

function formatIsoDateBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function OrientationChip({
  value,
  raw,
}: {
  value: FormalOrientationValue | null;
  raw: string;
}) {
  const label = value ? formatFormalOrientationLabel(value) : raw;
  if (value === 'SIM') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#1A6B70]/35 bg-[#1A6B70]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1A6B70] dark:border-[#3DA5AC]/35 dark:bg-[#3DA5AC]/15 dark:text-[#52B8BF]">
        {label}
      </span>
    );
  }
  if (value === 'NAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B33A3A]/30 bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
        {label}
      </span>
    );
  }
  if (value === 'OBSTRUCAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-semibold text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-2 py-0.5 text-[10px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
      {label}
    </span>
  );
}

function IndividualVoteBadge({ voto }: { voto: LiveVoteIndividual }) {
  const norm = voto.votoNormalizado;
  const label =
    norm === 'VOTO_SECRETO'
      ? 'Votou (secreto)'
      : norm === 'OUTRO'
        ? voto.votoRaw
        : getVoteLabel(norm);

  if (norm === 'SIM') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#1A6B70]/35 bg-[#1A6B70]/10 px-2 py-0.5 text-[11px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/35 dark:bg-[#3DA5AC]/12 dark:text-[#52B8BF]">
        {label}
      </span>
    );
  }
  if (norm === 'NAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B33A3A]/30 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
        {label}
      </span>
    );
  }
  if (norm === 'OBSTRUCAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/60 dark:text-[#FDE68A]">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-2 py-0.5 text-[11px] font-medium text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
      {label}
    </span>
  );
}

export function VoteDetailModal({ target, onClose }: VoteDetailModalProps) {
  const [detail, setDetail] = useState<LiveVoteDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [partyFilter, setPartyFilter] = useState('TODOS');
  const [voteFilter, setVoteFilter] = useState('todos');

  useEffect(() => {
    if (!target) {
      setDetail(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setDetail(null);
    setSearch('');
    setPartyFilter('TODOS');
    setVoteFilter('todos');

    fetch(`/api/votacoes/${target.casa}/${encodeURIComponent(target.id)}`)
      .then(async (res) => {
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            body.error || 'Não foi possível carregar os detalhes desta votação.'
          );
        }
        return (await res.json()) as LiveVoteDetail;
      })
      .then((json) => {
        if (!cancelled) {
          setDetail(json);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao consultar a API oficial.'
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, [target, onClose]);

  const parties = useMemo(() => {
    if (!detail) return [];
    return Array.from(new Set(detail.votos.map((v) => v.partido)))
      .filter((p) => p && p !== '—')
      .sort();
  }, [detail]);

  const filteredVotes = useMemo(() => {
    if (!detail) return [];
    const q = search
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return detail.votos.filter((v) => {
      if (partyFilter !== 'TODOS' && v.partido !== partyFilter) return false;
      if (voteFilter !== 'todos' && v.votoNormalizado !== voteFilter) {
        return false;
      }
      if (q) {
        const hay = `${v.nome} ${v.partido} ${v.uf}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [detail, search, partyFilter, voteFilter]);

  if (!target) return null;

  const headerData = detail ?? target.preview;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Detalhes da votação nominal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E151D]/70 p-3 backdrop-blur-[1px] sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] shadow-xl dark:border-[#273649] dark:bg-[#151F2B]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DDD6C7] bg-[#ECE7DC]/70 px-4 py-3.5 sm:px-6 dark:border-[#273649] dark:bg-[#1D2A3A]">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span
                className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
                  target.casa === 'camara'
                    ? 'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
                    : 'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]'
                }`}
              >
                {getHouseLabel(target.casa)}
              </span>
              {headerData?.data && (
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  {formatIsoDateBr(headerData.data)}
                </span>
              )}
              {headerData?.orgao && (
                <span className="text-[#57606A] dark:text-[#94A3B8]">
                  · {headerData.orgao}
                </span>
              )}
              {headerData?.aprovacao === true && (
                <span className="rounded-sm border border-[#1B6B4A]/35 bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B6B4A] dark:border-[#3FB984]/35 dark:bg-[#064E3B]/40 dark:text-[#3FB984]">
                  Aprovada
                </span>
              )}
              {headerData?.aprovacao === false && (
                <span className="rounded-sm border border-[#B33A3A]/35 bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/50 dark:text-[#DF6A6A]">
                  Rejeitada
                </span>
              )}
              {headerData?.secreta && (
                <span className="rounded-sm border border-[#B4761C]/35 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#92400E] dark:border-[#DF9F45]/35 dark:bg-[#451A03]/50 dark:text-[#FDE68A]">
                  Votação secreta
                </span>
              )}
            </div>
            <h2 className="font-serif text-lg leading-snug font-semibold text-[#1B2430] sm:text-xl dark:text-[#E8EDF2]">
              {headerData?.titulo || `Votação ${target.id}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes da votação"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded border border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {headerData?.descricao && (
            <p className="text-sm leading-relaxed text-[#1B2430] dark:text-[#E8EDF2]">
              {headerData.descricao}
            </p>
          )}
          {headerData?.ementa &&
            headerData.ementa !== headerData.descricao && (
              <p className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/45 px-3 py-2 text-xs leading-relaxed text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
                <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                  Ementa:
                </strong>{' '}
                {headerData.ementa}
              </p>
            )}

          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#57606A] dark:text-[#94A3B8]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Consultando registro oficial sob demanda…</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-sm border border-[#B33A3A]/35 bg-[#FEF2F2] px-3.5 py-3 text-xs text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/50 dark:text-[#FECACA]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>{error}</div>
            </div>
          )}

          {detail && (
            <>
              {/* Tally KPIs + Official link */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-sm border border-[#1A6B70]/25 bg-[#1A6B70]/[0.06] px-3 py-2 text-center">
                    <p className="font-serif text-xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                      {detail.tally.sim}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Sim
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#B33A3A]/25 bg-[#FEF2F2] px-3 py-2 text-center dark:border-[#DF6A6A]/25 dark:bg-[#450A0A]/40">
                    <p className="font-serif text-xl font-semibold text-[#B33A3A] tabular-nums dark:text-[#DF6A6A]">
                      {detail.tally.nao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Não
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/60 px-3 py-2 text-center dark:border-[#273649] dark:bg-[#0E151D]/60">
                    <p className="font-serif text-xl font-semibold text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                      {detail.tally.abstencao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Abstenção
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#B4761C]/25 bg-[#FFFBEB] px-3 py-2 text-center dark:border-[#DF9F45]/25 dark:bg-[#451A03]/40">
                    <p className="font-serif text-xl font-semibold text-[#92400E] tabular-nums dark:text-[#FDE68A]">
                      {detail.tally.obstrucao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Obstrução
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <a
                  href={detail.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-[#1A6B70]/40 bg-[#FAF8F3] px-3 py-1.5 font-medium text-[#1A6B70] hover:bg-[#E3F1F1] dark:border-[#3DA5AC]/40 dark:bg-[#0E151D] dark:text-[#3DA5AC]"
                >
                  <span>Abrir registro oficial ({getHouseLabel(detail.casa)})</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                {detail.proposicoesAfetadas[0]?.url && (
                  <a
                    href={detail.proposicoesAfetadas[0].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 font-medium text-[#1A3A5C] hover:bg-[#ECE7DC] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#7DA6D2]"
                  >
                    <span>Ficha de {detail.proposicoesAfetadas[0].codigo}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>

              {/* Orientações formais das lideranças */}
              <div className="space-y-2 border-t border-[#DDD6C7] pt-4 dark:border-[#273649]">
                <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                  Orientações formais das lideranças
                </h3>
                {!detail.orientacoesDisponiveis ? (
                  <p className="flex items-start gap-2 rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/50 px-3 py-2 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      A API oficial do Senado Federal não disponibiliza
                      orientações formais de liderança ou de Governo.
                    </span>
                  </p>
                ) : detail.orientacoes.length === 0 ? (
                  <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                    Nenhuma orientação formal registrada para esta votação na
                    API da Câmara.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {detail.orientacoes.map((o, idx) => (
                      <div
                        key={`${o.bancada}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 text-[11px] dark:border-[#273649] dark:bg-[#0E151D]"
                      >
                        <span className="font-mono font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {o.bancada}
                        </span>
                        <OrientationChip
                          value={o.orientacaoNormalizada}
                          raw={o.orientacaoRaw}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Votos nominais */}
              <div className="space-y-3 border-t border-[#DDD6C7] pt-4 dark:border-[#273649]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                    Votos nominais ({filteredVotes.length}/{detail.votos.length})
                  </h3>
                </div>

                {detail.votos.length === 0 ? (
                  <p className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/45 px-3 py-3 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
                    Esta votação não possui lista nominal aberta (pode ter sido
                    votação simbólica ou ainda estar em processamento pela Casa).
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 sm:flex-initial">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
                        />
                        <input
                          type="search"
                          aria-label="Buscar parlamentar nos votos nominais"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Buscar nome, partido ou UF..."
                          className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] py-1.5 pr-3 pl-8 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none sm:w-56 dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
                        />
                      </div>
                      <select
                        aria-label="Filtrar por partido"
                        value={partyFilter}
                        onChange={(e) => setPartyFilter(e.target.value)}
                        className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
                      >
                        <option value="TODOS">Todos os partidos</option>
                        {parties.map((pt) => (
                          <option key={pt} value={pt}>
                            {pt}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Filtrar por voto"
                        value={voteFilter}
                        onChange={(e) => setVoteFilter(e.target.value)}
                        className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
                      >
                        <option value="todos">Todos os votos</option>
                        <option value="SIM">Sim</option>
                        <option value="NAO">Não</option>
                        <option value="ABSTENCAO">Abstenção</option>
                        <option value="OBSTRUCAO">Obstrução</option>
                        <option value="AUSENTE">Ausente / Não votou</option>
                        <option value="VOTO_SECRETO">Voto secreto</option>
                      </select>
                    </div>

                    <div className="divide-y divide-[#DDD6C7] rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] dark:divide-[#273649] dark:border-[#273649] dark:bg-[#0E151D]">
                      {filteredVotes.map((v, i) => (
                        <div
                          key={`${v.parlamentarId ?? v.nome}-${i}`}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                              {v.nome}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                              {v.partido}-{v.uf}
                            </span>
                          </div>
                          <IndividualVoteBadge voto={v} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
