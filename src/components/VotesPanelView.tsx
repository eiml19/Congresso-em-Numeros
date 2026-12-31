'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
} from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { getKeyBills } from '@/services/parliamentApi';
import {
  AXIS_METADATA,
  IDEOLOGY_AXES,
  formatUpdatedAtPtBr,
  getHouseLabel,
  getVoteLabel,
} from '@/lib/scoring';
import { formatPeriodLabel } from '@/lib/legislature';
import { buildBillRollCallSummaries } from '@/lib/votesAnalytics';
import { formatFormalOrientationLabel } from '@/lib/voteAlignment';
import type {
  FormalOrientationValue,
  HouseType,
  IdeologyAxis,
  VotePosition,
} from '@/types/parliament';
import type { LiveVoteListItem } from '@/lib/liveVotesClient';
import { ParliamentarianAvatar } from '@/components/ParliamentarianAvatar';
import { LiveVotesExplorer } from '@/components/LiveVotesExplorer';
import { VoteDetailModal } from '@/components/VoteDetailModal';

type VotesTabKey = 'projetos-chave' | 'ao-vivo' | 'historico';

const PAGE_SIZE = 25;

function VotePill({ voto }: { voto: VotePosition }) {
  const label = getVoteLabel(voto);
  if (voto === 'SIM') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#1A6B70]/35 bg-[#1A6B70]/10 px-2 py-0.5 text-[11px] font-medium text-[#1A6B70] dark:border-[#3DA5AC]/35 dark:bg-[#3DA5AC]/12 dark:text-[#52B8BF]">
        {label}
      </span>
    );
  }
  if (voto === 'NAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B33A3A]/30 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
        {label}
      </span>
    );
  }
  if (voto === 'OBSTRUCAO') {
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

function OrientationBadge({
  orientation,
}: {
  orientation: FormalOrientationValue | null | undefined;
}) {
  const label = formatFormalOrientationLabel(orientation);
  if (orientation === 'SIM') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#1A6B70]/35 bg-[#1A6B70]/10 px-2 py-0.5 text-[10px] font-semibold text-[#1A6B70] dark:border-[#3DA5AC]/35 dark:bg-[#3DA5AC]/15 dark:text-[#52B8BF]">
        {label}
      </span>
    );
  }
  if (orientation === 'NAO') {
    return (
      <span className="inline-flex items-center rounded-sm border border-[#B33A3A]/30 bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#B33A3A] dark:border-[#DF6A6A]/35 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]">
        {label}
      </span>
    );
  }
  if (orientation === 'OBSTRUCAO') {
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

export function VotesPanelView() {
  const { parliamentarians, catalogMeta, updatedAt } = useAppContext();
  const bills = useMemo(() => getKeyBills(), []);

  const summaries = useMemo(
    () => buildBillRollCallSummaries(bills, parliamentarians),
    [bills, parliamentarians]
  );

  const [activeTab, setActiveTab] = useState<VotesTabKey>('projetos-chave');
  const [selectedLiveVote, setSelectedLiveVote] = useState<{
    casa: HouseType;
    id: string;
    preview?: LiveVoteListItem;
  } | null>(null);

  const [axisFilter, setAxisFilter] = useState<IdeologyAxis | 'todos'>('todos');
  const [houseFilter, setHouseFilter] = useState<HouseType | 'todas'>('todas');
  const [selectedBillId, setSelectedBillId] = useState<string>(
    bills[0]?.id ?? ''
  );

  const [voteSearch, setVoteSearch] = useState('');
  const [voteHouse, setVoteHouse] = useState<HouseType | 'todas'>('todas');
  const [voteParty, setVoteParty] = useState('TODOS');
  const [votePosition, setVotePosition] = useState<VotePosition | 'todos'>(
    'todos'
  );
  const [page, setPage] = useState(1);

  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      if (axisFilter !== 'todos' && s.bill.eixo !== axisFilter) return false;
      if (houseFilter !== 'todas' && !s.casas.includes(houseFilter)) {
        return false;
      }
      return true;
    });
  }, [summaries, axisFilter, houseFilter]);

  const activeSummary =
    filteredSummaries.find((s) => s.bill.id === selectedBillId) ??
    filteredSummaries[0] ??
    null;

  const voteParties = useMemo(() => {
    if (!activeSummary) return [];
    return Array.from(
      new Set(activeSummary.votes.map((v) => v.partido))
    ).sort();
  }, [activeSummary]);

  const filteredVotes = useMemo(() => {
    if (!activeSummary) return [];
    const q = voteSearch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    return activeSummary.votes.filter((v) => {
      if (voteHouse !== 'todas' && v.casa !== voteHouse) return false;
      if (voteParty !== 'TODOS' && v.partido !== voteParty) return false;
      if (votePosition !== 'todos' && v.voto !== votePosition) return false;
      if (q) {
        const hay = `${v.nome} ${v.partido} ${v.uf}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSummary, voteSearch, voteHouse, voteParty, votePosition]);

  const totalPages = Math.max(1, Math.ceil(filteredVotes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageVotes = filteredVotes.slice(pageStart, pageStart + PAGE_SIZE);

  const handleSelectBill = (billId: string) => {
    setSelectedBillId(billId);
    setVoteParty('TODOS');
    setVoteHouse('todas');
    setVotePosition('todos');
    setVoteSearch('');
    setPage(1);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Votações Nominais · {formatPeriodLabel(catalogMeta)} · Atualizado em{' '}
          {formatUpdatedAtPtBr(updatedAt ?? catalogMeta?.syncedAt)}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
          Painel de Votações Nominais
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
          Consulte placares reais, tendência observada das bancadas e o voto
          individual de cada parlamentar nos{' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            {bills.length} projetos-chave
          </strong>{' '}
          coletados das APIs oficiais da Câmara e do Senado.
        </p>
        <p className="rounded-sm border border-[#DDD6C7] border-l-[3px] border-l-[#1A6B70] bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#57606A] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <strong>Orientação formal × tendência observada:</strong> na Câmara,
          exibimos separadamente a orientação formal registrada pelas lideranças
          (Governo e partidos/federações) e a tendência observada pelos votos
          efetivos. A API do Senado Federal não disponibiliza orientações
          formais — para o Senado, exibimos apenas os votos efetivos.
        </p>

        {/* 3 Abas Principais */}
        <div
          role="tablist"
          aria-label="Seções do painel de votações"
          className="flex flex-wrap gap-1.5 pt-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'projetos-chave'}
            onClick={() => setActiveTab('projetos-chave')}
            className={`min-h-9 cursor-pointer rounded border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'projetos-chave'
                ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
            }`}
          >
            Projetos-Chave (Match Ideológico)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ao-vivo'}
            onClick={() => setActiveTab('ao-vivo')}
            className={`min-h-9 cursor-pointer rounded border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'ao-vivo'
                ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
            }`}
          >
            Pauta &amp; Ao Vivo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'historico'}
            onClick={() => setActiveTab('historico')}
            className={`min-h-9 cursor-pointer rounded border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'historico'
                ? 'border-[#1A6B70] bg-[#1A6B70] text-white'
                : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
            }`}
          >
            Histórico Completo
          </button>
        </div>
      </section>

      {activeTab === 'ao-vivo' && (
        <LiveVotesExplorer
          mode="ao-vivo"
          onSelectVote={(t) => setSelectedLiveVote(t)}
        />
      )}

      {activeTab === 'historico' && (
        <LiveVotesExplorer
          mode="historico"
          onSelectVote={(t) => setSelectedLiveVote(t)}
        />
      )}

      {activeTab === 'projetos-chave' && (
        <>
          <div className="inline-flex items-center gap-2 rounded-sm border border-[#1A6B70]/30 bg-[#1A6B70]/[0.07] px-3 py-1.5 text-xs font-medium text-[#1A6B70] dark:border-[#3DA5AC]/30 dark:bg-[#3DA5AC]/10 dark:text-[#52B8BF]">
            Apenas estes {bills.length} projetos-chave entram no cálculo do
            Match Ideológico.
          </div>

          {/* Bill Filters */}
      <section
        aria-label="Filtrar projetos-chave"
        className="flex flex-wrap items-center gap-3"
      >
        <select
          aria-label="Filtrar votações por tema ou eixo"
          value={axisFilter}
          onChange={(e) => {
            setAxisFilter(e.target.value as IdeologyAxis | 'todos');
            setPage(1);
          }}
          className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
        >
          <option value="todos">Todos os temas ({bills.length})</option>
          {IDEOLOGY_AXES.map((axis) => (
            <option key={axis} value={axis}>
              {AXIS_METADATA[axis].label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar votações por Casa legislativa"
          value={houseFilter}
          onChange={(e) => {
            setHouseFilter(e.target.value as HouseType | 'todas');
            setPage(1);
          }}
          className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
        >
          <option value="todas">Câmara e Senado</option>
          <option value="camara">Com votação na Câmara</option>
          <option value="senado">Com votação no Senado</option>
        </select>
      </section>

      {/* Split Layout: Bill List + Selected Detail */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Bill selector list */}
        <aside
          aria-label="Lista de projetos-chave"
          className="space-y-2 lg:col-span-4"
        >
          {filteredSummaries.length === 0 ? (
            <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#94A3B8]">
              Nenhuma votação corresponde aos filtros selecionados.
            </div>
          ) : (
            filteredSummaries.map((s) => {
              const isSelected = activeSummary?.bill.id === s.bill.id;
              const simPct =
                s.tally.totalPosicionados > 0
                  ? Math.round((s.tally.sim / s.tally.totalPosicionados) * 100)
                  : 0;
              return (
                <button
                  key={s.bill.id}
                  type="button"
                  onClick={() => handleSelectBill(s.bill.id)}
                  aria-pressed={isSelected}
                  className={`w-full cursor-pointer rounded-sm border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#1A6B70] border-l-4 border-l-[#1A6B70] bg-[#E2EFEF]/60 dark:border-[#3DA5AC] dark:border-l-[#3DA5AC] dark:bg-[#1D2A3A]'
                      : 'border-[#DDD6C7] bg-[#FAF8F3] hover:bg-[#F2EDE2] dark:border-[#273649] dark:bg-[#151F2B] dark:hover:bg-[#1D2A3A]/70'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-xs font-semibold text-[#1A3A5C] dark:text-[#7DA6D2]">
                      {s.bill.codigo}
                    </span>
                    <span className="font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                      {s.bill.data}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-snug font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                    {s.bill.titulo}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                    <span>{AXIS_METADATA[s.bill.eixo].label}</span>
                    <span className="font-mono">
                      {s.casas.map(getHouseLabel).join(' · ')}
                    </span>
                  </div>
                  {s.tally.totalPosicionados > 0 && (
                    <div className="mt-2">
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#B33A3A]/35 dark:bg-[#DF6A6A]/35">
                        <div
                          className="h-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
                          style={{ width: `${simPct}%` }}
                        />
                      </div>
                      <div className="mt-1 flex justify-between font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        <span>Sim: {s.tally.sim}</span>
                        <span>Não: {s.tally.nao}</span>
                      </div>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </aside>

        {/* Active Bill Details */}
        <section className="min-w-0 space-y-6 lg:col-span-8">
          {activeSummary && (
            <>
              <div className="space-y-4 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-[#1A3A5C] dark:text-[#7DA6D2]">
                        {activeSummary.bill.codigo}
                      </span>
                      <span className="text-[#57606A] dark:text-[#94A3B8]">
                        · {activeSummary.bill.data}
                      </span>
                      <span className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC] px-1.5 py-0.5 text-[10px] text-[#57606A] dark:border-[#273649] dark:bg-[#1D2A3A] dark:text-[#94A3B8]">
                        {AXIS_METADATA[activeSummary.bill.eixo].label}
                      </span>
                    </div>
                    <h2 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                      {activeSummary.bill.titulo}
                    </h2>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    {activeSummary.camaraUrl && (
                      <a
                        href={activeSummary.camaraUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1 font-medium text-[#1A6B70] hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#3DA5AC]"
                      >
                        <span>API Câmara</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    {activeSummary.senadoUrl && (
                      <a
                        href={activeSummary.senadoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2.5 py-1 font-medium text-[#1A3A5C] hover:border-[#1A3A5C] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#7DA6D2]"
                      >
                        <span>API Senado</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#57606A] dark:text-[#94A3B8]">
                  {activeSummary.bill.resumo}
                </p>

                {activeSummary.bill.selectionRationale && (
                  <p className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/60 px-3 py-2 text-xs text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/70 dark:text-[#94A3B8]">
                    <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                      Critério de inclusão:
                    </strong>{' '}
                    {activeSummary.bill.selectionRationale}
                  </p>
                )}

                {/* Tally KPIs */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-sm border border-[#1A6B70]/25 bg-[#1A6B70]/[0.06] p-3 text-center">
                    <p className="font-serif text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                      {activeSummary.tally.sim}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Sim
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#B33A3A]/25 bg-[#FEF2F2] p-3 text-center dark:border-[#DF6A6A]/25 dark:bg-[#450A0A]/40">
                    <p className="font-serif text-2xl font-semibold text-[#B33A3A] tabular-nums dark:text-[#DF6A6A]">
                      {activeSummary.tally.nao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Não
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/70 p-3 text-center dark:border-[#273649] dark:bg-[#0E151D]">
                    <p className="font-serif text-2xl font-semibold text-[#57606A] tabular-nums dark:text-[#DDD6C7]">
                      {activeSummary.tally.abstencao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Abstenção
                    </p>
                  </div>
                  <div className="rounded-sm border border-[#B4761C]/25 bg-[#FFFBEB] p-3 text-center dark:border-[#DF9F45]/25 dark:bg-[#451A03]/40">
                    <p className="font-serif text-2xl font-semibold text-[#92400E] tabular-nums dark:text-[#FDE68A]">
                      {activeSummary.tally.obstrucao}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Obstrução
                    </p>
                  </div>
                  <div className="col-span-2 rounded-sm border border-[#DDD6C7] bg-[#ECE7DC]/70 p-3 text-center sm:col-span-1 dark:border-[#273649] dark:bg-[#0E151D]">
                    <p className="font-serif text-2xl font-semibold text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                      {activeSummary.tally.ausente}
                    </p>
                    <p className="text-[10px] font-semibold tracking-wider text-[#57606A] uppercase dark:text-[#94A3B8]">
                      Ausente
                    </p>
                  </div>
                </div>
              </div>

              {/* Orientação formal de liderança (Câmara) */}
              {(() => {
                const formal =
                  catalogMeta?.keyBillOrientations?.[activeSummary.bill.id];
                const hasCamara = activeSummary.casas.includes('camara');
                const partyEntries = formal
                  ? Object.entries(formal.partyOrientations).sort(([a], [b]) =>
                      a.localeCompare(b, 'pt-BR')
                    )
                  : [];

                return (
                  <div className="space-y-3 rounded-sm border border-[#DDD6C7] border-l-4 border-l-[#1A3A5C] bg-[#FAF8F3] p-4 dark:border-[#273649] dark:border-l-[#7DA6D2] dark:bg-[#151F2B]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          Orientação formal de liderança
                        </h3>
                        <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          Posição oficial registrada antes da votação —
                          diferente da tendência observada abaixo.
                        </p>
                      </div>
                      {hasCamara && formal && (
                        <div className="flex items-center gap-2 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-3 py-1.5 text-xs dark:border-[#273649] dark:bg-[#0E151D]">
                          <span className="font-medium text-[#57606A] dark:text-[#94A3B8]">
                            Governo (Câmara):
                          </span>
                          <OrientationBadge orientation={formal.govOrientation} />
                        </div>
                      )}
                    </div>

                    {hasCamara && formal && partyEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {partyEntries.map(([partyLabel, ori]) => (
                          <div
                            key={partyLabel}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA] px-2.5 py-1 text-xs dark:border-[#273649] dark:bg-[#0E151D]"
                          >
                            <span className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                              {partyLabel}
                            </span>
                            <OrientationBadge orientation={ori} />
                          </div>
                        ))}
                      </div>
                    ) : hasCamara ? (
                      <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                        Nenhuma orientação partidária individual registrada no
                        endpoint oficial desta votação (pode constar apenas
                        bloco/liderança geral).
                      </p>
                    ) : null}

                    {activeSummary.casas.includes('senado') && (
                      <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        <strong>Senado Federal:</strong> a API de Dados Abertos
                        do Senado não disponibiliza orientações formais de
                        liderança — abaixo constam apenas os votos efetivos
                        registrados.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Tendência observada por bancada */}
              <div className="space-y-3">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                    Tendência observada por bancada
                  </h3>
                  <p className="text-xs text-[#57606A] dark:text-[#94A3B8]">
                    Maioria ≥ 70% dos votos posicionados (Sim/Não) entre os
                    parlamentares com registro nessa votação.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {activeSummary.partyTrends.slice(0, 16).map((pt) => (
                    <div
                      key={pt.partido}
                      className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-2 text-xs dark:border-[#273649] dark:bg-[#151F2B]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {pt.partido}
                        </span>
                        <span
                          className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${
                            pt.tendencia === 'SIM'
                              ? 'bg-[#1A6B70]/12 text-[#1A6B70] dark:bg-[#3DA5AC]/15 dark:text-[#52B8BF]'
                              : pt.tendencia === 'NAO'
                                ? 'bg-[#FEF2F2] text-[#B33A3A] dark:bg-[#450A0A]/60 dark:text-[#DF6A6A]'
                                : 'bg-[#ECE7DC] text-[#57606A] dark:bg-[#1D2A3A] dark:text-[#94A3B8]'
                          }`}
                        >
                          {pt.tendencia === 'SIM'
                            ? 'Maioria Sim'
                            : pt.tendencia === 'NAO'
                              ? 'Maioria Não'
                              : pt.tendencia === 'DIVIDIDO'
                                ? 'Dividido'
                                : 'Sem voto'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        Sim: {pt.sim} · Não: {pt.nao}
                        {pt.obstrucao > 0 ? ` · Obst.: ${pt.obstrucao}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Individual Votes Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-lg font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                    Votos nominais individuais ({filteredVotes.length})
                  </h3>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2 text-xs text-[#57606A] dark:text-[#94A3B8]">
                      <span className="font-mono">
                        {safePage}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        aria-label="Página anterior de votos"
                        className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        aria-label="Próxima página de votos"
                        className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B]"
                      >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
                    />
                    <input
                      type="search"
                      aria-label="Buscar parlamentar na votação"
                      value={voteSearch}
                      onChange={(e) => {
                        setVoteSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Buscar nome ou UF..."
                      className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] py-1.5 pr-3 pl-8 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                    />
                  </div>
                  <select
                    aria-label="Filtrar votos por Casa"
                    value={voteHouse}
                    onChange={(e) => {
                      setVoteHouse(e.target.value as HouseType | 'todas');
                      setPage(1);
                    }}
                    className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                  >
                    <option value="todas">Todas as Casas</option>
                    <option value="camara">Câmara</option>
                    <option value="senado">Senado</option>
                  </select>
                  <select
                    aria-label="Filtrar votos por Partido"
                    value={voteParty}
                    onChange={(e) => {
                      setVoteParty(e.target.value);
                      setPage(1);
                    }}
                    className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                  >
                    <option value="TODOS">Todos os Partidos</option>
                    {voteParties.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrar votos por posição"
                    value={votePosition}
                    onChange={(e) => {
                      setVotePosition(e.target.value as VotePosition | 'todos');
                      setPage(1);
                    }}
                    className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
                  >
                    <option value="todos">Todos os votos</option>
                    <option value="SIM">Sim</option>
                    <option value="NAO">Não</option>
                    <option value="ABSTENCAO">Abstenção</option>
                    <option value="OBSTRUCAO">Obstrução</option>
                    <option value="AUSENTE">Ausente</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
                      <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                        <th className="py-2.5 pr-3 pl-4">Parlamentar</th>
                        <th className="px-3 py-2.5">Casa</th>
                        <th className="px-3 py-2.5">Partido / UF</th>
                        <th className="py-2.5 pr-4 pl-3 text-right">Voto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
                      {pageVotes.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-4 py-8 text-center text-[#57606A] dark:text-[#94A3B8]"
                          >
                            Nenhum voto encontrado com os filtros atuais.
                          </td>
                        </tr>
                      ) : (
                        pageVotes.map((v) => (
                          <tr
                            key={`${v.parliamentarianId}-${v.casa}`}
                            className="hover:bg-[#F2EDE2] dark:hover:bg-[#1D2A3A]"
                          >
                            <td className="py-2.5 pr-3 pl-4">
                              <div className="flex items-center gap-2.5">
                                <ParliamentarianAvatar
                                  nome={v.nome}
                                  avatarUrl={v.avatarUrl}
                                  size="sm"
                                />
                                <Link
                                  href={`/parlamentar/${v.parliamentarianId}`}
                                  className="font-semibold text-[#1B2430] hover:underline dark:text-[#E8EDF2]"
                                >
                                  {v.nome}
                                </Link>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[#57606A] dark:text-[#94A3B8]">
                              {getHouseLabel(v.casa)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[#1B2430] dark:text-[#E8EDF2]">
                              {v.partido}-{v.uf}
                            </td>
                            <td className="py-2.5 pr-4 pl-3 text-right">
                              <VotePill voto={v.voto} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
        </>
      )}

      <VoteDetailModal
        target={selectedLiveVote}
        onClose={() => setSelectedLiveVote(null)}
      />
    </div>
  );
}
