import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';

const apiKey = process.env.ANTHROPIC_API_KEY;

if (!apiKey) {
  console.error('[Barcode Scan] ANTHROPIC_API_KEY não configurada!');
}

const anthropic = new Anthropic({
  apiKey: apiKey || '',
});

export async function POST(request: NextRequest) {
  try {
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'API Key não configurada no servidor' },
        { status: 500 }
      );
    }

    const body = await request.json();
    const { image } = body;

    if (!image) {
      return NextResponse.json(
        { success: false, error: 'Imagem não fornecida' },
        { status: 400 }
      );
    }

    // Remove data URL prefix if present
    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');

    // Verifica tamanho da imagem
    const imageSizeKB = Math.round(base64Data.length * 0.75 / 1024);
    console.log('[Barcode Scan] Processando imagem...', { sizeKB: imageSizeKB });

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 300,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: base64Data,
              },
            },
            {
              type: 'text',
              text: `You are an OCR scanner. Extract ANY text, numbers, or codes visible in this image.

IMPORTANT: Read ALL text you can see, including:
- Printed text on labels
- Handwritten text
- Numbers (lot numbers, PO numbers, dates)
- Barcodes (read the numbers below/above them)
- QR codes content
- Product codes, SKUs, part numbers
- Any alphanumeric sequences

Rules:
1. Return the MAIN code/number you see (the most prominent one)
2. Return ONLY the raw value, no explanations
3. If you see multiple codes, return the longest/most complete one
4. Clean up the text (remove extra spaces, fix obvious OCR errors)
5. If absolutely nothing readable is found, return exactly: NOT_FOUND

Examples of what to extract:
- "PO2044760" from a label
- "LOT20323" from a sticker
- "RM-PWD-Stevia-Flavor" from text
- "123456789012" from under a barcode

What is the main code/text in this image?`,
            },
          ],
        },
      ],
    });

    const textContent = response.content.find(block => block.type === 'text');
    const rawValue = textContent?.type === 'text' ? textContent.text : '';

    console.log('[Barcode Scan] Resposta raw da API:', rawValue);

    // Limpa o valor extraído
    const extractedValue = rawValue
      .trim()
      .replace(/^["']|["']$/g, '') // Remove aspas ao redor
      .replace(/\n/g, ' ')
      .trim();

    console.log('[Barcode Scan] Valor processado:', extractedValue);

    if (!extractedValue || extractedValue === 'NOT_FOUND' || extractedValue.toLowerCase().includes('not_found')) {
      return NextResponse.json({
        success: false,
        error: 'Nenhum código encontrado. Certifique-se que o código está visível e bem iluminado.',
      });
    }

    // Se a resposta for muito longa, provavelmente é uma explicação ao invés do código
    if (extractedValue.length > 100) {
      console.log('[Barcode Scan] Resposta muito longa, provavelmente explicação');
      // Tenta extrair apenas a primeira linha ou código
      const firstLine = extractedValue.split(/[\n\r]/)[0].trim();
      if (firstLine && firstLine.length <= 50) {
        return NextResponse.json({
          success: true,
          value: firstLine,
        });
      }
      return NextResponse.json({
        success: false,
        error: 'Código não identificado claramente. Aproxime a câmera.',
      });
    }

    console.log('[Barcode Scan] Código encontrado:', extractedValue);

    return NextResponse.json({
      success: true,
      value: extractedValue,
    });
  } catch (error) {
    console.error('[Barcode Scan] Erro completo:', error);

    const errorMessage = error instanceof Error ? error.message : 'Erro desconhecido';

    // Erros específicos da API Anthropic
    if (errorMessage.includes('401') || errorMessage.includes('authentication')) {
      return NextResponse.json(
        { success: false, error: 'Erro de autenticação da API. Verifique a API Key.' },
        { status: 500 }
      );
    }

    if (errorMessage.includes('rate') || errorMessage.includes('429')) {
      return NextResponse.json(
        { success: false, error: 'Limite de requisições atingido. Aguarde um momento.' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: `Erro ao processar: ${errorMessage}`,
      },
      { status: 500 }
    );
  }
}
