# 🚀 QuickShare

**Peer-to-peer file sharing directly in your browser. No uploads, no storage, just fast transfers.**

Share files instantly between browsers using WebRTC. Your files never touch the server - they go directly from sender to receiver.

> **⚠️ Current Limitation:** QuickShare currently supports **2 peers at a time** per room. Multi-peer support (3+ users) is planned for a future update.

## ✨ Features

- 🔒 **End-to-end encrypted** - Files transferred directly between peers via WebRTC
- 🚫 **No server storage** - Your files never touch the server
- 📱 **QR code sharing** - Easy room sharing via QR codes with download option
- 🎨 **Dark mode** - Automatic theme detection
- 📊 **Transfer progress** - Real-time progress tracking for all transfers
- 🤝 **Peer visibility** - See all peers currently in the room
- ✅ **Selective downloads** - Choose which files to accept or reject
- 🔄 **Offer management** - Track your sent files and their status (pending/accepted/rejected)
- 📁 **Collapsible sections** - Expandable/collapsible peer list and room sharing sections
- 🔗 **Path-based URLs** - Clean room URLs (`/ROOMID` instead of `?room=ROOMID`)
- 🔁 **Bidirectional sharing** - Everyone can share files with everyone (no host/guest distinction)
- 💾 **Multiple file support** - Send multiple files at once

---

## 🏃 Quick Start

### Local Development

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Open http://localhost:3000
```

### Using Docker

```bash
# Build
docker build -t quickshare .

# Run
docker run -p 3000:3000 quickshare
```

---

## 🐳 Deploy to Coolify

### Step 1: Push to Git Repository

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin <your-repo-url>
git push -u origin main
```

### Step 2: Create Application in Coolify

1. Open Coolify dashboard
2. Click **"+ New Resource"**
3. Select **"Application"**
4. Choose your Git provider and repository
5. Select the branch (e.g., `main`)

### Step 3: Configure Build Settings

| Setting | Value |
|---------|-------|
| **Build Pack** | `Dockerfile` |
| **Dockerfile Location** | `Dockerfile` |
| **Port** | `3000` |

### Step 4: Environment Variables (Optional)

Add these in Coolify's environment variables section:

```bash
# Required
NODE_ENV=production

# Optional (defaults are fine)
PORT=3000
HOSTNAME=0.0.0.0
```

### Step 5: Deploy

Click **"Deploy"** and wait for the build to complete!

Your app will be available at the URL provided by Coolify with automatic SSL.

> 📖 **For detailed Coolify deployment guide, troubleshooting, and advanced configuration, see [COOLIFY.md](./COOLIFY.md)**

---

## 📖 Usage Guide

### Creating and Sharing a Room

1. **Create a Room**
   - Click "Create New Room" on the home page
   - You'll be redirected to `localhost:3000/ROOMCODE` (e.g., `/ABC123`)

2. **Share the Room**
   - **Option 1:** Share the room code (e.g., `ABC123`) - Others can enter it on the home page
   - **Option 2:** Share the full URL (e.g., `localhost:3000/ABC123`)
   - **Option 3:** Let others scan the QR code with their phone camera

3. **Wait for Connection**
   - The "Peers in Room" section will show when others join
   - Connection status changes from "Waiting for peer..." to "Connected"

### Sending Files

1. **Select Files**
   - Click "Select Files" or drag & drop files into the upload area
   - You can select multiple files at once

2. **Track Your Offers**
   - Your sent files appear in the "My Offers" section
   - Status shows: ⏳ Pending → ✓ Accepted → 📊 Transferring → ✅ Completed
   - Or: ✗ Rejected if the recipient declines

3. **Cancel Pending Offers**
   - Click "Cancel" on any pending offer to withdraw it

### Receiving Files

1. **View Available Files**
   - Incoming files appear in the "Available Files" section
   - Shows file name, size, and sender peer ID

2. **Accept or Reject**
   - Click the green checkmark (✓) to accept and download
   - Click the red X (✗) to reject

3. **Download Progress**
   - Accepted files show in "File Transfers" section
   - Progress bar updates in real-time
   - File automatically downloads when complete

---

## 🔍 How It Works

1. **Create/Join Room** - One person creates a room with a unique code (e.g., `ABC123`)
2. **Share the Code** - Share the room code or QR code with the other person
3. **WebSocket Signaling** - Peers connect via WebSocket (`/ws/signaling`) to exchange connection info
4. **WebRTC Connection** - Peers establish a direct peer-to-peer connection using WebRTC
5. **File Offers** - When you select files, an offer is sent to the other peer
6. **Accept/Reject** - The receiving peer can choose to accept or reject each file
7. **Direct Transfer** - Accepted files are transferred directly between browsers (no server involved)

### Perfect Negotiation Pattern

The app uses the ["perfect negotiation" pattern](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation) for WebRTC:
- Peers are assigned "polite" and "impolite" roles based on peer ID comparison
- Prevents offer collisions when both peers try to connect simultaneously
- Ensures reliable connection establishment

