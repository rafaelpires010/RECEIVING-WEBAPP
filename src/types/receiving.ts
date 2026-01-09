import { z } from 'zod';

// Schema para validação dos dados extraídos do formulário
export const ReceivingFormSchema = z.object({
  poNumber: z.string().min(1, 'PO Number é obrigatório'),
  dateReceived: z.string().min(1, 'Data de recebimento é obrigatória'),
  supplier: z.string().min(1, 'Fornecedor é obrigatório'),
  itemReceived: z.string().min(1, 'Item recebido é obrigatório'),
  quantityReceived: z.number().min(0, 'Quantidade recebida deve ser >= 0'),

  // Campos opcionais
  partNumber: z.string().nullable().optional(),
  iskuBomId: z.string().nullable().optional(),
  labelCode: z.string().nullable().optional(),
  manufacturerLotNumber: z.string().nullable().optional(),
  internalLotNumber: z.string().nullable().optional(),
  quantityExpected: z.number().nullable().optional(),
  discrepancy: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  deliveryDate: z.string().nullable().optional(),
  expirationDate: z.string().nullable().optional(),
  invoiceNumber: z.string().nullable().optional(),
  tracking: z.string().nullable().optional(),
  productCategory: z.string().nullable().optional(),
  uom: z.string().nullable().optional(),
  damage: z.string().nullable().optional(),
  courier: z.string().nullable().optional(),
});

export type ReceivingFormData = z.infer<typeof ReceivingFormSchema>;

// Entry completa para o Receiving Log
export interface ReceivingLogEntry extends ReceivingFormData {
  expectedReceiptDate?: string;
  receivedBy?: string;
  documentLink?: string;
  poLink?: string;
  viwBomId?: string;
  createdAt: string;
  processedBy: string;
}

// Status de processamento
export type ProcessingStatus = 'pending' | 'scanning' | 'extracting' | 'validating' | 'saving' | 'completed' | 'error';

// Log de processamento
export interface ProcessingLog {
  id: string;
  fileName: string;
  fileId: string;
  status: ProcessingStatus;
  startedAt: string;
  completedAt?: string;
  error?: string;
  extractedData?: ReceivingFormData;
  confidence?: number;
  sheetRow?: number; // Mantido por compatibilidade, agora armazena o Baserow record ID
  baserowRecordId?: number;
}

// Arquivo do Google Drive
export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  webViewLink: string;
  size?: string;
}

// Resposta da API
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

// Couriers válidos
export const VALID_COURIERS = [
  'UPS',
  'USPS',
  'FedEx',
  'Old Dominion',
  'TFORCE',
  'DHL',
  'QTE',
  'Dot-Line Transportation',
  'Ultra Pure',
  'C&S Transportation',
] as const;

export type CourierType = typeof VALID_COURIERS[number];

// ============================================================================
// BPR (Batch Production Record) Types
// ============================================================================

// Schema para validação dos dados extraídos do BPR
export const BPRPartUsageSchema = z.object({
  partName: z.string().min(1, 'Nome da parte é obrigatório'),
  quantity: z.number().min(0, 'Quantidade deve ser >= 0'),
  lotNumber: z.string().nullable().optional(),
  labelCode: z.string().nullable().optional(),
  waste: z.number().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export const BPRFormSchema = z.object({
  moNumber: z.string().min(1, 'MO Number é obrigatório'),
  completionDate: z.string().min(1, 'Data de conclusão é obrigatória'),
  grossProduced: z.number().min(0, 'Quantidade produzida deve ser >= 0'),
  finishedGoodName: z.string().nullable().optional(),
  finishedGoodIsku: z.string().nullable().optional(),
  partsUsage: z.array(BPRPartUsageSchema).optional(),
  notes: z.string().nullable().optional(),
});

export type BPRPartUsage = z.infer<typeof BPRPartUsageSchema>;
export type BPRFormData = z.infer<typeof BPRFormSchema>;

// BPR Processing Result
export interface BPRProcessingResult {
  success: boolean;
  moId?: number;
  moNumber?: string;
  partsUsageCreated?: number;
  partsUsageIds?: number[];
  error?: string;
  message?: string;
}

// BPR Processing Log
export interface BPRProcessingLog {
  id: string;
  fileName: string;
  fileId: string;
  status: ProcessingStatus;
  startedAt: string;
  completedAt?: string;
  error?: string;
  extractedData?: BPRFormData;
  confidence?: number;
  baserowResult?: BPRProcessingResult;
}
