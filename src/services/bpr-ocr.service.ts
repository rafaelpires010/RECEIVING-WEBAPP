import Anthropic from '@anthropic-ai/sdk';
import { BPRFormData, BPRFormSchema, BPRPartUsage } from '@/types/receiving';

let anthropic: Anthropic | null = null;

function getAnthropicClient(): Anthropic {
  if (!anthropic) {
    anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
  }
  return anthropic;
}

const BPR_EXTRACTION_PROMPT = `You are an expert at extracting data from scanned Batch Production Records (BPRs) for Novaeo manufacturing.

Analyze the BPR image/PDF and extract the following information:

## REQUIRED FIELDS:
1. **moNumber** - Manufacturing Order Number (format: MO-MMDDYY-XX, e.g., "MO-122225-02")
2. **completionDate** - Date the production was completed (format: YYYY-MM-DD)
3. **grossProduced** - Total quantity produced (number only)

## OPTIONAL FIELDS:
4. **finishedGoodName** - Name of the finished product
5. **finishedGoodIsku** - Internal SKU of the finished product (e.g., "TN-Liquid-Stevia-Drops-8oz")
6. **notes** - Any additional notes or observations

## PARTS USAGE (extract ALL parts used):
For each part/component used in production, extract:
- **partName** - Part BOM ID or description (e.g., "RM-PWD-Organic-Cranberry", "BTL-24-410-Cylinder-Round-8oz-White", "LABL-4x6-WHYZ-Beta-Alanine-525g")
- **quantity** - Quantity used (number)
- **lotNumber** - Internal Lot Number if visible (e.g., "RM-PWD-Stevia-123")
- **labelCode** - Label code if it's a label part
- **waste** - Waste/spillage amount if noted
- **notes** - Any notes about this specific part

## PART NAME PATTERNS:
- Raw Materials: Start with "RM-" (e.g., "RM-PWD-Organic-Cranberry", "RM-PURIFIED-WATER")
- Bottles: Start with "BTL-" (e.g., "BTL-24-410-Cylinder-Round-8oz-White")
- Caps: Start with "CAP-" (e.g., "CAP-24-410-Ribbed-Black")
- Labels: Start with "LABL-" (e.g., "LABL-4x6-WHYZ-Tongkat-Ali-Powder-4oz")
- Pouches: Start with "PCH-" (e.g., "PCH-5oz-Stndup-WH-Matt")
- Boxes: Start with "BX-" or "BOX-"
- Scoops: Start with "SCOOP-"

## CRITICAL RULES:
- MO Number format is MO-MMDDYY-XX (month/day/year-sequence)
- Dates should be YYYY-MM-DD format
- Extract ALL parts mentioned in the BPR
- If a field is not visible, use null
- grossProduced should be a number, not a string

Return ONLY valid JSON:
{
  "moNumber": "string",
  "completionDate": "string (YYYY-MM-DD)",
  "grossProduced": number,
  "finishedGoodName": "string or null",
  "finishedGoodIsku": "string or null",
  "partsUsage": [
    {
      "partName": "string",
      "quantity": number,
      "lotNumber": "string or null",
      "labelCode": "string or null",
      "waste": number or null,
      "notes": "string or null"
    }
  ],
  "notes": "string or null"
}`;

export interface BPROCRResult {
  success: boolean;
  data?: BPRFormData;
  rawText?: string;
  confidence?: number;
  errors?: string[];
}

/**
 * Processa uma imagem de BPR com Claude Vision
 */
export async function processBPRImage(
  imageBase64: string,
  mimeType: 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' = 'image/jpeg'
): Promise<BPROCRResult> {
  try {
    console.log('[BPR-OCR] Iniciando processamento de imagem...');

    const response = await getAnthropicClient().messages.create({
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
                media_type: mimeType,
                data: imageBase64,
              },
            },
            {
              type: 'text',
              text: BPR_EXTRACTION_PROMPT,
            },
          ],
        },
      ],
    });

    return parseOCRResponse(response);
  } catch (error) {
    console.error('[BPR-OCR] Erro ao processar imagem:', error);
    return {
      success: false,
      errors: [error instanceof Error ? error.message : 'Erro desconhecido'],
    };
  }
}

/**
 * Processa um PDF de BPR diretamente com Claude
 */
