'use client';

import { useState, useCallback, useRef } from 'react';
import { Upload, FileText, Loader2, CheckCircle, XCircle, Camera } from 'lucide-react';

interface ProcessingResult {
  success: boolean;
  message?: string;
  log?: {
    confidence?: number;
    sheetRow?: number;
    error?: string;
  };
  entry?: {
    poNumber: string;
    supplier: string;
    itemReceived: string;
    quantityReceived: number;
  };
}

export function FileUpload() {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      setSelectedFile(files[0]);
      setResult(null);
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setSelectedFile(files[0]);
      setResult(null);
    }
  }, []);

  const handleProcess = async () => {
    if (!selectedFile) return;

    setIsProcessing(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      setResult(data);
    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error ? error.message : 'Erro ao processar',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const clearSelection = () => {
    setSelectedFile(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      {!selectedFile && (
        <>
          {/* Drop Zone - Touch Optimized */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`
              bg-white rounded-2xl p-8 text-center transition-all touch-manipulation
              border-3 border-dashed cursor-pointer active:scale-[0.98]
              ${isDragging
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-300 active:border-blue-400 active:bg-blue-50'}
            `}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileSelect}
              className="hidden"
            />

            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mb-4">
                <Upload className="w-10 h-10 text-blue-600" />
              </div>
              <p className="text-lg font-medium text-gray-700 mb-2">
                Toque para selecionar arquivo
              </p>
              <p className="text-sm text-gray-500">PDF, JPG, PNG (max 10MB)</p>
            </div>
          </div>

          {/* Camera Button - For Mobile */}
          <button
            onClick={() => cameraInputRef.current?.click()}
            className="w-full bg-green-600 text-white rounded-2xl p-5 flex items-center justify-center gap-3 active:bg-green-700 touch-manipulation transition-colors"
          >
            <Camera className="w-7 h-7" />
            <span className="text-lg font-semibold">Tirar Foto</span>
          </button>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className="hidden"
          />
        </>
      )}

      {/* Selected File Card */}
      {selectedFile && (
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-4 mb-5">
            <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="w-7 h-7 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-lg truncate">{selectedFile.name}</p>
              <p className="text-sm text-gray-500">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={clearSelection}
              disabled={isProcessing}
              className="py-4 px-6 rounded-xl font-semibold text-gray-700 bg-gray-100 active:bg-gray-200 touch-manipulation transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleProcess}
              disabled={isProcessing}
              className={`
                py-4 px-6 rounded-xl font-semibold transition-all touch-manipulation
                flex items-center justify-center gap-2
                ${isProcessing
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white active:bg-blue-700'}
              `}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Processando...</span>
                </>
              ) : (
                <span>Processar</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Result Card */}
      {result && (
        <div
          className={`rounded-2xl p-5 ${
            result.success
              ? 'bg-green-50 border-2 border-green-200'
              : 'bg-red-50 border-2 border-red-200'
          }`}
        >
          <div className="flex items-start gap-4">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
              result.success ? 'bg-green-200' : 'bg-red-200'
            }`}>
              {result.success ? (
                <CheckCircle className="w-7 h-7 text-green-600" />
              ) : (
                <XCircle className="w-7 h-7 text-red-600" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className={`text-lg font-semibold ${result.success ? 'text-green-800' : 'text-red-800'}`}>
                {result.success ? 'Processado com sucesso!' : 'Erro no processamento'}
              </p>

              {result.success && result.entry && (
                <div className="mt-3 space-y-2">
                  <div className="bg-white/60 rounded-lg p-3">
                    <p className="text-sm text-gray-600">PO Number</p>
                    <p className="font-semibold text-green-800">{result.entry.poNumber}</p>
                  </div>
                  <div className="bg-white/60 rounded-lg p-3">
                    <p className="text-sm text-gray-600">Fornecedor</p>
                    <p className="font-semibold text-green-800">{result.entry.supplier}</p>
                  </div>
                  <div className="bg-white/60 rounded-lg p-3">
                    <p className="text-sm text-gray-600">Item</p>
                    <p className="font-semibold text-green-800">{result.entry.itemReceived}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Quantidade</p>
                      <p className="font-semibold text-green-800">{result.entry.quantityReceived}</p>
                    </div>
                    {result.log?.sheetRow && (
                      <div className="bg-white/60 rounded-lg p-3">
                        <p className="text-sm text-gray-600">Baserow ID</p>
                        <p className="font-semibold text-green-800">{result.log.sheetRow}</p>
                      </div>
                    )}
                  </div>
                  {result.log?.confidence && (
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Confiança OCR</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-3">
                          <div
                            className="bg-green-600 h-3 rounded-full transition-all"
                            style={{ width: `${result.log.confidence}%` }}
                          />
                        </div>
                        <span className="font-semibold text-green-800">{result.log.confidence}%</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!result.success && (
                <p className="mt-2 text-red-700">
                  {result.log?.error || result.message}
                </p>
              )}
            </div>
          </div>

          {/* Clear Button */}
          <button
            onClick={clearSelection}
            className="w-full mt-4 py-3 px-6 rounded-xl font-semibold text-gray-700 bg-white/80 active:bg-white touch-manipulation transition-colors"
          >
            Processar Outro Arquivo
          </button>
        </div>
      )}
    </div>
  );
}
