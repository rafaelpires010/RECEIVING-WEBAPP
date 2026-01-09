import { NextRequest, NextResponse } from 'next/server';
import { addToReceivingLogBaserow } from '@/services/baserow.service';
import { ReceivingLogEntry } from '@/types/receiving';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validação básica
    if (!body.poNumber) {
      return NextResponse.json(
        { success: false, error: 'PO Number é obrigatório' },
        { status: 400 }
      );
    }

    if (!body.quantityReceived || body.quantityReceived <= 0) {
      return NextResponse.json(
        { success: false, error: 'Quantidade deve ser maior que zero' },
        { status: 400 }
      );
    }

    // Montar entry para o Baserow
    const entry: ReceivingLogEntry = {
      poNumber: body.poNumber,
      dateReceived: body.dateReceived || new Date().toISOString().split('T')[0],
      supplier: body.supplier || 'Manual Entry',
      itemReceived: body.itemReceived || body.iskuBomId || body.poNumber,
      quantityReceived: body.quantityReceived,
      iskuBomId: body.iskuBomId || null,
      labelCode: body.labelCode || null,
      partNumber: body.partNumber || null,
      manufacturerLotNumber: body.manufacturerLotNumber || null,
      internalLotNumber: body.internalLotNumber || null,
      expirationDate: body.expirationDate || null,
      tracking: body.tracking || null,
      notes: body.notes ? `[Manual Entry] ${body.notes}` : '[Manual Entry]',
      documentLink: '',
      poLink: '',
      viwBomId: '',
      createdAt: new Date().toISOString(),
      processedBy: 'Manual Entry',
    };

    console.log('[API Manual] Processando entrada manual:', entry.poNumber);

    // Salvar no Baserow
    const result = await addToReceivingLogBaserow(entry);

    if (!result.success) {
      console.error('[API Manual] Erro ao salvar:', result.error);
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 500 }
      );
    }

    console.log('[API Manual] Salvo com sucesso, ID:', result.recordId);

    return NextResponse.json({
      success: true,
      recordId: result.recordId,
      message: 'Recebimento salvo com sucesso',
    });
  } catch (error) {
    console.error('[API Manual] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro interno do servidor',
      },
      { status: 500 }
    );
  }
}
