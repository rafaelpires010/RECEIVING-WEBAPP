import { NextResponse } from 'next/server';
import { checkBaserowConnection } from '@/services/baserow.service';

export async function GET() {
  try {
    const baserowConnected = await checkBaserowConnection();

    return NextResponse.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        baserow: baserowConnected ? 'connected' : 'error',
      },
      env: {
        hasAnthropicKey: !!process.env.ANTHROPIC_API_KEY,
        hasBaserowToken: !!process.env.BASEROW_API_TOKEN,
        hasReceivingLogTableId: !!process.env.TABLE_ID_RECEIVING_LOG,
        hasDriveFolderId: !!process.env.GOOGLE_DRIVE_WATCH_FOLDER_ID,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: 'error',
        error: error instanceof Error ? error.message : 'Erro desconhecido',
      },
      { status: 500 }
    );
  }
}
