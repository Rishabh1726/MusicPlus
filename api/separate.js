import { Client, handle_file } from '@gradio/client';

async function separateViaPrimary(audioBlob, model, options) {
  const spaceId = process.env.HF_DEMUCS_SPACE || 'teamup-tech/Demucs';
  const client = await Client.connect(spaceId, options);
  const result = await client.predict('/process', {
    input_0: handle_file(audioBlob),
    input_1: model,
  });
  const [drums, bass, vocals, other] = result.data || [];
  return {
    vocals: vocals?.url || null,
    drums: drums?.url || null,
    bass: bass?.url || null,
    other: other?.url || null,
  };
}

async function separateViaCpuFallback(audioBlob, options) {
  const client = await Client.connect(
    'Eziamachukwu/Spleeter-HT-Demucs-Stem-Separation-2025',
    options
  );
  const result = await client.predict('/separate_selected_models', {
    audio_path: handle_file(audioBlob),
    run_htdemucs: true,
    run_spleeter: false,
  });
  const [drums, bass, other, vocals] = result.data || [];
  return {
    vocals: vocals?.url || null,
    drums: drums?.url || null,
    bass: bass?.url || null,
    other: other?.url || null,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { audioUrl, model = 'htdemucs' } = req.body || {};
    if (!audioUrl || typeof audioUrl !== 'string') {
      return res.status(400).json({ error: 'Missing audioUrl in request body' });
    }

    const audioResp = await fetch(audioUrl);
    if (!audioResp.ok) {
      return res.status(400).json({ error: `Failed to fetch audio (${audioResp.status})` });
    }

    const audioBlob = await audioResp.blob();
    const options = process.env.HF_TOKEN ? { token: process.env.HF_TOKEN } : undefined;

    let stems;
    try {
      stems = await separateViaPrimary(audioBlob, model, options);
    } catch {
      stems = await separateViaCpuFallback(audioBlob, options);
    }

    if (!stems.vocals || !stems.drums || !stems.bass || !stems.other) {
      return res.status(502).json({ error: 'Demucs returned incomplete stems' });
    }

    return res.status(200).json({ stems });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || 'Stem separation failed on server',
    });
  }
}
