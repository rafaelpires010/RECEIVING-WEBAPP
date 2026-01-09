'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { Upload, FileText, Loader2, CheckCircle, XCircle, Camera, ClipboardList, X, Aperture } from 'lucide-react';

interface BPRPartUsage {
  partName: string;
  quantity: number;
  lotNumber?: string | null;
  labelCode?: string | null;
  waste?: number | null;
  notes?: string | null;
}

interface BPRData {
  moNumber: string;
  completionDate: string;
  grossProduced: number;
  finishedGoodName?: string | null;
  finishedGoodIsku?: string | null;
  partsUsage?: BPRPartUsage[];
  notes?: string | null;
}

interface ProcessingResult {
  success: boolean;
  message?: string;
  error?: string;
  extractedData?: BPRData;
  confidence?: number;
  baserowResult?: {
    moId?: number;
    moNumber?: string;
    partsUsageCreated?: number;
    partsUsageIds?: number[];
  };
}

type ViewState = 'idle' | 'camera';

export function BPRUpload() {
  const [viewState, setViewState] = useState<ViewState>('idle');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Initialize camera when viewState changes to 'camera'
  useEffect(() => {
    if (viewState === 'camera' && !streamRef.current) {
      initCamera();
    }
  }, [viewState]);

  const initCamera = async () => {
    setCameraReady(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play();
          setCameraReady(true);
        };
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setResult({
        success: false,
        error: 'Could not access camera. Please check permissions.',
      });
      setViewState('idle');
    }
  };

  const startCamera = useCallback(() => {
    setViewState('camera');
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const capturePhoto = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);

    // Stop camera
    stopCamera();
    setViewState('idle');

    // Get image as blob
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setResult({
          success: false,
          error: 'Failed to capture image',
        });
        return;
      }

      const file = new File([blob], 'bpr-photo.jpg', { type: 'image/jpeg' });
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setResult(null);
    }, 'image/jpeg', 0.9);
  }, [stopCamera]);

  const handleCancelCamera = () => {
    stopCamera();
    setViewState('idle');
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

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
      if (files[0].type.includes('image')) {
        setPreviewUrl(URL.createObjectURL(files[0]));
      }
      setResult(null);
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setSelectedFile(files[0]);
      if (files[0].type.includes('image')) {
        setPreviewUrl(URL.createObjectURL(files[0]));
      }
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

      const response = await fetch('/api/bpr', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      setResult(data);
    } catch (error) {
      setResult({
        success: false,
        error: error instanceof Error ? error.message : 'Processing error',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const clearSelection = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Camera view
  if (viewState === 'camera') {
    return (
      <div className="space-y-4">
        <div className="relative bg-black rounded-2xl overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full aspect-4/3 object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Loading overlay */}
          {!cameraReady && (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              <div className="text-center">
                <Loader2 className="w-12 h-12 text-white animate-spin mx-auto mb-3" />
                <p className="text-white/80">Starting camera...</p>
              </div>
            </div>
          )}

          {/* Camera overlay with frame guide */}
          {cameraReady && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-8 border-2 border-white/50 rounded-lg" />
            </div>
          )}

          {/* Close button */}
          <button
            onClick={handleCancelCamera}
            className="absolute top-4 right-4 w-10 h-10 bg-black/50 rounded-full flex items-center justify-center text-white active:bg-black/70 touch-manipulation z-10"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Capture button */}
        <button
          onClick={capturePhoto}
          disabled={!cameraReady}
          className="w-full py-5 bg-purple-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-purple-700 touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Aperture className="w-7 h-7" />
          <span className="text-lg">Capture Photo</span>
        </button>

        <p className="text-center text-gray-500 text-sm">
          Position the BPR document within the frame and tap capture
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Info */}
      <div className="bg-purple-50 rounded-2xl p-4 border-2 border-purple-200">
        <div className="flex items-start gap-3">
          <ClipboardList className="w-6 h-6 text-purple-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-purple-800">Batch Production Record (BPR)</p>
            <p className="text-sm text-purple-700 mt-1">
              Scan a BPR to automatically extract the MO, parts used, and quantities. The data will be saved to Baserow.
            </p>
          </div>
        </div>
      </div>

      {/* Upload Area */}
      {!selectedFile && (
        <>
          {/* Drop Zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`
              bg-white rounded-2xl p-8 text-center transition-all touch-manipulation
              border-3 border-dashed cursor-pointer active:scale-[0.98]
              ${isDragging
                ? 'border-purple-500 bg-purple-50'
                : 'border-gray-300 active:border-purple-400 active:bg-purple-50'}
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
              <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-4">
                <Upload className="w-10 h-10 text-purple-600" />
              </div>
              <p className="text-lg font-medium text-gray-700 mb-2">
                Tap to select BPR
              </p>
              <p className="text-sm text-gray-500">PDF or BPR image</p>
            </div>
          </div>

          {/* Camera Button */}
          <button
            onClick={startCamera}
            className="w-full bg-purple-600 text-white rounded-2xl p-5 flex items-center justify-center gap-3 active:bg-purple-700 touch-manipulation transition-colors"
          >
            <Camera className="w-7 h-7" />
            <span className="text-lg font-semibold">Take Photo of BPR</span>
          </button>
        </>
      )}

      {/* Selected File Card */}
      {selectedFile && !result && (
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          {previewUrl && (
            <div className="mb-4">
              <img
                src={previewUrl}
                alt="Preview"
                className="w-full max-h-48 object-contain rounded-xl border"
              />
            </div>
          )}

          <div className="flex items-center gap-4 mb-5">
            <div className="w-14 h-14 bg-purple-100 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="w-7 h-7 text-purple-600" />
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
              Cancel
            </button>
            <button
              onClick={handleProcess}
              disabled={isProcessing}
              className={`
                py-4 px-6 rounded-xl font-semibold transition-all touch-manipulation
                flex items-center justify-center gap-2
                ${isProcessing
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-purple-600 text-white active:bg-purple-700'}
              `}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Process BPR</span>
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
                {result.success ? 'BPR Processed!' : 'Processing Error'}
              </p>

              {result.success && result.extractedData && (
                <div className="mt-3 space-y-2">
                  <div className="bg-white/60 rounded-lg p-3">
                    <p className="text-sm text-gray-600">MO Number</p>
                    <p className="font-semibold text-green-800">{result.extractedData.moNumber}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Completion Date</p>
                      <p className="font-semibold text-green-800">{result.extractedData.completionDate}</p>
                    </div>
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Quantity</p>
                      <p className="font-semibold text-green-800">{result.extractedData.grossProduced}</p>
                    </div>
                  </div>

                  {result.extractedData.finishedGoodIsku && (
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Product (iSKU)</p>
                      <p className="font-semibold text-green-800">{result.extractedData.finishedGoodIsku}</p>
                    </div>
                  )}

                  {result.extractedData.partsUsage && result.extractedData.partsUsage.length > 0 && (
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600 mb-2">
                        Parts Used ({result.extractedData.partsUsage.length})
                      </p>
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {result.extractedData.partsUsage.map((part, idx) => (
                          <div key={idx} className="text-sm flex justify-between">
                            <span className="text-green-700 truncate flex-1">{part.partName}</span>
                            <span className="font-medium text-green-800 ml-2">{part.quantity}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.baserowResult && (
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">Baserow</p>
                      <p className="font-semibold text-green-800">
                        {result.baserowResult.partsUsageCreated} records created
                      </p>
                    </div>
                  )}

                  {result.confidence && (
                    <div className="bg-white/60 rounded-lg p-3">
                      <p className="text-sm text-gray-600">OCR Confidence</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-3">
                          <div
                            className="bg-green-600 h-3 rounded-full transition-all"
                            style={{ width: `${result.confidence}%` }}
                          />
                        </div>
                        <span className="font-semibold text-green-800">{result.confidence}%</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!result.success && (
                <p className="mt-2 text-red-700">
                  {result.error}
                </p>
              )}
            </div>
          </div>

          {/* Clear Button */}
          <button
            onClick={clearSelection}
            className="w-full mt-4 py-3 px-6 rounded-xl font-semibold text-gray-700 bg-white/80 active:bg-white touch-manipulation transition-colors"
          >
            Process Another BPR
          </button>
        </div>
      )}
    </div>
  );
}
