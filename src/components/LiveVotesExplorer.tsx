'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import type {
  AgendaSession,
  AgendaWindowResponse,
  HistoryVotesResponse,
  HouseStatusMap,
  LiveHouseFilter,
  LiveVoteListItem,
  LiveVotesWindowResponse,
} from '@/lib/liveVotesClient';
import { getHouseLabel } from '@/lib/scoring';

const MONTHS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
];

const YEARS = [2026, 2025, 2024, 2023];

function formatDateBr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function formatTimeBrt(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function HouseStatusAlerts({ status }: { status?: HouseStatusMap | null }) {
  if (!status) return null;
  const down: string[] = [];
  if (!status.camara.ok) down.push('Câmara dos Deputados');
  if (!status.senado.ok) down.push('Senado Federal');
  if (down.length === 0) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-sm border border-[#B4761C]/35 border-l-4 border-l-[#B4761C] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] dark:border-[#DF9F45]/35 dark:border-l-[#DF9F45] dark:bg-[#451A03]/45 dark:text-[#FDE68A]"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>
        API oficial ({down.join(' e ')}) temporariamente indisponível. Os demais
        dados seguem exibidos normalmente.
      </p>
    </div>
  );
}

function VoteCard({
  vote,
  onOpen,
}: {
  vote: LiveVoteListItem;
  onOpen: (v: LiveVoteListItem) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(vote)}
      className="w-full cursor-pointer rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 text-left transition-colors hover:border-[#1A6B70] hover:bg-[#F2EDE2] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:border-[#3DA5AC] dark:hover:bg-[#1D2A3A]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <span
            className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
              vote.casa === 'camara'
                ? 'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
                : 'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]'
            }`}
          >
            {getHouseLabel(vote.casa)}
          </span>
          <span className="text-[#57606A] dark:text-[#94A3B8]">
            {formatDateBr(vote.data)}
          </span>
          <span className="text-[#57606A] dark:text-[#94A3B8]">
            · {vote.orgao}
          </span>
          {vote.aprovacao === true && (
            <span className="rounded-sm border border-[#1B6B4A]/35 bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B6B4A] dark:border-[#3FB984]/35 dark:bg-[#064E3B]/40 dark:text-[#3FB984]">
              Aprovada
            </span>
          )}
          {vote.aprovacao === false && (
            <span className="rounded-sm border border-[#B33A3A]/35 bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/50 dark:text-[#DF6A6A]">
              Rejeitada
            </span>
          )}
        </div>

        <span className="text-[11px] font-medium text-[#1A6B70] dark:text-[#3DA5AC]">
          Ver votos nominais →
        </span>
      </div>

      <h3 className="mt-1.5 font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
        {vote.titulo}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
        {vote.descricao}
      </p>

      {vote.tally && vote.tally.total > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
          <span className="text-[#1A6B70] dark:text-[#3DA5AC]">
            Sim: <strong>{vote.tally.sim}</strong>
          </span>
          <span className="text-[#B33A3A] dark:text-[#DF6A6A]">
            Não: <strong>{vote.tally.nao}</strong>
          </span>
          {vote.tally.abstencao > 0 && (
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              Abst.: {vote.tally.abstencao}
            </span>
          )}
          {vote.tally.obstrucao > 0 && (
            <span className="text-[#92400E] dark:text-[#FDE68A]">
              Obst.: {vote.tally.obstrucao}
            </span>
          )}
        </div>
      )}
    </button>
  );
}

function SessionCard({
  session,
  onSelectVoteId,
}: {
  session: AgendaSession;
  onSelectVoteId: (casa: 'camara' | 'senado', id: string) => void;
}) {
  const [expanded, setExpanded] = useState(session.itens.length > 0 && session.itens.length <= 4);

  return (
    <article className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:bg-[#151F2B]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span
              className={`rounded-sm px-1.5 py-0.5 text-[10px] font-semibold ${
                session.casa === 'camara'
                  ? 'bg-[#E3F1F1] text-[#145357] dark:bg-[#1A6B70]/25 dark:text-[#52B8BF]'
                  : 'bg-[#E3EAF4] text-[#1A3A5C] dark:bg-[#1A3A5C]/45 dark:text-[#7DA6D2]'
              }`}
            >
              {getHouseLabel(session.casa)}
            </span>
            <span className="inline-flex items-center gap-1 text-[#57606A] dark:text-[#94A3B8]">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {formatDateBr(session.data)}
              {session.hora ? ` às ${session.hora}` : ''}
            </span>
            <span className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-1.5 py-0.5 text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
              {session.situacao}
            </span>
          </div>
          <h3 className="font-serif text-base font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            {session.titulo}
          </h3>
          {session.local && (
            <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              {session.local}
            </p>
          )}
        </div>

        <a
          href={session.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#1A6B70] hover:underline dark:text-[#3DA5AC]"
        >
          <span>Pauta oficial</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>

      {session.itens.length > 0 && (
        <div className="mt-3 border-t border-[#DDD6C7] pt-2.5 dark:border-[#273649]">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#1A6B70] dark:text-[#3DA5AC]"
          >
            <span>
              {expanded ? 'Ocultar' : 'Ver'} {session.itens.length}{' '}
              {session.itens.length === 1 ? 'item' : 'itens'} da Ordem do Dia
            </span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {expanded && (
            <ul className="mt-2 space-y-2 text-xs">
              {session.itens.map((it, idx) => (
                <li
                  key={`${it.codigo}-${idx}`}
                  className="rounded-sm bg-[#ECE7DC]/55 px-3 py-2 dark:bg-[#0E151D]/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[#1A3A5C] dark:text-[#7DA6D2]">
                      {it.titulo}
                    </span>
                    {it.votacaoId && session.casa === 'camara' && (
                      <button
                        type="button"
                        onClick={() => onSelectVoteId('camara', it.votacaoId!)}
                        className="cursor-pointer text-[11px] font-medium text-[#1A6B70] underline underline-offset-2 dark:text-[#3DA5AC]"
                      >
                        Ver votação →
                      </button>
                    )}
                  </div>
                  {it.ementa && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      {it.ementa}
                    </p>
                  )}
                  {(it.relator || it.regime) && (
                    <p className="mt-0.5 text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      {it.regime ? `Regime: ${it.regime}` : ''}
                      {it.regime && it.relator ? ' · ' : ''}
                      {it.relator ? `Relator: ${it.relator}` : ''}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

interface LiveVotesExplorerProps {
  mode: 'ao-vivo' | 'historico';
  onSelectVote: (target: {
    casa: 'camara' | 'senado';
    id: string;
    preview?: LiveVoteListItem;
  }) => void;
}

export function LiveVotesExplorer({
  mode,
  onSelectVote,
}: LiveVotesExplorerProps) {
  const [casa, setCasa] = useState<LiveHouseFilter>('todas');

  // State for "Pauta & Ao Vivo"
  const [agenda, setAgenda] = useState<AgendaWindowResponse | null>(null);
  const [liveVotes, setLiveVotes] = useState<LiveVotesWindowResponse | null>(
    null
  );
  const [liveLoading, setLiveLoading] = useState(false);

  // State for "Histórico Completo"
  const [ano, setAno] = useState<number>(2026);
  const [mes, setMes] = useState<number>(12);
  const [historyData, setHistoryData] = useState<HistoryVotesResponse | null>(
    null
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  const loadLive = useCallback(async () => {
    setLiveLoading(true);
    try {
      const [pautaRes, votRes] = await Promise.all([
        fetch(`/api/votacoes/pauta?casa=${casa}&dias=7`),
        fetch(`/api/votacoes/ao-vivo?casa=${casa}&dias=7`),
      ]);
      if (pautaRes.ok) {
        setAgenda((await pautaRes.json()) as AgendaWindowResponse);
      }
      if (votRes.ok) {
        setLiveVotes((await votRes.json()) as LiveVotesWindowResponse);
      }
    } finally {
      setLiveLoading(false);
    }
  }, [casa]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch(
        `/api/votacoes/historico?casa=${casa}&ano=${ano}&mes=${mes}`
      );
      if (res.ok) {
        setHistoryData((await res.json()) as HistoryVotesResponse);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [casa, ano, mes]);

  useEffect(() => {
    if (mode === 'ao-vivo') {
      void loadLive();
    } else {
      void loadHistory();
    }
  }, [mode, loadLive, loadHistory]);

  const filteredHistoryVotes = useMemo(() => {
    const list = historyData?.votes ?? [];
    const q = historySearch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!q) return list;
    return list.filter((v) => {
      const hay = `${v.titulo} ${v.codigo ?? ''} ${v.apelido ?? ''} ${v.descricao} ${v.ementa ?? ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [historyData, historySearch]);

  return (
    <div className="space-y-6">
      {/* Aviso editorial obrigatório */}
      <p className="rounded-sm border border-[#DDD6C7] border-l-[3px] border-l-[#1A6B70] bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#57606A] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#94A3B8]">
        <strong>Consulta exploratória em tempo real via APIs oficiais.</strong>{' '}
        Estas votações não alteram a Nota de Desempenho nem o Match Ideológico.
      </p>

      {mode === 'ao-vivo' ? (
        <>
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filtrar Casa legislativa"
                value={casa}
                onChange={(e) => setCasa(e.target.value as LiveHouseFilter)}
                className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
              >
                <option value="todas">Câmara e Senado</option>
                <option value="camara">Somente Câmara</option>
                <option value="senado">Somente Senado</option>
              </select>
              <button
                type="button"
                disabled={liveLoading}
                onClick={() => void loadLive()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#1A6B70] bg-[#1A6B70] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#145559] disabled:opacity-60"
              >
                {liveLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Atualizar agora</span>
              </button>
            </div>

            <div className="text-right text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              <p className="font-mono">
                Última consulta:{' '}
                {formatTimeBrt(liveVotes?.fetchedAt ?? agenda?.fetchedAt)} (BRT)
              </p>
              <p>
                As APIs oficiais podem apresentar pequeno atraso (especialmente
                no Senado).
              </p>
            </div>
          </div>

          <HouseStatusAlerts status={agenda?.houseStatus} />
          {(!agenda?.houseStatus.camara.ok ||
            !agenda?.houseStatus.senado.ok) &&
            liveVotes && <HouseStatusAlerts status={liveVotes.houseStatus} />}

          {/* Ordem do Dia */}
          <section className="space-y-3">
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Ordem do Dia (Próximas Sessões · 7 dias)
            </h2>
            {liveLoading && !agenda ? (
              <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-8 text-center text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
                Carregando pautas oficiais…
              </div>
            ) : (agenda?.sessions.length ?? 0) === 0 ? (
              <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-8 text-center text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
                Nenhuma sessão plenária encontrada para os próximos 7 dias nas
                APIs oficiais (recesso parlamentar ou agenda ainda não
                publicada).
              </div>
            ) : (
              <div className="space-y-3">
                {agenda!.sessions.map((s) => (
                  <SessionCard
                    key={s.id}
                    session={s}
                    onSelectVoteId={(house, id) =>
                      onSelectVote({ casa: house, id })
                    }
                  />
                ))}
              </div>
            )}
          </section>

          {/* Votações Recentes / Do Dia */}
          <section className="space-y-3 border-t border-[#DDD6C7] pt-6 dark:border-[#273649]">
            <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
              Votações Recentes / Do Dia (últimos 7 dias)
            </h2>
            {liveLoading && !liveVotes ? (
              <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-8 text-center text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
                Carregando votações recentes…
              </div>
            ) : (liveVotes?.votes.length ?? 0) === 0 ? (
              <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-8 text-center text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
                Nenhuma votação plenária registrada nos últimos 7 dias. Use a
                aba <strong>Histórico Completo</strong> para consultar meses
                anteriores.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {liveVotes!.votes.map((v) => (
                  <VoteCard
                    key={`${v.casa}-${v.id}`}
                    vote={v}
                    onOpen={(vote) =>
                      onSelectVote({ casa: vote.casa, id: vote.id, preview: vote })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Histórico Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Ano das votações"
              value={ano}
              onChange={(e) => setAno(Number(e.target.value))}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              aria-label="Mês das votações"
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Casa legislativa"
              value={casa}
              onChange={(e) => setCasa(e.target.value as LiveHouseFilter)}
              className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
            >
              <option value="todas">Câmara e Senado</option>
              <option value="camara">Somente Câmara</option>
              <option value="senado">Somente Senado</option>
            </select>

            <div className="relative flex-1 sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
              />
              <input
                type="search"
                aria-label="Buscar por ementa ou descrição"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar por ementa ou código..."
                className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] py-1.5 pr-3 pl-8 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
              />
            </div>
          </div>

          <HouseStatusAlerts status={historyData?.houseStatus} />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
            <span>
              {historyLoading ? (
                'Consultando histórico oficial…'
              ) : (
                <>
                  <strong className="font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                    {filteredHistoryVotes.length}
                  </strong>{' '}
                  votação(ões) em{' '}
                  {MONTHS.find((m) => m.value === mes)?.label}/{ano}
                </>
              )}
            </span>
            {historyData && (
              <span className="font-mono text-[11px]">
                Consultado em {formatTimeBrt(historyData.fetchedAt)} (BRT)
              </span>
            )}
          </div>

          {historyLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-12 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Buscando votações oficiais do mês selecionado…</span>
            </div>
          ) : filteredHistoryVotes.length === 0 ? (
            <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-4 py-10 text-center text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
              Nenhuma votação encontrada para {MONTHS.find((m) => m.value === mes)?.label}/
              {ano} com os filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredHistoryVotes.map((v) => (
                <VoteCard
                  key={`${v.casa}-${v.id}`}
                  vote={v}
                  onOpen={(vote) =>
                    onSelectVote({ casa: vote.casa, id: vote.id, preview: vote })
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
