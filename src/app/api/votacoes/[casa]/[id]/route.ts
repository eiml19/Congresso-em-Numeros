import { NextResponse } from 'next/server';
import {
  fetchVoteDetail,
  getTodayBrtIso,
  isValidVoteId,
} from '@/lib/liveVotesClient';
import type { HouseType } from '@/types/parliament';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ casa: string; id: string }> }
) {
  const { casa: rawCasa, id: rawId } = await context.params;
  const casa = rawCasa.trim().toLowerCase();

  if (casa !== 'camara' && casa !== 'senado') {
    return NextResponse.json(
      { error: 'Parâmetro "casa" inválido. Use camara ou senado.' },
      { status: 400 }
    );
  }

  let decodedId = rawId;
  try {
    decodedId = decodeURIComponent(rawId);
  } catch {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  if (!isValidVoteId(casa as HouseType, decodedId)) {
    return NextResponse.json(
      { error: 'Identificador de votação inválido.' },
      { status: 400 }
    );
  }

  try {
    const detail = await fetchVoteDetail(casa as HouseType, decodedId);
    if (!detail) {
      return NextResponse.json(
        { error: 'Votação não encontrada na API oficial.' },
        { status: 404 }
      );
    }

    const isToday = detail.data === getTodayBrtIso();
    const cacheControl = isToday
      ? 'public, s-maxage=60, stale-while-revalidate=180'
      : 'public, s-maxage=86400, stale-while-revalidate=604800';

    return NextResponse.json(detail, {
      status: 200,
      headers: {
        'Cache-Control': cacheControl,
      },
    });
  } catch (err) {
    console.error(`Erro ao buscar detalhe de votação (${casa}/${decodedId}):`, err);
    return NextResponse.json(
      {
        error: `API oficial da ${casa === 'camara' ? 'Câmara' : 'Senado'} temporariamente indisponível.`,
      },
      { status: 502 }
    );
  }
}
