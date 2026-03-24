# 🚀 ChatStream v2.0 — Premium Messaging App

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open in browser
http://localhost:3001
```

## Features
- ✅ Real-time messaging (private, group, global)
- ✅ Voice & video calls (WebRTC)
- ✅ Voice notes (hold mic button)
- ✅ Photo / video / document sharing
- ✅ Status/Stories (24h expiry, text/photo/video)
- ✅ Message reactions (❤️😂👍 etc.)
- ✅ Read receipts (✓ / ✓✓ / blue ✓✓)
- ✅ Typing indicators
- ✅ Reply to messages
- ✅ Star / bookmark messages
- ✅ Delete messages
- ✅ Group admin controls (promote, remove, invite code)
- ✅ Group descriptions & announcements
- ✅ Block / unblock users
- ✅ Full WhatsApp-style settings
- ✅ Dark mode + Light mode toggle
- ✅ Chat wallpapers
- ✅ Font size adjustment
- ✅ Two-step verification PIN
- ✅ Privacy controls (last seen, profile photo, status)
- ✅ Notification controls
- ✅ Auto-download media setting
- ✅ User search
- ✅ Online/offline presence
- ✅ Mobile responsive

## Tech Stack
- **Backend**: Node.js + Express + Socket.io
- **Database**: JSON file-based (no setup required)
- **Auth**: JWT + bcryptjs
- **File uploads**: Multer (up to 50MB)
- **Calls**: WebRTC (peer-to-peer)
- **Frontend**: Vanilla JS + CSS (no frameworks)

## Environment
Edit `.env` to change port or JWT secret:
```
PORT=3001
JWT_SECRET=your_secret_here
```

## File Upload Directories
Uploads are saved to `public/uploads/`:
- `avatars/` — Profile pictures
- `media/` — Images, videos, documents
- `voice/` — Voice notes
- `status/` — Story media
