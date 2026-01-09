'use client';

import { useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Package,
  Calendar,
  Hash,
  Tag,
  Layers,
  FileText,
  Truck,
  ScanLine,
  Loader2,
  CheckCircle,
  Download,
  RefreshCw,
  Building,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { SearchDropdown } from './SearchDropdown';
import { BarcodeScanner } from './BarcodeScanner';

interface FormData {
  poNumber: string;
  dateReceived: string;
  supplier: string;
  supplierLocation: string;
  shipper: string;
  organicMaterials: 'yes' | 'no' | '';
  organicSegregated: 'yes' | 'no' | 'na' | '';
  iskuBomId: string;
  iskuBomIdRowId?: number;
  labelCode: string;
  labelCodeRowId?: number;
  quantity: string;
  partNumber: string;
  manufacturerLotNumber: string;
  internalLotNumber: string;
  expirationDate: string;
  tracking: string;
  notes: string;
  materialType: 'raw' | 'packaging' | 'label' | 'misc' | '';
  containerType: string;
  receiverName: string;
}

interface Step {
  id: keyof FormData | 'review';
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  type: 'text' | 'date' | 'number' | 'search-parts' | 'search-labels' | 'textarea' | 'review' | 'select';
  required?: boolean;
  scannable?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
}

const steps: Step[] = [
  {
    id: 'poNumber',
    title: 'PO Number',
    subtitle: 'Enter or scan the order number',
    icon: <Package className="w-8 h-8" />,
    type: 'text',
    required: true,
    scannable: true,
    placeholder: 'e.g.: 010925-01',
  },
  {
    id: 'dateReceived',
    title: 'Date Received',
    subtitle: 'When was the material received?',
    icon: <Calendar className="w-8 h-8" />,
    type: 'date',
    required: true,
  },
  {
    id: 'supplier',
    title: 'Supplier',
    subtitle: 'Supplier name',
    icon: <Building className="w-8 h-8" />,
    type: 'text',
    placeholder: 'e.g.: Supplier Name',
  },
  {
    id: 'supplierLocation',
    title: 'Supplier Location',
    subtitle: 'Supplier address or city',
    icon: <MapPin className="w-8 h-8" />,
    type: 'text',
    placeholder: 'e.g.: Los Angeles, CA',
  },
  {
    id: 'shipper',
    title: 'Shipper',
    subtitle: 'Shipping company name',
    icon: <Truck className="w-8 h-8" />,
    type: 'text',
    placeholder: 'e.g.: FedEx, UPS',
  },
  {
    id: 'organicMaterials',
    title: 'Organic Materials',
    subtitle: 'Are there organic materials in this delivery?',
    icon: <Package className="w-8 h-8" />,
    type: 'select',
    options: [
      { value: 'yes', label: 'YES' },
      { value: 'no', label: 'NO' },
    ],
  },
  {
    id: 'organicSegregated',
    title: 'Organic Segregated',
    subtitle: 'Are organic materials segregated from non-organic?',
    icon: <Package className="w-8 h-8" />,
    type: 'select',
    options: [
      { value: 'yes', label: 'YES' },
      { value: 'no', label: 'NO' },
      { value: 'na', label: 'N/A' },
    ],
  },
  {
    id: 'materialType',
    title: 'Material Type',
    subtitle: 'Select the type of material received',
    icon: <Package className="w-8 h-8" />,
    type: 'select',
    options: [
      { value: 'raw', label: 'Raw Material' },
      { value: 'packaging', label: 'Packaging' },
      { value: 'label', label: 'Label / Printed Pouch' },
      { value: 'misc', label: 'Miscellaneous' },
    ],
  },
  {
    id: 'iskuBomId',
    title: 'Item Received',
    subtitle: 'Search or scan the item code',
    icon: <Hash className="w-8 h-8" />,
    type: 'search-parts',
    scannable: true,
    placeholder: 'Type to search...',
  },
  {
    id: 'labelCode',
    title: 'Label / Pouch Code',
    subtitle: 'Search or scan the label code',
    icon: <Tag className="w-8 h-8" />,
    type: 'search-labels',
    scannable: true,
    placeholder: 'Type to search...',
  },
  {
    id: 'quantity',
    title: 'Quantity',
    subtitle: 'How many units were received?',
    icon: <Layers className="w-8 h-8" />,
    type: 'number',
    required: true,
    placeholder: '0',
  },
  {
    id: 'containerType',
    title: 'Container Type',
    subtitle: 'Container type and weight',
    icon: <Package className="w-8 h-8" />,
    type: 'text',
    placeholder: 'e.g.: Box 25kg',
  },
  {
    id: 'partNumber',
    title: 'Part ID Number',
    subtitle: 'Part number (optional)',
    icon: <Hash className="w-8 h-8" />,
    type: 'text',
    scannable: true,
    placeholder: 'e.g.: RM104',
  },
  {
    id: 'manufacturerLotNumber',
    title: 'MFG Lot Number',
    subtitle: 'Manufacturer lot number',
    icon: <FileText className="w-8 h-8" />,
    type: 'text',
    scannable: true,
    placeholder: 'e.g.: LOT-2024-001',
  },
  {
    id: 'internalLotNumber',
    title: 'Internal Lot Number',
    subtitle: 'Internal lot number',
    icon: <FileText className="w-8 h-8" />,
    type: 'text',
    placeholder: 'e.g.: INT-001',
  },
  {
    id: 'expirationDate',
    title: 'Expiration Date',
    subtitle: 'Material expiration date',
    icon: <Calendar className="w-8 h-8" />,
    type: 'date',
  },
  {
    id: 'tracking',
    title: 'Tracking Number',
    subtitle: 'Tracking number',
    icon: <Truck className="w-8 h-8" />,
    type: 'text',
    scannable: true,
    placeholder: 'e.g.: 1Z999AA10123456784',
  },
  {
    id: 'receiverName',
    title: 'Receiver Name',
    subtitle: 'Your name (who is receiving)',
    icon: <FileText className="w-8 h-8" />,
    type: 'text',
    required: true,
    placeholder: 'Your name',
  },
  {
    id: 'notes',
    title: 'Comments',
    subtitle: 'Additional notes',
    icon: <FileText className="w-8 h-8" />,
    type: 'textarea',
    placeholder: 'Enter your notes...',
  },
  {
    id: 'review',
    title: 'Review',
    subtitle: 'Confirm the data before generating the PDF',
    icon: <Check className="w-8 h-8" />,
    type: 'review',
  },
];

const initialFormData: FormData = {
  poNumber: '',
  dateReceived: new Date().toISOString().split('T')[0],
  supplier: '',
  supplierLocation: '',
  shipper: '',
  organicMaterials: '',
  organicSegregated: '',
  iskuBomId: '',
  labelCode: '',
  quantity: '',
  partNumber: '',
  manufacturerLotNumber: '',
  internalLotNumber: '',
  expirationDate: '',
  tracking: '',
  notes: '',
  materialType: '',
  containerType: '',
  receiverName: '',
};

interface SubmitResult {
  success: boolean;
  pdfBase64?: string;
  fileName?: string;
  spreadsheetUrl?: string;
  error?: string;
}

export function NewReceiving() {
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [showScanner, setShowScanner] = useState(false);
  const [scanTarget, setScanTarget] = useState<keyof FormData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);

  const step = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  const handleChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleScan = (field: keyof FormData) => {
    setScanTarget(field);
    setShowScanner(true);
  };

  const handleScanResult = (value: string) => {
    if (scanTarget) {
      handleChange(scanTarget, value);
    }
    setShowScanner(false);
    setScanTarget(null);
  };

  const canGoNext = useCallback(() => {
    if (step.type === 'review') return true;

    const fieldId = step.id as keyof FormData;
    const value = formData[fieldId];

    if (step.required) {
      if (fieldId === 'quantity') {
        const numValue = typeof value === 'number' ? value : parseFloat(String(value));
        return !isNaN(numValue) && numValue > 0;
      }
      return value && String(value).trim() !== '';
    }

    return true;
  }, [step, formData]);

  const goNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const goBack = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setResult(null);

    try {
      const requestPayload = {
        poNumber: formData.poNumber.trim(),
        dateReceived: formData.dateReceived,
        supplier: formData.supplier.trim() || null,
        supplierLocation: formData.supplierLocation.trim() || null,
        shipper: formData.shipper.trim() || null,
        iskuBomId: formData.iskuBomId.trim() || null,
        labelCode: formData.labelCode.trim() || null,
        quantity: parseFloat(formData.quantity),
        partNumber: formData.partNumber.trim() || null,
        manufacturerLotNumber: formData.manufacturerLotNumber.trim() || null,
        internalLotNumber: formData.internalLotNumber.trim() || null,
        expirationDate: formData.expirationDate || null,
        tracking: formData.tracking.trim() || null,
        notes: formData.notes.trim() || null,
        materialType: formData.materialType || null,
        containerType: formData.containerType.trim() || null,
        receiverName: formData.receiverName.trim() || null,
      };

      // Gerar PDF preenchido
      const response = await fetch('/api/receiving/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
      });

      const data = await response.json();

      if (data.success) {
        setResult({
          success: true,
          pdfBase64: data.pdf,
          fileName: data.fileName,
          spreadsheetUrl: data.spreadsheetUrl,
        });
      } else {
        setResult({ success: false, error: data.error || 'Error generating PDF' });
      }
    } catch (error) {
      setResult({
        success: false,
        error: error instanceof Error ? error.message : 'Connection error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!result?.pdfBase64 || !result?.fileName) return;

    const byteCharacters = atob(result.pdfBase64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/pdf' });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setFormData(initialFormData);
    setCurrentStep(0);
    setResult(null);
  };

  const mapPartsResults = useCallback((data: unknown[]) => {
    return (data as Array<{ id: number; bomId: string; description: string }>).map(item => ({
      id: item.id,
      label: item.bomId,
      description: item.description,
    }));
  }, []);

  const mapLabelsResults = useCallback((data: unknown[]) => {
    return (data as Array<{ id: number; labelCode: string; description: string }>).map(item => ({
      id: item.id,
      label: item.labelCode,
      description: item.description,
    }));
  }, []);

  // Se já submeteu com sucesso, mostrar PDF para download
  if (result?.success && result.pdfBase64) {
    const pdfDataUrl = `data:application/pdf;base64,${result.pdfBase64}`;

    return (
      <div className="min-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="bg-white rounded-2xl p-4 mb-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800">PDF Generated!</h2>
              <p className="text-gray-500">Review and download to sign</p>
            </div>
          </div>
        </div>

        {/* PDF Preview */}
        <div className="flex-1 bg-white rounded-2xl overflow-hidden mb-4">
          <iframe
            src={pdfDataUrl}
            className="w-full h-full min-h-[50vh]"
            title="PDF Preview"
          />
        </div>

        {/* Action Buttons */}
        <div className="space-y-3">
          <button
            onClick={handleDownloadPdf}
            className="w-full py-4 bg-green-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-green-700 touch-manipulation"
          >
            <Download className="w-6 h-6" />
            Download PDF to Sign
          </button>

          {result.spreadsheetUrl && (
            <a
              href={result.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-blue-700 touch-manipulation"
            >
              <ExternalLink className="w-5 h-5" />
              Open Spreadsheet
            </a>
          )}

          <button
            onClick={handleReset}
            className="w-full py-4 bg-gray-200 text-gray-700 rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-gray-300 touch-manipulation"
          >
            <RefreshCw className="w-5 h-5" />
            New Receiving
          </button>
        </div>
      </div>
    );
  }

  // Se teve erro, mostrar mensagem
  if (result && !result.success) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-6">
          <Package className="w-12 h-12 text-red-600" />
        </div>

        <h2 className="text-2xl font-bold text-gray-800 mb-2">Error</h2>
        <p className="text-red-600 mb-6 text-center">{result.error}</p>

        <button
          onClick={() => setResult(null)}
          className="w-full max-w-sm px-6 py-4 bg-blue-600 text-white rounded-2xl font-semibold active:bg-blue-700 touch-manipulation"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] flex flex-col">
      {/* Progress Bar */}
      <div className="bg-white rounded-2xl p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-600">
            Step {currentStep + 1} of {steps.length}
          </span>
          <span className="text-sm font-medium text-blue-600">
            {Math.round(progress)}%
          </span>
        </div>
        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Step Content */}
      <div className="flex-1 bg-white rounded-2xl p-6 flex flex-col">
        {/* Step Header */}
        <div className="flex items-center gap-4 mb-6">
          <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600">
            {step.icon}
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-800">{step.title}</h2>
            <p className="text-gray-500">{step.subtitle}</p>
          </div>
        </div>

        {/* Step Input */}
        <div className="flex-1">
          {step.type === 'review' ? (
            <div className="space-y-3 max-h-[40vh] overflow-auto">
              <ReviewItem label="PO Number" value={formData.poNumber} required />
              <ReviewItem label="Date" value={formData.dateReceived} required />
              <ReviewItem label="Supplier" value={formData.supplier} />
              <ReviewItem label="Supplier Location" value={formData.supplierLocation} />
              <ReviewItem label="Shipper" value={formData.shipper} />
              <ReviewItem label="Material Type" value={formData.materialType} />
              <ReviewItem label="Item Received" value={formData.iskuBomId} />
              <ReviewItem label="Label Code" value={formData.labelCode} />
              <ReviewItem label="Quantity" value={formData.quantity} required />
              <ReviewItem label="Container" value={formData.containerType} />
              <ReviewItem label="Part Number" value={formData.partNumber} />
              <ReviewItem label="MFG Lot" value={formData.manufacturerLotNumber} />
              <ReviewItem label="Internal Lot" value={formData.internalLotNumber} />
              <ReviewItem label="Expiration" value={formData.expirationDate} />
              <ReviewItem label="Tracking" value={formData.tracking} />
              <ReviewItem label="Receiver" value={formData.receiverName} required />
              <ReviewItem label="Notes" value={formData.notes} />
            </div>
          ) : step.type === 'select' ? (
            <div className="space-y-3">
              {step.options?.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleChange(step.id as keyof FormData, option.value)}
                  className={`w-full p-4 rounded-xl border-2 text-left transition-all touch-manipulation ${
                    formData[step.id as keyof FormData] === option.value
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-200 bg-white text-gray-700 active:border-gray-300'
                  }`}
                >
                  <span className="font-medium text-lg">{option.label}</span>
                </button>
              ))}
            </div>
          ) : step.type === 'search-parts' ? (
            <div className="space-y-3">
              <SearchDropdown
                placeholder={step.placeholder || ''}
                value={formData.iskuBomId}
                onChange={(value) => handleChange('iskuBomId', value)}
                onSelect={(item) => {
                  handleChange('iskuBomId', item.label);
                  setFormData(prev => ({ ...prev, iskuBomIdRowId: item.id }));
                }}
                searchEndpoint="/api/search/parts"
                mapResults={mapPartsResults}
              />
              {step.scannable && (
                <button
                  type="button"
                  onClick={() => handleScan('iskuBomId')}
                  className="w-full py-4 bg-gray-100 text-gray-700 rounded-xl font-medium flex items-center justify-center gap-3 active:bg-gray-200 touch-manipulation"
                >
                  <ScanLine className="w-6 h-6" />
                  Scan Code
                </button>
              )}
            </div>
          ) : step.type === 'search-labels' ? (
            <div className="space-y-3">
              <SearchDropdown
                placeholder={step.placeholder || ''}
                value={formData.labelCode}
                onChange={(value) => handleChange('labelCode', value)}
                onSelect={(item) => {
                  handleChange('labelCode', item.label);
                  setFormData(prev => ({ ...prev, labelCodeRowId: item.id }));
                }}
                searchEndpoint="/api/search/labels"
                mapResults={mapLabelsResults}
              />
              {step.scannable && (
                <button
                  type="button"
                  onClick={() => handleScan('labelCode')}
                  className="w-full py-4 bg-gray-100 text-gray-700 rounded-xl font-medium flex items-center justify-center gap-3 active:bg-gray-200 touch-manipulation"
                >
                  <ScanLine className="w-6 h-6" />
                  Scan Code
                </button>
              )}
            </div>
          ) : step.type === 'textarea' ? (
            <textarea
              value={formData[step.id as keyof FormData] || ''}
              onChange={(e) => handleChange(step.id as keyof FormData, e.target.value)}
              placeholder={step.placeholder}
              rows={4}
              className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors text-lg resize-none"
            />
          ) : (
            <div className="space-y-3">
              <input
                type={step.type}
                value={formData[step.id as keyof FormData] || ''}
                onChange={(e) => handleChange(step.id as keyof FormData, e.target.value)}
                placeholder={step.placeholder}
                className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:outline-none transition-colors text-lg"
                min={step.type === 'number' ? '0' : undefined}
                step={step.type === 'number' ? '0.01' : undefined}
              />
              {step.scannable && (
                <button
                  type="button"
                  onClick={() => handleScan(step.id as keyof FormData)}
                  className="w-full py-4 bg-gray-100 text-gray-700 rounded-xl font-medium flex items-center justify-center gap-3 active:bg-gray-200 touch-manipulation"
                >
                  <ScanLine className="w-6 h-6" />
                  Scan Code
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Buttons */}
        <div className="flex gap-3 mt-6">
          {currentStep > 0 && (
            <button
              onClick={goBack}
              className="flex-1 py-4 bg-gray-200 text-gray-700 rounded-xl font-semibold flex items-center justify-center gap-2 active:bg-gray-300 touch-manipulation"
            >
              <ArrowLeft className="w-5 h-5" />
              Back
            </button>
          )}

          {step.type === 'review' ? (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="flex-1 py-4 bg-green-600 text-white rounded-xl font-semibold flex items-center justify-center gap-2 active:bg-green-700 touch-manipulation disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Check className="w-5 h-5" />
                  Generate PDF
                </>
              )}
            </button>
          ) : (
            <button
              onClick={goNext}
              disabled={!canGoNext()}
              className={`flex-1 py-4 rounded-xl font-semibold flex items-center justify-center gap-2 touch-manipulation transition-colors ${
                canGoNext()
                  ? 'bg-blue-600 text-white active:bg-blue-700'
                  : 'bg-gray-200 text-gray-400'
              }`}
            >
              {step.required && !canGoNext() ? 'Fill in the field' : 'Next'}
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Scanner Modal */}
      {showScanner && (
        <BarcodeScanner
          onScan={handleScanResult}
          onClose={() => {
            setShowScanner(false);
            setScanTarget(null);
          }}
        />
      )}
    </div>
  );
}

function ReviewItem({ label, value, required }: { label: string; value: string; required?: boolean }) {
  if (!value && !required) return null;

  return (
    <div className="flex justify-between items-center py-2 border-b border-gray-100">
      <span className="text-gray-600">{label}</span>
      <span className={`font-medium ${value ? 'text-gray-800' : 'text-gray-400'}`}>
        {value || '-'}
      </span>
    </div>
  );
}
