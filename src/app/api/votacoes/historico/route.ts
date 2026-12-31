import { NextRequest, NextResponse } from 'next/server';
import {
  fetchHistoryVotes,
  parseHouseFilter,
  parseYearMonth,
} from '@/lib/liveVotesClient';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const casa = parseHouseFilter(searchParams.get('casa'));
  const ym = parseYearMonth(searchParams.get('ano'), searchParams.get('mes'));

  if (!casa) {
    return NextResponse.json(
      { error: 'Parâmetro "casa" inválido. Use todas, camara ou senado.' },
      { status: 400 }
    );
  }
  if (!ym) {
    return NextResponse.json(
      { error: 'Parâmetros "ano" (2023–2030) ou "mes" (1–12) inválidos.' },
      { status: 400 }
    );
  }

  const data = await fetchHistoryVotes({ casa, ano: ym.ano, mes: ym.mes });
  const cacheControl = data.isCurrentOrFutureMonth
    ? 'public, s-maxage=300, stale-while-revalidate=600'
    : 'public, s-maxage=86400, stale-while-revalidate=604800';

  return NextResponse.json(data, {
    status: 200,
    headers: {
      'Cache-Control': cacheControl,
    },
  });
}
