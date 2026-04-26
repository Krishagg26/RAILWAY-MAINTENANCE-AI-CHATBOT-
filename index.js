// const { DisconnectReason, useMultiFileAuthState } = require("@whiskeysockets/baileys");

// const makeWAsocket = require("@whiskeysockets/baileys").default;

// async function connectionLogic() {
//     const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");

//     const sock = makeWAsocket({
//         printQRInTerminal: true,
//         auth: state,
//     });

//     sock.ev.on("connection.update", async (update) => {

//         const { connection, lastDisconnect, qr } = update || {};

//         if (qr) {
//             console.log(qr);
//         }

//         if (connection === "close") {
//             const shouldReconnect = lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut;
//         }

//             if (shouldReconnect)
//                 connectionLogic();

//     });
// }
// connectionLogic();




const { DisconnectReason, useMultiFileAuthState } = require("@whiskeysockets/baileys");
const makeWAsocket = require("@whiskeysockets/baileys").default;
const qrcode = require("qrcode-terminal");

async function connectionLogic() {
    const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys");

    const sock = makeWAsocket({
        auth: state,
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update || {};

        if (qr) {
            console.log("Scan this QR code to connect:");
            qrcode.generate(qr, { small: true });
        }

        if (connection === "close") {
            const shouldReconnect = (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut);
            if (shouldReconnect) {
                console.log("Connection closed. Attempting to reconnect...");
                connectionLogic();
            } else {
                console.log("You have been logged out. Please delete auth_info_baileys and re-run the app to re-authenticate.");
            }
        }

        if (connection === "open") {
            console.log("✅ Connected successfully!");
        }
    });
}

connectionLogic();
