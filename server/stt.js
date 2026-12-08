const express = require('express');
const { File } = require('node:buffer');

const router = express.Router();

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const LANGS = { en: 'en', ta: 'ta' };

router.post('/stt', express.text({ type: 'text/plain', limit: '6mb' }), async (req, res) => {
    try {
        if (typeof req.body !== 'string' || req.body.length < 200) {
            return res.status(400).json({ error: 'Audio body required' });
        }

        const audio = Buffer.from(req.body, 'base64');
        if (audio.length < 1000 || audio.length > MAX_AUDIO_BYTES) {
            return res.status(400).json({ error: 'Audio size out of range' });
        }
        if (audio.subarray(0, 4).toString('ascii') !== 'RIFF') {
            return res.status(400).json({ error: 'Expected WAV audio' });
        }

        const baseUrl = process.env.STT_BASE_URL || process.env.LLM_BASE_URL;
        const apiKey = process.env.STT_API_KEY || process.env.LLM_API_KEY;
        const model = process.env.STT_MODEL || 'whisper-large-v3-turbo';

        if (!baseUrl || !apiKey) {
            return res.status(500).json({ error: 'STT_BASE_URL / STT_API_KEY not configured on server' });
        }

        const form = new FormData();
        form.append('file', new File([audio], 'speech.wav', { type: 'audio/wav' }));
        form.append('model', model);
        form.append('response_format', 'json');
        form.append('temperature', '0');
        form.append('prompt', 'Jarvis, ஜார்விஸ்');
        const language = LANGS[req.query.lang];
        if (language) form.append('language', language);

        const response = await fetch(`${baseUrl}/audio/transcriptions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}` },
            body: form,
            signal: AbortSignal.timeout(30000)
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const detail = data?.error?.message || JSON.stringify(data).slice(0, 180);
            console.error('STT error:', response.status, detail);
            return res.status(502).json({ error: `STT (${response.status}): ${detail}` });
        }

        res.json({ text: String(data.text || '').trim() });
    } catch (err) {
        console.error('STT Error:', err.message);
        res.status(500).json({ error: `STT Error: ${err.message}` });
    }
});

module.exports = router;