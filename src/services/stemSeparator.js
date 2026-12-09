import { Client, handle_file } from '@gradio/client';
import { transcodeWavBlobToMp3 } from './ffmpegExtractor.js';

const MAX_DIRECT_WAV_BYTES = 6 * 1024 * 1024; // Compress larger WAVs to MP3 before upload

const SPACE_PROVIDERS = [
  {
    id: 'teamup-tech/Demucs',
    host: 'https://teamup-tech-demucs.hf.space',
    label: 'Demucs GPU',
    endpoint: '/process',
    buildInput: (blob) => ({
      input_0: handle_file(blob),
      input_1: 'htdemucs',
    }),
    mapOutputs: (data, host) => {
      const [drums, bass, vocals, other] = data || [];
      return {
        vocals: extractFileUrl(vocals, host),
        drums: extractFileUrl(drums, host),
        bass: extractFileUrl(bass, host),
        other: extractFileUrl(other, host),
      };
    },
  },
  {
    id: 'Eziamachukwu/Spleeter-HT-Demucs-Stem-Separation-2025',
    host: 'https://eziamachukwu-spleeter-ht-demucs-stem-separation-2025.hf.space',
    label: 'HT-Demucs CPU',
    endpoint: '/separate_selected_models',
    buildInput: (blob) => ({
      audio_path: handle_file(blob),
      run_htdemucs: true,
      run_spleeter: false,
    }),
    mapOutputs: (data, host) => {
      const [drums, bass, other, vocals] = data || [];
      return {
        vocals: extractFileUrl(vocals, host),
        drums: extractFileUrl(drums, host),
        bass: extractFileUrl(bass, host),
        other: extractFileUrl(other, host),
      };
    },
  },
  {
    id: 'takedakimochi/Spleeter-HT-Demucs-Stem-Separation-2025',
    host: 'https://takedakimochi-spleeter-ht-demucs-stem-separation-2025.hf.space',
    label: 'HT-Demucs CPU Backup',
    endpoint: '/separate_selected_models',
    buildInput: (blob) => ({
      audio_path: handle_file(blob),
      run_htdemucs: true,
      run_spleeter: false,
    }),
    mapOutputs: (data, host) => {
      const [drums, bass, other, vocals] = data || [];
      return {
        vocals: extractFileUrl(vocals, host),
        drums: extractFileUrl(drums, host),
        bass: extractFileUrl(bass, host),
        other: extractFileUrl(other, host),
      };
    },
  },
];

function extractFileUrl(entry, spaceHost) {
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  if (entry.url) return entry.url;
  if (entry.path) return `${spaceHost}/gradio_api/file=${entry.path}`;
  return null;
}

async function runOnProvider(provider, audioBlob, onStatus) {
  onStatus?.(`Connecting to ${provider.label}…`, 0.25);
  const client = await Client.connect(provider.id);

  onStatus?.(`Separating stems (${provider.label})…`, 0.4);
  // 5th argument `true` enables all_events so status/error events are surfaced
  const job = client.submit(
    provider.endpoint,
    provider.buildInput(audioBlob),
    null,
    null,
    true
  );

  let latestData = null;

  for await (const msg of job) {
    if (msg.type === 'status') {
      if (msg.stage === 'error') {
        const reason =
          typeof msg.message === 'string'
            ? msg.message
            : msg.title || 'Separation service returned an error.';
        throw new Error(reason);
      }
      if (msg.stage === 'pending' && typeof msg.position === 'number') {
        onStatus?.(
          `${provider.label} queue (position ${msg.position + 1})…`,
          0.35
        );
      } else if (msg.stage === 'generating') {
        onStatus?.(
          `Isolating Vocals, Drums, Bass & Other (${provider.label})…`,
          0.65
        );
      }
    } else if (msg.type === 'data') {
      latestData = msg.data;
    }
  }

  if (!latestData) {
    throw new Error(`${provider.label} ended without returning stem audio.`);
  }

  const stems = provider.mapOutputs(latestData, provider.host);
  if (!stems.vocals || !stems.drums || !stems.bass || !stems.other) {
    throw new Error(`${provider.label} returned incomplete stems.`);
  }
  return stems;
}

export async function separateAudioToStems({ audioBlob, audioUrl, onStatus }) {
  let uploadBlob = audioBlob;

  if (!uploadBlob && audioUrl) {
    try {
      onStatus?.('Sending track to separation service…', 0.15);
      const apiRes = await fetch('/api/separate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioUrl }),
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (
          json?.stems?.vocals &&
          json?.stems?.drums &&
          json?.stems?.bass &&
          json?.stems?.other
        ) {
          return json.stems;
        }
      }
    } catch {
      // Fall through to client-side Gradio call
    }

    onStatus?.('Fetching audio stream…', 0.15);
    const res = await fetch(audioUrl);
    if (!res.ok) {
      throw new Error(`Could not fetch audio stream (${res.status}).`);
    }
    uploadBlob = await res.blob();
  }

  if (!uploadBlob) {
    throw new Error('No audio available to separate.');
  }

  if (
    uploadBlob.type.includes('wav') &&
    uploadBlob.size > MAX_DIRECT_WAV_BYTES
  ) {
    onStatus?.('Compressing audio for fast upload…', 0.15);
    uploadBlob = await transcodeWavBlobToMp3(uploadBlob);
  }

  let lastError = null;
  for (let i = 0; i < SPACE_PROVIDERS.length; i++) {
    const provider = SPACE_PROVIDERS[i];
    try {
      return await runOnProvider(provider, uploadBlob, onStatus);
    } catch (err) {
      lastError = err;
      if (i < SPACE_PROVIDERS.length - 1) {
        onStatus?.(
          `${provider.label} unavailable, switching to ${SPACE_PROVIDERS[i + 1].label}…`,
          0.3
        );
      }
    }
  }

  throw new Error(
    lastError?.message ||
      'All Demucs separation servers are currently busy. Please try again in a moment.'
  );
}
