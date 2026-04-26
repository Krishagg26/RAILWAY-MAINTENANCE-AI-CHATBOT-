// require('dotenv').config();


// // Import necessary modules
// const { DisconnectReason, useMultiFileAuthState } = require("@whiskeysockets/baileys");
// const makeWAsocket = require("@whiskeysockets/baileys").default;
// const qrcode = require("qrcode-terminal");
// const exif = require("exif-parser");
// const fs = require("fs");
// const fetch = require("node-fetch");
// const mongoose = require("mongoose");
// const cron = require("node-cron");

// // MongoDB Setup
// mongoose.connect('mongodb+srv://somyasharma6459:<Somya@6459>@cluster1.nqmw5vo.mongodb.net/', {
//     useNewUrlParser: true,
//     useUnifiedTopology: true
// });

// const plumberSchema = new mongoose.Schema({
//     name: String,
//     phone: String,
//     area: String
// });

// const Plumber = mongoose.model('Plumber', plumberSchema);

// // EXIF GPS Extraction
// function extractGPS() {
//     const buffer = fs.readFileSync('./received.jpg');
//     const parser = exif.create(buffer);
//     const result = parser.parse();
//     const gps = result.tags;

//     if (gps.GPSLatitude && gps.GPSLongitude) {
//         const lat = gps.GPSLatitude;
//         const lon = gps.GPSLongitude;
//         console.log(`Location: ${lat}, ${lon}`);
//         return { lat, lon };
//     } else {
//         console.log("No GPS data found.");
//         return null;
//     }
// }

// // Reverse Geocoding
// async function reverseGeocode(lat, lon) {
//     const apiKey = process.env.GOOGLE_MAPS_API_KEY;
//     const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${apiKey}`;

//     const res = await fetch(url);
//     const data = await res.json();
//     const address = data.results[0]?.formatted_address;
//     console.log("Address:", address);
//     return address;
// }

// // Notify Plumbers
// async function notifyPlumbers(address, sock) {
//     const plumbers = await Plumber.find({
//         area: { $regex: address, $options: 'i' }
//     });

//     for (const plumber of plumbers) {
//         await sock.sendMessage(plumber.phone + "@s.whatsapp.net", {
//             text: `🔧 Tap broken at ${address}. Please repair within 1 hour.`
//         });
//     }

//     return plumbers;
// }

// // Schedule Reminders
// function scheduleReminder(plumbers, address, sock) {
//     cron.schedule('* * * * *', () => {
//         plumbers.forEach(plumber => {
//             sock.sendMessage(plumber.phone + "@s.whatsapp.net", {
//                 text: `⏰ Reminder: Tap at ${address} still not marked repaired. Please respond ASAP!`
//             });
//         });
//     }, { scheduled: true, timezone: "Asia/Kolkata" });
// }

// // WhatsApp Connection Logic
// async function connectionLogic() {
//     const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");

//     const sock = makeWAsocket({ auth: state });

//     sock.ev.on("creds.update", saveCreds);

//     sock.ev.on("connection.update", async (update) => {
//         const { connection, lastDisconnect, qr } = update || {};

//         if (qr) {
//             console.log("Scan this QR code to connect:");
//             qrcode.generate(qr, { small: true });
//         }

//         if (connection === "close") {
//             const shouldReconnect = (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut);
//             if (shouldReconnect) {
//                 console.log("Connection closed. Attempting to reconnect...");
//                 connectionLogic();
//             } else {
//                 console.log("You have been logged out. Please delete auth_info_baileys and re-run the app to re-authenticate.");
//             }
//         }

//         if (connection === "open") {
//             console.log("✅ Connected successfully!");
//             const coords = extractGPS();
//             if (coords) {
//                 const address = await reverseGeocode(coords.lat, coords.lon);
//                 const plumbers = await notifyPlumbers(address, sock);
//                 scheduleReminder(plumbers, address, sock);
//             }
//         }
//     });
// }

// connectionLogic();


// index.js

const { DisconnectReason, useMultiFileAuthState } = require("@whiskeysockets/baileys");
const makeWAsocket = require("@whiskeysockets/baileys").default;
const qrcode = require("qrcode-terminal");
const exif = require('exif-parser');
const fs = require('fs');
const fetch = require('node-fetch');
const mongoose = require('mongoose');
const cron = require('node-cron');
require('dotenv').config(); // Optional, to store API keys in .env

// MongoDB Connection
mongoose.connect('mongodb://atlas-sql-683b4d3058bce3277b62f20a-rvu3pb.a.query.mongodb.net/plumberdb?ssl=true&authSource=admin')
    .then(() => console.log("✅ MongoDB connected!"))
    .catch(err => console.error("❌ MongoDB connection error:", err));

// Define Plumber model
const plumberSchema = new mongoose.Schema({
    name: String,
    phone: String,
    area: String
});
const Plumber = mongoose.model('Plumber', plumberSchema);

// Extract GPS from image
function extractGPS() {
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
}

// Reverse Geocode using Google Maps API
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

// Schedule Reminders
function scheduleReminder(plumbers, address, sock) {
    cron.schedule('* * * * *', () => {
        plumbers.forEach(plumber => {
            sock.sendMessage(plumber.phone + "@s.whatsapp.net", {
                text: `⏰ Reminder: Tap at ${address} still not marked repaired. Please respond ASAP!`
            });
        });
    }, { scheduled: true, timezone: "Asia/Kolkata" });
}

// Main WhatsApp connection logic
async function connectionLogic() {
    const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");

    const sock = makeWAsocket({
        auth: state,
    });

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
                console.log("❌ You have been logged out. Please delete auth_info_baileys and re-run the app to re-authenticate.");
            }
        }

        if (connection === "open") {
            console.log("✅ WhatsApp connected!");

            const coords = extractGPS();
            if (coords) {
                const address = await reverseGeocode(coords.lat, coords.lon);
                if (address) {
                    const plumbers = await notifyPlumbers(address, sock);
                    scheduleReminder(plumbers, address, sock);
                }
            }
        }
    });
}

// Run everything
connectionLogic();