---

## �🛠️ Tech Stack

- **Next.js 15.5.6** - React framework with App Router
- **React 19.1.0** - UI library
- **WebRTC** - Peer-to-peer connections with STUN servers
- **WebSocket (ws 8.18)** - Real-time signaling via custom Node server
- **TypeScript 5** - Type safety
- **Tailwind CSS 4** - Utility-first styling
- **QRCode.js** - QR code generation for room sharing

---

## 📁 Project Structure

```
quickshare/
├── app/                    # Next.js app directory
│   ├── [roomId]/          # Dynamic room route
│   │   └── page.tsx       # Room page with file sharing UI
│   ├── api/signaling/     # WebSocket API placeholder (actual WS in server.js)
│   ├── page.tsx           # Home page - create/join rooms
│   ├── layout.tsx         # Root layout
│   └── globals.css        # Global styles
├── components/            # React components
│   ├── FileShare.tsx      # P2P file transfer logic & WebRTC
│   ├── ConnectionStatus.tsx # Connection status indicator
│   └── QRCodeDisplay.tsx  # QR code generation & sharing
├── server.js              # Custom Node.js + WebSocket signaling server
├── Dockerfile             # Docker configuration
├── COOLIFY.md            # Coolify deployment guide
└── package.json           # Dependencies
```

---

## 🔧 Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | Environment mode |
| `PORT` | `3000` | Server port |
| `HOSTNAME` | `0.0.0.0` | Bind address |

### Docker Health Check

The container includes automatic health checks:
- Interval: 30 seconds
- Timeout: 10 seconds
- Retries: 3

---

## 🔒 Security

- ✅ **WebRTC connections are encrypted** (DTLS-SRTP)
- ✅ **No file data stored on server** - Files never leave the browsers
- ✅ **Signaling only stores temporary metadata** - Room codes and peer IDs only
- ✅ **Rooms auto-cleanup when empty** - No persistent storage
- ✅ **Non-root user in Docker container** - Security best practices
- ✅ **Heartbeat monitoring** - Dead connections automatically cleaned up
- ✅ **Perfect negotiation** - Collision-resistant peer connection establishment
- ⚠️ **Room codes are public** - Anyone with the code can join (by design)

---

## 🌐 Browser Support

Works on all modern browsers:
- Chrome 79+
- Firefox 22+
- Safari 11+
- Edge 79+

---


## 🐛 Troubleshooting

### Room Supports Only 2 Peers
**Issue:** Third person joining a room sees "Waiting for peer..."

**Explanation:** The current architecture uses a single peer-to-peer connection per room. Adding a third peer requires implementing a mesh network with multiple peer connections, which is planned for a future update.

**Workaround:** Create separate rooms for different pairs of users.

---

### "Waiting for peer..." After Joining
**Possible causes:**
1. **Only one person in room** - The other peer hasn't joined yet
2. **WebSocket not connecting** - Check browser console for connection errors
3. **Firewall blocking** - WebSocket or WebRTC connections might be blocked

**Solutions:**
- Verify both peers are in the same room (check room code)
- Check browser console (F12) for error messages
- Try refreshing the page
- Ensure both users are online simultaneously

---

### Files Not Transferring
**Issue:** Data channel shows "open" but files don't transfer

**Solutions:**
- Check browser console for errors
- Verify the receiving peer accepted the file offer
- Ensure data channel state is "open" (shown in UI)
- Try re-selecting the file to send a new offer

---

### WebSocket Connection Issues
**Symptoms:** "WebSocket disconnected" or continuous reconnections

**Solutions:**
- Ensure your firewall allows WebSocket connections on port 3000
- Check if SSL/TLS is properly configured (for production)
- Verify the server is running (`npm run dev` or `npm start`)
- Check for proxy/reverse proxy configuration issues

---

### Docker Build Fails
**Common issues:**
- Node.js version compatibility - Requires Node 20+
- Missing dependencies in package.json
- Build context issues - Run from project root

**Solutions:**
- Check `docker build` logs for specific errors
- Verify Dockerfile syntax
- Ensure all files are in the build context

---

### React Strict Mode Issues (Development Only)
**Symptom:** Seeing duplicate connections or "closed before established" warnings

**Explanation:** React 18+ Strict Mode intentionally double-mounts components in development to help find bugs. The code includes guards to handle this gracefully.

**This is normal and won't happen in production.**

---

## 📝 License

**CC BY-NC 4.0** (Creative Commons Attribution-NonCommercial 4.0 International)

See [LICENSE](./LICENSE) file for full details.

- ✅ Free to use for personal, educational, and research purposes
- ✅ Free to modify and distribute (with attribution)
- ⚠️ Commercial use requires permission from the author

For commercial licensing inquiries, please contact the author.

---

Built with ❤️ using Next.js, WebRTC, and WebSocket
