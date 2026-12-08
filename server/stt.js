const express = require('express');

const router = express.Router();

const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const LANGS = { en: 'en', ta: 'ta' }; // "tanglish" is left to Whisper's auto-detect

// Base64 WAV in a text/plain body: the global JSON parser skips it, and RN needs no multipart code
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

        const form = new FormData();
        form.append('file', new Blob([audio], { type: 'audio/wav' }), 'speech.wav');
        form.append('model', model);
        form.append('response_format', 'json');
        form.append('temperature', '0');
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
            console.error('STT error:', response.status, JSON.stringify(data).slice(0, 200));
            return res.status(502).json({ error: 'Speech recognition failed' });
        }

        res.json({ text: String(data.text || '').trim() });
    } catch (err) {
        console.error('STT Error:', err.message);
        res.status(500).json({ error: 'Speech recognition failed' });
    }
});

module.exports = router;