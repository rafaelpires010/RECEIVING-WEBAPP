import { google, sheets_v4, drive_v3 } from 'googleapis';
import { ReceivingLogEntry } from '@/types/receiving';

let sheetsClient: sheets_v4.Sheets | null = null;
let driveClient: drive_v3.Drive | null = null;
let authClient: Awaited<ReturnType<InstanceType<typeof google.auth.GoogleAuth>['getClient']>> | null = null;

async function getAuthClient() {
  if (authClient) return authClient;

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive',
    ],
  });

  authClient = await auth.getClient();
  return authClient;
}

async function getSheetsClient(): Promise<sheets_v4.Sheets> {
  if (sheetsClient) return sheetsClient;

  const auth = await getAuthClient();
  sheetsClient = google.sheets({ version: 'v4', auth: auth as Parameters<typeof google.sheets>[0]['auth'] });
  return sheetsClient;
}

async function getDriveClient(): Promise<drive_v3.Drive> {
  if (driveClient) return driveClient;

  const auth = await getAuthClient();
  driveClient = google.drive({ version: 'v3', auth: auth as Parameters<typeof google.drive>[0]['auth'] });
  return driveClient;
}

export interface SheetResult {
  success: boolean;
  rowNumber?: number;
  error?: string;
}

/**
 * Adiciona entrada ao Receiving Log
 * Colunas A-Y conforme estrutura da planilha Novaeo
 */
