import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_VIDEO_DURATION_SEC = 180; // 3 minutes

const CORE_CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.9/dist/esm',
  'https://unpkg.com/@ffmpeg/core@0.12.9/dist/esm',
];

const SUPPORTED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.m4v',
  '.ogv',
];

const SUPPORTED_AUDIO_EXTENSIONS = [
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.flac',
  '.aac',
  '.opus',
];

let ffmpegInstance = null;
let loadPromise = null;

export function isAudioFile(file) {
  if (!file) return false;
  const lower = (file.name || '').toLowerCase();
  return (
    (file.type && file.type.startsWith('audio/')) ||
    SUPPORTED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext))
  );
}

export function validateMediaFile(file) {
  if (!file) {
    return 'No file was selected.';
  }
  const lowerName = (file.name || '').toLowerCase();
  const hasVideoMime = file.type && file.type.startsWith('video/');
  const hasVideoExt = SUPPORTED_VIDEO_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  if (!hasVideoMime && !hasVideoExt && !isAudioFile(file)) {
    return 'Unsupported file type. Please upload a video (MP4, MOV, WebM) or audio file (MP3, WAV, M4A, OGG, FLAC).';
  }
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `File is too large (${sizeMb} MB). Maximum allowed size is 50 MB.`;
  }
  if (file.size === 0) {
    return 'This file is empty.';
  }
  return null;
}

export const validateVideoFile = validateMediaFile;

export function readAudioDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
    };

    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      cleanup();
      resolve(dur);
    };

    audio.onerror = () => {
      cleanup();
      reject(new Error('This audio file could not be decoded by your browser.'));
    };

    audio.src = url;
  });
}

export async function prepareAudioFile(file, { onProgress } = {}) {
  const err = validateMediaFile(file);
  if (err) throw new Error(err);

  onProgress?.('checking', 0.2);
  const dur = await readAudioDuration(file);
  if (dur !== null && dur > MAX_VIDEO_DURATION_SEC) {
    const mins = Math.floor(dur / 60);
    const secs = Math.round(dur % 60).toString().padStart(2, '0');
    throw new Error(`Audio is ${mins}:${secs} long. Maximum supported length is 3:00.`);
  }

  onProgress?.('extracting', 1);
  const audioUrl = URL.createObjectURL(file);
  return {
    audioBlob: file,
    audioUrl,
    wavBlob: file.type.includes('wav') ? file : null,
    wavUrl: file.type.includes('wav') ? audioUrl : null,
    duration: dur || 30,
    baseName: (file.name || 'uploaded_audio').replace(/\.[^.]+$/, ''),
    isExtractedFromVideo: false,
  };
}

export function readVideoDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.onloadedmetadata = null;
      video.ontimeupdate = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    };

    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const dur = video.duration;
        cleanup();
        resolve(dur);
        return;
      }
      // Some WebM recordings lack a duration header and report Infinity until seeked
      if (video.duration === Infinity) {
        video.ontimeupdate = () => {
          video.ontimeupdate = null;
          const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
          cleanup();
          resolve(dur);
        };
        video.currentTime = 1e9;
        return;
      }
      cleanup();
      resolve(null);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('This video format could not be decoded by your browser.'));
    };

    video.src = url;
  });
}

async function getLoadedFFmpeg(onStage) {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    onStage?.('loading-core', 0.1);
    const ffmpeg = new FFmpeg();

    let lastError = null;
    for (const baseURL of CORE_CDN_BASES) {
      try {
        const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
        onStage?.('loading-core', 0.5);
        const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm');
        onStage?.('loading-core', 0.85);
        await ffmpeg.load({ coreURL, wasmURL });
        ffmpegInstance = ffmpeg;
        return ffmpeg;
      } catch (err) {
        lastError = err;
      }
    }

    loadPromise = null;
    throw new Error(
      lastError?.message || 'Failed to load FFmpeg WebAssembly core. Check your connection.'
    );
  })();

  return loadPromise;
}

function getSafeExtension(filename = '') {
  const match = filename.toLowerCase().match(/\.[a-z0-9]{2,5}$/);
  return match ? match[0] : '.mp4';
}

