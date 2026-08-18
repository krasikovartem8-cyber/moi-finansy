import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  ArrowLeft, Upload, Camera, Receipt as ReceiptIcon, Trash2, 
  Loader2, FileText, Calendar, Store, DollarSign, X
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { useAuth } from '../context/AuthContext';
import { receiptsAPI } from '../lib/api';
import { translations } from '../lib/translations';
import { toast } from 'sonner';

const Receipts = () => {
  const { language, isPremium } = useAuth();
  const t = translations[language];
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraStream, setCameraStream] = useState(null);

  const allowedImageTypes = useMemo(() => ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'], []);

  useEffect(() => {
    loadReceipts();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- загрузка только при монтировании
  }, []);

  useEffect(() => {
    // cleanup camera on unmount
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraStream]);

  // Оптимизированная загрузка чеков с мемоизацией
  const loadReceipts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await receiptsAPI.getAll(30);
      setReceipts(Array.isArray(response?.data) ? response.data : []);
    } catch (error) {
      console.error('Error loading receipts:', error);
      if (error.response?.status === 403) {
        toast.error(language === 'ru' ? 'Чеки доступны на тарифе Standard или Premium' : 'Receipts available on Standard or Premium plan');
      }
      setReceipts([]);
    } finally {
      setLoading(false);
    }
  }, [language]);

  const fileToBase64DataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const uploadBase64Receipt = async ({ base64Data, filename, isPdf }) => {
    const response = await receiptsAPI.upload(base64Data, filename, { is_pdf: !!isPdf });
    const newReceiptId = response.data?.id;
    toast.success(language === 'ru' ? 'Чек загружен! Распознавание в фоне.' : 'Receipt uploaded! Recognizing in background.');
    setReceipts((prev) => [response.data, ...prev]);
    setSelectedReceipt(response.data);
    // Через 5 и 12 сек обновить список и выбранный чек (распознавание в фоне может завершиться)
    const refreshListAndSelection = async () => {
      try {
        const res = await receiptsAPI.getAll(30);
        const list = Array.isArray(res?.data) ? res.data : [];
        setReceipts(list);
        setSelectedReceipt((prev) => {
          if (!prev || !newReceiptId) return prev;
          const updated = list.find((r) => r.id === newReceiptId);
          return updated ? { ...updated, image_url: updated.image_url || prev.image_url } : prev;
        });
      } catch (_) {}
    };
    setTimeout(refreshListAndSelection, 3000);
    setTimeout(refreshListAndSelection, 8000);
    setTimeout(refreshListAndSelection, 15000);
    setTimeout(refreshListAndSelection, 25000);
  };

  const pdfToBase64Png = async (pdfFile) => {
    // Convert first page of PDF -> PNG base64 (without data: prefix)
    const pdfjsLib = await import('pdfjs-dist');
    const { getDocument, GlobalWorkerOptions } = pdfjsLib;

    // Настройка worker для pdfjs-dist - используем локальный worker из public папки
    if (typeof window !== 'undefined' && !GlobalWorkerOptions.workerSrc) {
      // Используем локальный worker из public папки (без CDN)
      // В development process.env.PUBLIC_URL пустой, поэтому используем просто '/pdf.worker.min.mjs'
      const workerPath = process.env.PUBLIC_URL 
        ? `${process.env.PUBLIC_URL}/pdf.worker.min.mjs`
        : '/pdf.worker.min.mjs';
      GlobalWorkerOptions.workerSrc = workerPath;
    }

    const arrayBuffer = await pdfFile.arrayBuffer();
    const loadingTask = getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);

    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: context, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.split(',')[1];
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/') || allowedImageTypes.includes(file.type);

    // Validate file type
    if (!isPdf && !isImage) {
      toast.error(language === 'ru' ? 'Выберите изображение или PDF' : 'Select an image or PDF');
      return;
    }

    // Validate file size
    // Images: max 5MB, PDF: max 10MB
    const maxBytes = isPdf ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error(
        language === 'ru'
          ? `Файл слишком большой (макс. ${isPdf ? '10MB для PDF' : '5MB для фото'})`
          : `File too large (max ${isPdf ? '10MB for PDF' : '5MB for photo'})`
      );
      return;
    }

    setUploading(true);
    try {
      if (isPdf) {
        toast.info(language === 'ru' ? 'Обрабатываю PDF...' : 'Processing PDF...');
        try {
          const base64Png = await pdfToBase64Png(file);
          await uploadBase64Receipt({
            base64Data: base64Png,
            filename: `${file.name.replace(/\.pdf$/i, '')}_page1.png`,
          });
        } catch (pdfError) {
          console.error('PDF conversion error:', pdfError);
          // Fallback: отправить PDF на бэкенд — сервер сконвертирует в изображение (PyMuPDF)
          const trySendPdfToServer = async () => {
            return new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const dataUrl = reader.result;
                const base64 = typeof dataUrl === 'string' && dataUrl.includes(',') ? dataUrl.split(',')[1] : null;
                if (base64) resolve(base64);
                else reject(new Error('Failed to read file'));
              };
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(file);
            });
          };
          try {
            toast.info(language === 'ru' ? 'Отправляю PDF на сервер для обработки...' : 'Sending PDF to server for processing...');
            const pdfBase64 = await trySendPdfToServer();
            await uploadBase64Receipt({
              base64Data: pdfBase64,
              filename: file.name,
              isPdf: true,
            });
          } catch (serverPdfError) {
            console.error('Server PDF upload error:', serverPdfError);
            const msg = language === 'ru'
              ? 'Не удалось обработать PDF (ни в браузере, ни на сервере). Поддерживаются фото: JPG, PNG, WEBP — и PDF до 10 МБ.'
              : 'Could not process PDF (browser or server). Supported: photos JPG, PNG, WEBP and PDF up to 10 MB.';
            toast.error(msg);
            throw serverPdfError;
          }
        }
      } else {
        // Convert image to base64
        const dataUrl = await fileToBase64DataUrl(file);
        const base64Data = String(dataUrl).split(',')[1];
        await uploadBase64Receipt({ base64Data, filename: file.name });
      }
    } catch (error) {
      console.error('Upload error:', error);
      if (error.response?.status === 403) {
        toast.error(
          language === 'ru' 
            ? 'Загрузка чеков доступна в планах Standard и Premium. Перейдите в раздел «Тарифы» и выберите нужный план.' 
            : 'Receipt upload is available on Standard and Premium plans. Go to Pricing and select a plan.'
        );
      } else {
        let msg = error.response?.data?.detail ?? error.message;
        if (Array.isArray(msg)) msg = msg[0]?.msg ?? msg[0];
        if (!msg || typeof msg !== 'string') msg = language === 'ru' ? 'Ошибка при загрузке чека' : 'Receipt upload error';
        toast.error(msg);
      }
    } finally {
      setUploading(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const startCamera = async () => {
    if (cameraStream) {
      // already running
      setCameraOpen(true);
      return;
    }
    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      setCameraStream(stream);
      setCameraOpen(true);
      // attach to video after state updates
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.();
        }
      }, 0);
    } catch (err) {
      console.error('Camera error:', err);
      toast.error(
        language === 'ru'
          ? 'Нет доступа к камере. Разрешите доступ в браузере.'
          : 'Camera access denied. Please allow camera in your browser.'
      );
    } finally {
      setCameraStarting(false);
    }
  };

  const stopCamera = () => {
    setCameraOpen(false);
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
    }
    setCameraStream(null);
  };

  const captureFromCamera = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current || document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const base64Data = dataUrl.split(',')[1];

    setUploading(true);
    try {
      await uploadBase64Receipt({
        base64Data,
        filename: `camera_${Date.now()}.jpg`,
      });
      stopCamera();
    } catch (error) {
      console.error('Camera upload error:', error);
      let msg = error.response?.data?.detail ?? error.message;
      if (Array.isArray(msg)) msg = msg[0]?.msg ?? msg[0];
      if (!msg || typeof msg !== 'string') msg = language === 'ru' ? 'Ошибка при загрузке фото' : 'Error uploading photo';
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await receiptsAPI.delete(id);
      toast.success(language === 'ru' ? 'Чек удалён' : 'Receipt deleted');
      setReceipts(prev => prev.filter(r => r.id !== id));
      if (selectedReceipt?.id === id) {
        setSelectedReceipt(null);
      }
    } catch (error) {
      toast.error(language === 'ru' ? 'Ошибка при удалении' : 'Error deleting receipt');
    }
  };

  const formatCurrency = (amount) => {
    if (!amount) return '—';
    return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      style: 'currency',
      currency: language === 'ru' ? 'RUB' : 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="min-h-screen bg-[#030712] text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[#030712]/80 border-b border-white/5 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard">
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-white">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="font-heading text-2xl font-bold">{t.receipts.title}</h1>
          </div>
          
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileSelect}
              className="hidden"
              id="receipt-upload"
            />
            <div className="flex items-center gap-3">
              <Button 
                className="btn-primary-gradient rounded-full"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                data-testid="upload-receipt-btn"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-2" />
                )}
                {language === 'ru' ? 'Загрузить (Фото/PDF)' : 'Upload (Photo/PDF)'}
              </Button>
              <Button
                variant="outline"
                className="rounded-full border-white/10 hover:bg-white/5"
                onClick={startCamera}
                disabled={cameraStarting || uploading}
              >
                {cameraStarting ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4 mr-2" />
                )}
                {language === 'ru' ? 'Камера' : 'Camera'}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto p-6">
        {!isPremium && (
          <Card className="glass-card border-amber-500/30 bg-amber-500/10 mb-6">
            <CardContent className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <p className="text-amber-200 font-medium">
                {language === 'ru' 
                  ? 'Загрузка чеков доступна в планах Standard и Premium. Выберите тариф, чтобы загружать и распознавать чеки.' 
                  : 'Receipt upload is available on Standard and Premium plans. Choose a plan to upload and recognize receipts.'}
              </p>
              <Link to="/pricing">
                <Button className="bg-amber-500 hover:bg-amber-600 text-black font-semibold shrink-0">
                  {language === 'ru' ? 'Перейти к тарифам' : 'Go to Pricing'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upload Area / Receipt List */}
          <div className="lg:col-span-2">
            {/* Upload Drop Zone */}
            <Card className="glass-card border-white/5 mb-6">
              <CardContent className="p-8">
                <label
                  htmlFor="receipt-upload"
                  className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-12 cursor-pointer transition-all ${
                    uploading 
                      ? 'border-indigo-500 bg-indigo-500/10' 
                      : 'border-white/10 hover:border-indigo-500/50 hover:bg-white/5'
                  }`}
                  data-testid="upload-dropzone"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-12 h-12 text-indigo-400 mb-4 animate-spin" />
                      <p className="text-lg font-medium">{t.receipts.scanning}</p>
                      <p className="text-sm text-muted-foreground">
                        {language === 'ru' ? 'Анализируем чек...' : 'Analyzing receipt...'}
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 flex items-center justify-center mb-4">
                        <Camera className="w-8 h-8 text-indigo-400" />
                      </div>
                      <p className="text-lg font-medium mb-1">
                        {language === 'ru' ? 'Загрузите фото или PDF чека' : 'Upload receipt photo or PDF'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {language === 'ru' 
                          ? 'Перетащите файл или нажмите для выбора'
                          : 'Drag and drop or click to select'}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        PNG, JPG, WEBP, PDF • {language === 'ru' ? 'Макс.' : 'Max'} 5MB (фото) / 10MB (PDF)
                      </p>
                    </>
                  )}
                </label>
              </CardContent>
            </Card>

            {/* Camera modal */}
            {cameraOpen && (
              <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
                <div className="w-full max-w-2xl rounded-2xl bg-[#0B0F19] border border-white/10 overflow-hidden">
                  <div className="flex items-center justify-between p-4 border-b border-white/10">
                    <div className="flex items-center gap-2">
                      <Camera className="w-5 h-5 text-indigo-400" />
                      <span className="font-semibold">
                        {language === 'ru' ? 'Сканирование чека' : 'Scan receipt'}
                      </span>
                    </div>
                    <button
                      className="p-2 rounded-lg hover:bg-white/5"
                      onClick={stopCamera}
                      aria-label="Close"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-4">
                    <div className="rounded-xl overflow-hidden border border-white/10 bg-black">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        className="w-full h-auto"
                      />
                      <canvas ref={canvasRef} className="hidden" />
                    </div>
                    <div className="flex gap-2 mt-4">
                      <Button
                        className="flex-1 btn-primary-gradient rounded-xl"
                        onClick={captureFromCamera}
                        disabled={uploading}
                      >
                        {uploading ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Camera className="w-4 h-4 mr-2" />
                        )}
                        {language === 'ru' ? 'Сделать фото' : 'Capture'}
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 rounded-xl border-white/10 hover:bg-white/5"
                        onClick={stopCamera}
                        disabled={uploading}
                      >
                        {language === 'ru' ? 'Отмена' : 'Cancel'}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      {language === 'ru'
                        ? 'Если камера не запускается — проверьте разрешения камеры в браузере.'
                        : 'If camera doesn’t start, check browser camera permissions.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Receipts Grid */}
            <Card className="glass-card border-white/5">
              <CardHeader>
                <CardTitle className="font-heading">{t.receipts.history}</CardTitle>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                  </div>
                ) : receipts.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <ReceiptIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>{t.receipts.noReceipts}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {receipts.map((receipt, index) => (
                      <motion.div
                        key={receipt.id}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.05 }}
                        className={`relative group cursor-pointer rounded-xl overflow-hidden border transition-all ${
                          selectedReceipt?.id === receipt.id
                            ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                        onClick={() => setSelectedReceipt(receipt)}
                        data-testid={`receipt-${receipt.id}`}
                      >
                        <div className="aspect-[3/4] bg-gradient-to-br from-indigo-500/20 to-purple-500/10 relative overflow-hidden">
                          {receipt.image_url && receipt.image_url.startsWith('data:image') ? (
                            <img 
                              src={receipt.image_url} 
                              alt={receipt.merchant || (language === 'ru' ? 'Чек' : 'Receipt')}
                              className="w-full h-full object-cover"
                              loading="lazy"  // Lazy loading для оптимизации
                              decoding="async"  // Асинхронная декодировка
                              onError={(e) => {
                                // Fallback to icon if image fails to load
                                e.target.style.display = 'none';
                                e.target.parentElement.innerHTML = '<div class="w-full h-full flex items-center justify-center"><svg class="w-12 h-12 text-indigo-400/50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg></div>';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <FileText className="w-12 h-12 text-indigo-400/50" />
                            </div>
                          )}
                        </div>
                        <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/90 via-black/70 to-transparent">
                          <p className="text-sm font-medium truncate text-white">
                            {receipt.merchant || (language === 'ru' ? 'Чек' : 'Receipt')}
                          </p>
                          <p className="text-xs text-white/70">
                            {new Date(receipt.date).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                          </p>
                          {receipt.amount && (
                            <p className="text-xs font-semibold text-indigo-300 mt-1">
                              {formatCurrency(receipt.amount)}
                            </p>
                          )}
                          {/* Статус распознавания */}
                          <span className={`inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded-full ${
                            receipt.parsed_data?.status === 'processing'
                              ? 'bg-indigo-500/30 text-indigo-300'
                              : receipt.parsed_data?.error
                                ? 'bg-amber-500/30 text-amber-300'
                                : 'bg-emerald-500/30 text-emerald-300'
                          }`}>
                            {receipt.parsed_data?.status === 'processing'
                              ? (language === 'ru' ? 'Распознавание…' : 'Recognizing…')
                              : receipt.parsed_data?.error
                                ? (language === 'ru' ? 'Не распознан' : 'Not recognized')
                                : (language === 'ru' ? 'Распознано' : 'Recognized')}
                          </span>
                        </div>
                        {/* Delete button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(receipt.id);
                          }}
                          className="absolute top-2 right-2 p-1.5 rounded-full bg-rose-500/90 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm"
                          aria-label={language === 'ru' ? 'Удалить чек' : 'Delete receipt'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Receipt Details */}
          <div className="lg:col-span-1">
            <Card className="glass-card border-white/5 sticky top-24">
              <CardHeader>
                <CardTitle className="font-heading text-lg">
                  {t.receipts.parsed}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {selectedReceipt ? (
                  <div className="space-y-4">
                    {/* Receipt Image */}
                    {selectedReceipt.image_url && selectedReceipt.image_url.startsWith('data:image') && (
                      <div className="rounded-xl overflow-hidden border border-white/10 bg-black/50">
                        <img 
                          src={selectedReceipt.image_url} 
                          alt={selectedReceipt.merchant || (language === 'ru' ? 'Чек' : 'Receipt')}
                          className="w-full h-auto max-h-96 object-contain"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.target.style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    {/* Amount */}
                    <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/10 border border-indigo-500/30">
                      <div className="flex items-center gap-2 text-sm text-indigo-300/80 mb-2">
                        <DollarSign className="w-4 h-4" />
                        <span className="font-medium">{t.transactions.amount}</span>
                      </div>
                      {selectedReceipt.parsed_data?.status === 'processing' ? (
                        <div className="flex items-center gap-3">
                          <div className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                          <p className="text-sm text-indigo-300/80">
                            {language === 'ru' ? 'Распознаётся…' : 'Recognizing…'}
                          </p>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-xs text-indigo-400 ml-auto"
                            onClick={async () => {
                              try {
                                const res = await receiptsAPI.getAll(30);
                                const list = Array.isArray(res?.data) ? res.data : [];
                                setReceipts(list);
                                const upd = list.find((r) => r.id === selectedReceipt.id);
                                if (upd) setSelectedReceipt({ ...upd, image_url: upd.image_url || selectedReceipt.image_url });
                              } catch (_) {}
                            }}
                          >
                            {language === 'ru' ? 'Обновить' : 'Refresh'}
                          </Button>
                        </div>
                      ) : (
                        <p className="text-3xl font-bold text-indigo-300">
                          {selectedReceipt.amount != null ? formatCurrency(selectedReceipt.amount) : '—'}
                        </p>
                      )}
                    </div>

                    {/* Merchant */}
                    {selectedReceipt.merchant && (
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                          <Store className="w-4 h-4" />
                          <span className="font-medium">{language === 'ru' ? 'Магазин' : 'Merchant'}</span>
                        </div>
                        <p className="font-semibold text-lg">
                          {selectedReceipt.merchant}
                        </p>
                      </div>
                    )}

                    {/* Date */}
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                        <Calendar className="w-4 h-4" />
                        <span className="font-medium">{t.transactions.date}</span>
                      </div>
                      <p className="font-medium">
                        {new Date(selectedReceipt.date).toLocaleDateString(
                          language === 'ru' ? 'ru-RU' : 'en-US',
                          { year: 'numeric', month: 'long', day: 'numeric' }
                        )}
                      </p>
                    </div>

                    {/* Items */}
                    {selectedReceipt.parsed_data?.items && Array.isArray(selectedReceipt.parsed_data.items) && selectedReceipt.parsed_data.items.length > 0 && (
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3">
                          <FileText className="w-4 h-4" />
                          <span className="font-medium">{language === 'ru' ? 'Товары' : 'Items'}</span>
                          <span className="text-xs bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full">
                            {selectedReceipt.parsed_data.items.length}
                          </span>
                        </div>
                        <ul className="space-y-2 text-sm max-h-48 overflow-y-auto">
                          {selectedReceipt.parsed_data.items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-white/90">
                              <span className="text-indigo-400 mt-0.5">•</span>
                              <span className="flex-1">{typeof item === 'string' ? item : JSON.stringify(item)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Additional parsed data */}
                    {selectedReceipt.parsed_data && Object.keys(selectedReceipt.parsed_data).length > 0 && (
                      <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                          <FileText className="w-4 h-4" />
                          <span className="font-medium">{language === 'ru' ? 'Дополнительная информация' : 'Additional info'}</span>
                        </div>
                        <div className="space-y-1 text-xs text-muted-foreground">
                          {selectedReceipt.parsed_data.total && (
                            <p><span className="text-white/70">{language === 'ru' ? 'Итого:' : 'Total:'}</span> {formatCurrency(selectedReceipt.parsed_data.total)}</p>
                          )}
                          {selectedReceipt.parsed_data.tax && (
                            <p><span className="text-white/70">{language === 'ru' ? 'НДС:' : 'Tax:'}</span> {formatCurrency(selectedReceipt.parsed_data.tax)}</p>
                          )}
                          {selectedReceipt.parsed_data.payment_method && (
                            <p><span className="text-white/70">{language === 'ru' ? 'Способ оплаты:' : 'Payment method:'}</span> {selectedReceipt.parsed_data.payment_method}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Raw response if parsing failed */}
                    {selectedReceipt.parsed_data?.error && (
                      <div className="p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30">
                        <p className="text-sm font-medium text-yellow-400 mb-1">
                          {language === 'ru' ? '⚠️ Распознавание не завершено' : '⚠️ Recognition incomplete'}
                        </p>
                        <p className="text-xs text-yellow-300/70">
                          {selectedReceipt.parsed_data.error}
                        </p>
                      </div>
                    )}

                    <Button
                      variant="outline"
                      className="w-full border-rose-500/30 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/50"
                      onClick={() => handleDelete(selectedReceipt.id)}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      {t.common.delete}
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <ReceiptIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>{language === 'ru' ? 'Выберите чек для просмотра' : 'Select a receipt to view'}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Receipts;
