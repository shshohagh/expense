import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Camera, 
  Upload, 
  X, 
  RotateCcw, 
  Sparkles, 
  Check, 
  AlertCircle, 
  Loader2, 
  FileText, 
  ShoppingBag, 
  Calendar, 
  DollarSign, 
  Layers, 
  SwitchCamera,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { parseReceiptImage, ParsedReceiptData } from '../services/aiReceiptService';
import { Category } from '../types';

interface ReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onReceiptParsed: (data: ParsedReceiptData, receiptImageBase64?: string) => void;
}

export default function ReceiptScannerModal({
  isOpen,
  onClose,
  categories,
  onReceiptParsed
}: ReceiptScannerModalProps) {
  const [mode, setMode] = useState<'camera' | 'upload'>('camera');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedData, setParsedData] = useState<ParsedReceiptData | null>(null);
  const [showItemsList, setShowItemsList] = useState(false);
  const [isCameraStarting, setIsCameraStarting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stop camera stream cleanly
  const stopCamera = useCallback(() => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
  }, [cameraStream]);

  // Start camera stream
  const startCamera = useCallback(async (facing: 'environment' | 'user' = facingMode) => {
    stopCamera();
    setCameraError(null);
    setIsCameraStarting(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by your browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.warn('Camera access notice:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Camera permission was denied. Please allow camera permissions in your browser or upload a photo.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('No camera found on this device. You can upload a photo of the receipt below.');
      } else {
        setCameraError(err.message || 'Unable to access camera.');
      }
      setMode('upload');
    } finally {
      setIsCameraStarting(false);
    }
  }, [facingMode, stopCamera]);

  // Manage camera lifecycle when modal opens/closes or mode changes
  useEffect(() => {
    if (isOpen && mode === 'camera' && !capturedImage) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, mode, capturedImage]);

  // Ensure video element gets stream if already attached
  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream]);

  // Reset state on close
  const handleClose = () => {
    stopCamera();
    setCapturedImage(null);
    setParsedData(null);
    setParseError(null);
    setIsAnalyzing(false);
    onClose();
  };

  // Flip between front and rear cameras
  const toggleCameraFacing = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    startCamera(nextFacing);
  };

  // Snap photo from live camera feed
  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement('canvas');

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

    setCapturedImage(dataUrl);
    stopCamera();
    analyzeReceipt(dataUrl);
  };

  // Handle uploaded file or mobile camera photo
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setParseError('Please select a valid image file (JPEG, PNG, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setCapturedImage(result);
      analyzeReceipt(result, file.type);
    };
    reader.readAsDataURL(file);
  };

  // Call Gemini API to parse the receipt photo
  const analyzeReceipt = async (imageDataUrl: string, mimeType: string = 'image/jpeg') => {
    setIsAnalyzing(true);
    setParseError(null);
    setParsedData(null);

    try {
      const categoryOptions = categories.map(c => ({ id: c.id, name: c.name }));
      const response = await parseReceiptImage(imageDataUrl, categoryOptions, mimeType);

      if (response.success && response.data) {
        setParsedData(response.data);
      } else {
        setParseError(response.error || 'Could not parse receipt data. Please check the image and try again.');
      }
    } catch (err: any) {
      console.error('Receipt analysis error:', err);
      setParseError(err.message || 'An unexpected error occurred during receipt analysis.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Retake photo or pick another image
  const handleRetake = () => {
    setCapturedImage(null);
    setParsedData(null);
    setParseError(null);
    setIsAnalyzing(false);
    if (mode === 'camera') {
      startCamera();
    }
  };

  // Apply parsed results to transaction
  const handleApply = () => {
    if (!parsedData) return;
    onReceiptParsed(parsedData, capturedImage || undefined);
    handleClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
        {/* Hidden canvas for taking snapshot */}
        <canvas ref={canvasRef} className="hidden" />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
          className="relative w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Camera size={19} />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <span>Receipt Scanner</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                    <Sparkles size={11} /> Gemini AI
                  </span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Take a photo to auto-extract merchant, date & total amount
                </p>
              </div>
            </div>

            <button
              onClick={handleClose}
              className="p-2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Close modal"
            >
              <X size={18} />
            </button>
          </div>

          {/* Mode Switcher Tabs (Only if not in preview/parsed state) */}
          {!capturedImage && (
            <div className="px-5 pt-3 flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMode('camera');
                  setCameraError(null);
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  mode === 'camera'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Camera size={15} />
                <span>Use Live Camera</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('upload');
                  stopCamera();
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  mode === 'upload'
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Upload size={15} />
                <span>Upload / Gallery</span>
              </button>
            </div>
          )}

          {/* Modal Content Body */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
            {/* View 1: Live Camera Viewfinder */}
            {!capturedImage && mode === 'camera' && (
              <div className="relative aspect-4/3 sm:aspect-16/10 bg-black rounded-2xl overflow-hidden flex items-center justify-center shadow-inner group">
                {isCameraStarting && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-zinc-950/80 text-white text-xs gap-2">
                    <Loader2 size={24} className="animate-spin text-indigo-400" />
                    <span>Opening camera stream...</span>
                  </div>
                )}

                {cameraError ? (
                  <div className="p-6 text-center text-white space-y-3 z-10">
                    <AlertCircle size={32} className="mx-auto text-amber-400" />
                    <p className="text-xs text-zinc-300 max-w-xs mx-auto leading-relaxed">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl transition-all cursor-pointer"
                    >
                      <Upload size={14} /> Upload Receipt Photo Instead
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />

                    {/* Viewfinder Target Overlays */}
                    <div className="absolute inset-4 pointer-events-none border-2 border-white/30 rounded-xl flex flex-col justify-between p-3">
                      {/* Corner Marks */}
                      <div className="flex justify-between">
                        <div className="w-5 h-5 border-t-2 border-l-2 border-indigo-400 rounded-tl-md" />
                        <div className="w-5 h-5 border-t-2 border-r-2 border-indigo-400 rounded-tr-md" />
                      </div>
                      <div className="text-center">
                        <span className="text-[11px] font-medium bg-black/60 text-white/90 px-3 py-1 rounded-full backdrop-blur-xs">
                          Align receipt within frame
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <div className="w-5 h-5 border-b-2 border-l-2 border-indigo-400 rounded-bl-md" />
                        <div className="w-5 h-5 border-b-2 border-r-2 border-indigo-400 rounded-br-md" />
                      </div>
                    </div>

                    {/* Flip Camera Button */}
                    <button
                      type="button"
                      onClick={toggleCameraFacing}
                      className="absolute top-3 right-3 z-10 p-2.5 bg-black/50 hover:bg-black/70 text-white rounded-full backdrop-blur-xs transition-all cursor-pointer"
                      title="Switch Camera (Front/Back)"
                    >
                      <SwitchCamera size={16} />
                    </button>
                  </>
                )}
              </div>
            )}

            {/* View 2: File Upload Box */}
            {!capturedImage && mode === 'upload' && (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-zinc-200 dark:border-zinc-750 hover:border-indigo-500 dark:hover:border-indigo-400 rounded-2xl p-8 text-center cursor-pointer bg-zinc-50/50 dark:bg-zinc-800/30 hover:bg-indigo-50/20 dark:hover:bg-indigo-950/10 transition-all flex flex-col items-center justify-center gap-3"
              >
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
                  <Upload size={24} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
                    Click to upload receipt photo
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Supports JPG, PNG, WEBP or mobile camera photo
                  </p>
                </div>
                <span className="px-3 py-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                  Browse Device Files
                </span>
              </div>
            )}

            {/* Hidden File Input (supports direct camera on mobile) */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="hidden"
            />

            {/* View 3: Photo Preview with Laser Scanner & Gemini Parsing */}
            {capturedImage && (
              <div className="space-y-4">
                <div className="relative aspect-4/3 sm:aspect-16/9 bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                  <img
                    src={capturedImage}
                    alt="Captured Receipt"
                    className="w-full h-full object-contain"
                  />

                  {/* Animated Scanner Laser Overlay while analyzing */}
                  {isAnalyzing && (
                    <div className="absolute inset-0 bg-indigo-950/30 backdrop-blur-[1px] flex flex-col items-center justify-center p-6 text-center">
                      {/* Laser Bar */}
                      <motion.div
                        animate={{ y: [-100, 100, -100] }}
                        transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
                        className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-indigo-400 to-transparent shadow-[0_0_15px_#818cf8]"
                      />
                      <div className="relative z-10 bg-zinc-900/90 border border-indigo-500/30 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 max-w-xs">
                        <Loader2 size={18} className="animate-spin text-indigo-400 shrink-0" />
                        <div className="text-left text-xs">
                          <p className="font-bold text-white">Gemini 3.8 Flash</p>
                          <p className="text-zinc-400 text-[11px]">Extracting merchant, date, amount...</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Error Banner if Parsing Failed */}
                {parseError && (
                  <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl text-rose-700 dark:text-rose-400 text-xs flex items-start gap-2.5">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <span className="font-bold">Extraction notice:</span> {parseError}
                    </div>
                  </div>
                )}

                {/* Parsed Extracted Data Card */}
                {parsedData && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-4 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-750 rounded-2xl space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-700/80">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Check size={14} /> Receipt Parsed Successfully
                      </span>
                      {parsedData.confidence && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          parsedData.confidence === 'HIGH' 
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}>
                          {parsedData.confidence} Confidence
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      {/* Merchant */}
                      <div className="bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-zinc-150 dark:border-zinc-800">
                        <span className="text-[10px] font-semibold text-zinc-400 block uppercase">Merchant</span>
                        <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate block mt-0.5">
                          {parsedData.merchant || 'Unknown Merchant'}
                        </span>
                      </div>

                      {/* Total Amount */}
                      <div className="bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-zinc-150 dark:border-zinc-800">
                        <span className="text-[10px] font-semibold text-zinc-400 block uppercase">Total Amount</span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm block mt-0.5">
                          ${parsedData.totalAmount ? Number(parsedData.totalAmount).toFixed(2) : '0.00'}
                        </span>
                      </div>

                      {/* Date */}
                      <div className="bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-zinc-150 dark:border-zinc-800">
                        <span className="text-[10px] font-semibold text-zinc-400 block uppercase">Date</span>
                        <span className="font-bold text-zinc-900 dark:text-zinc-100 block mt-0.5">
                          {parsedData.date || new Date().toISOString().split('T')[0]}
                        </span>
                      </div>

                      {/* Suggested Category */}
                      <div className="col-span-2 sm:col-span-3 bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-zinc-150 dark:border-zinc-800 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-semibold text-zinc-400 block uppercase">Suggested Category</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 block">
                            {parsedData.suggestedCategory || 'General Expense'}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-semibold text-zinc-400 block uppercase">Summary</span>
                          <span className="text-zinc-700 dark:text-zinc-300 font-medium truncate max-w-[200px] block">
                            {parsedData.description || 'Receipt Expense'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Expandable itemized line items if detected */}
                    {parsedData.items && parsedData.items.length > 0 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowItemsList(!showItemsList)}
                          className="flex items-center justify-between w-full text-[11px] font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <span>{parsedData.items.length} Itemized Products Detected</span>
                          {showItemsList ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                        {showItemsList && (
                          <div className="mt-2 divide-y divide-zinc-200/60 dark:divide-zinc-750/60 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-150 dark:border-zinc-800 max-h-36 overflow-y-auto">
                            {parsedData.items.map((item, i) => (
                              <div key={i} className="flex justify-between p-2 text-[11px]">
                                <span className="text-zinc-700 dark:text-zinc-300 truncate max-w-[220px]">{item.name}</span>
                                <span className="font-bold text-zinc-900 dark:text-zinc-100">${Number(item.price || 0).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            )}
          </div>

          {/* Footer Controls */}
          <div className="p-4 sm:p-5 border-t border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/60 dark:bg-zinc-850/30 flex items-center justify-between gap-3 shrink-0">
            {/* If camera is active & not captured yet */}
            {!capturedImage ? (
              <>
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2.5 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-750 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                {mode === 'camera' && !cameraError ? (
                  <button
                    type="button"
                    onClick={capturePhoto}
                    disabled={isCameraStarting}
                    className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold rounded-2xl shadow-lg shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Camera size={16} />
                    <span>Take Photo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-5 py-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    <Upload size={14} />
                    <span>Select Photo</span>
                  </button>
                )}
              </>
            ) : (
              /* If photo is captured / uploaded */
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={isAnalyzing}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-750 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={14} />
                  <span>Retake</span>
                </button>

                {parsedData ? (
                  <button
                    type="button"
                    onClick={handleApply}
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    <Check size={16} />
                    <span>Apply to New Transaction</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => analyzeReceipt(capturedImage)}
                    disabled={isAnalyzing}
                    className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-600/20 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Analyzing...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} />
                        <span>Analyze with Gemini</span>
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
