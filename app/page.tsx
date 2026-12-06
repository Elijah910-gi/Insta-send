"use client";

import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Check, Copy, File, FileImage, FileVideo, Link2, LockKeyhole, QrCode, ShieldCheck, Smartphone, Wifi, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

type PickedFile = { file: File; id: string };

export default function Home() {
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [roomCode, setRoomCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<"send" | "receive">("send");
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles(current => [...current, ...Array.from(list).map(file => ({ file, id: crypto.randomUUID() }))]);
  };

  const createRoom = () => {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    setRoomCode(code);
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
          <button className={mode === "send" ? "tab active" : "tab"} onClick={() => setMode("send")}><ArrowUpFromLine size={17} /> Send files</button>
          <button className={mode === "receive" ? "tab active" : "tab"} onClick={() => setMode("receive")}><ArrowDownToLine size={17} /> Receive files</button>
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
            {!roomCode ? <button className="primary" onClick={createRoom} disabled={!files.length}>Create sharing room <ArrowUpFromLine size={17} /></button> : <div className="room-panel">
              <div className="room-heading"><span className="online-dot" /> ROOM READY</div>
              <p>On the receiving device, enter this code:</p>
              <div className="code-line"><strong>{roomCode}</strong><button onClick={copyCode} aria-label="Copy code">{copied ? <Check size={17} /> : <Copy size={17} />}</button></div>
              <div className="qr-wrap"><QRCodeSVG value={typeof window !== "undefined" ? window.location.origin + "/?join=" + roomCode : roomCode} size={112} bgColor="#fff" fgColor="#111827" level="M" /></div>
              <small>Scan the QR code or share the code with your other device.</small>
              <p className="notice">Pairing interface preview — live transfer signalling is the next integration step.</p>
            </div>}
          </>
        ) : (
          <div className="receive-panel">
            <span className="receive-icon"><Smartphone size={25} /></span>
            <h2>Connect to a device</h2>
            <p>Enter the six-character code shown on the sending device.</p>
            <input className="code-input" maxLength={6} placeholder="ENTER CODE" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <button className="primary" disabled={joinCode.length !== 6} onClick={() => alert("Room connection will be enabled when the signalling server is deployed.")}>Connect device <Link2 size={17} /></button>
          </div>
        )}
      </section>

      <section className="features">
        <div><span><Wifi size={18} /></span><b>Same Wi-Fi or online</b><small>Connect across networks</small></div>
        <div><span><LockKeyhole size={18} /></span><b>Private by design</b><small>Peer-to-peer transfer planned</small></div>
        <div><span><ShieldCheck size={18} /></span><b>No account required</b><small>Open and start sharing</small></div>
      </section>
      <footer><span>© 2026 INSTA-SEND</span><span>MADE FOR ALL YOUR DEVICES</span></footer>
    </main>
  );
}