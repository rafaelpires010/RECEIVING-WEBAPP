'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Camera, X, Loader2, FlashlightOff, Flashlight } from 'lucide-react';

interface BarcodeScannerProps {
  onScan: (value: string) => void;
  onClose: () => void;
}

export function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      let stream: MediaStream | null = null;

      // Tentar câmera traseira primeiro
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch (envErr) {
        console.warn('Câmera traseira não disponível, tentando frontal:', envErr);

        // Fallback para câmera frontal
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } catch (userErr) {
          console.warn('Câmera frontal não disponível, tentando qualquer câmera:', userErr);

          // Último fallback: qualquer câmera
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
          });
        }
      }

      if (!stream) {
        throw new Error('Nenhuma câmera disponível');
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Check for torch capability
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      setHasTorch(capabilities?.torch === true);

      setIsLoading(false);
    } catch (err) {
      console.error('Camera error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Erro desconhecido';

      if (errorMessage.includes('NotReadableError') || errorMessage.includes('Could not start')) {
        setError('Câmera em uso por outro aplicativo. Feche outros apps e tente novamente.');
      } else if (errorMessage.includes('NotAllowedError') || errorMessage.includes('Permission')) {
        setError('Permissão de câmera negada. Permita o acesso nas configurações do navegador.');
      } else if (errorMessage.includes('NotFoundError')) {
        setError('Nenhuma câmera encontrada no dispositivo.');
      } else {
        setError(`Não foi possível acessar a câmera: ${errorMessage}`);
      }
      setIsLoading(false);
    }
  }, []);

  const toggleTorch = useCallback(async () => {
    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks()[0];
      try {
        await track.applyConstraints({
          advanced: [{ torch: !torchOn } as MediaTrackConstraintSet],
        });
        setTorchOn(!torchOn);
      } catch (err) {
        console.error('Torch error:', err);
      }
    }
  }, [torchOn]);

  const captureAndProcess = useCallback(async () => {
    console.log('[Scanner] Iniciando captura...');

    if (!videoRef.current || !canvasRef.current) {
      console.error('[Scanner] Refs não disponíveis:', { video: !!videoRef.current, canvas: !!canvasRef.current });
      setError('Erro interno: câmera não inicializada');
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      console.error('[Scanner] Context 2D não disponível');
      setError('Erro interno: contexto de canvas');
      return;
    }

    // Verifica se o vídeo está reproduzindo
    if (video.readyState < 2) {
      console.warn('[Scanner] Vídeo não está pronto:', video.readyState);
      setError('Aguarde a câmera carregar...');
      setTimeout(() => setError(null), 2000);
      return;
    }

    console.log('[Scanner] Dimensões do vídeo:', { width: video.videoWidth, height: video.videoHeight });

    // Captura em alta qualidade
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    // Desenha a imagem original
    ctx.drawImage(video, 0, 0);

    // Aplica filtros para melhorar legibilidade
    ctx.filter = 'contrast(1.2) brightness(1.1)';
    ctx.drawImage(canvas, 0, 0);
    ctx.filter = 'none';

    // Convert to base64 com qualidade alta
    const imageData = canvas.toDataURL('image/jpeg', 0.95);
    console.log('[Scanner] Imagem capturada, tamanho:', Math.round(imageData.length / 1024), 'KB');

    try {
      setIsLoading(true);
      setError(null);

      console.log('[Scanner] Enviando para API...');

      // Send to OCR API
      const response = await fetch('/api/scan/barcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageData }),
      });

      console.log('[Scanner] Resposta HTTP:', response.status);

      const data = await response.json();
      console.log('[Scanner] Dados recebidos:', data);

      if (data.success && data.value) {
        // Limpa o valor (remove espaços extras, quebras de linha)
        const cleanValue = data.value.replace(/[\n\r]/g, ' ').trim();
        console.log('[Scanner] Código lido com sucesso:', cleanValue);
        stopCamera();
        onScan(cleanValue);
      } else {
        console.warn('[Scanner] Falha na leitura:', data.error);
        setError(data.error || 'Código não encontrado. Tente novamente com melhor iluminação.');
        setTimeout(() => setError(null), 3000);
      }
    } catch (err) {
      console.error('[Scanner] Erro na requisição:', err);
      setError('Erro ao processar. Verifique sua conexão.');
      setTimeout(() => setError(null), 3000);
    } finally {
      setIsLoading(false);
    }
  }, [onScan, stopCamera]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 z-10 bg-gradient-to-b from-black/70 to-transparent p-4 safe-area-top">
        <div className="flex items-center justify-between">
          <button
            onClick={handleClose}
            className="p-2 rounded-full bg-white/20 text-white active:bg-white/30"
          >
            <X className="w-6 h-6" />
          </button>
          <span className="text-white font-medium">Escanear Código</span>
          {hasTorch && (
            <button
              onClick={toggleTorch}
              className="p-2 rounded-full bg-white/20 text-white active:bg-white/30"
            >
              {torchOn ? <Flashlight className="w-6 h-6" /> : <FlashlightOff className="w-6 h-6" />}
            </button>
          )}
          {!hasTorch && <div className="w-10" />}
        </div>
      </div>

      {/* Camera View */}
      <video
        ref={videoRef}
        className="w-full h-full object-cover"
        playsInline
        muted
      />

      {/* Scanning Frame */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-72 h-48 border-4 border-white/50 rounded-2xl relative">
          <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-blue-500 rounded-tl-xl" />
          <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-blue-500 rounded-tr-xl" />
          <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-blue-500 rounded-bl-xl" />
          <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-blue-500 rounded-br-xl" />

          {/* Scan line animation */}
          <div className="absolute inset-x-4 top-1/2 h-0.5 bg-blue-500 animate-pulse" />
        </div>
      </div>

      {/* Hidden canvas for capture */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Error Message */}
      {error && (
        <div className="absolute top-24 left-4 right-4 bg-red-500 text-white px-4 py-3 rounded-xl text-center">
          {error}
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <div className="bg-white rounded-2xl p-6 flex flex-col items-center">
            <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
            <p className="mt-3 text-gray-700">Processando...</p>
          </div>
        </div>
      )}

      {/* Capture Button */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-6 safe-area-bottom">
        <button
          onClick={captureAndProcess}
          disabled={isLoading}
          className="w-full py-4 bg-blue-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-blue-700 disabled:opacity-50"
        >
          <Camera className="w-6 h-6" />
          Capturar
        </button>
      </div>
    </div>
  );
}
