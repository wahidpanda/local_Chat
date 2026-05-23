# 💬 LocalChat — LAN Messenger

A beautiful, real-time messaging app that works entirely over your local WiFi or Bluetooth network. No internet required. No accounts. No tracking.

## ✨ Features

- **Real-time messaging** over local network (WiFi / Bluetooth tethering)
- **Multiple rooms** — create and join different chat rooms
- **Typing indicators** — see when others are typing
- **Member presence** — see who's in the room
- **No internet required** — everything stays on your local network
- **Beautiful dark UI** — professional design with smooth animations

---

## 🚀 Setup & Run

### Prerequisites
- [Node.js](https://nodejs.org) v16 or higher

### 1. Install dependencies

```bash
cd localchat
npm install
```

### 2. Start the server

```bash
node server.js
```

You'll see output like:
```
╔══════════════════════════════════════╗
║         LocalChat Server Started     ║
╠══════════════════════════════════════╣
║  Local:   http://localhost:3000       ║
║  Network: http://192.168.1.42:3000   ║
╚══════════════════════════════════════╝
```

### 3. Share with others on the same network

- **You**: Open `http://localhost:3000`
- **Others on same WiFi**: Open the **Network URL** (e.g. `http://192.168.1.42:3000`)

---

## 📡 How It Works

LocalChat uses **Socket.io** over HTTP, so anyone connected to the **same WiFi network** (or Bluetooth tethered network) can join just by opening the URL in their browser.

| Scenario | How to connect |
|---|---|
| Same WiFi | Share the Network URL shown in the terminal |
| Bluetooth | Enable Bluetooth tethering/hotspot, connect devices, share the Network URL |
| Mobile hotspot | Connect all devices to your hotspot, share the Network URL |

---

## 📁 Project Structure

```
localchat/
├── server.js          # Node.js + Socket.io server
├── package.json
└── public/
    ├── index.html     # App shell
    ├── css/
    │   └── style.css  # All styles
    └── js/
        └── app.js     # Frontend logic
```

---

## 🛠 Customization

- Change the **port** by setting the `PORT` environment variable: `PORT=8080 node server.js`
- Modify `AVATARS` in `public/js/app.js` to add more emoji options
- Edit `public/css/style.css` CSS variables at the top to change the color theme

---

## 🔒 Privacy

All messages stay on your local network. The server runs on your machine — no data leaves your network.
