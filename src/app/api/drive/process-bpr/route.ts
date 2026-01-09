import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

async function getDriveClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/drive'],
  });

  const authClient = await auth.getClient();
  return google.drive({ version: 'v3', auth: authClient as Parameters<typeof google.drive>[0]['auth'] });
}

interface BPRPartUsage {
  partName: string;
  quantity: number;
  lotNumber?: string | null;
  labelCode?: string | null;
  waste?: number | null;
  notes?: string | null;
}

interface ExtractedBPRData {
  moNumber?: string;
  completionDate?: string;
  grossProduced?: number;
  finishedGoodName?: string;
  finishedGoodIsku?: string;
  partsUsage?: BPRPartUsage[];
  notes?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { fileId, fileName } = body;

    if (!fileId) {
      return NextResponse.json(
        { success: false, error: 'fileId é obrigatório' },
        { status: 400 }
      );
    }

    console.log(`[Drive BPR Process] Processando arquivo: ${fileName || fileId}`);

    const drive = await getDriveClient();

    // Obter metadados do arquivo
    const fileMetadata = await drive.files.get({
      fileId,
      fields: 'mimeType, name',
    });

    const mimeType = fileMetadata.data.mimeType || '';

    // Download do arquivo
    const downloadResponse = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'arraybuffer' }
    );

    const fileBuffer = Buffer.from(downloadResponse.data as ArrayBuffer);
    const base64Data = fileBuffer.toString('base64');

    console.log(`[Drive BPR Process] Arquivo baixado: ${Math.round(fileBuffer.length / 1024)}KB`);

    // Determinar tipo de mídia para Claude
    let mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' = 'image/jpeg';

    if (mimeType.includes('pdf')) {
      return NextResponse.json({
        success: false,
        error: 'PDFs não são suportados diretamente. Por favor, converta para imagem.',
      });
    } else if (mimeType.includes('png')) {
      mediaType = 'image/png';
    } else if (mimeType.includes('gif')) {
      mediaType = 'image/gif';
    } else if (mimeType.includes('webp')) {
      mediaType = 'image/webp';
    }

    // Usar Claude Vision para extrair dados do BPR
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: base64Data,
              },
            },
            {
              type: 'text',
              text: `This is a Batch Production Record (BPR) document. Extract ALL the data you can find and return it as a JSON object.

Look for these specific fields:
- moNumber: Manufacturing Order number (e.g., MO-2024-001, MO2044760)
- completionDate: Date the production was completed (format: YYYY-MM-DD)
- grossProduced: Total quantity produced (number)
- finishedGoodName: Name of the finished product
- finishedGoodIsku: iSKU code of the finished product
- partsUsage: Array of parts/ingredients used, each with:
  - partName: Name of the part/ingredient
  - quantity: Quantity used (number)
  - lotNumber: Lot number used (if available)
  - labelCode: Label code (if available)
  - waste: Waste quantity (if available)
  - notes: Any notes about this part
- notes: General notes or comments

IMPORTANT:
1. Return ONLY a valid JSON object, no explanations
2. Use null for fields you cannot find
3. Extract ALL parts/ingredients listed in the document
4. Numbers should be numeric, not strings

Example response:
{
  "moNumber": "MO-2024-001",
  "completionDate": "2024-01-15",
  "grossProduced": 500,
  "finishedGoodIsku": "FG-POWDER-001",
  "partsUsage": [
    {"partName": "Stevia Extract", "quantity": 25, "lotNumber": "LOT123"},
    {"partName": "Citric Acid", "quantity": 5, "lotNumber": "LOT456"}
  ]
}`,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find(block => block.type === 'text');
    const rawResponse = textContent?.type === 'text' ? textContent.text : '';

    console.log('[Drive BPR Process] Claude response received');

    // Parsear JSON
    let extractedData: ExtractedBPRData = {};
    try {
      const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = JSON.parse(jsonMatch[0]);
      }
    } catch {
      console.error('[Drive BPR Process] Erro ao parsear JSON');
      return NextResponse.json({
        success: false,
        error: 'Não foi possível extrair dados do documento',
      });
    }

    // Enviar para Baserow
    const baserowResult = await sendBPRToBaserow(extractedData);

    if (!baserowResult.success) {
      return NextResponse.json({
        success: false,
        error: baserowResult.error,
        extractedData,
      });
    }

    // Mover arquivo para pasta de processados (opcional)
    const processedFolderId = process.env.BPR_PROCESSED_FOLDER_ID;
    if (processedFolderId) {
      try {
        const fileInfo = await drive.files.get({
          fileId,
          fields: 'parents',
        });

        await drive.files.update({
          fileId,
          addParents: processedFolderId,
          removeParents: fileInfo.data.parents?.join(','),
        });

        console.log('[Drive BPR Process] Arquivo movido para pasta processados');
      } catch (moveError) {
        console.error('[Drive BPR Process] Erro ao mover arquivo:', moveError);
      }
    }

    return NextResponse.json({
      success: true,
      extractedData,
      baserowResult: baserowResult.data,
    });
  } catch (error) {
    console.error('[Drive BPR Process] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar arquivo',
      },
      { status: 500 }
    );
  }
}

