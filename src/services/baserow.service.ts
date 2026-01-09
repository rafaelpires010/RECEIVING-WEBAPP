import { BPRFormData, BPRProcessingResult, ReceivingLogEntry } from '@/types/receiving';

const BASEROW_API_URL = process.env.BASEROW_API_URL || 'https://api.baserow.io';
const BASEROW_API_TOKEN = process.env.BASEROW_API_TOKEN;

// Table IDs do Baserow
const TABLE_IDS = {
  manufacturing_orders: process.env.TABLE_ID_MANUFACTURING_ORDERS || '749415',
  finished_goods: process.env.TABLE_ID_FINISHED_GOODS || '747400',
  mo_parts_usage: process.env.TABLE_ID_MO_PARTS_USAGE || '758739',
  fg_parts_mapping: process.env.TABLE_ID_FG_PARTS_MAPPING || '748088',
  raw_material_lots: process.env.TABLE_ID_RAW_MATERIAL_LOTS || '761349',
  label_inventory: process.env.TABLE_ID_LABEL_INVENTORY || '759996',
  parts: process.env.TABLE_ID_PARTS || '744797',
  receiving_log: process.env.TABLE_ID_RECEIVING_LOG || '749180',
  labels: process.env.TABLE_ID_LABELS || '749150',
};

// Status IDs do Baserow
const MO_STATUS_CLOSED = 4554566;
const DEDUCTION_METHOD_ACTUAL_USAGE = 4669016;

interface BaserowRecord {
  id: number;
  order: string;
  [key: string]: unknown;
}

interface BaserowListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: BaserowRecord[];
}

/**
 * Faz requisição ao Baserow
 */
async function baserowRequest<T>(
  method: string,
  endpoint: string,
  body?: unknown
): Promise<T> {
  if (!BASEROW_API_TOKEN) {
    throw new Error('BASEROW_API_TOKEN não configurado');
  }

  const url = `${BASEROW_API_URL}${endpoint}`;
  console.log(`[Baserow] ${method} ${url}`);

  const response = await fetch(url, {
    method,
    headers: {
      'Authorization': `Token ${BASEROW_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Baserow API Error ${response.status}: ${errorText}`);
  }

  if (method === 'DELETE') {
    return {} as T;
  }

  return response.json();
}

/**
 * Lista registros de uma tabela
 */
async function listRecords(
  tableId: string,
  filters?: Record<string, string>,
  page = 1,
  size = 200
): Promise<BaserowListResponse> {
  const params = new URLSearchParams({
    page: page.toString(),
    size: size.toString(),
    user_field_names: 'true',
  });

  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      params.append(`filter__${key}__contains`, value);
    }
  }

  return baserowRequest<BaserowListResponse>(
    'GET',
    `/api/database/rows/table/${tableId}/?${params.toString()}`
  );
}

/**
 * Cria registro em uma tabela
 */
async function createRecord(
  tableId: string,
  data: Record<string, unknown>
): Promise<BaserowRecord> {
  return baserowRequest<BaserowRecord>(
    'POST',
    `/api/database/rows/table/${tableId}/?user_field_names=true`,
    data
  );
}

/**
 * Atualiza registro em uma tabela
 */
async function updateRecord(
  tableId: string,
  recordId: number,
  data: Record<string, unknown>
): Promise<BaserowRecord> {
  return baserowRequest<BaserowRecord>(
    'PATCH',
    `/api/database/rows/table/${tableId}/${recordId}/?user_field_names=true`,
    data
  );
}

/**
 * Busca MO por número
 */
export async function findMOByNumber(moNumber: string): Promise<BaserowRecord | null> {
  console.log(`[Baserow] Buscando MO: ${moNumber}`);
  const response = await listRecords(TABLE_IDS.manufacturing_orders, { 'MO Number': moNumber }, 1, 1);
  return response.results[0] || null;
}

/**
 * Busca BOM (Bill of Materials) de um Finished Good
 */
