import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

const apiKey = process.env.ANTHROPIC_API_KEY;

const anthropic = new Anthropic({
  apiKey: apiKey || '',
});

interface ExtractedData {
  dateReceived?: string;
  poNumber?: string;
  supplier?: string;
  supplierLocation?: string;
  shipper?: string;
  itemReceived?: string;
  quantity?: string;
  partNumber?: string;
  manufacturerLotNumber?: string;
  internalLotNumber?: string;
  expirationDate?: string;
  materialType?: string;
  receiverName?: string;
  notes?: string;
}

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'API Key não configurada' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { file, mimeType } = body;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Arquivo não fornecido' },
        { status: 400 }
      );
    }

    // Determinar o tipo de mídia
    let mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' = 'image/jpeg';
    if (mimeType?.includes('png')) {
      mediaType = 'image/png';
    } else if (mimeType?.includes('gif')) {
      mediaType = 'image/gif';
    } else if (mimeType?.includes('webp')) {
      mediaType = 'image/webp';
    }

    // Para PDFs, precisamos converter para imagem ou usar outra abordagem
    // Por enquanto, vamos assumir que é uma imagem
    if (mimeType?.includes('pdf')) {
      return NextResponse.json(
        { success: false, error: 'PDF não suportado diretamente. Por favor, tire uma foto do documento.' },
        { status: 400 }
      );
    }

    console.log('[Scan] Processando documento...');

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: file,
              },
            },
            {
              type: 'text',
              text: `This is a Receiving Form document. Extract ALL the data you can find and return it as a JSON object.

Look for these specific fields:
- dateReceived: Date the material was received (format: YYYY-MM-DD if possible)
- poNumber: Purchase Order number (e.g., PO2044760, 010925-01)
- supplier: Supplier/vendor name
- supplierLocation: Supplier location/address
- shipper: Shipping company name (e.g., FedEx, UPS)
- itemReceived: Item name or iSKU/BOM ID
- quantity: Quantity received (just the number)
- partNumber: Part ID number
- manufacturerLotNumber: MFG Lot Number / Manufacturer lot
- internalLotNumber: Internal Lot Number
- expirationDate: Expiration date (format: YYYY-MM-DD if possible)
- materialType: Type of material (raw, packaging, label, misc)
- receiverName: Name of the person who received
- notes: Any comments or notes

IMPORTANT:
1. Return ONLY a valid JSON object, no explanations
2. Use null for fields you cannot find
3. Extract dates in YYYY-MM-DD format when possible
4. Extract numbers without units (e.g., "25" not "25 kg")
5. If a field has a checkbox marked, include that information

Example response:
{
  "dateReceived": "2025-01-09",
  "poNumber": "PO2044760",
  "supplier": "Ingredient Supply Co",
  "quantity": "100",
  "materialType": "raw"
}`,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find(block => block.type === 'text');
    const rawResponse = textContent?.type === 'text' ? textContent.text : '';

    console.log('[Scan] Raw response:', rawResponse);

    // Tentar extrair JSON da resposta
    let extractedData: ExtractedData = {};

    try {
      // Procurar por JSON na resposta
      const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = JSON.parse(jsonMatch[0]);
      }
    } catch (parseError) {
      console.error('[Scan] Erro ao parsear JSON:', parseError);
      return NextResponse.json({
        success: false,
        error: 'Não foi possível extrair dados do documento. Tente com uma imagem mais clara.',
      });
    }

    // Limpar valores null
    Object.keys(extractedData).forEach(key => {
      const k = key as keyof ExtractedData;
      if (extractedData[k] === null || extractedData[k] === 'null') {
        delete extractedData[k];
      }
    });

    console.log('[Scan] Dados extraídos:', extractedData);

    return NextResponse.json({
      success: true,
      extractedData,
    });
  } catch (error) {
    console.error('[Scan] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar documento',
      },
      { status: 500 }
    );
  }
}
