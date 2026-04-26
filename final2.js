const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, downloadMediaMessage } = require("@whiskeysockets/baileys");
const qrcode = require("qrcode-terminal");
const exif = require('exif-parser');
const fs = require('fs');
const fetch = require('node-fetch');
const mongoose = require('mongoose');
const cron = require('node-cron');
require('dotenv').config();

// MongoDB Connection
mongoose.connect('mongodb://atlas-sql-683b4d3058bce3277b62f20a-rvu3pb.a.query.mongodb.net/plumberdb?ssl=true&authSource=admin')
    .then(() => console.log("✅ MongoDB connected!"))
    .catch(err => console.error("❌ MongoDB connection error:", err));

// Plumber Schema
const plumberSchema = new mongoose.Schema({
    name: String,
    phone: String,
    area: String
});
const Plumber = mongoose.model('Plumber', plumberSchema);

// Extract GPS from image
function extractGPS() {
    try {
        const buffer = fs.readFileSync('./received.jpg');
        const parser = exif.create(buffer);
        const result = parser.parse();
        const gps = result.tags;

        if (gps.GPSLatitude && gps.GPSLongitude) {
            const lat = gps.GPSLatitude;
            const lon = gps.GPSLongitude;
            console.log(`📍 Location: ${lat}, ${lon}`);
            return { lat, lon };
        } else {
            console.log("⚠️ No GPS data found.");
            return null;
        }
    } catch (err) {
        console.error("❌ Error extracting GPS:", err);
        return null;
    }
}

// Reverse Geocoding
async function reverseGeocode(lat, lon) {
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${apiKey}`;

    const res = await fetch(url);
    const data = await res.json();
    const address = data.results[0]?.formatted_address;
    console.log("📌 Address:", address);
    return address;
}

// Notify Plumbers
async function notifyPlumbers(address, sock) {
    const plumbers = await Plumber.find({ area: { $regex: address, $options: 'i' } });

    for (const plumber of plumbers) {
        await sock.sendMessage(plumber.phone + "@s.whatsapp.net", {
            text: `🔧 Tap broken at ${address}. Please repair within 1 hour.`
        });
    }

    return plumbers;
}

// Reminder Scheduler
function scheduleReminder(plumbers, address, sock) {
    cron.schedule('* * * * *', () => {
        plumbers.forEach(plumber => {
            sock.sendMessage(plumber.phone + "@s.whatsapp.net", {
                text: `⏰ Reminder: Tap at ${address} still not marked repaired. Please respond ASAP!`
            });
        });
    }, { scheduled: true, timezone: "Asia/Kolkata" });
}

// Main Connection Logic
async function connectionLogic() {
    const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");
    const sock = makeWASocket({ auth: state });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update || {};

        if (qr) {
            console.log("🔗 Scan this QR code to connect:");
            qrcode.generate(qr, { small: true });
        }

        if (connection === "close") {
            const shouldReconnect = (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut);
            if (shouldReconnect) {
                console.log("⚠️ Connection closed. Attempting to reconnect...");
                connectionLogic();
            } else {
                console.log("❌ Logged out. Delete auth_info_baileys and re-run to re-authenticate.");
            }
        }

        if (connection === "open") {
            console.log("✅ WhatsApp connected!");
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = msg.key.participant || msg.key.remoteJid;
        const body = msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            msg.message.imageMessage?.caption || "";

        // Save GPS image if sent
        if (msg.message.imageMessage) {
            const buffer = await downloadMediaMessage(msg, 'buffer');
            fs.writeFileSync('received.jpg', buffer);
            await sock.sendMessage(from, { text: "📸 Image received. You can now type `!plumber`." });
        }

        if (isGroup && body.toLowerCase().startsWith("!plumber")) {
            const coords = extractGPS();
            if (coords) {
                const address = await reverseGeocode(coords.lat, coords.lon);
                if (address) {
                    const plumbers = await notifyPlumbers(address, sock);
                    await sock.sendMessage(from, { text: `🛠️ ${plumbers.length} plumber(s) notified for: ${address}` });
                    scheduleReminder(plumbers, address, sock);
                } else {
                    await sock.sendMessage(from, { text: "❌ Unable to determine address from GPS." });
                }
            } else {
                await sock.sendMessage(from, { text: "⚠️ Please upload a GPS-enabled image first." });
            }
        }
    });
}

connectionLogic();
// This code is a WhatsApp bot that connects to a MongoDB database to notify plumbers about broken taps based on GPS data extracted from images sent in a group chat. It also schedules reminders for the plumbers.