export async function getBOM(fgId: number): Promise<{
  fg_id: number;
  fg_isku: string;
  parts: Array<{
    mapping_id: number;
    part_id: number;
    part_name: string;
    quantity_per_unit: number;
    part_role: string;
  }>;
}> {
  console.log(`[Baserow] Buscando BOM para FG ID: ${fgId}`);

  const allMappings = await listRecords(TABLE_IDS.fg_parts_mapping, undefined, 1, 200);
  const bomItems = [];
  let fgIsku = '';

  for (const mapping of allMappings.results) {
    const finishedGood = mapping['Finished Good'] as Array<{ id: number; value: string }> | undefined;

    if (finishedGood && finishedGood.length > 0 && finishedGood[0]?.id === fgId) {
      const part = mapping['Part'] as Array<{ id: number; value: string }> | undefined;
      const partRole = mapping['Part Role'] as { value: string } | undefined;

      if (part && part.length > 0) {
        bomItems.push({
          mapping_id: mapping.id,
          part_id: part[0]?.id || 0,
          part_name: part[0]?.value || 'Unknown',
          quantity_per_unit: parseFloat(String(mapping['Quantity'] || '0')),
          part_role: partRole?.value || 'Unknown',
        });
      }

      if (!fgIsku && finishedGood[0]?.value) {
        fgIsku = finishedGood[0].value;
      }
    }
  }

  return { fg_id: fgId, fg_isku: fgIsku, parts: bomItems };
}

/**
 * Busca parts por nome
 */
export async function searchParts(partNames: string[]): Promise<Map<string, number>> {
  console.log(`[Baserow] Buscando ${partNames.length} parts...`);

  const partNameToId = new Map<string, number>();
  let page = 1;
  let hasMore = true;

  while (hasMore && page <= 20) {
    const response = await listRecords(TABLE_IDS.parts, undefined, page, 200);

    for (const part of response.results) {
      const bomId = (part['BOM ID'] || part['Name'] || part['Part Name'] || '') as string;
      if (bomId) {
        // Verificar correspondência com os nomes buscados
        for (const searchName of partNames) {
          if (
            bomId.toLowerCase() === searchName.toLowerCase() ||
            bomId.toLowerCase().includes(searchName.toLowerCase()) ||
            searchName.toLowerCase().includes(bomId.toLowerCase())
          ) {
            partNameToId.set(searchName, part.id);
          }
        }
      }
    }

    hasMore = response.next !== null && response.results.length > 0;
    page++;
  }

  return partNameToId;
}

/**
 * Busca lot numbers no inventory
 */
async function lookupLots(lotNumbers: string[]): Promise<Map<string, number>> {
  if (lotNumbers.length === 0) return new Map();

  console.log(`[Baserow] Buscando ${lotNumbers.length} lots...`);
  const lotLookup = new Map<string, number>();

  const lotsResponse = await listRecords(TABLE_IDS.raw_material_lots, undefined, 1, 200);
  for (const lot of lotsResponse.results) {
    const internalLotNumber = lot['Internal Lot Number'] as string;
    if (internalLotNumber && lotNumbers.includes(internalLotNumber)) {
      lotLookup.set(internalLotNumber, lot.id);
    }
  }

  return lotLookup;
}

/**
 * Busca labels no inventory
 */
async function lookupLabels(labelCodes: string[]): Promise<Map<string, number>> {
  if (labelCodes.length === 0) return new Map();

  console.log(`[Baserow] Buscando ${labelCodes.length} labels...`);
  const labelLookup = new Map<string, number>();

  const labelsResponse = await listRecords(TABLE_IDS.label_inventory, undefined, 1, 200);
  for (const label of labelsResponse.results) {
    const partBomId = label['Part BOM ID'] as Array<{ value: string }> | undefined;
    if (partBomId && partBomId.length > 0) {
      const labelCode = partBomId[0]?.value;
      if (labelCode) {
        const matchedCode = labelCodes.find(code =>
          code.toLowerCase() === labelCode.toLowerCase() ||
          labelCode.toLowerCase().includes(code.toLowerCase())
        );
        if (matchedCode) {
          labelLookup.set(matchedCode, label.id);
        }
      }
    }
  }

  return labelLookup;
}

