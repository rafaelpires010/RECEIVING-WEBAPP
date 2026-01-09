import { NextRequest, NextResponse } from 'next/server';

const BASEROW_API_URL = process.env.BASEROW_API_URL || 'https://api.baserow.io';
const BASEROW_API_TOKEN = process.env.BASEROW_API_TOKEN;
const TABLE_ID_LABELS = process.env.TABLE_ID_LABELS || '749150';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q') || '';

    if (!BASEROW_API_TOKEN) {
      return NextResponse.json(
        { success: false, error: 'Baserow token não configurado' },
        { status: 500 }
      );
    }

    // Buscar labels com filtro
    const url = new URL(`${BASEROW_API_URL}/api/database/rows/table/${TABLE_ID_LABELS}/`);
    url.searchParams.set('user_field_names', 'true');
    url.searchParams.set('size', '20');

    if (query) {
      url.searchParams.set('search', query);
    }

    const response = await fetch(url.toString(), {
      headers: {
        'Authorization': `Token ${BASEROW_API_TOKEN}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Baserow API error: ${response.status}`);
    }

    const data = await response.json();

    // Mapear resultados para formato simplificado
    const results = (data.results || []).map((item: Record<string, unknown>) => ({
      id: item.id,
      labelCode: item['Label Code'] || item['Code'] || '',
      description: item['Description'] || item['Label Name'] || '',
      type: item['Type'] || '',
    }));

    return NextResponse.json({
      success: true,
      results,
    });
  } catch (error) {
    console.error('[API Search Labels] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao buscar',
      },
      { status: 500 }
    );
  }
}
