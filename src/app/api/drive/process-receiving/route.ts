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
    const body = await request.json();
    const { fileId, fileName } = body;

    if (!fileId) {
      return NextResponse.json(
        { success: false, error: 'fileId é obrigatório' },
        { status: 400 }
      );
    }

    console.log(`[Drive Process] Processando arquivo: ${fileName || fileId}`);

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

    console.log(`[Drive Process] Arquivo baixado: ${Math.round(fileBuffer.length / 1024)}KB`);

    // Determinar tipo de mídia para Claude
    let mediaType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' = 'image/jpeg';

    if (mimeType.includes('pdf')) {
      // Para PDFs, precisamos converter para imagem
      // Por enquanto, retornar erro pedindo para usar imagens
      return NextResponse.json({
        success: false,
        error: 'PDFs não são suportados diretamente. Por favor, converta para imagem ou use a opção de escanear.',
      });
    } else if (mimeType.includes('png')) {
      mediaType = 'image/png';
    } else if (mimeType.includes('gif')) {
      mediaType = 'image/gif';
    } else if (mimeType.includes('webp')) {
      mediaType = 'image/webp';
    }

    // Usar Claude Vision para extrair dados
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
                data: base64Data,
              },
            },
            {
              type: 'text',
              text: `This is a Receiving Form document. Extract ALL the data you can find and return it as a JSON object.

Look for these specific fields:
- dateReceived: Date the material was received (format: YYYY-MM-DD if possible)
- poNumber: Purchase Order number
- supplier: Supplier/vendor name
- supplierLocation: Supplier location/address
- shipper: Shipping company name
- itemReceived: Item name or iSKU/BOM ID
- quantity: Quantity received (just the number)
- partNumber: Part ID number
- manufacturerLotNumber: MFG Lot Number
- internalLotNumber: Internal Lot Number
- expirationDate: Expiration date (format: YYYY-MM-DD if possible)
- materialType: Type of material (raw, packaging, label, misc)
- receiverName: Name of the person who received
- notes: Any comments or notes

IMPORTANT: Return ONLY a valid JSON object, no explanations. Use null for fields you cannot find.`,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find(block => block.type === 'text');
    const rawResponse = textContent?.type === 'text' ? textContent.text : '';

    console.log('[Drive Process] Claude response received');

    // Parsear JSON
    let extractedData: ExtractedData = {};
    try {
      const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = JSON.parse(jsonMatch[0]);
      }
    } catch {
      console.error('[Drive Process] Erro ao parsear JSON');
      return NextResponse.json({
        success: false,
        error: 'Não foi possível extrair dados do documento',
      });
    }

    // Limpar valores null
    Object.keys(extractedData).forEach(key => {
      const k = key as keyof ExtractedData;
      if (extractedData[k] === null || extractedData[k] === 'null') {
        delete extractedData[k];
      }
    });

    // Enviar para Baserow
    const baserowResult = await sendToBaserow(extractedData);

    if (!baserowResult.success) {
      return NextResponse.json({
        success: false,
        error: baserowResult.error,
        extractedData,
      });
    }

    // Mover arquivo para pasta de processados (opcional)
    const processedFolderId = process.env.RECEIVING_PROCESSED_FOLDER_ID;
    if (processedFolderId) {
      try {
        // Obter parents atuais
        const fileInfo = await drive.files.get({
          fileId,
          fields: 'parents',
        });

        await drive.files.update({
          fileId,
          addParents: processedFolderId,
          removeParents: fileInfo.data.parents?.join(','),
        });

        console.log('[Drive Process] Arquivo movido para pasta processados');
      } catch (moveError) {
        console.error('[Drive Process] Erro ao mover arquivo:', moveError);
        // Não falhar por causa disso
      }
    }

    return NextResponse.json({
      success: true,
      extractedData,
      baserowRowId: baserowResult.rowId,
    });
  } catch (error) {
    console.error('[Drive Process] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar arquivo',
      },
      { status: 500 }
    );
  }
}

async function sendToBaserow(data: ExtractedData): Promise<{ success: boolean; rowId?: number; error?: string }> {
  try {
    const baserowApiUrl = process.env.BASEROW_API_URL;
    const baserowToken = process.env.BASEROW_API_TOKEN;
    const tableId = process.env.TABLE_ID_RECEIVING_LOG;

    if (!baserowApiUrl || !baserowToken || !tableId) {
      return { success: false, error: 'Baserow não configurado' };
    }

    // Mapear campos para o formato do Baserow
    const rowData = {
      'Date Received': data.dateReceived || '',
      'PO Number': data.poNumber || '',
      'Supplier': data.supplier || '',
      'Supplier Location': data.supplierLocation || '',
      'Shipper': data.shipper || '',
      'Item Received': data.itemReceived || '',
      'Quantity': data.quantity ? parseFloat(data.quantity) : null,
      'Part Number': data.partNumber || '',
      'MFG Lot Number': data.manufacturerLotNumber || '',
      'Internal Lot Number': data.internalLotNumber || '',
      'Expiration Date': data.expirationDate || '',
      'Material Type': data.materialType || '',
      'Receiver Name': data.receiverName || '',
      'Notes': data.notes || '',
    };

    const response = await fetch(`${baserowApiUrl}/api/database/rows/table/${tableId}/`, {
      method: 'POST',
      headers: {
        'Authorization': `Token ${baserowToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(rowData),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Baserow] Erro:', errorText);
      return { success: false, error: `Erro ao enviar para Baserow: ${response.status}` };
    }

    const result = await response.json();
    console.log('[Baserow] Linha criada:', result.id);

    return { success: true, rowId: result.id };
  } catch (error) {
    console.error('[Baserow] Erro:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erro ao enviar para Baserow' };
  }
}
