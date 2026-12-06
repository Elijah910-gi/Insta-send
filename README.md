# INSTA-SEND

Cross-device file sharing for Android, iPhone, Windows and Mac through a browser.

## Current status
The first frontend foundation is in place. The current pairing-code flow is a UI prototype; it does **not** yet establish a live peer connection or transfer files.

## Stack
- Next.js + TypeScript
- React
- WebRTC DataChannel for planned peer-to-peer file transfer
- Socket.IO signalling service (to be deployed separately)
- Vercel for the web frontend

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Roadmap
1. Add a persistent Socket.IO signalling service and room lifecycle.
2. Implement WebRTC offer/answer and ICE candidate exchange.
3. Transfer files in chunks over a DataChannel with progress and cancellation.
4. Add connection recovery and TURN relay configuration for restrictive networks.
5. Deploy the frontend and signalling service over HTTPS/WSS.

## Security notes
WebRTC data channels use DTLS encryption. A production deployment must use HTTPS/WSS, validate room membership, expire unused rooms, enforce file and message limits, and configure TURN credentials securely. The signalling server coordinates peers; it should not store transferred files.