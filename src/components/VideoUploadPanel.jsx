import { useRef, useState } from 'react';
import {
  UploadCloud,
  Film,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { formatTrackDuration } from '../services/audiusApi';
import { triggerBlobDownload } from '../audio/wavEncoder';
import {
  extractAudioFromVideo,
  isAudioFile,
  prepareAudioFile,
  transcodeWavBlobToMp3,
} from '../services/ffmpegExtractor';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STAGE_LABELS = {
  checking: 'Checking media metadata…',
  'loading-core': 'Loading FFmpeg WebAssembly core…',
  extracting: 'Extracting stereo audio in browser…',
};

export function VideoUploadPanel({
  extractedAudio,
  isSeparating,
  onExtracted,
  onClearExtracted,
}) {
  const fileInputRef = useRef(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [status, setStatus] = useState('idle'); // idle | processing | error
  const [stage, setStage] = useState('checking');
  const [progress, setProgress] = useState(0);
  const [activeFileName, setActiveFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  const [mp3BlobCache, setMp3BlobCache] = useState(null);
  const [encodingMp3, setEncodingMp3] = useState(false);

  const handleFile = async (file) => {
    if (!file || status === 'processing' || isSeparating) return;

    setErrorMsg(null);
    setMp3BlobCache(null);
    setActiveFileName(file.name);
    setStatus('processing');
    setStage('checking');
    setProgress(0.05);

    try {
      const processor = isAudioFile(file) ? prepareAudioFile : extractAudioFromVideo;
      const result = await processor(file, {
        onProgress: (nextStage, pct) => {
          setStage(nextStage);
          setProgress(pct);
        },
      });
      setStatus('idle');
      onExtracted({
        ...result,
        sourceName: file.name,
        sourceSize: file.size,
      });
    } catch (err) {
      setStatus('error');
      setErrorMsg(err.message || 'Unable to process this file.');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  const handleDownloadWav = () => {
    if (!extractedAudio?.wavBlob) return;
    triggerBlobDownload(extractedAudio.wavBlob, `${extractedAudio.baseName}.wav`);
  };

  const handleDownloadOriginalAudio = () => {
    if (!extractedAudio?.audioBlob) return;
    const ext = extractedAudio.sourceName?.split('.').pop() || 'mp3';
    triggerBlobDownload(extractedAudio.audioBlob, `${extractedAudio.baseName}.${ext}`);
  };

  const handleDownloadMp3 = async () => {
    const sourceWav = extractedAudio?.wavBlob;
    if (!sourceWav || encodingMp3) return;
    if (mp3BlobCache) {
      triggerBlobDownload(mp3BlobCache, `${extractedAudio.baseName}.mp3`);
      return;
    }

    setEncodingMp3(true);
    setErrorMsg(null);
    try {
      const mp3Blob = await transcodeWavBlobToMp3(sourceWav);
      setMp3BlobCache(mp3Blob);
      triggerBlobDownload(mp3Blob, `${extractedAudio.baseName}.mp3`);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to encode MP3.');
    } finally {
      setEncodingMp3(false);
    }
  };

  const openFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const activeBlob = extractedAudio?.audioBlob || extractedAudio?.wavBlob;

  return (
    <section className="rounded-2xl border border-white/12 bg-[#111513] p-4 shadow-lg shadow-black/40">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.mov,.webm,.mkv,.avi,.m4v,.mp3,.wav,.m4a,.ogg,.flac"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
        className="hidden"
      />

      {status === 'processing' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0B0E0D] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D8FF48]/15 text-[#D8FF48]">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#F2F4F0]">
                  {STAGE_LABELS[stage] || 'Processing file…'}
                </p>
                <p className="truncate text-xs text-zinc-400">{activeFileName}</p>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#D8FF48]">
              {Math.round(progress * 100)}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D8FF48] to-[#16C4B6] transition-[width] duration-150"
              style={{ width: `${Math.max(6, Math.round(progress * 100))}%` }}
            />
          </div>
        </div>
      ) : extractedAudio ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#16C4B6]/35 bg-[#0B0E0D] px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#16C4B6]/40 bg-[#16C4B6]/10 text-[#16C4B6]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#D8FF48]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D8FF48]">
                    {extractedAudio.isExtractedFromVideo ? 'Extracted Audio' : 'Uploaded Audio'}
                  </span>
                  <span className="truncate text-sm font-semibold text-[#F2F4F0]">
                    {extractedAudio.sourceName}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  <span className="font-mono">
                    {formatTrackDuration(extractedAudio.duration)}
                  </span>{' '}
                  · {formatBytes(activeBlob?.size || extractedAudio.sourceSize)} · Ready in Clip Selector below
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {extractedAudio.wavBlob ? (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadWav}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#181D1A] px-3 py-1.5 text-xs font-semibold text-[#EAECE8] transition hover:border-[#D8FF48]/60 hover:text-[#D8FF48]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    WAV
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadMp3}
                    disabled={encodingMp3}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#181D1A] px-3 py-1.5 text-xs font-semibold text-[#EAECE8] transition hover:border-[#D8FF48]/60 hover:text-[#D8FF48] disabled:opacity-50"
                  >
                    {encodingMp3 ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    {encodingMp3 ? 'MP3…' : 'MP3'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadOriginalAudio}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#181D1A] px-3 py-1.5 text-xs font-semibold text-[#EAECE8] transition hover:border-[#D8FF48]/60 hover:text-[#D8FF48]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              )}

              <button
                type="button"
                disabled={isSeparating}
                onClick={openFilePicker}
                className="rounded-full border border-white/15 bg-transparent px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
              >
                Replace
              </button>

              <button
                type="button"
                disabled={isSeparating}
                onClick={() => {
                  setMp3BlobCache(null);
                  setErrorMsg(null);
                  onClearExtracted();
                }}
                title="Clear uploaded file"
                className="rounded-full border border-white/12 p-1.5 text-zinc-400 transition hover:border-white/30 hover:text-white disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={openFilePicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed px-4 py-4 transition ${
            isDragOver
              ? 'border-[#D8FF48] bg-[#D8FF48]/10'
              : 'border-white/20 bg-[#0B0E0D] hover:border-[#D8FF48]/60 hover:bg-[#121614]'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#161B19] text-[#D8FF48]">
              <UploadCloud className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold uppercase tracking-wide text-[#F2F4F0]">
                  Upload Video or Audio
                </span>
                <span className="rounded-full border border-white/15 bg-[#161B19] px-2 py-0.5 font-mono text-[10px] text-[#16C4B6]">
                  DEMUCS AI READY
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Drag & drop or click to select · MP4, MOV, WebM, MP3, WAV · Max 50 MB / 3:00
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D8FF48] px-4 py-2 text-xs font-bold text-[#0A0D0C] shadow-[0_0_16px_rgba(216,255,72,0.2)] transition">
            <Film className="h-3.5 w-3.5" />
            Choose File
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setStatus('idle');
            }}
            className="shrink-0 rounded-full border border-rose-400/30 px-2.5 py-0.5 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20"
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}
