import { google, drive_v3 } from 'googleapis';
import { DriveFile } from '@/types/receiving';

let driveClient: drive_v3.Drive | null = null;

async function getDriveClient(): Promise<drive_v3.Drive> {
  if (driveClient) return driveClient;

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: [
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/drive.file',
    ],
  });

  const authClient = await auth.getClient();
  driveClient = google.drive({ version: 'v3', auth: authClient as Parameters<typeof google.drive>[0]['auth'] });
  return driveClient;
}

/**
 * Lista arquivos na pasta de recebimento
 */
export async function listFilesInFolder(folderId?: string): Promise<DriveFile[]> {
  try {
    const drive = await getDriveClient();
    const targetFolderId = folderId || process.env.GOOGLE_DRIVE_WATCH_FOLDER_ID;

    if (!targetFolderId) {
      throw new Error('GOOGLE_DRIVE_WATCH_FOLDER_ID não configurado');
    }

    const response = await drive.files.list({
      q: `'${targetFolderId}' in parents and trashed = false`,
      fields: 'files(id, name, mimeType, createdTime, webViewLink, size)',
      orderBy: 'createdTime desc',
      pageSize: 50,
    });

    const files: DriveFile[] = (response.data.files || []).map((file) => ({
      id: file.id || '',
      name: file.name || '',
      mimeType: file.mimeType || '',
      createdTime: file.createdTime || '',
      webViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
      size: file.size || undefined,
    }));

    console.log('[Drive] Encontrados', files.length, 'arquivos');
    return files;
  } catch (error) {
    console.error('[Drive] Erro ao listar arquivos:', error);
    throw error;
  }
}

/**
 * Baixa arquivo do Google Drive
 */
export async function downloadFile(fileId: string): Promise<Buffer> {
  try {
    const drive = await getDriveClient();

    const response = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'arraybuffer' }
    );

    const buffer = Buffer.from(response.data as ArrayBuffer);
    console.log('[Drive] Arquivo baixado:', buffer.length, 'bytes');
    return buffer;
  } catch (error) {
    console.error('[Drive] Erro ao baixar arquivo:', error);
    throw error;
  }
}

/**
 * Move arquivo para outra pasta
 */
export async function moveFile(fileId: string, targetFolderId: string): Promise<boolean> {
  try {
    const drive = await getDriveClient();

    // Buscar pasta atual
    const file = await drive.files.get({
      fileId,
      fields: 'parents',
    });

    const previousParents = file.data.parents?.join(',') || '';

    // Mover para nova pasta
    await drive.files.update({
      fileId,
      addParents: targetFolderId,
      removeParents: previousParents,
      fields: 'id, parents',
    });

    console.log('[Drive] Arquivo movido:', fileId, '→', targetFolderId);
    return true;
  } catch (error) {
    console.error('[Drive] Erro ao mover arquivo:', error);
    return false;
  }
}

/**
 * Move para pasta de processados
 */
export async function moveToProcessed(fileId: string): Promise<boolean> {
  const processedFolderId = process.env.GOOGLE_DRIVE_PROCESSED_FOLDER_ID;
  if (!processedFolderId) {
    console.warn('[Drive] GOOGLE_DRIVE_PROCESSED_FOLDER_ID não configurado');
    return false;
  }
  return moveFile(fileId, processedFolderId);
}

/**
 * Move para pasta de erros
 */
export async function moveToError(fileId: string): Promise<boolean> {
  const errorFolderId = process.env.GOOGLE_DRIVE_ERROR_FOLDER_ID;
  if (!errorFolderId) {
    console.warn('[Drive] GOOGLE_DRIVE_ERROR_FOLDER_ID não configurado');
    return false;
  }
  return moveFile(fileId, errorFolderId);
}

/**
 * Verifica se há novos arquivos na pasta
 */
export async function checkForNewFiles(): Promise<DriveFile[]> {
  const files = await listFilesInFolder();

  // Filtrar apenas arquivos de imagem e PDF
  const supportedTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
  ];

  return files.filter((file) => supportedTypes.includes(file.mimeType));
}

/**
 * Gera link público para o arquivo
 */
export function getFileViewLink(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}
