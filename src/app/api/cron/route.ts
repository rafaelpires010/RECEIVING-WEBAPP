import { NextRequest, NextResponse } from 'next/server';
import { checkForNewFiles } from '@/services/drive.service';
import { processReceivingFile } from '@/services/processor.service';

export const maxDuration = 300; // 5 minutos

/**
 * Endpoint para cron job (Vercel Cron ou externo)
 * Processa automaticamente novos arquivos na pasta do Google Drive
 */
export async function GET(request: NextRequest) {
  try {
    // Verificar autenticação via CRON_SECRET
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret) {
      const authHeader = request.headers.get('authorization');
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json(
          { success: false, message: 'Não autorizado' },
          { status: 401 }
        );
      }
    }

    console.log('[CRON] Verificando novos arquivos...');

    // Buscar arquivos pendentes
    const files = await checkForNewFiles();

    if (files.length === 0) {
      console.log('[CRON] Nenhum arquivo para processar');
      return NextResponse.json({
        success: true,
        message: 'Nenhum arquivo para processar',
        processed: 0,
        timestamp: new Date().toISOString(),
      });
    }

    console.log(`[CRON] Encontrados ${files.length} arquivos`);

    // Processar cada arquivo
    const results = [];
    let successCount = 0;
    let errorCount = 0;

    for (const file of files) {
      try {
        const result = await processReceivingFile(file);

        results.push({
          fileName: file.name,
          fileId: file.id,
          success: result.success,
          error: result.log.error,
          sheetRow: result.log.sheetRow,
          confidence: result.log.confidence,
        });

        if (result.success) {
          successCount++;
        } else {
          errorCount++;
        }
      } catch (error) {
        results.push({
          fileName: file.name,
          fileId: file.id,
          success: false,
          error: error instanceof Error ? error.message : 'Erro desconhecido',
        });
        errorCount++;
      }

      // Pausa entre processamentos
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    console.log(`[CRON] Concluído: ${successCount} sucesso, ${errorCount} erros`);

    return NextResponse.json({
      success: true,
      message: `Processados: ${successCount} sucesso, ${errorCount} erros`,
      processed: files.length,
      successCount,
      errorCount,
      results,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[CRON] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro no cron',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
