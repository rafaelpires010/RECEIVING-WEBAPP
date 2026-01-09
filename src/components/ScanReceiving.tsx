'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Loader2, CheckCircle, AlertCircle, Camera, FileText, Send, X, Aperture } from 'lucide-react';

interface ExtractedData {
  dateReceived?: string;
  poNumber?: string;
  supplier?: string;
  supplierLocation?: string;
  shipper?: string;
  itemReceived?: string;
  quantity?: string;
  partNumber?: string;
  manufacturerLotNumber?: string;
  internalLotNumber?: string;
  expirationDate?: string;
  materialType?: string;
  receiverName?: string;
  notes?: string;
}

type Status = 'idle' | 'camera' | 'uploading' | 'processing' | 'review' | 'sending' | 'success' | 'error';

export function ScanReceiving() {
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [extractedData, setExtractedData] = useState<ExtractedData | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Initialize camera when status changes to 'camera'
  useEffect(() => {
    if (status === 'camera' && !streamRef.current) {
      initCamera();
    }
  }, [status]);

  const initCamera = async () => {
    setError(null);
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
      setError('Could not access camera. Please check permissions.');
      setStatus('error');
    }
  };

  const startCamera = useCallback(() => {
    setStatus('camera');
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

    // Get image as blob
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError('Failed to capture image');
        setStatus('error');
        return;
      }

      const file = new File([blob], 'captured-photo.jpg', { type: 'image/jpeg' });
      await processFile(file);
    }, 'image/jpeg', 0.9);
  }, [stopCamera]);

  const processFile = async (file: File) => {
    setStatus('uploading');
    setError(null);

    try {
      // Create preview
      if (file.type.includes('image')) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl(null);
      }

      // Convert to base64
      const base64 = await fileToBase64(file);

      setStatus('processing');

      // Send to OCR API
      const response = await fetch('/api/receiving/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file: base64,
          mimeType: file.type,
          fileName: file.name,
        }),
      });

      const data = await response.json();

      if (data.success && data.extractedData) {
        setExtractedData(data.extractedData);
        setStatus('review');
      } else {
        setError(data.error || 'Error processing document');
        setStatus('error');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error processing file');
      setStatus('error');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.includes('pdf') && !file.type.includes('image')) {
        setError('Please select a PDF or image file');
        return;
      }
      processFile(file);
    }
  };

  const handleSendToBaserow = async () => {
    if (!extractedData) return;

    setStatus('sending');
    setError(null);

    try {
      const response = await fetch('/api/receiving/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extractedData),
      });

      const data = await response.json();

      if (data.success) {
        setStatus('success');
      } else {
        setError(data.error || 'Error sending to Baserow');
        setStatus('error');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection error');
      setStatus('error');
    }
  };

  const handleReset = () => {
    stopCamera();
    setStatus('idle');
    setError(null);
    setExtractedData(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCancelCamera = () => {
    stopCamera();
    setStatus('idle');
  };

  const updateField = (field: keyof ExtractedData, value: string) => {
    if (extractedData) {
      setExtractedData({ ...extractedData, [field]: value });
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Camera screen
  if (status === 'camera') {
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
          className="w-full py-5 bg-blue-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-blue-700 touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Aperture className="w-7 h-7" />
          <span className="text-lg">Capture Photo</span>
        </button>

        <p className="text-center text-gray-500 text-sm">
          Position the document within the frame and tap capture
        </p>
      </div>
    );
  }

  // Upload screen
  if (status === 'idle' || status === 'uploading') {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">
            Scan Completed Form
          </h3>
          <p className="text-gray-600 mb-6">
            Take a photo or select a PDF of the completed receiving form.
          </p>

          <div className="space-y-4">
            {/* Camera Button */}
            <button
              onClick={startCamera}
              disabled={status === 'uploading'}
              className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-blue-700 disabled:opacity-50 touch-manipulation"
            >
              {status === 'uploading' ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <Camera className="w-6 h-6" />
              )}
              Take Photo
            </button>

            {/* Upload Button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={status === 'uploading'}
              className="w-full py-4 bg-gray-100 text-gray-700 rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-gray-200 disabled:opacity-50 touch-manipulation"
            >
              <FileText className="w-6 h-6" />
              Select PDF/Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/*"
              onChange={handleInputChange}
              className="hidden"
            />
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-800">{error}</p>
          </div>
        )}
      </div>
    );
  }

  // Processing screen
  if (status === 'processing') {
    return (
      <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
        <Loader2 className="w-16 h-16 text-blue-600 animate-spin mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-800 mb-2">
          Processing document...
        </h3>
        <p className="text-gray-600">
          Extracting information with AI. This may take a few seconds.
        </p>
      </div>
    );
  }

  // Review screen
  if (status === 'review' && extractedData) {
    return (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">
            Review Extracted Data
          </h3>
          <p className="text-gray-600 mb-4">
            Check the data below and correct if necessary:
          </p>

          {previewUrl && (
            <div className="mb-4">
              <img
                src={previewUrl}
                alt="Preview"
                className="w-full max-h-48 object-contain rounded-xl border"
              />
            </div>
          )}

          <div className="space-y-3">
            <EditableField
              label="PO Number"
              value={extractedData.poNumber || ''}
              onChange={(v) => updateField('poNumber', v)}
            />
            <EditableField
              label="Date Received"
              value={extractedData.dateReceived || ''}
              onChange={(v) => updateField('dateReceived', v)}
            />
            <EditableField
              label="Supplier"
              value={extractedData.supplier || ''}
              onChange={(v) => updateField('supplier', v)}
            />
            <EditableField
              label="Supplier Location"
              value={extractedData.supplierLocation || ''}
              onChange={(v) => updateField('supplierLocation', v)}
            />
            <EditableField
              label="Shipper"
              value={extractedData.shipper || ''}
              onChange={(v) => updateField('shipper', v)}
            />
            <EditableField
              label="Item Received"
              value={extractedData.itemReceived || ''}
              onChange={(v) => updateField('itemReceived', v)}
            />
            <EditableField
              label="Quantity"
              value={extractedData.quantity || ''}
              onChange={(v) => updateField('quantity', v)}
            />
            <EditableField
              label="MFG Lot Number"
              value={extractedData.manufacturerLotNumber || ''}
              onChange={(v) => updateField('manufacturerLotNumber', v)}
            />
            <EditableField
              label="Internal Lot Number"
              value={extractedData.internalLotNumber || ''}
              onChange={(v) => updateField('internalLotNumber', v)}
            />
            <EditableField
              label="Expiration Date"
              value={extractedData.expirationDate || ''}
              onChange={(v) => updateField('expirationDate', v)}
            />
            <EditableField
              label="Receiver Name"
              value={extractedData.receiverName || ''}
              onChange={(v) => updateField('receiverName', v)}
            />
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleReset}
            className="flex-1 py-4 bg-gray-100 text-gray-700 rounded-2xl font-semibold active:bg-gray-200 touch-manipulation"
          >
            Cancel
          </button>
          <button
            onClick={handleSendToBaserow}
            className="flex-1 py-4 bg-green-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-2 active:bg-green-700 touch-manipulation"
          >
            <Send className="w-5 h-5" />
            Send to Baserow
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-800">{error}</p>
          </div>
        )}
      </div>
    );
  }

  // Sending screen
  if (status === 'sending') {
    return (
      <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
        <Loader2 className="w-16 h-16 text-green-600 animate-spin mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-800 mb-2">
          Sending to Baserow...
        </h3>
      </div>
    );
  }

  // Success screen
  if (status === 'success') {
    return (
      <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
        <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-800 mb-2">
          Successfully Sent!
        </h3>
        <p className="text-gray-600 mb-6">
          The data has been sent to Baserow.
        </p>
        <button
          onClick={handleReset}
          className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold active:bg-blue-700 touch-manipulation"
        >
          Scan Another
        </button>
      </div>
    );
  }

  // Error screen
  if (status === 'error') {
    return (
      <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
        <AlertCircle className="w-16 h-16 text-red-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-800 mb-2">
          Processing Error
        </h3>
        <p className="text-red-600 mb-6">{error}</p>
        <button
          onClick={handleReset}
          className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold active:bg-blue-700 touch-manipulation"
        >
          Try Again
        </button>
      </div>
    );
  }

  return null;
}

function EditableField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-600 mb-1">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
    </div>
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove the data:...;base64, prefix if needed
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
