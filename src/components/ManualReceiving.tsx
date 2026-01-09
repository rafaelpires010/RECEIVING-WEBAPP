'use client';

import { useState } from 'react';
import { Save, Loader2, CheckCircle, XCircle, RotateCcw, FileSpreadsheet, ExternalLink } from 'lucide-react';

interface FormData {
  poNumber: string;
  dateReceived: string;
  iskuBomId: string;
  labelCode: string;
  quantity: string;
  partNumber: string;
  manufacturerLotNumber: string;
  internalLotNumber: string;
  expirationDate: string;
  tracking: string;
  notes: string;
}

const initialFormData: FormData = {
  poNumber: '',
  dateReceived: new Date().toISOString().split('T')[0],
  iskuBomId: '',
  labelCode: '',
  quantity: '',
  partNumber: '',
  manufacturerLotNumber: '',
  internalLotNumber: '',
  expirationDate: '',
  tracking: '',
  notes: '',
};

interface SubmitResult {
  success: boolean;
  recordId?: number;
  spreadsheetUrl?: string;
  error?: string;
}

export function ManualReceiving() {
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.poNumber.trim()) {
      setResult({ success: false, error: 'PO Number é obrigatório' });
      return;
    }

    if (!formData.quantity || parseFloat(formData.quantity) <= 0) {
      setResult({ success: false, error: 'Quantidade deve ser maior que zero' });
      return;
    }

    setIsSubmitting(true);
    setResult(null);

    try {
      const requestPayload = {
        poNumber: formData.poNumber.trim(),
        dateReceived: formData.dateReceived,
        iskuBomId: formData.iskuBomId.trim() || null,
        labelCode: formData.labelCode.trim() || null,
        quantityReceived: parseFloat(formData.quantity),
        quantity: parseFloat(formData.quantity),
        partNumber: formData.partNumber.trim() || null,
        manufacturerLotNumber: formData.manufacturerLotNumber.trim() || null,
        internalLotNumber: formData.internalLotNumber.trim() || null,
        expirationDate: formData.expirationDate || null,
        tracking: formData.tracking.trim() || null,
        notes: formData.notes.trim() || null,
        itemReceived: formData.iskuBomId.trim() || formData.poNumber.trim(),
        supplier: 'Manual Entry',
      };

      // Salvar no Baserow e criar formulário em paralelo
      const [manualResponse, formResponse] = await Promise.all([
        fetch('/api/receiving/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload),
        }),
        fetch('/api/receiving/form', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestPayload),
        }),
      ]);

      const manualData = await manualResponse.json();
      const formResultData = await formResponse.json();

      if (manualData.success) {
        setResult({
          success: true,
          recordId: manualData.recordId,
          spreadsheetUrl: formResultData.success ? formResultData.spreadsheetUrl : undefined,
        });
        // Limpar formulário após sucesso
        setFormData(initialFormData);
      } else {
        setResult({ success: false, error: manualData.error || 'Erro ao salvar' });
      }
    } catch (error) {
      setResult({
        success: false,
        error: error instanceof Error ? error.message : 'Erro de conexão',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setFormData(initialFormData);
    setResult(null);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* PO Number e Data - Campos principais */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h3 className="font-semibold text-gray-800 text-lg">Dados do Recebimento</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                PO Number *
              </label>
              <input
                type="text"
                name="poNumber"
                value={formData.poNumber}
                onChange={handleChange}
                placeholder="Ex: 010925-01"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Data Recebimento *
              </label>
              <input
                type="date"
                name="dateReceived"
                value={formData.dateReceived}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                iSKU / BOM ID
              </label>
              <input
                type="text"
                name="iskuBomId"
                value={formData.iskuBomId}
                onChange={handleChange}
                placeholder="Ex: RM-PWD-Stevia"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Quantidade *
              </label>
              <input
                type="number"
                name="quantity"
                value={formData.quantity}
                onChange={handleChange}
                placeholder="0"
                min="0"
                step="0.01"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
                required
              />
            </div>
          </div>
        </div>

        {/* Códigos e Lotes */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h3 className="font-semibold text-gray-800">Identificadores</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Label Code
              </label>
              <input
                type="text"
                name="labelCode"
                value={formData.labelCode}
                onChange={handleChange}
                placeholder="Ex: LABL-001"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Part Number
              </label>
              <input
                type="text"
                name="partNumber"
                value={formData.partNumber}
                onChange={handleChange}
                placeholder="Ex: RM104"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                MFG Lot Number
              </label>
              <input
                type="text"
                name="manufacturerLotNumber"
                value={formData.manufacturerLotNumber}
                onChange={handleChange}
                placeholder="Lote fabricante"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Internal Lot Number
              </label>
              <input
                type="text"
                name="internalLotNumber"
                value={formData.internalLotNumber}
                onChange={handleChange}
                placeholder="Lote interno"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>
          </div>
        </div>

        {/* Informações Adicionais */}
        <div className="bg-white rounded-2xl p-4 space-y-4">
          <h3 className="font-semibold text-gray-800">Informacoes Adicionais</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Expiration Date
              </label>
              <input
                type="date"
                name="expirationDate"
                value={formData.expirationDate}
                onChange={handleChange}
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tracking Number
              </label>
              <input
                type="text"
                name="tracking"
                value={formData.tracking}
                onChange={handleChange}
                placeholder="Rastreamento"
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes
            </label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              placeholder="Observacoes adicionais..."
              rows={3}
              className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors resize-none"
            />
          </div>
        </div>

        {/* Botões de Ação */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleReset}
            disabled={isSubmitting}
            className="py-4 px-6 rounded-xl font-semibold text-gray-700 bg-gray-200 active:bg-gray-300 touch-manipulation transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-5 h-5" />
            Limpar
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className={`
              py-4 px-6 rounded-xl font-semibold transition-all touch-manipulation
              flex items-center justify-center gap-2
              ${isSubmitting
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-green-600 text-white active:bg-green-700'}
            `}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                Salvar
              </>
            )}
          </button>
        </div>
      </form>

      {/* Resultado */}
      {result && (
        <div
          className={`rounded-2xl p-4 flex items-start gap-3 ${
            result.success
              ? 'bg-green-50 border-2 border-green-200'
              : 'bg-red-50 border-2 border-red-200'
          }`}
        >
          <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
            result.success ? 'bg-green-200' : 'bg-red-200'
          }`}>
            {result.success ? (
              <CheckCircle className="w-6 h-6 text-green-600" />
            ) : (
              <XCircle className="w-6 h-6 text-red-600" />
            )}
          </div>

          <div className="flex-1">
            <p className={`font-semibold ${result.success ? 'text-green-800' : 'text-red-800'}`}>
              {result.success ? 'Salvo com sucesso!' : 'Erro ao salvar'}
            </p>
            {result.success && result.recordId && (
              <p className="text-sm text-green-700">
                Baserow ID: {result.recordId}
              </p>
            )}
            {result.success && result.spreadsheetUrl && (
              <a
                href={result.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex items-center gap-2 px-4 py-3 bg-green-600 text-white rounded-xl font-medium active:bg-green-700 touch-manipulation transition-colors"
              >
                <FileSpreadsheet className="w-5 h-5" />
                <span>Abrir Formulário</span>
                <ExternalLink className="w-4 h-4 ml-auto" />
              </a>
            )}
            {!result.success && result.error && (
              <p className="text-sm text-red-700">{result.error}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