export async function extractAudioFromVideo(file, { onProgress } = {}) {
  const validationError = validateVideoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  onProgress?.('checking', 0.05);
  const rawDuration = await readVideoDuration(file);
  if (rawDuration !== null && rawDuration > MAX_VIDEO_DURATION_SEC) {
    const mins = Math.floor(rawDuration / 60);
    const secs = Math.round(rawDuration % 60)
      .toString()
      .padStart(2, '0');
    throw new Error(
      `Video is ${mins}:${secs} long. Maximum supported length is 3:00.`
    );
  }

  const ffmpeg = await getLoadedFFmpeg((stage, pct) => onProgress?.(stage, pct));

  const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inputName = `input_${jobId}${getSafeExtension(file.name)}`;
  const outputWavName = `audio_${jobId}.wav`;

  const progressHandler = ({ progress }) => {
    const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
    onProgress?.('extracting', clamped);
  };

  ffmpeg.on('progress', progressHandler);

  try {
    onProgress?.('extracting', 0.02);
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    const exitCode = await ffmpeg.exec([
      '-i',
      inputName,
      '-vn',
      '-acodec',
      'pcm_s16le',
      '-ar',
      '44100',
      '-ac',
      '2',
      outputWavName,
    ]);

    if (exitCode !== 0) {
      throw new Error(
        'Could not extract audio. Make sure the video contains an audio track.'
      );
    }

    const wavBytes = await ffmpeg.readFile(outputWavName);
    if (!wavBytes || wavBytes.length <= 44) {
      throw new Error('Extracted audio was empty. The video may have no audio stream.');
    }

    const wavBlob = new Blob([wavBytes.buffer], { type: 'audio/wav' });
    const wavUrl = URL.createObjectURL(wavBlob);

    // Fallback duration calculation from 44.1kHz 16-bit stereo WAV byte length if metadata lacked duration
    const wavDuration = Math.max(0.1, (wavBytes.length - 44) / (44100 * 2 * 2));
    const finalDuration = rawDuration && Number.isFinite(rawDuration) ? rawDuration : wavDuration;
    if (finalDuration > MAX_VIDEO_DURATION_SEC) {
      URL.revokeObjectURL(wavUrl);
      throw new Error('Extracted audio exceeds the 3:00 maximum length.');
    }

    onProgress?.('extracting', 1);

    const videoUrl = URL.createObjectURL(file);

    return {
      wavBlob,
      wavUrl,
      audioBlob: wavBlob,
      audioUrl: wavUrl,
      videoUrl,
      videoFile: file,
      duration: finalDuration,
      baseName: (file.name || 'extracted_audio').replace(/\.[^.]+$/, ''),
      isExtractedFromVideo: true,
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputWavName).catch(() => {});
  }
}

export async function transcodeWavBlobToMp3(wavBlob, onProgress) {
  const ffmpeg = await getLoadedFFmpeg((stage, pct) => onProgress?.(stage, pct));
  const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const inName = `src_${jobId}.wav`;
  const outName = `out_${jobId}.mp3`;

  const progressHandler = ({ progress }) => {
    onProgress?.('encoding-mp3', Math.max(0, Math.min(1, Number(progress) || 0)));
  };

  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.writeFile(inName, await fetchFile(wavBlob));
    const exitCode = await ffmpeg.exec([
      '-i',
      inName,
      '-codec:a',
      'libmp3lame',
      '-b:a',
      '192k',
      outName,
    ]);

    if (exitCode !== 0) {
      throw new Error('MP3 encoding failed.');
    }

    const mp3Bytes = await ffmpeg.readFile(outName);
    return new Blob([mp3Bytes.buffer], { type: 'audio/mpeg' });
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}

export async function remuxVideoWithAudio(videoFile, mixWavBlob, onProgress) {
  if (!videoFile || !mixWavBlob) {
    throw new Error('Video file and rendered audio mix are required.');
  }

  const ffmpeg = await getLoadedFFmpeg((stage, pct) => onProgress?.(stage, pct));
  const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ext = getSafeExtension(videoFile.name);
  const inVideoName = `vid_${jobId}${ext}`;
  const inAudioName = `mix_${jobId}.wav`;

  const isWebm = ext === '.webm';
  const outName = isWebm ? `remix_${jobId}.webm` : `remix_${jobId}.mp4`;
  const mimeType = isWebm ? 'video/webm' : 'video/mp4';

  const progressHandler = ({ progress }) => {
    onProgress?.('muxing-video', Math.max(0, Math.min(1, Number(progress) || 0)));
  };

  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.writeFile(inVideoName, await fetchFile(videoFile));
    await ffmpeg.writeFile(inAudioName, await fetchFile(mixWavBlob));

    const fastArgs = isWebm
      ? [
          '-i', inVideoName,
          '-i', inAudioName,
          '-c:v', 'copy',
          '-c:a', 'libopus',
          '-b:a', '192k',
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-shortest',
          outName,
        ]
      : [
          '-i', inVideoName,
          '-i', inAudioName,
          '-c:v', 'copy',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-movflags', '+faststart',
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-shortest',
          outName,
        ];

    let exitCode = await ffmpeg.exec(fastArgs);

    // Fallback: re-encode video stream if container copy failed (e.g. AVI/MKV -> MP4)
    if (exitCode !== 0 && !isWebm) {
      exitCode = await ffmpeg.exec([
        '-i', inVideoName,
        '-i', inAudioName,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-shortest',
        outName,
      ]);
    }

    if (exitCode !== 0) {
      throw new Error('Could not export remixed video.');
    }

    const outBytes = await ffmpeg.readFile(outName);
    return {
      blob: new Blob([outBytes.buffer], { type: mimeType }),
      ext: isWebm ? 'webm' : 'mp4',
    };
  } finally {
    ffmpeg.off('progress', progressHandler);
    await ffmpeg.deleteFile(inVideoName).catch(() => {});
    await ffmpeg.deleteFile(inAudioName).catch(() => {});
    await ffmpeg.deleteFile(outName).catch(() => {});
  }
}
