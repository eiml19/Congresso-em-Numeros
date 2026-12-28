import { NextResponse } from 'next/server';
import { fetchAllLiveCongressMembers } from '@/services/officialApis';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await fetchAllLiveCongressMembers();

    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
      },
    });
  } catch (error) {
    console.error('Erro ao ler snapshot do Congresso:', error);
    return NextResponse.json(
      { error: 'Não foi possível carregar o snapshot do Congresso.' },
      { status: 500 }
    );
  }
}