export async function processBPRPDF(pdfBase64: string): Promise<BPROCRResult> {
  try {
    console.log('[BPR-OCR] Iniciando processamento de PDF...');

    const response = await getAnthropicClient().messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4000,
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
              text: BPR_EXTRACTION_PROMPT,
            },
          ],
        },
      ],
    });

    return parseOCRResponse(response);
  } catch (error) {
    console.error('[BPR-OCR] Erro ao processar PDF:', error);
    return {
      success: false,
      errors: [error instanceof Error ? error.message : 'Erro desconhecido'],
    };
  }
}

/**
 * Parse da resposta do Claude
 */
function parseOCRResponse(response: Anthropic.Message): BPROCRResult {
  const textContent = response.content.find((block) => block.type === 'text');
  if (!textContent || textContent.type !== 'text') {
    return { success: false, errors: ['Resposta sem texto'] };
  }

  const rawText = textContent.text.trim();
  console.log('[BPR-OCR] Resposta bruta:', rawText.substring(0, 300));

  // Parse JSON
  let parsedData: unknown;
  try {
    const cleanJson = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    parsedData = JSON.parse(cleanJson);
  } catch {
    return { success: false, rawText, errors: ['Erro ao parsear JSON'] };
  }

  // Pós-processar dados
  const correctedData = postProcessBPRData(parsedData as Record<string, unknown>);

  // Validar
  const validationResult = BPRFormSchema.safeParse(correctedData);
  if (!validationResult.success) {
    return {
      success: false,
      rawText,
      errors: validationResult.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`),
    };
  }

  // Calcular confiança
  const confidence = calculateConfidence(validationResult.data);

  console.log('[BPR-OCR] Sucesso! Confiança:', confidence, '%');
  console.log('[BPR-OCR] MO:', validationResult.data.moNumber);
  console.log('[BPR-OCR] Partes extraídas:', validationResult.data.partsUsage?.length || 0);

  return {
    success: true,
    data: validationResult.data,
    rawText,
    confidence,
  };
}

/**
 * Pós-processamento dos dados extraídos
 */
function postProcessBPRData(data: Record<string, unknown>): Record<string, unknown> {
  const corrected = { ...data };

  // Garantir que grossProduced é número
  if (typeof corrected.grossProduced === 'string') {
    corrected.grossProduced = parseFloat(corrected.grossProduced) || 0;
  }

  // Normalizar MO Number
  if (corrected.moNumber && typeof corrected.moNumber === 'string') {
    let mo = corrected.moNumber.toUpperCase().trim();
    // Garantir formato MO-XXXXXX-XX
    if (!mo.startsWith('MO-')) {
      mo = 'MO-' + mo;
    }
    corrected.moNumber = mo;
  }

  // Processar partsUsage
  if (Array.isArray(corrected.partsUsage)) {
    corrected.partsUsage = (corrected.partsUsage as BPRPartUsage[]).map((part) => {
      const processedPart = { ...part };

      // Garantir que quantity é número
      if (typeof processedPart.quantity === 'string') {
        processedPart.quantity = parseFloat(processedPart.quantity) || 0;
      }

      // Garantir que waste é número ou null
      if (typeof processedPart.waste === 'string') {
        processedPart.waste = parseFloat(processedPart.waste) || null;
      }

      return processedPart;
    });
  }

  return corrected;
}

/**
 * Calcular confiança baseada nos campos extraídos
 */
function calculateConfidence(data: BPRFormData): number {
  let score = 0;
  const maxScore = 10;

  // Campos obrigatórios (peso 2 cada)
  if (data.moNumber && data.moNumber.match(/^MO-\d{6}-\d{2}$/)) score += 2;
  else if (data.moNumber) score += 1;

  if (data.completionDate && data.completionDate.match(/^\d{4}-\d{2}-\d{2}$/)) score += 2;
  else if (data.completionDate) score += 1;

  if (data.grossProduced > 0) score += 2;

  // Partes extraídas (peso 2)
  if (data.partsUsage && data.partsUsage.length > 0) {
    score += Math.min(2, data.partsUsage.length * 0.5);
  }

  // Campos opcionais (peso 1 cada)
  if (data.finishedGoodIsku) score += 1;
  if (data.finishedGoodName) score += 1;

  return Math.round((score / maxScore) * 100);
}
