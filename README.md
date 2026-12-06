# INSTA-SEND

Cross-device file sharing for Android, iPhone, Windows and Mac through a browser.

## Apps
- `/`: Next.js web client.
- `/server`: persistent Socket.IO signalling service.
- WebRTC DataChannel: direct encrypted peer-to-peer file transport.

## Run locally

Terminal 1 — web client:
```bash
npm install
npm run dev
```

Terminal 2 — signalling server:
```bash
cd server
npm install
npm run dev
```

The client defaults to `http://localhost:4000`. Set `NEXT_PUBLIC_SIGNALING_URL` to the deployed signalling server URL for production.

## Deploy
Deploy the Next.js app to Vercel. Deploy the `server` directory as a persistent Node.js service (for example, Render, Railway or Fly.io), with `ALLOWED_ORIGINS` set to the exact deployed frontend origin(s), comma-separated. Set `NEXT_PUBLIC_SIGNALING_URL` in Vercel to the signalling service's HTTPS URL, then redeploy.

## Network connectivity
The client uses public STUN servers for ICE discovery. Some networks require a TURN relay; configure your own TURN credentials in the client before relying on transfers across restrictive networks. TURN relays encrypted WebRTC packets; the signalling server does not receive file contents.

## Security and current limitations
- WebRTC data channels are protected by DTLS encryption.
- Pairing codes expire after 30 minutes and allow one receiver.
- Use HTTPS/WSS in production.
- Add rate limiting, abuse controls, file-size policy, and authenticated/short-lived TURN credentials before public launch.
- This is an initial implementation, not yet production-hardened.