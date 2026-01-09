import { NextRequest, NextResponse } from 'next/server';
import { copyReceivingFormTemplate } from '@/services/sheets.service';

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

    if (!body.quantity || body.quantity <= 0) {
      return NextResponse.json(
        { success: false, error: 'Quantidade deve ser maior que zero' },
        { status: 400 }
      );
    }

    console.log('[API Form] Criando formulário de recebimento:', body.poNumber);

    // Copiar template e preencher dados
    const result = await copyReceivingFormTemplate({
      poNumber: body.poNumber,
      dateReceived: body.dateReceived || new Date().toISOString().split('T')[0],
      supplier: body.supplier || 'Manual Entry',
      iskuBomId: body.iskuBomId || null,
      labelCode: body.labelCode || null,
      quantity: body.quantity,
      partNumber: body.partNumber || null,
      manufacturerLotNumber: body.manufacturerLotNumber || null,
      internalLotNumber: body.internalLotNumber || null,
      expirationDate: body.expirationDate || null,
      tracking: body.tracking || null,
      notes: body.notes || null,
    });

    if (!result.success) {
      console.error('[API Form] Erro ao criar formulário:', result.error);
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 500 }
      );
    }

    console.log('[API Form] Formulário criado:', result.spreadsheetUrl);

    return NextResponse.json({
      success: true,
      spreadsheetId: result.spreadsheetId,
      spreadsheetUrl: result.spreadsheetUrl,
      message: 'Formulário criado com sucesso',
    });
  } catch (error) {
    console.error('[API Form] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro interno do servidor',
      },
      { status: 500 }
    );
  }
}
