"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { ArrowDownToLine, ArrowUpFromLine, Check, Copy, File, FileImage, FileVideo, Link2, LockKeyhole, ShieldCheck, Smartphone, Wifi, X, LoaderCircle } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

type PickedFile = { file: File; id: string };
type IncomingFile = { name: string; type: string; size: number; chunks: ArrayBuffer[]; received: number };

const SIGNALING_URL = process.env.NEXT_PUBLIC_SIGNALING_URL || "http://localhost:4000";
const CHUNK_SIZE = 16 * 1024;

export default function Home() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [roomCode, setRoomCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"send" | "receive">("send");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [receivedName, setReceivedName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const roleRef = useRef<"sender" | "receiver" | null>(null);
  const incomingRef = useRef<IncomingFile | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("join");
    if (code) {
      setJoinCode(code.toUpperCase().slice(0, 6));
      setMode("receive");
    }
    return () => {
      channelRef.current?.close();
      peerRef.current?.close();
      socketRef.current?.disconnect();
    };
  }, []);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles(current => [...current, ...Array.from(list).map(file => ({ file, id: crypto.randomUUID() }))]);
    setRoomCode("");
  };

  const resetConnection = () => {
    channelRef.current?.close();
    peerRef.current?.close();
    socketRef.current?.disconnect();
    channelRef.current = null;
    peerRef.current = null;
    socketRef.current = null;
    roleRef.current = null;
    incomingRef.current = null;
    pendingIceRef.current = [];
    setRoomCode("");
    setStatus("idle");
    setProgress(0);
    setMessage("");
  };

  const attachDataChannel = (channel: RTCDataChannel) => {
    channel.binaryType = "arraybuffer";
    channelRef.current = channel;
    channel.onopen = () => {
      setStatus("connected");
      setMessage("Secure device connection established.");
    };
    channel.onclose = () => {
      setStatus("disconnected");
      setMessage("The other device disconnected.");
    };
    channel.onerror = () => setMessage("The file channel encountered a connection error.");
    channel.onmessage = event => {
      if (typeof event.data === "string") {
        try {
          const packet = JSON.parse(event.data) as { kind: string; name?: string; type?: string; size?: number };
          if (packet.kind === "file-start" && packet.name && typeof packet.size === "number") {
            incomingRef.current = { name: packet.name, type: packet.type || "application/octet-stream", size: packet.size, chunks: [], received: 0 };
            setReceivedName(packet.name);
            setProgress(0);
            setStatus("receiving");
          }
        } catch {
          setMessage("Received an invalid transfer message.");
        }
        return;
      }
      const incoming = incomingRef.current;
      if (!incoming) return;
      incoming.chunks.push(event.data as ArrayBuffer);
      incoming.received += (event.data as ArrayBuffer).byteLength;
      setProgress(Math.min(100, Math.round((incoming.received / incoming.size) * 100)));
      if (incoming.received >= incoming.size) {
        const blob = new Blob(incoming.chunks, { type: incoming.type });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = incoming.name;
        anchor.click();
        URL.revokeObjectURL(url);
        setStatus("complete");
        setMessage("File received. Your browser download should begin automatically.");
        incomingRef.current = null;
      }
    };
  };

  const makePeer = (role: "sender" | "receiver", socket: Socket) => {
    roleRef.current = role;
    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
      ]
    });
    peerRef.current = peer;
    peer.onicecandidate = event => {
      if (event.candidate) socket.emit("rtc:ice", event.candidate.toJSON());
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "failed") {
        setStatus("error");
        setMessage("Direct connection failed. This network may require a TURN relay.");
      }
    };
    if (role === "sender") attachDataChannel(peer.createDataChannel("insta-send-files", { ordered: true }));
    else peer.ondatachannel = event => attachDataChannel(event.channel);
    return peer;
  };

  const createRoom = () => {
    resetConnection();
    setStatus("connecting");
    setMessage("Connecting to the pairing service…");
    const socket = io(SIGNALING_URL);
    socketRef.current = socket;
    socket.on("connect", () => {
      socket.emit("room:create", (result: { code?: string; error?: string }) => {
        if (!result.code) {
          setStatus("error");
          setMessage(result.error || "Could not create a sharing room.");
          return;
        }
        setRoomCode(result.code);
        setStatus("waiting");
        setMessage("Room created. Waiting for the receiving device…");
      });
    });
    socket.on("connect_error", () => {
      setStatus("error");
      setMessage("Cannot reach the signalling server. Check that it is deployed and NEXT_PUBLIC_SIGNALING_URL is set.");
    });
    socket.on("peer:joined", async () => {
      try {
        const peer = makePeer("sender", socket);
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        socket.emit("rtc:offer", offer);
        setStatus("connecting");
        setMessage("Pairing devices and negotiating a secure connection…");
      } catch {
        setStatus("error");
        setMessage("Could not start the WebRTC connection.");
      }
    });
    socket.on("rtc:answer", async (answer: RTCSessionDescriptionInit) => {
      const peer = peerRef.current;
      if (!peer) return;
      await peer.setRemoteDescription(answer);
      for (const candidate of pendingIceRef.current) await peer.addIceCandidate(candidate);
      pendingIceRef.current = [];
    });
    socket.on("rtc:ice", async (candidate: RTCIceCandidateInit) => {
      const peer = peerRef.current;
      if (!peer || !peer.remoteDescription) pendingIceRef.current.push(candidate);
      else await peer.addIceCandidate(candidate).catch(() => undefined);
    });
    socket.on("peer:left", () => {
      setStatus("disconnected");
      setMessage("The other device left the room.");
    });
    socket.on("room:expired", () => {
      setStatus("error");
      setMessage("This room has expired. Create a new one.");
    });
  };

  const joinRoom = () => {
    resetConnection();
    setStatus("connecting");
    setMessage("Connecting to the pairing service…");
    const socket = io(SIGNALING_URL);
    socketRef.current = socket;
    socket.on("connect", () => {
      socket.emit("room:join", joinCode, async (result: { ok: boolean; error?: string }) => {
        if (!result.ok) {
          setStatus("error");
          setMessage(result.error || "Could not join this room.");
          return;
        }
        setStatus("waiting");
        setMessage("Joined room. Waiting for the sender to establish the connection…");
      });
    });
    socket.on("connect_error", () => {
      setStatus("error");
      setMessage("Cannot reach the signalling server. Check that it is deployed and NEXT_PUBLIC_SIGNALING_URL is set.");
    });
    socket.on("rtc:offer", async (offer: RTCSessionDescriptionInit) => {
      try {
        const peer = makePeer("receiver", socket);
        await peer.setRemoteDescription(offer);
        for (const candidate of pendingIceRef.current) await peer.addIceCandidate(candidate);
        pendingIceRef.current = [];
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit("rtc:answer", answer);
        setStatus("connecting");
        setMessage("Accepting the secure device connection…");
      } catch {
        setStatus("error");
        setMessage("Could not accept the WebRTC connection.");
      }
    });
    socket.on("rtc:ice", async (candidate: RTCIceCandidateInit) => {
      const peer = peerRef.current;
      if (!peer || !peer.remoteDescription) pendingIceRef.current.push(candidate);
      else await peer.addIceCandidate(candidate).catch(() => undefined);
    });
    socket.on("peer:left", () => {
      setStatus("disconnected");
      setMessage("The sending device disconnected.");
    });
    socket.on("room:expired", () => {
      setStatus("error");
      setMessage("This room has expired. Ask the sender to create a new one.");
    });
  };

  const waitForBuffer = (channel: RTCDataChannel) => new Promise<void>(resolve => {
    if (channel.bufferedAmount <= 512 * 1024) return resolve();
    channel.bufferedAmountLowThreshold = 256 * 1024;
    channel.addEventListener("bufferedamountlow", () => resolve(), { once: true });
  });

  const sendFiles = async () => {
    const channel = channelRef.current;
    if (!channel || channel.readyState !== "open" || !files.length) return;
    const total = files.reduce((sum, item) => sum + item.file.size, 0);
    let sent = 0;
    setStatus("sending");
    setMessage("Sending files directly to the other device…");
    try {
      for (const item of files) {
        const file = item.file;
        channel.send(JSON.stringify({ kind: "file-start", name: file.name, type: file.type, size: file.size }));
        for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
          await waitForBuffer(channel);
          const chunk = await file.slice(offset, Math.min(offset + CHUNK_SIZE, file.size)).arrayBuffer();
          channel.send(chunk);
          sent += chunk.byteLength;
          setProgress(Math.round((sent / total) * 100));
        }
      }
      setStatus("complete");
      setMessage("Transfer sent successfully.");
    } catch {
      setStatus("error");
      setMessage("Transfer interrupted. Check the connection and try again.");
    }
  };

  const copyCode = async () => {
    await navigator.clipboard.writeText(roomCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const formatSize = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  const fileIcon = (file: File) => file.type.startsWith("image/") ? <FileImage /> : file.type.startsWith("video/") ? <FileVideo /> : <File />;

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><ArrowUpFromLine size={19} /></span> INSTA<span>-SEND</span></a>
        <div className="secure-pill"><span /> PRIVATE FILE TRANSFER</div>
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="pulse" /> YOUR DEVICES. CONNECTED.</div>
        <h1>Send anything.<br /><span>Without limits.</span></h1>
        <p className="intro">Move photos, videos and files between your devices. Fast, simple and private — no account needed.</p>
      </section>

      <section className="transfer-card">
        <div className="tabs">
          <button className={mode === "send" ? "tab active" : "tab"} onClick={() => { setMode("send"); resetConnection(); }}><ArrowUpFromLine size={17} /> Send files</button>
          <button className={mode === "receive" ? "tab active" : "tab"} onClick={() => { setMode("receive"); resetConnection(); }}><ArrowDownToLine size={17} /> Receive files</button>
        </div>

        {mode === "send" ? (
          <>
            <button className="dropzone" onClick={() => inputRef.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
              <span className="upload-icon"><ArrowUpFromLine size={23} /></span>
              <strong>Drop files here or <em>browse</em></strong>
              <small>Photos, videos and documents</small>
              <input ref={inputRef} type="file" multiple hidden onChange={e => addFiles(e.target.files)} />
            </button>
            {files.length > 0 && <div className="file-list">
              {files.map(item => <div className="file-row" key={item.id}><span className="file-icon">{fileIcon(item.file)}</span><span className="file-name"><b>{item.file.name}</b><small>{formatSize(item.file.size)}</small></span><button className="remove" onClick={() => setFiles(current => current.filter(x => x.id !== item.id))} aria-label="Remove file"><X size={16} /></button></div>)}
              <div className="file-total">{files.length} file{files.length === 1 ? "" : "s"} selected <span>{formatSize(files.reduce((n, x) => n + x.file.size, 0))}</span></div>
            </div>}
            {!roomCode ? <button className="primary" onClick={createRoom} disabled={!files.length || status === "connecting"}>Create sharing room <ArrowUpFromLine size={17} /></button> : <div className="room-panel">
              <div className="room-heading"><span className="online-dot" /> {status === "connected" ? "DEVICE CONNECTED" : status === "waiting" ? "WAITING FOR DEVICE" : status.toUpperCase()}</div>
              <p>Enter this code on your receiving device:</p>
              <div className="code-line"><strong>{roomCode}</strong><button onClick={copyCode} aria-label="Copy code">{copied ? <Check size={17} /> : <Copy size={17} />}</button></div>
              <div className="qr-wrap"><QRCodeSVG value={typeof window !== "undefined" ? window.location.origin + "/?join=" + roomCode : roomCode} size={112} bgColor="#fff" fgColor="#111827" level="M" /></div>
              <small>Scan the QR code or share the code with your other device.</small>
              {status === "connected" && <button className="primary" onClick={sendFiles}>Send selected files <ArrowUpFromLine size={17} /></button>}
              {(status === "sending" || status === "receiving") && <div className="progress"><div style={{ width: progress + "%" }} /><small>{progress}%</small></div>}
            </div>}
          </>
        ) : (
          <div className="receive-panel">
            <span className="receive-icon"><Smartphone size={25} /></span>
            <h2>Connect to a device</h2>
            <p>Enter the six-character code shown on the sending device.</p>
            <input className="code-input" maxLength={6} placeholder="ENTER CODE" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <button className="primary" disabled={joinCode.length !== 6 || status === "connecting"} onClick={joinRoom}>Connect device <Link2 size={17} /></button>
            {status === "receiving" && <p>Receiving: {receivedName}</p>}
            {(status === "sending" || status === "receiving") && <div className="progress"><div style={{ width: progress + "%" }} /><small>{progress}%</small></div>}
          </div>
        )}
        {message && <p className={status === "error" ? "status-message error" : "status-message"}>{status === "connecting" && <LoaderCircle size={14} className="spin" />} {message}</p>}
        {status === "complete" && <button className="secondary" onClick={resetConnection}>Start another transfer</button>}
      </section>

      <section className="features">
        <div><span><Wifi size={18} /></span><b>Same Wi-Fi or online</b><small>Connect across networks</small></div>
        <div><span><LockKeyhole size={18} /></span><b>Private by design</b><small>WebRTC encrypted transfer</small></div>
        <div><span><ShieldCheck size={18} /></span><b>No account required</b><small>Files stay between devices</small></div>
      </section>
      <footer><span>© 2026 INSTA-SEND</span><span>MADE FOR ALL YOUR DEVICES</span></footer>
    </main>
  );
}