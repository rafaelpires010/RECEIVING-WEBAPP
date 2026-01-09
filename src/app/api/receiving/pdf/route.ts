import { NextRequest, NextResponse } from 'next/server';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

interface ReceivingFormData {
  poNumber: string;
  dateReceived: string;
  supplier?: string;
  supplierLocation?: string;
  shipper?: string;
  iskuBomId?: string;
  labelCode?: string;
  quantity: number;
  partNumber?: string;
  manufacturerLotNumber?: string;
  internalLotNumber?: string;
  expirationDate?: string;
  tracking?: string;
  notes?: string;
  materialType?: 'raw' | 'packaging' | 'label' | 'misc';
  containerType?: string;
  receiverName?: string;
  organicMaterials?: 'yes' | 'no';
  organicSegregated?: 'yes' | 'no' | 'na';
}

export async function POST(request: NextRequest) {
  try {
    const body: ReceivingFormData = await request.json();

    // Validação básica
    if (!body.poNumber) {
      return NextResponse.json(
        { success: false, error: 'PO Number é obrigatório' },
        { status: 400 }
      );
    }

    // Carregar o PDF template
    const templatePath = path.join(process.cwd(), 'public', 'Receiving Form - Receiving Form  SQ-008-1.pdf');

    if (!fs.existsSync(templatePath)) {
      return NextResponse.json(
        { success: false, error: 'Template PDF não encontrado' },
        { status: 500 }
      );
    }

    const templateBytes = fs.readFileSync(templatePath);
    const pdfDoc = await PDFDocument.load(templateBytes);
    const pages = pdfDoc.getPages();
    const firstPage = pages[0];
    const { height } = firstPage.getSize();

    // Carregar fonte
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const textColor = rgb(0, 0, 0.6); // Azul escuro para destacar dados preenchidos

    // PDF usa coordenadas do canto inferior esquerdo
    // Função para desenhar texto usando coordenadas do TOPO da página
    const drawText = (text: string, x: number, yFromTop: number, size = 9, useBold = false) => {
      if (!text) return;
      const yFromBottom = height - yFromTop;
      firstPage.drawText(text, {
        x,
        y: yFromBottom,
        size,
        font: useBold ? fontBold : font,
        color: textColor,
      });
    };

    // Função para marcar checkbox (X)
    const markCheckbox = (x: number, yFromTop: number) => {
      const yFromBottom = height - yFromTop;
      firstPage.drawText('X', {
        x,
        y: yFromBottom,
        size: 10,
        font: fontBold,
        color: textColor,
      });
    };

    // ===== COORDENADAS BASEADAS NO MAPEAMENTO DO USUÁRIO =====
    // PDF Letter: 612x792 points
    // Coordenadas Y são medidas do TOPO da página
    //
    // MAPEAMENTO FORNECIDO:
    // - Date: B3
    // - Supplier: GHIJ3
    // - Supplier Location: BCDE4
    // - Shipper: GHIJ4
    // - Organic materials YES/NO: CDE5
    // - Organic segregated YES/NO/N/A: IJ5
    // - Receiver/Date: DEF8
    // - Comments: HIJ8
    // - Item Received: BCD12

    // Largura da página ~612 points, 10 colunas (A-J) = ~61 points por coluna
    // Margem esquerda ~20 points
    const colWidth = 59;  // ~612/10 colunas
    const marginLeft = 20;
    const getColX = (col: string) => {
      const colIndex = col.charCodeAt(0) - 'A'.charCodeAt(0);
      return marginLeft + (colIndex * colWidth);
    };

    // Altura: ~792 points, margem top ~50, cada linha ~18 points
    const lineHeight = 18;
    const marginTop = 50;
    const getRowY = (row: number) => marginTop + ((row - 1) * lineHeight);

    // ===== LINHA 3: Date (B3) | Supplier (GHIJ3) =====
    const row3Y = getRowY(3);
    drawText(body.dateReceived || '', getColX('B'), row3Y);           // Date em B3
    drawText(body.supplier || '', getColX('G'), row3Y);               // Supplier em GHIJ3

    // ===== LINHA 4: Supplier Location (BCDE4) | Shipper (GHIJ4) =====
    const row4Y = getRowY(4);
    drawText(body.supplierLocation || '', getColX('B'), row4Y);       // Supplier Location em BCDE4
    drawText(body.shipper || '', getColX('G'), row4Y);                // Shipper em GHIJ4

    // ===== LINHA 5: Organic materials (CDE5) | Organic segregated (IJ5) =====
    const row5Y = getRowY(5);
    if (body.organicMaterials) {
      const organicText = body.organicMaterials === 'yes' ? 'YES' : 'NO';
      drawText(organicText, getColX('C'), row5Y, 9, true);            // Organic materials YES/NO
    }
    if (body.organicSegregated) {
      let segregatedText = 'N/A';
      if (body.organicSegregated === 'yes') segregatedText = 'YES';
      else if (body.organicSegregated === 'no') segregatedText = 'NO';
      drawText(segregatedText, getColX('I'), row5Y, 9, true);         // Organic segregated
    }

    // ===== LINHA 8: Receiver/Date (DEF8) | Comments (HIJ8) =====
    const row8Y = getRowY(8);
    const receiverText = `${body.receiverName || ''} / ${body.dateReceived || ''}`;
    drawText(receiverText, getColX('D'), row8Y);                      // Receiver/Date em DEF8
    drawText(body.notes || '', getColX('H'), row8Y, 8);               // Comments em HIJ8

    // ===== LINHA 12: Item Received (BCD12) =====
    const row12Y = getRowY(12);
    drawText(body.iskuBomId || '', getColX('B'), row12Y);             // Item Received em BCD12

    // ===== CAMPOS ADICIONAIS (mapeamento a definir) =====
    // Por enquanto, coloco em posições estimadas - você pode ajustar depois:

    // Material Type checkboxes (linha 11 estimada)
    const row11Y = getRowY(11);
    if (body.materialType === 'raw') {
      markCheckbox(getColX('B'), row11Y);
    } else if (body.materialType === 'packaging') {
      markCheckbox(getColX('D'), row11Y);
    } else if (body.materialType === 'label') {
      markCheckbox(getColX('F'), row11Y);
    } else if (body.materialType === 'misc') {
      markCheckbox(getColX('H'), row11Y);
    }

    // Mfg. Lot Number (linha 12 ou 13)
    const row13Y = getRowY(13);
    drawText(body.manufacturerLotNumber || '', getColX('G'), row12Y);

    // Part ID, Exp Date, Internal Lot (linha 13)
    drawText(body.partNumber || '', getColX('B'), row13Y);
    drawText(body.expirationDate || '', getColX('E'), row13Y);
    drawText(body.internalLotNumber || '', getColX('H'), row13Y);

    // Qty. Received (linha 14)
    const row14Y = getRowY(14);
    drawText(body.quantity?.toString() || '', getColX('B'), row14Y);
    drawText(body.containerType || '', getColX('G'), row14Y);

    // Total Qty (linha 15)
    const row15Y = getRowY(15);
    drawText(body.quantity?.toString() || '', getColX('B'), row15Y);

    // Label Code (linha 20 estimada)
    const row20Y = getRowY(20);
    drawText(body.labelCode || '', getColX('B'), row20Y);

    // Serializar o PDF
    const pdfBytes = await pdfDoc.save();

    // Converter para base64
    const base64Pdf = Buffer.from(pdfBytes).toString('base64');

    // Gerar nome do arquivo
    const timestamp = new Date().toISOString().split('T')[0];
    const fileName = `Receiving_${body.poNumber}_${timestamp}.pdf`;

    return NextResponse.json({
      success: true,
      pdf: base64Pdf,
      fileName,
      message: 'PDF gerado com sucesso',
    });
  } catch (error) {
    console.error('[API PDF] Erro:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao gerar PDF',
      },
      { status: 500 }
    );
  }
}
