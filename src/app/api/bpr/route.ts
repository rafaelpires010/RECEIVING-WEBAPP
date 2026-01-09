import { NextRequest, NextResponse } from 'next/server';
import { processBPRImage, processBPRPDF } from '@/services/bpr-ocr.service';
import { processBPR, checkBaserowConnection } from '@/services/baserow.service';
import { detectMimeType } from '@/services/ocr.service';

export const maxDuration = 120; // 2 minutos para processar BPR

/**
 * POST /api/bpr - Processa um BPR (upload direto)
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'Nenhum arquivo enviado' },
        { status: 400 }
      );
    }

    console.log(`[API BPR] Processando: ${file.name}`);

    // Converter para buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const mimeType = detectMimeType(buffer);

    console.log(`[API BPR] Arquivo: ${buffer.length} bytes, tipo: ${mimeType}`);

    // Processar OCR
    let ocrResult;
    if (mimeType === 'application/pdf') {
      const pdfBase64 = buffer.toString('base64');
      ocrResult = await processBPRPDF(pdfBase64);
    } else {
      const imageBase64 = buffer.toString('base64');
      const imageMimeType = mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
      ocrResult = await processBPRImage(imageBase64, imageMimeType);
    }

    if (!ocrResult.success || !ocrResult.data) {
      return NextResponse.json({
        success: false,
        error: 'Falha na extração OCR',
        details: ocrResult.errors,
        rawText: ocrResult.rawText,
      });
    }

    console.log(`[API BPR] OCR concluído. MO: ${ocrResult.data.moNumber}, Partes: ${ocrResult.data.partsUsage?.length || 0}`);

    // Processar no Baserow
    const baserowResult = await processBPR(ocrResult.data);

    return NextResponse.json({
      success: baserowResult.success,
      message: baserowResult.message,
      extractedData: ocrResult.data,
      confidence: ocrResult.confidence,
      baserowResult: {
        moId: baserowResult.moId,
        moNumber: baserowResult.moNumber,
        partsUsageCreated: baserowResult.partsUsageCreated,
        partsUsageIds: baserowResult.partsUsageIds,
      },
      error: baserowResult.error,
    });
  } catch (error) {
    console.error('[API BPR] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar BPR',
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/bpr - Verifica status da conexão Baserow
 */
export async function GET() {
  try {
    const isConnected = await checkBaserowConnection();

    return NextResponse.json({
      success: true,
      baserow: {
        connected: isConnected,
        configured: !!process.env.BASEROW_API_TOKEN,
      },
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Erro ao verificar conexão',
    });
  }
}