/**
 * Processa BPR completo - cria parts usage e fecha MO
 */
export async function processBPR(bprData: BPRFormData): Promise<BPRProcessingResult> {
  try {
    console.log(`[Baserow] Processando BPR: ${bprData.moNumber}`);

    // 1. Encontrar o MO
    const mo = await findMOByNumber(bprData.moNumber);
    if (!mo) {
      return {
        success: false,
        error: `MO ${bprData.moNumber} não encontrado no Baserow`,
      };
    }
    const moId = mo.id;
    console.log(`[Baserow] MO encontrado: ID ${moId}`);

    // 2. Extrair o FG ID do MO
    const iSkuLink = mo['iSKU'] as Array<{ id: number; value: string }> | undefined;
    const fgId = iSkuLink?.[0]?.id;

    if (!fgId) {
      return {
        success: false,
        error: `MO ${bprData.moNumber} não tem Finished Good vinculado`,
      };
    }

    // 3. Buscar o BOM
    const bom = await getBOM(fgId);
    console.log(`[Baserow] BOM carregado: ${bom.parts.length} partes`);

    // 4. Mapear partes do BPR para BOM IDs
    if (!bprData.partsUsage || bprData.partsUsage.length === 0) {
      return {
        success: false,
        error: 'Nenhuma parte extraída do BPR',
      };
    }

    // Buscar part IDs para as partes extraídas
    const partNames = bprData.partsUsage.map(p => p.partName);
    const partNameToId = await searchParts(partNames);

    // Buscar lot numbers e labels
    const lotNumbers = bprData.partsUsage.filter(p => p.lotNumber).map(p => p.lotNumber!);
    const labelCodes = bprData.partsUsage.filter(p => p.labelCode).map(p => p.labelCode!);
    const lotLookup = await lookupLots(lotNumbers);
    const labelLookup = await lookupLabels(labelCodes);

    // 5. Criar registros de parts usage
    const usageRecords = [];
    for (const part of bprData.partsUsage) {
      // Tentar encontrar o part ID
      const partId = partNameToId.get(part.partName);

      // Tentar encontrar o BOM mapping correspondente
      const bomMapping = bom.parts.find(b =>
        b.part_name.toLowerCase() === part.partName.toLowerCase() ||
        b.part_name.toLowerCase().includes(part.partName.toLowerCase()) ||
        part.partName.toLowerCase().includes(b.part_name.toLowerCase())
      );

      if (!partId && !bomMapping) {
        console.warn(`[Baserow] Part não encontrado: ${part.partName}`);
        continue;
      }

      const usageData: Record<string, unknown> = {
        'Manufacturing Order': [moId],
        'Parts': [partId || bomMapping?.part_id],
        'Finished Goods': [fgId],
        'Actual Quantity Used': part.quantity,
        'Notes': part.notes || `From BPR scan - ${bprData.moNumber}`,
        'Entered By': 'Receiving Webapp',
      };

      // Adicionar lot se encontrado
      if (part.lotNumber) {
        const lotId = lotLookup.get(part.lotNumber);
        if (lotId) {
          usageData['RM Lot Inventory Used'] = [lotId];
        }
      }

      // Adicionar label se encontrado
      if (part.labelCode) {
        const labelId = labelLookup.get(part.labelCode);
        if (labelId) {
          usageData['Label Inventory Used'] = [labelId];
        }
      }

      // Adicionar waste se existir
      if (part.waste !== undefined && part.waste !== null) {
        usageData['Waste/Spillage'] = part.waste;
      }

      try {
        const record = await createRecord(TABLE_IDS.mo_parts_usage, usageData);
        usageRecords.push(record);
        console.log(`[Baserow] Parts usage criado: ${record.id}`);
      } catch (error) {
        console.error(`[Baserow] Erro ao criar parts usage para ${part.partName}:`, error);
      }
    }

    // 6. Atualizar o MO
    await updateRecord(TABLE_IDS.manufacturing_orders, moId, {
      'MO Status': MO_STATUS_CLOSED,
      'Deduction Method': DEDUCTION_METHOD_ACTUAL_USAGE,
      'MFG Date Completed': bprData.completionDate,
      'Gross Produced': String(bprData.grossProduced),
      'Actual Usage Complete': true,
    });
    console.log(`[Baserow] MO ${bprData.moNumber} atualizado para Closed`);

    return {
      success: true,
      moId,
      moNumber: bprData.moNumber,
      partsUsageCreated: usageRecords.length,
      partsUsageIds: usageRecords.map(r => r.id),
      message: `BPR processado: MO ${bprData.moNumber} fechado com ${usageRecords.length} registros de parts usage`,
    };
  } catch (error) {
    console.error('[Baserow] Erro ao processar BPR:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

// ============================================================================
// Receiving Log Functions
// ============================================================================

// Table IDs adicionais para PO Line Items
const TABLE_ID_PO_LINE_ITEMS = process.env.TABLE_ID_PO_LINE_ITEMS || '748058';

export interface ReceivingLogResult {
  success: boolean;
  recordId?: number;
  error?: string;
}

/**
 * Busca Part por BOM ID - busca exata primeiro, depois parcial
 */
async function findPartByBomId(bomId: string): Promise<number | null> {
  if (!bomId) return null;

  try {
    console.log(`[Baserow] Buscando Part por BOM ID: ${bomId}`);

    // Buscar todos os parts e fazer match manual (mais confiável)
    let page = 1;
    const maxPages = 10;

    while (page <= maxPages) {
      const response = await listRecords(TABLE_IDS.parts, undefined, page, 200);

      for (const part of response.results) {
        const partBomId = part['BOM ID'] as string;
        if (partBomId) {
          // Match exato (case insensitive)
          if (partBomId.toLowerCase() === bomId.toLowerCase()) {
            console.log(`[Baserow] Part encontrado (exato): ${part.id} - ${partBomId}`);
            return part.id;
          }
        }
      }

      if (!response.next) break;
      page++;
    }

    // Se não encontrou exato, tenta match parcial
    page = 1;
    while (page <= maxPages) {
      const response = await listRecords(TABLE_IDS.parts, undefined, page, 200);

      for (const part of response.results) {
        const partBomId = part['BOM ID'] as string;
        if (partBomId) {
          // Match parcial
          if (partBomId.toLowerCase().includes(bomId.toLowerCase()) ||
              bomId.toLowerCase().includes(partBomId.toLowerCase())) {
            console.log(`[Baserow] Part encontrado (parcial): ${part.id} - ${partBomId}`);
            return part.id;
          }
        }
      }

      if (!response.next) break;
      page++;
    }

    console.log(`[Baserow] Part não encontrado para BOM ID: ${bomId}`);
    return null;
  } catch (error) {
    console.error(`[Baserow] Erro ao buscar Part: ${error}`);
    return null;
  }
}

/**
 * Busca Label por Label Code
 */
async function findLabelByCode(labelCode: string): Promise<number | null> {
  if (!labelCode) return null;

  try {
    console.log(`[Baserow] Buscando Label por código: ${labelCode}`);

    let page = 1;
    const maxPages = 5;

    while (page <= maxPages) {
      const response = await listRecords(TABLE_IDS.labels, undefined, page, 200);

      for (const label of response.results) {
        const code = label['Label Code'] as string;
        if (code) {
          // Match exato ou parcial
          if (code.toLowerCase() === labelCode.toLowerCase() ||
              code.toLowerCase().includes(labelCode.toLowerCase()) ||
              labelCode.toLowerCase().includes(code.toLowerCase())) {
            console.log(`[Baserow] Label encontrado: ${label.id} - ${code}`);
            return label.id;
          }
        }
      }

      if (!response.next) break;
      page++;
    }

    console.log(`[Baserow] Label não encontrado para código: ${labelCode}`);
    return null;
  } catch (error) {
    console.error(`[Baserow] Erro ao buscar Label: ${error}`);
    return null;
  }
}

/**
 * Busca PO Line Item por PO Number e BOM ID
 */
async function findPOLineItem(poNumber: string, bomId: string): Promise<number | null> {
  if (!poNumber) return null;

  try {
    console.log(`[Baserow] Buscando PO Line Item: PO=${poNumber}, BOM=${bomId || 'N/A'}`);

    let page = 1;
    const maxPages = 10;
    let foundItems: Array<{id: number; bomId: string}> = [];

    while (page <= maxPages) {
      const response = await listRecords(TABLE_ID_PO_LINE_ITEMS, undefined, page, 200);

      for (const item of response.results) {
        // Verificar Purchase Order - é um array de links
        const purchaseOrders = item['Purchase Order'] as Array<{id: number; value: string}> | undefined;

        if (purchaseOrders && purchaseOrders.length > 0) {
          const matchesPO = purchaseOrders.some(po =>
            po.value && po.value.toLowerCase() === poNumber.toLowerCase()
          );

          if (matchesPO) {
            // Extrair BOM ID do line item
            const bomIds = item['BOM ID'] as Array<{id: number; value: string}> | undefined;
            const itemBomId = bomIds?.[0]?.value || '';

            foundItems.push({ id: item.id, bomId: itemBomId });
          }
        }
      }

      if (!response.next) break;
      page++;
    }

    // Se temos BOM ID, procurar match específico
    if (bomId && foundItems.length > 0) {
      const exactMatch = foundItems.find(item =>
        item.bomId.toLowerCase() === bomId.toLowerCase()
      );
      if (exactMatch) {
        console.log(`[Baserow] PO Line Item encontrado (match BOM): ${exactMatch.id}`);
        return exactMatch.id;
      }

      // Match parcial
      const partialMatch = foundItems.find(item =>
        item.bomId.toLowerCase().includes(bomId.toLowerCase()) ||
        bomId.toLowerCase().includes(item.bomId.toLowerCase())
      );
      if (partialMatch) {
        console.log(`[Baserow] PO Line Item encontrado (parcial BOM): ${partialMatch.id}`);
        return partialMatch.id;
      }
    }

    // Se não tem BOM ID ou não encontrou match, retorna o primeiro
    if (foundItems.length > 0) {
      console.log(`[Baserow] PO Line Item encontrado (primeiro do PO): ${foundItems[0].id}`);
      return foundItems[0].id;
    }

    console.log(`[Baserow] PO Line Item não encontrado para PO: ${poNumber}`);
    return null;
  } catch (error) {
    console.error(`[Baserow] Erro ao buscar PO Line Item: ${error}`);
    return null;
  }
}

/**
 * Busca Finished Good ID pelo iSKU
 */
async function findFinishedGoodByIsku(isku: string): Promise<number | null> {
  if (!isku) return null;

  try {
    console.log(`[Baserow] Buscando Finished Good por iSKU: ${isku}`);
    const response = await listRecords(TABLE_IDS.finished_goods, { 'iSKU': isku }, 1, 10);
    if (response.results.length > 0) {
      console.log(`[Baserow] FG encontrado: ${response.results[0].id}`);
      return response.results[0].id;
    }
    return null;
  } catch (error) {
    console.error(`[Baserow] Erro ao buscar FG: ${error}`);
    return null;
  }
}

/**
 * Formata data para o formato esperado pelo Baserow (YYYY-MM-DD)
 */
function formatDateForBaserow(dateStr: string): string | null {
  if (!dateStr) return null;

  // Se já está no formato ISO
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr;
  }

  // Formato MM/DD/YYYY ou M/D/YYYY
  const usMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (usMatch) {
    const month = usMatch[1].padStart(2, '0');
    const day = usMatch[2].padStart(2, '0');
    const year = usMatch[3];
    return `${year}-${month}-${day}`;
  }

  // Formato MM-DD-YYYY
  const dashMatch = dateStr.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dashMatch) {
    const month = dashMatch[1].padStart(2, '0');
    const day = dashMatch[2].padStart(2, '0');
    const year = dashMatch[3];
    return `${year}-${month}-${day}`;
  }

  return null;
}

/**
 * Adiciona entrada ao Receiving Log no Baserow
 */
export async function addToReceivingLogBaserow(entry: ReceivingLogEntry): Promise<ReceivingLogResult> {
  try {
    console.log('[Baserow] Adicionando ao Receiving Log...');
    console.log(`[Baserow] Dados: PO=${entry.poNumber}, BOM=${entry.iskuBomId}, Label=${entry.labelCode}`);

    // Preparar dados para o Baserow
    const data: Record<string, unknown> = {
      'Date Received': formatDateForBaserow(entry.dateReceived),
      'PO Number': entry.poNumber || '',
      'Item Identifier': entry.iskuBomId || entry.itemReceived || '',
      'Label Code': entry.labelCode || '',
      'Quantity': entry.quantityReceived || 0,
      'Vendor Part Number': entry.partNumber || '',
      'MFG Lot Number': entry.manufacturerLotNumber || '',
      'Internal Lot Number': entry.internalLotNumber || '',
      'Tracking Number': entry.tracking || '',
      'Original Notes': entry.notes || '',
      'Document Link': entry.documentLink || '',
    };

    // Adicionar Expiration Date se existir
    if (entry.expirationDate) {
      const formattedExpDate = formatDateForBaserow(entry.expirationDate);
      if (formattedExpDate) {
        data['Expiration Date'] = formattedExpDate;
      }
    }

    // Buscar e vincular relacionamentos em paralelo
    const bomId = entry.iskuBomId || '';
    const labelCode = entry.labelCode || '';
    const poNumber = entry.poNumber || '';

    const [partId, labelId, poLineItemId] = await Promise.all([
      bomId ? findPartByBomId(bomId) : Promise.resolve(null),
      labelCode ? findLabelByCode(labelCode) : Promise.resolve(null),
      poNumber ? findPOLineItem(poNumber, bomId) : Promise.resolve(null),
    ]);

    // Vincular Part
    if (partId) {
      data['Link to Parts'] = [partId];
      console.log(`[Baserow] Link to Parts: ${partId}`);
    }

    // Vincular Label
    if (labelId) {
      data['Link to Labels'] = [labelId];
      console.log(`[Baserow] Link to Labels: ${labelId}`);
    }

    // Vincular PO Line Item
    if (poLineItemId) {
      data['Link to PO Line Items'] = [poLineItemId];
      console.log(`[Baserow] Link to PO Line Items: ${poLineItemId}`);
    }

    // Criar registro
    const record = await createRecord(TABLE_IDS.receiving_log, data);

    console.log(`[Baserow] Registro criado com ID: ${record.id}`);
    console.log(`[Baserow] Links criados - Parts: ${partId ? 'Sim' : 'Não'}, Labels: ${labelId ? 'Sim' : 'Não'}, PO Line Items: ${poLineItemId ? 'Sim' : 'Não'}`);

    return {
      success: true,
      recordId: record.id,
    };
  } catch (error) {
    console.error('[Baserow] Erro ao adicionar ao Receiving Log:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Verifica conexão com Baserow
 */
export async function checkBaserowConnection(): Promise<boolean> {
  try {
    if (!BASEROW_API_TOKEN) return false;
    await listRecords(TABLE_IDS.manufacturing_orders, undefined, 1, 1);
    return true;
  } catch {
    return false;
  }
}
