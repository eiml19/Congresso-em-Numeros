import { NextResponse } from 'next/server';
import { fetchLiveParliamentarianDetail } from '@/services/officialApis';
import { isValidParliamentarianId } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isValidParliamentarianId(id)) {
      return NextResponse.json(
        { error: 'Identificador de parlamentar inválido.' },
        { status: 400 }
      );
    }

    const item = await fetchLiveParliamentarianDetail(id);

    if (!item) {
      return NextResponse.json(
        { error: 'Parlamentar não encontrado.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { item },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=1200, stale-while-revalidate=2400',
        },
      }
    );
  } catch (error) {
    console.error('Erro ao carregar detalhe do parlamentar:', error);
    return NextResponse.json(
      { error: 'Erro ao consultar dados detalhados do parlamentar.' },
      { status: 502 }
    );
  }
}
