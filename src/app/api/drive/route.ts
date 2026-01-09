import { NextRequest, NextResponse } from 'next/server';
import { checkForNewFiles } from '@/services/drive.service';
import { processReceivingFile } from '@/services/processor.service';

export const maxDuration = 300; // 5 minutos para processar múltiplos arquivos

// GET: Listar arquivos pendentes na pasta
export async function GET() {
  try {
    const files = await checkForNewFiles();

    return NextResponse.json({
      success: true,
      count: files.length,
      files,
    });
  } catch (error) {
    console.error('[API Drive] Erro ao listar:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao listar arquivos',
      },
      { status: 500 }
    );
  }
}

// POST: Processar arquivos da pasta
export async function POST(request: NextRequest) {
  try {
    // Verificar autenticação apenas para requisições externas (webhook)
    // Requisições do próprio frontend são permitidas (origin check)
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');
    const isFromFrontend = origin?.includes('localhost') || referer?.includes('localhost') ||
                           origin?.includes('vercel.app') || referer?.includes('vercel.app');

    if (!isFromFrontend) {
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
    }

    // Verificar se deve processar arquivo específico ou todos
    const body = await request.json().catch(() => ({}));
    const fileId = body.fileId;

    if (fileId) {
      // Processar arquivo específico
      const files = await checkForNewFiles();
      const file = files.find((f) => f.id === fileId);

      if (!file) {
        return NextResponse.json(
          { success: false, message: 'Arquivo não encontrado' },
          { status: 404 }
        );
      }

      const result = await processReceivingFile(file);

      return NextResponse.json({
        success: result.success,
        result: result.log,
        entry: result.entry,
      });
    } else {
      // Processar todos os arquivos pendentes
      const files = await checkForNewFiles();

      if (files.length === 0) {
        return NextResponse.json({
          success: true,
          message: 'Nenhum arquivo para processar',
          processed: 0,
        });
      }

      console.log(`[API Drive] Processando ${files.length} arquivos...`);

      const results = [];
      let successCount = 0;
      let errorCount = 0;

      for (const file of files) {
        const result = await processReceivingFile(file);
        results.push({
          fileName: file.name,
          success: result.success,
          error: result.log.error,
          sheetRow: result.log.sheetRow,
        });

        if (result.success) {
          successCount++;
        } else {
          errorCount++;
        }

        // Pausa entre arquivos
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      return NextResponse.json({
        success: errorCount === 0,
        message: `Processados: ${successCount} sucesso, ${errorCount} erros`,
        processed: files.length,
        successCount,
        errorCount,
        results,
      });
    }
  } catch (error) {
    console.error('[API Drive] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao processar',
      },
      { status: 500 }
    );
  }
}
