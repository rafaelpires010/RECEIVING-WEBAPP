import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';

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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedFolderId = searchParams.get('folderId');

    // Usar o folderId da query ou o padrão do .env
    const folderId = requestedFolderId || process.env.RECEIVING_DRIVE_FOLDER_ID;

    if (!folderId) {
      return NextResponse.json(
        { success: false, error: 'RECEIVING_DRIVE_FOLDER_ID não configurado' },
        { status: 500 }
      );
    }

    const drive = await getDriveClient();

    // Buscar pastas e arquivos (PDF e imagens)
    const response = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      fields: 'files(id, name, mimeType, createdTime, webViewLink)',
      orderBy: 'folder,name',
      pageSize: 100,
    });

    const allFiles = response.data.files || [];

    // Filtrar para mostrar apenas pastas, PDFs e imagens
    const filteredFiles = allFiles.filter(f =>
      f.mimeType === 'application/vnd.google-apps.folder' ||
      f.mimeType === 'application/pdf' ||
      f.mimeType?.startsWith('image/')
    );

    console.log(`[Drive] Encontrados ${filteredFiles.length} itens na pasta ${folderId}`);

    return NextResponse.json({
      success: true,
      files: filteredFiles.map(f => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        createdTime: f.createdTime,
        webViewLink: f.webViewLink,
      })),
    });
  } catch (error) {
    console.error('[Drive] Erro ao listar arquivos:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao listar arquivos',
      },
      { status: 500 }
    );
  }
}