async function sendBPRToBaserow(data: ExtractedBPRData): Promise<{ success: boolean; data?: Record<string, unknown>; error?: string }> {
  try {
    const baserowApiUrl = process.env.BASEROW_API_URL;
    const baserowToken = process.env.BASEROW_API_TOKEN;
    const moTableId = process.env.TABLE_ID_MANUFACTURING_ORDERS;
    const partsUsageTableId = process.env.TABLE_ID_MO_PARTS_USAGE;

    if (!baserowApiUrl || !baserowToken || !moTableId) {
      return { success: false, error: 'Baserow não configurado' };
    }

    // Criar/atualizar MO
    const moData = {
      'MO Number': data.moNumber || '',
      'Completion Date': data.completionDate || '',
      'Gross Produced': data.grossProduced || 0,
      'Finished Good Name': data.finishedGoodName || '',
      'Finished Good iSKU': data.finishedGoodIsku || '',
      'Notes': data.notes || '',
    };

    const moResponse = await fetch(`${baserowApiUrl}/api/database/rows/table/${moTableId}/`, {
      method: 'POST',
      headers: {
        'Authorization': `Token ${baserowToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(moData),
    });

    if (!moResponse.ok) {
      const errorText = await moResponse.text();
      console.error('[Baserow BPR] Erro ao criar MO:', errorText);
      return { success: false, error: `Erro ao criar MO: ${moResponse.status}` };
    }

    const moResult = await moResponse.json();
    console.log('[Baserow BPR] MO criado:', moResult.id);

    // Criar registros de parts usage
    let partsUsageCreated = 0;
    const partsUsageIds: number[] = [];

    if (data.partsUsage && data.partsUsage.length > 0 && partsUsageTableId) {
      for (const part of data.partsUsage) {
        const partData = {
          'MO Number': data.moNumber || '',
          'Part Name': part.partName || '',
          'Quantity': part.quantity || 0,
          'Lot Number': part.lotNumber || '',
          'Label Code': part.labelCode || '',
          'Waste': part.waste || 0,
          'Notes': part.notes || '',
        };

        try {
          const partResponse = await fetch(`${baserowApiUrl}/api/database/rows/table/${partsUsageTableId}/`, {
            method: 'POST',
            headers: {
              'Authorization': `Token ${baserowToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(partData),
          });

          if (partResponse.ok) {
            const partResult = await partResponse.json();
            partsUsageCreated++;
            partsUsageIds.push(partResult.id);
          }
        } catch (partError) {
          console.error('[Baserow BPR] Erro ao criar part usage:', partError);
        }
      }
    }

    return {
      success: true,
      data: {
        moId: moResult.id,
        moNumber: data.moNumber,
        partsUsageCreated,
        partsUsageIds,
      },
    };
  } catch (error) {
    console.error('[Baserow BPR] Erro:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erro ao enviar para Baserow' };
  }
}
