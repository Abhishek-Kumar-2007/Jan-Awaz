import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, ShieldCheck, X, RefreshCw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function CameraCapture({ photoFile, onPhotoChange }) {
  const { t } = useLanguage();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [cameraError, setCameraError] = useState('');

  useEffect(() => {
    if (!photoFile) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(photoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const openCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser Camera API is unavailable here. Use Phone Camera or Upload Photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError('Camera permission was denied or no webcam was detected. You can upload a photo instead.');
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `camera-capture-${Date.now()}.jpg`, {
            type: 'image/jpeg',
          });
          onPhotoChange(file);
        }
        stopCamera();
      },
      'image/jpeg',
      0.88
    );
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onPhotoChange(file);
      stopCamera();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Camera className="h-4 w-4 text-sky-700" />
          <span>Photo Evidence</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Used only for this complaint
        </span>
      </div>

      {!cameraOpen && !previewUrl && (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={openCamera}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800"
          >
            <Camera className="h-4 w-4" />
            {t.captureCamera}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-100">
            <Camera className="h-4 w-4" />
            {t.mobileCamera}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleFilePick}
            />
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4" />
            {t.uploadFile}
            <input type="file" accept="image/*" className="hidden" onChange={handleFilePick} />
          </label>
        </div>
      )}

      {cameraOpen && (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-lg bg-slate-900">
            <video ref={videoRef} autoPlay playsInline muted className="max-h-72 w-full object-cover" />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={captureFrame}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Camera className="h-4 w-4" />
              Take Snapshot
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {previewUrl && !cameraOpen && (
        <div className="space-y-2.5">
          <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
            <img src={previewUrl} alt="Complaint preview" className="max-h-64 w-full object-cover" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>{photoFile?.name}</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={openCamera}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retake
              </button>
              <button
                type="button"
                onClick={() => onPhotoChange(null)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700 hover:bg-rose-50"
              >
                <X className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {cameraError && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{cameraError}</p>
      )}
    </div>
  );
}
