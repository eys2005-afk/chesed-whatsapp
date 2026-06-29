const { Client, LocalAuth } = require('whatsapp-web.js');
const express = require('express');
const qrcode = require('qrcode');

const app = express();
app.use(express.json());

let qrCodeData = null;
let isReady = false;

const client = new Client({
    authStrategy: new LocalAuth({ dataPath: '/data/.wwebjs_auth' }),
    puppeteer: {
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
        headless: true
    }
});

client.on('qr', async (qr) => {
    qrCodeData = await qrcode.toDataURL(qr);
    isReady = false;
    console.log('QR ready — visit /qr to scan');
});

client.on('ready', () => {
    isReady = true;
    qrCodeData = null;
    console.log('WhatsApp connected');
});

client.on('disconnected', () => {
    isReady = false;
    console.log('WhatsApp disconnected');
    client.initialize();
});

client.initialize();

// GET /status — connection status
app.get('/status', (req, res) => {
    res.json({ ready: isReady });
});

// GET /qr — show QR code to scan
app.get('/qr', (req, res) => {
    if (isReady) return res.send('<h2>Already connected ✅</h2>');
    if (!qrCodeData) return res.send('<h2>Initializing... refresh in a few seconds</h2>');
    res.send(`<html><body style="text-align:center">
        <h2>Scan with WhatsApp</h2>
        <img src="${qrCodeData}" style="width:300px"/>
        <p>After scanning, this page is no longer needed.</p>
    </body></html>`);
});

// POST /create-group — create a WhatsApp group
// body: { name: "...", phones: ["972501234567", ...] }
app.post('/create-group', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp not connected' });
    const { name, phones } = req.body;
    if (!name || !phones || phones.length === 0)
        return res.status(400).json({ error: 'Missing name or phones' });
    try {
        const participants = phones.map(p => p.replace(/[^0-9]/g, '') + '@c.us');
        const result = await client.createGroup(name, participants);
        res.json({ ok: true, groupId: result.gid._serialized });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// POST /send — send a message to a phone number
// body: { phone: "972501234567", message: "..." }
app.post('/send', async (req, res) => {
    if (!isReady) return res.status(503).json({ error: 'WhatsApp not connected' });
    const { phone, message } = req.body;
    try {
        const chatId = phone.replace(/[^0-9]/g, '') + '@c.us';
        await client.sendMessage(chatId, message);
        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.listen(process.env.PORT || 3000, () => console.log('Server running on port', process.env.PORT || 3000));