export async function addToReceivingLog(entry: ReceivingLogEntry): Promise<SheetResult> {
  try {
    const sheets = await getSheetsClient();
    const spreadsheetId = process.env.RECEIVING_LOG_SHEET_ID;
    const sheetName = process.env.RECEIVING_LOG_SHEET_NAME || 'Receiving Log';

    if (!spreadsheetId) {
      throw new Error('RECEIVING_LOG_SHEET_ID não configurado');
    }

    // Formatar hora atual
    const now = new Date();
    const timeReceived = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });

    const productCategoryValue = entry.productCategory || entry.itemReceived || '';

    // Dados na ordem das colunas A-Y
    const rowData = [
      entry.expectedReceiptDate || '',      // A: Expected Rcpt Date
      entry.tracking || '',                  // B: Tracking
      entry.dateReceived,                    // C: Date Received
      timeReceived,                          // D: Time Received
      entry.courier || '',                   // E: Courier
      entry.supplier,                        // F: Supplier
      entry.invoiceNumber || '',             // G: Invoice #
      productCategoryValue,                  // H: Product Category
      entry.receivedBy || 'Automation',      // I: Received By
      entry.partNumber || '',                // J: Part Number
      entry.damage || 'n',                   // K: Damage
      entry.iskuBomId || '',                 // L: iSKU/BOM ID
      entry.labelCode || '',                 // M: Label Code
      entry.manufacturerLotNumber || '',     // N: MFG LOT NUMBER
      entry.internalLotNumber || '',         // O: Internal Lot Number
      entry.quantityReceived,                // P: Actual Qty
      entry.quantityExpected ?? '',          // Q: Expected Qty
      entry.uom || '',                       // R: UOM
      entry.discrepancy || '',               // S: Discrepancy
      entry.poNumber,                        // T: Novaeo PO Number
      entry.notes || '',                     // U: Notes
      entry.expirationDate || '',            // V: Expiration Date
      '',                                    // W: (vazio)
      '',                                    // X: Week Ending
      entry.documentLink || '',              // Y: Document Link
    ];

    console.log('[Sheets] Adicionando ao Receiving Log...');

    // Buscar última linha com dados
    const getResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:Y`,
    });

    const allRows = getResponse.data.values || [];
    let lastRowWithData = 0;

    for (let i = allRows.length - 1; i >= 0; i--) {
      const row = allRows[i];
      if (row && row.some((cell: string) => cell && cell.toString().trim() !== '')) {
        lastRowWithData = i + 1;
        break;
      }
    }

    const nextRow = lastRowWithData + 1;
    console.log('[Sheets] Inserindo na linha:', nextRow);

    // Inserir dados
    const response = await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A${nextRow}:Y${nextRow}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [rowData],
      },
    });

    const updatedRange = response.data.updatedRange;
    const rowMatch = updatedRange?.match(/!A(\d+):/);
    const rowNumber = rowMatch ? parseInt(rowMatch[1]) : nextRow;

    console.log('[Sheets] Dados adicionados na linha:', rowNumber);

    return { success: true, rowNumber };
  } catch (error) {
    console.error('[Sheets] Erro:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Atualiza status do PO no PO Log
 */
export async function updatePOLog(update: {
  poNumber: string;
  status: string;
  actualArrivalDate: string;
}): Promise<SheetResult> {
  try {
    const sheets = await getSheetsClient();
    const spreadsheetId = process.env.PO_LOG_SHEET_ID;
    const sheetName = process.env.PO_LOG_SHEET_NAME || 'PO Log';

    if (!spreadsheetId) {
      return { success: false, error: 'PO_LOG_SHEET_ID não configurado' };
    }

    // Buscar linha do PO
    const searchResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:A`,
    });

    const rows = searchResponse.data.values || [];
    let poRowIndex = -1;

    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === update.poNumber) {
        poRowIndex = i + 1;
        break;
      }
    }

    if (poRowIndex === -1) {
      console.warn('[Sheets] PO não encontrado:', update.poNumber);
      return { success: false, error: `PO ${update.poNumber} não encontrado` };
    }

    // Atualizar status e data (colunas E e F)
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${sheetName}!E${poRowIndex}`, values: [[update.status]] },
          { range: `${sheetName}!F${poRowIndex}`, values: [[update.actualArrivalDate]] },
        ],
      },
    });

    console.log('[Sheets] PO Log atualizado:', update.poNumber);
    return { success: true, rowNumber: poRowIndex };
  } catch (error) {
    console.error('[Sheets] Erro ao atualizar PO Log:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Testa conexão com Google Sheets
 */
export async function testConnection(): Promise<{ success: boolean; error?: string }> {
  try {
    const sheets = await getSheetsClient();
    const spreadsheetId = process.env.RECEIVING_LOG_SHEET_ID;

    if (!spreadsheetId) {
      return { success: false, error: 'RECEIVING_LOG_SHEET_ID não configurado' };
    }

    await sheets.spreadsheets.get({ spreadsheetId });
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro de conexão',
    };
  }
}

export interface ReceivingFormData {
  poNumber: string;
  dateReceived: string;
  supplier?: string;
  supplierLocation?: string;
  shipper?: string;
  iskuBomId?: string;
  labelCode?: string;
  quantity: number;
  partNumber?: string;
  manufacturerLotNumber?: string;
  internalLotNumber?: string;
  expirationDate?: string;
  tracking?: string;
  notes?: string;
  materialType?: 'raw' | 'packaging' | 'label' | 'misc';
  containerType?: string;
  receiverName?: string;
}

export interface CopyTemplateResult {
  success: boolean;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  pdfBase64?: string;
  pdfUrl?: string;
  error?: string;
}

/**
 * Copia o template de formulário de recebimento, preenche com os dados e exporta como PDF
 */
export async function copyReceivingFormTemplate(
  data: ReceivingFormData
): Promise<CopyTemplateResult> {
  try {
    const drive = await getDriveClient();
    const sheets = await getSheetsClient();
    const templateId = process.env.RECEIVING_FORM_TEMPLATE_ID;

    if (!templateId) {
      return { success: false, error: 'RECEIVING_FORM_TEMPLATE_ID não configurado' };
    }

    // Gerar nome para a nova planilha
    const timestamp = new Date().toISOString().split('T')[0];
    const newFileName = `Receiving - ${data.poNumber} - ${timestamp}`;

    console.log('[Sheets] Copiando template:', templateId);
    console.log('[Sheets] Novo nome:', newFileName);

    // Copiar o arquivo
    const copyResponse = await drive.files.copy({
      fileId: templateId,
      requestBody: {
        name: newFileName,
      },
    });

    const newSpreadsheetId = copyResponse.data.id;

    if (!newSpreadsheetId) {
      return { success: false, error: 'Falha ao copiar template' };
    }

    console.log('[Sheets] Template copiado, ID:', newSpreadsheetId);

    // Obter o sheetId (GID) da primeira aba
    const spreadsheetInfo = await sheets.spreadsheets.get({
      spreadsheetId: newSpreadsheetId,
    });
    const sheetId = spreadsheetInfo.data.sheets?.[0]?.properties?.sheetId || 0;

    // Mapeamento de campos para células baseado no layout do CSV
    // Linha 6: Date | PO No. | Supplier
    // Linha 7: Supplier Location | Shipper
    // Linha 11: Receiver/Date | Comments
    // Linha 14: Material Type checkboxes
    // Linha 15: Item Received | Mfg. Lot Number
    // Linha 16: Part ID Number | Exp. Date | Internal Lot No.
    // Linha 17: Qty. Received | Type/Weight of Container
    // Linha 18: Total Qty.
    // Linha 22-25: Label/Printed Pouch CODE
    const updates = [
      // Cabeçalho - Linha 6
      { range: 'A6', value: data.dateReceived },
      { range: 'C6', value: data.poNumber },
      { range: 'F6', value: data.supplier || '' },
      // Linha 7
      { range: 'A7', value: data.supplierLocation || '' },
      { range: 'F7', value: data.shipper || '' },
      // Linha 11 - Receiver/Date
      { range: 'C11', value: `${data.receiverName || ''} ${data.dateReceived}` },
      // Linha 14 - Material Type (marcar com X)
      ...(data.materialType === 'raw' ? [{ range: 'B14', value: 'X' }] : []),
      ...(data.materialType === 'packaging' ? [{ range: 'D14', value: 'X' }] : []),
      ...(data.materialType === 'label' ? [{ range: 'F14', value: 'X' }] : []),
      ...(data.materialType === 'misc' ? [{ range: 'H14', value: 'X' }] : []),
      // Linha 15 - Item Received | Mfg. Lot Number
      { range: 'A15', value: data.iskuBomId || '' },
      { range: 'F15', value: data.manufacturerLotNumber || '' },
      // Linha 16 - Part ID | Exp Date | Internal Lot
      { range: 'A16', value: data.partNumber || '' },
      { range: 'D16', value: data.expirationDate || '' },
      { range: 'G16', value: data.internalLotNumber || '' },
      // Linha 17 - Qty | Container Type
      { range: 'A17', value: data.quantity.toString() },
      { range: 'F17', value: data.containerType || '' },
      // Linha 18 - Total Qty
      { range: 'A18', value: data.quantity.toString() },
      // Linha 22-25 - Label Code
      { range: 'A23', value: data.labelCode || '' },
    ];

    // Filtrar apenas campos com valor
    const dataToUpdate = updates
      .filter(u => u.value)
      .map(u => ({
        range: u.range,
        values: [[u.value]],
      }));

    if (dataToUpdate.length > 0) {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: newSpreadsheetId,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data: dataToUpdate,
        },
      });

      console.log('[Sheets] Dados preenchidos na planilha');
    }

    // Adicionar notas (Comments) nas linhas 27-31 se houver
    if (data.notes) {
      const noteLines = data.notes.match(/.{1,50}/g) || [];
      const noteUpdates = noteLines.slice(0, 5).map((line, index) => ({
        range: `A${27 + index}`,
        values: [[line]],
      }));

      if (noteUpdates.length > 0) {
        await sheets.spreadsheets.values.batchUpdate({
          spreadsheetId: newSpreadsheetId,
          requestBody: {
            valueInputOption: 'USER_ENTERED',
            data: noteUpdates,
          },
        });
      }
    }

    const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${newSpreadsheetId}/edit`;

    // Exportar como PDF
    console.log('[Sheets] Exportando como PDF...');
    const pdfResult = await exportSheetAsPdf(newSpreadsheetId, sheetId);

    return {
      success: true,
      spreadsheetId: newSpreadsheetId,
      spreadsheetUrl,
      pdfBase64: pdfResult.pdfBase64,
      pdfUrl: pdfResult.pdfUrl,
    };
  } catch (error) {
    console.error('[Sheets] Erro ao copiar template:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro ao copiar template',
    };
  }
}

