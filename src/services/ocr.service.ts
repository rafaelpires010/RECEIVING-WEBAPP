import Anthropic from '@anthropic-ai/sdk';
import { ReceivingFormData, ReceivingFormSchema } from '@/types/receiving';

let anthropic: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (!anthropic) {
    anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }
  return anthropic;
}

const EXTRACTION_PROMPT = `You are an expert at extracting data from warehouse receiving forms for Novaeo.

Analyze the receiving form image and extract the following fields:

## REQUIRED FIELDS:
1. **poNumber** - Purchase Order Number (labeled "PO #", "PO Number", "Novaeo PO", "PO")
2. **dateReceived** - Date received (format: YYYY-MM-DD)
3. **supplier** - Supplier/Vendor name (e.g., "Apollon Nutrition", "Wizard Labels")
4. **itemReceived** - Product description
5. **quantityReceived** - Actual quantity (number only)

## INVENTORY CODES (VERY IMPORTANT - these are DIFFERENT fields):
6. **partNumber** - Short code like "RM 004", "RM 009", "Pal 009", "RH 004" (usually handwritten)
7. **iskuBomId** - Internal SKU/BOM ID. Format: PREFIX-DESCRIPTION
   - Starts with: RM-, LABL-, AY-, or similar
   - Examples: "RM-PWD-Organic-Cranberry", "LABL-4x6-WHYZ-Beta-Alanine-525g"
   - This is a LONG descriptive code
8. **labelCode** - Label/UPC/SKU code. Format varies:
   - Starts with: WZ-, TA-, BTP-, or is numeric
   - Examples: "WZ-DHM-30g-AL-1", "TA-Patch-24p-AL-1", "C25062502", "HF2507300203"
   - This is usually SHORTER than iskuBomId

## LOT NUMBERS (DIFFERENT from label codes):
9. **manufacturerLotNumber** - MFG LOT number (batch from manufacturer)
   - Usually just numbers or alphanumeric like "150156", "22401020102"
   - NOT codes starting with HF, WZ, RM, LABL
10. **internalLotNumber** - Internal lot assigned by company

## OTHER FIELDS:
11. **quantityExpected** - Expected qty from PO
12. **uom** - Unit of Measure (kg, lbs, units, each, bags)
13. **discrepancy** - Any issues noted
14. **notes** - Additional observations
15. **expirationDate** - Format: YYYY-MM-DD
16. **invoiceNumber** - Invoice #
17. **tracking** - Tracking number
18. **productCategory** - Product type
19. **damage** - "y" if damaged, "n" if not
20. **courier** - Carrier: UPS, USPS, FedEx, Old Dominion, TFORCE, DHL, QTE, Dot-Line Transportation, Ultra Pure, C&S Transportation

## CRITICAL RULES:
- Codes starting with "HF" followed by numbers are labelCode, NOT manufacturerLotNumber
- Codes starting with "RM-", "LABL-", "AY-" are iskuBomId
- Codes starting with "WZ-", "TA-", "BTP-", "C", "HF" are labelCode
- manufacturerLotNumber is usually just a simple number like "150156"
- If a field is not visible, use null
- Dates should be YYYY-MM-DD format

Return ONLY valid JSON:
{
  "poNumber": "string",
  "dateReceived": "string",
  "supplier": "string",
  "itemReceived": "string",
  "partNumber": "string or null",
  "iskuBomId": "string or null",
  "labelCode": "string or null",
  "manufacturerLotNumber": "string or null",
  "internalLotNumber": "string or null",
  "quantityReceived": number,
  "quantityExpected": number or null,
  "uom": "string or null",
  "discrepancy": "string or null",
  "notes": "string or null",
  "expirationDate": "string or null",
  "invoiceNumber": "string or null",
  "tracking": "string or null",
  "productCategory": "string or null",
  "damage": "string or null",
  "deliveryDate": "string or null",
  "courier": "string or null"
}`;

// Pós-processamento para corrigir erros comuns
function postProcessOCRData(data: Record<string, unknown>): Record<string, unknown> {
  const corrected = { ...data };

  const iskuBomIdPatterns = /^(RM-|LABL-|AY-)/i;
  const labelCodePatterns = /^(WZ-|TA-|BTP-|C\d|HF\d|OCP)/i;

  // Corrigir manufacturerLotNumber que contém labelCode
  if (corrected.manufacturerLotNumber && typeof corrected.manufacturerLotNumber === 'string') {
    const mfgLot = corrected.manufacturerLotNumber;
    if (labelCodePatterns.test(mfgLot)) {
      if (!corrected.labelCode) corrected.labelCode = mfgLot;
      corrected.manufacturerLotNumber = null;
    }
    if (iskuBomIdPatterns.test(mfgLot)) {
      if (!corrected.iskuBomId) corrected.iskuBomId = mfgLot;
      corrected.manufacturerLotNumber = null;
    }
  }

  // Corrigir labelCode que contém iskuBomId
  if (corrected.labelCode && typeof corrected.labelCode === 'string') {
    if (iskuBomIdPatterns.test(corrected.labelCode)) {
      if (!corrected.iskuBomId) corrected.iskuBomId = corrected.labelCode;
      corrected.labelCode = null;
    }
  }

  // Corrigir iskuBomId que contém labelCode
  if (corrected.iskuBomId && typeof corrected.iskuBomId === 'string') {
    if (labelCodePatterns.test(corrected.iskuBomId) && !iskuBomIdPatterns.test(corrected.iskuBomId)) {
      if (!corrected.labelCode) corrected.labelCode = corrected.iskuBomId;
      corrected.iskuBomId = null;
    }
  }

  // Normalizar courier
  if (corrected.courier && typeof corrected.courier === 'string') {
    const courierMap: Record<string, string> = {
      'FEDEX': 'FedEx',
      'UPS': 'UPS',
      'USPS': 'USPS',
      'DHL': 'DHL',
      'OLD DOMINION': 'Old Dominion',
      'TFORCE': 'TFORCE',
    };
    const upper = corrected.courier.toUpperCase().trim();
    corrected.courier = courierMap[upper] || corrected.courier;
  }

  return corrected;
}

