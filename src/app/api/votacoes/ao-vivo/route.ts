import { NextRequest, NextResponse } from 'next/server';
import {
  fetchLiveVotesWindow,
  parseDaysParam,
  parseHouseFilter,
} from '@/lib/liveVotesClient';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const casa = parseHouseFilter(searchParams.get('casa'));
  const dias = parseDaysParam(searchParams.get('dias'), 7);

  if (!casa) {
    return NextResponse.json(
      { error: 'Parâmetro "casa" inválido. Use todas, camara ou senado.' },
      { status: 400 }
    );
  }
  if (dias === null) {
    return NextResponse.json(
      { error: 'Parâmetro "dias" inválido. Use um inteiro entre 1 e 14.' },
      { status: 400 }
    );
  }

  const data = await fetchLiveVotesWindow({ casa, dias });
  return NextResponse.json(data, {
    status: 200,
    headers: {
      'Cache-Control': 'public, s-maxage=90, stale-while-revalidate=300',
    },
  });
}
