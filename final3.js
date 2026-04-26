// Description: This script connects to WhatsApp using Baileys, listens for messages in a group, 
// saves images sent in the chat, and notifies a maintenance team when "!plumber" is typed.

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    downloadMediaMessage
} = require("@whiskeysockets/baileys");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const mongoose = require("mongoose");
require("dotenv").config();

// MongoDB Connection
mongoose.connect('mongodb+srv://somya:somya@cluster1.nqmw5vo.mongodb.net/?retryWrites=true&w=majority&appName=Cluster1')
    .then(() => console.log("✅ MongoDB connected!"))
    .catch(err => console.error("❌ MongoDB connection error:", err));

// Plumber Schema (Maintenance Team)
const plumberSchema = new mongoose.Schema({
    name: String,
    phone: String,
    area: String
});
const Plumber = mongoose.model('Plumber', plumberSchema);

// Notify Maintenance Team
async function notifyMaintenanceTeam(sock) {
    const team = await Plumber.find();

    for (const member of team) {
        await sock.sendMessage(member.phone + "@s.whatsapp.net", {
            text: `🚨 Alert: A tap has been reported broken. Please check the image in the WhatsApp group and take action.`
        });
    }

    return team;
}

// WhatsApp Connection Logic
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

        // Extract text body from multiple message types
        let body = "";
        if (msg.message.conversation) {
            body = msg.message.conversation;
        } else if (msg.message.extendedTextMessage?.text) {
            body = msg.message.extendedTextMessage.text;
        } else if (msg.message.imageMessage?.caption) {
            body = msg.message.imageMessage.caption;
        }

        console.log("📨 Message from group:", from);
        console.log("📨 Extracted body:", body);

        // Save image if present
        if (msg.message.imageMessage) {
            try {
                const buffer = await downloadMediaMessage(msg, 'buffer');
                fs.writeFileSync('received.jpg', buffer);
                await sock.sendMessage(from, { text: "📸 Image received. Type `!plumber` to notify the maintenance team." });
            } catch (err) {
                console.error("❌ Error saving image:", err);
            }
        }

        // Trigger maintenance team notification
        if (isGroup && body.trim().toLowerCase() === "!plumber") {
            console.log("🚨 '!plumber' command detected");
            const team = await notifyMaintenanceTeam(sock);
            await sock.sendMessage(from, {
                text: `🛠️ Maintenance team has been notified.`
                //  (${team.length} member(s))
            });
        }
    });
}

connectionLogic();