export interface OCRResult {
  success: boolean;
  data?: ReceivingFormData;
  rawText?: string;
  confidence?: number;
  errors?: string[];
}

export async function processReceivingForm(
  imageBase64: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' = 'image/jpeg'
): Promise<OCRResult> {
  try {
    console.log('[OCR] Iniciando processamento...');

    const response = await getAnthropicClient().messages.create({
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
                media_type: mimeType,
                data: imageBase64,
              },
            },
            {
              type: 'text',
              text: EXTRACTION_PROMPT,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find((block) => block.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      return { success: false, errors: ['Resposta sem texto'] };
    }

    const rawText = textContent.text.trim();
    console.log('[OCR] Resposta bruta:', rawText.substring(0, 200));

    // Parse JSON
    let parsedData: unknown;
    try {
      const cleanJson = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsedData = JSON.parse(cleanJson);
    } catch {
      return { success: false, rawText, errors: ['Erro ao parsear JSON'] };
    }

    // Pós-processar
    const correctedData = postProcessOCRData(parsedData as Record<string, unknown>);

    // Validar
    const validationResult = ReceivingFormSchema.safeParse(correctedData);
    if (!validationResult.success) {
      return {
        success: false,
        rawText,
        errors: validationResult.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
      };
    }

    // Calcular confiança
    const requiredFields = ['poNumber', 'dateReceived', 'supplier', 'itemReceived', 'quantityReceived'];
    const optionalFields = ['partNumber', 'labelCode', 'manufacturerLotNumber', 'iskuBomId'];
    let score = 0;
    const totalWeight = requiredFields.length * 2 + optionalFields.length;

    for (const field of requiredFields) {
      if (validationResult.data[field as keyof ReceivingFormData]) score += 2;
    }
    for (const field of optionalFields) {
      if (validationResult.data[field as keyof ReceivingFormData]) score += 1;
    }

    const confidence = Math.round((score / totalWeight) * 100);

    console.log('[OCR] Sucesso! Confiança:', confidence, '%');

    return {
      success: true,
      data: validationResult.data,
      rawText,
      confidence,
    };
  } catch (error) {
    console.error('[OCR] Erro:', error);
    return {
      success: false,
      errors: [error instanceof Error ? error.message : 'Erro desconhecido'],
    };
  }
}

/**
 * Processa um PDF diretamente com Claude
 */
export async function processReceivingFormPDF(pdfBase64: string): Promise<OCRResult> {
  try {
    console.log('[OCR] Iniciando processamento de PDF...');

    const response = await getAnthropicClient().messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: pdfBase64,
              },
            },
            {
              type: 'text',
              text: EXTRACTION_PROMPT,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find((block) => block.type === 'text');
    if (!textContent || textContent.type !== 'text') {
      return { success: false, errors: ['Resposta sem texto'] };
    }

    const rawText = textContent.text.trim();
    console.log('[OCR] Resposta bruta:', rawText.substring(0, 200));

    // Parse JSON
    let parsedData: unknown;
    try {
      const cleanJson = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsedData = JSON.parse(cleanJson);
    } catch {
      return { success: false, rawText, errors: ['Erro ao parsear JSON'] };
    }

    // Pós-processar
    const correctedData = postProcessOCRData(parsedData as Record<string, unknown>);

    // Validar
    const validationResult = ReceivingFormSchema.safeParse(correctedData);
    if (!validationResult.success) {
      return {
        success: false,
        rawText,
        errors: validationResult.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
      };
    }

    // Calcular confiança
    const requiredFields = ['poNumber', 'dateReceived', 'supplier', 'itemReceived', 'quantityReceived'];
    const optionalFields = ['partNumber', 'labelCode', 'manufacturerLotNumber', 'iskuBomId'];
    let score = 0;
    const totalWeight = requiredFields.length * 2 + optionalFields.length;

    for (const field of requiredFields) {
      if (validationResult.data[field as keyof ReceivingFormData]) score += 2;
    }
    for (const field of optionalFields) {
      if (validationResult.data[field as keyof ReceivingFormData]) score += 1;
    }

    const confidence = Math.round((score / totalWeight) * 100);

    console.log('[OCR] PDF processado! Confiança:', confidence, '%');

    return {
      success: true,
      data: validationResult.data,
      rawText,
      confidence,
    };
  } catch (error) {
    console.error('[OCR] Erro ao processar PDF:', error);
    return {
      success: false,
      errors: [error instanceof Error ? error.message : 'Erro desconhecido'],
    };
  }
}

// Detectar tipo MIME
export function detectMimeType(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'application/pdf' {
  const header = buffer.subarray(0, 4).toString('hex');
  if (header.startsWith('ffd8ff')) return 'image/jpeg';
  if (header.startsWith('89504e47')) return 'image/png';
  if (header.startsWith('47494638')) return 'image/gif';
  if (header.startsWith('52494646')) return 'image/webp';
  if (header.startsWith('25504446')) return 'application/pdf';
  return 'image/jpeg';
}
