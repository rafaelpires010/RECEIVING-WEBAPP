import { NextRequest, NextResponse } from 'next/server';
import { processUploadedFile } from '@/services/processor.service';

export const maxDuration = 60; // Máximo 60 segundos para processamento

export async function POST(request: NextRequest) {
  try {
    // Verificar autenticação
    const webhookSecret = process.env.WEBHOOK_SECRET;
    if (webhookSecret) {
      const providedSecret = request.headers.get('x-webhook-secret');
      if (providedSecret !== webhookSecret) {
        return NextResponse.json(
          { success: false, message: 'Não autorizado' },
          { status: 401 }
        );
      }
    }

    // Obter arquivo do form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, message: 'Nenhum arquivo enviado' },
        { status: 400 }
      );
    }

    // Converter para buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.log(`[API] Arquivo recebido: ${file.name} (${buffer.length} bytes)`);

    // Processar
    const result = await processUploadedFile(buffer, file.name);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message: result.log.error || 'Erro no processamento',
          log: result.log,
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Processado com sucesso',
      log: result.log,
      entry: result.entry,
    });
  } catch (error) {
    console.error('[API] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Erro interno',
      },
      { status: 500 }
    );
  }
}