/**
 * Exporta uma planilha do Google Sheets como PDF
 */
export async function exportSheetAsPdf(
  spreadsheetId: string,
  sheetId: number = 0
): Promise<{ pdfBase64?: string; pdfUrl?: string; error?: string }> {
  try {
    const auth = await getAuthClient();

    // URL para exportar como PDF
    const exportUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?` +
      `format=pdf&` +
      `gid=${sheetId}&` +
      `size=letter&` +
      `portrait=true&` +
      `fitw=true&` +
      `gridlines=false&` +
      `printtitle=false&` +
      `sheetnames=false&` +
      `pagenum=false&` +
      `fzr=false&` +
      `top_margin=0.25&` +
      `bottom_margin=0.25&` +
      `left_margin=0.25&` +
      `right_margin=0.25`;

    console.log('[Sheets] URL de exportação PDF:', exportUrl);

    // Fazer requisição autenticada
    const response = await fetch(exportUrl, {
      headers: {
        Authorization: `Bearer ${(auth as { credentials?: { access_token?: string } }).credentials?.access_token}`,
      },
    });

    if (!response.ok) {
      console.error('[Sheets] Erro ao exportar PDF:', response.status, response.statusText);
      return { error: `Erro ao exportar PDF: ${response.status}` };
    }

    const pdfBuffer = await response.arrayBuffer();
    const pdfBase64 = Buffer.from(pdfBuffer).toString('base64');

    console.log('[Sheets] PDF exportado com sucesso, tamanho:', Math.round(pdfBase64.length / 1024), 'KB');

    // URL pública para visualização (requer permissão)
    const pdfUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=pdf&gid=${sheetId}`;

    return { pdfBase64, pdfUrl };
  } catch (error) {
    console.error('[Sheets] Erro ao exportar PDF:', error);
    return { error: error instanceof Error ? error.message : 'Erro ao exportar PDF' };
  }
}
