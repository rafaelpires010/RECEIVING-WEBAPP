import { processReceivingForm, processReceivingFormPDF, detectMimeType } from './ocr.service';
import { addToReceivingLogBaserow } from './baserow.service';
import { downloadFile, moveToProcessed, moveToError, getFileViewLink } from './drive.service';
import { ProcessingLog, ReceivingLogEntry, DriveFile } from '@/types/receiving';

export interface ProcessingResult {
  success: boolean;
  log: ProcessingLog;
  entry?: ReceivingLogEntry;
}

/**
 * Processa um arquivo de recebimento completo
 * Pipeline: Download → OCR → Validação → Sheets → Move
 */
export async function processReceivingFile(file: DriveFile): Promise<ProcessingResult> {
  const log: ProcessingLog = {
    id: `proc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    fileName: file.name,
    fileId: file.id,
    status: 'pending',
    startedAt: new Date().toISOString(),
  };

  try {
    // Etapa 1: Download
    console.log(`\n${'='.repeat(50)}`);
    console.log(`[Processor] Iniciando: ${file.name}`);
    console.log(`${'='.repeat(50)}`);

    log.status = 'scanning';
    console.log('[Processor] Etapa 1/5: Baixando arquivo...');

    const buffer = await downloadFile(file.id);
    const mimeType = detectMimeType(buffer);
    console.log(`[Processor] Arquivo: ${buffer.length} bytes, tipo: ${mimeType}`);

    // Etapa 2: Processar OCR
    log.status = 'extracting';
    console.log('[Processor] Etapa 2/5: Extraindo dados com OCR...');

    let ocrResult;

    if (mimeType === 'application/pdf') {
      // Enviar PDF diretamente ao Claude
      console.log('[Processor] PDF detectado - enviando ao Claude...');
      const pdfBase64 = buffer.toString('base64');
      ocrResult = await processReceivingFormPDF(pdfBase64);
    } else {
      // Imagem normal
      const imageBase64 = buffer.toString('base64');
      const imageMimeType = mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
      ocrResult = await processReceivingForm(imageBase64, imageMimeType);
    }

    if (!ocrResult.success || !ocrResult.data) {
      throw new Error(`OCR falhou: ${ocrResult.errors?.join(', ') || 'Erro desconhecido'}`);
    }

    log.extractedData = ocrResult.data;
    log.confidence = ocrResult.confidence;
    console.log(`[Processor] OCR concluído. Confiança: ${ocrResult.confidence}%`);

    // Etapa 3: Validar dados
    log.status = 'validating';
    console.log('[Processor] Etapa 3/5: Validando dados...');

    // Validação adicional
    if (!ocrResult.data.poNumber || ocrResult.data.poNumber.length < 2) {
      throw new Error('PO Number inválido ou não encontrado');
    }

    // Etapa 4: Salvar no Baserow
    log.status = 'saving';
    console.log('[Processor] Etapa 4/5: Salvando no Baserow...');

    const receivingEntry: ReceivingLogEntry = {
      ...ocrResult.data,
      documentLink: getFileViewLink(file.id),
      poLink: '',
      viwBomId: '',
      createdAt: new Date().toISOString(),
      processedBy: 'Automation',
    };

    const baserowResult = await addToReceivingLogBaserow(receivingEntry);

    if (!baserowResult.success) {
      throw new Error(`Erro ao salvar: ${baserowResult.error}`);
    }

    log.sheetRow = baserowResult.recordId;
    console.log(`[Processor] Salvo no Baserow com ID ${baserowResult.recordId}`);

    // Etapa 5: Mover arquivo para processados
    console.log('[Processor] Etapa 5/5: Movendo arquivo...');
    await moveToProcessed(file.id);

    // Sucesso!
    log.status = 'completed';
    log.completedAt = new Date().toISOString();

    console.log(`[Processor] ✓ Concluído com sucesso!`);
    console.log(`${'='.repeat(50)}\n`);

    return {
      success: true,
      log,
      entry: receivingEntry,
    };
  } catch (error) {
    // Erro - mover para pasta de erros
    log.status = 'error';
    log.error = error instanceof Error ? error.message : 'Erro desconhecido';
    log.completedAt = new Date().toISOString();

    console.error(`[Processor] ✗ Erro: ${log.error}`);

    // Mover para pasta de erros
    await moveToError(file.id);

    return {
      success: false,
      log,
    };
  }
}

/**
 * Processa múltiplos arquivos em sequência
 */
export async function processMultipleFiles(files: DriveFile[]): Promise<ProcessingResult[]> {
  const results: ProcessingResult[] = [];

  for (const file of files) {
    const result = await processReceivingFile(file);
    results.push(result);

    // Pequena pausa entre processamentos para não sobrecarregar APIs
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return results;
}

/**
 * Processa um arquivo enviado diretamente (upload)
 */
export async function processUploadedFile(
  buffer: Buffer,
  fileName: string
): Promise<ProcessingResult> {
  const log: ProcessingLog = {
    id: `upload_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    fileName,
    fileId: 'direct-upload',
    status: 'pending',
    startedAt: new Date().toISOString(),
  };

  try {
    log.status = 'extracting';
    console.log(`[Processor] Processando upload: ${fileName}`);

    const mimeType = detectMimeType(buffer);
    let ocrResult;

    if (mimeType === 'application/pdf') {
      console.log('[Processor] PDF detectado - enviando ao Claude...');
      const pdfBase64 = buffer.toString('base64');
      ocrResult = await processReceivingFormPDF(pdfBase64);
    } else {
      const imageBase64 = buffer.toString('base64');
      const imageMimeType = mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';
      ocrResult = await processReceivingForm(imageBase64, imageMimeType);
    }

    if (!ocrResult.success || !ocrResult.data) {
      throw new Error(`OCR falhou: ${ocrResult.errors?.join(', ')}`);
    }

    log.extractedData = ocrResult.data;
    log.confidence = ocrResult.confidence;

    // Validar
    log.status = 'validating';
    if (!ocrResult.data.poNumber) {
      throw new Error('PO Number não encontrado');
    }

    // Salvar no Baserow
    log.status = 'saving';
    const receivingEntry: ReceivingLogEntry = {
      ...ocrResult.data,
      documentLink: '',
      poLink: '',
      viwBomId: '',
      createdAt: new Date().toISOString(),
      processedBy: 'Automation (Upload)',
    };

    const baserowResult = await addToReceivingLogBaserow(receivingEntry);
    if (!baserowResult.success) {
      throw new Error(`Erro ao salvar: ${baserowResult.error}`);
    }

    log.sheetRow = baserowResult.recordId;

    log.status = 'completed';
    log.completedAt = new Date().toISOString();

    return { success: true, log, entry: receivingEntry };
  } catch (error) {
    log.status = 'error';
    log.error = error instanceof Error ? error.message : 'Erro desconhecido';
    log.completedAt = new Date().toISOString();

    return { success: false, log };
  }
}
