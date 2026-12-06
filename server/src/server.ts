import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT ?? 4000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
  .split(",").map((origin) => origin.trim()).filter(Boolean);

const app = express();
app.use(cors({ origin: allowedOrigins }));
app.get("/health", (_req, res) => res.json({ ok: true, service: "insta-send-signalling" }));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: allowedOrigins, methods: ["GET", "POST"] },
  maxHttpBufferSize: 1e6
});

type Room = { senderId: string; receiverId?: string; createdAt: number };
const rooms = new Map<string, Room>();
const socketRooms = new Map<string, string>();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode() {
  let code = "";
  for (let i = 0; i < 6; i++) code += alphabet[randomInt(alphabet.length)];
  return code;
}

function leaveRoom(socketId: string) {
  const code = socketRooms.get(socketId);
  if (!code) return;
  const room = rooms.get(code);
  if (room) {
    if (room.senderId === socketId) {
      if (room.receiverId) io.to(room.receiverId).emit("peer:left");
      rooms.delete(code);
    } else if (room.receiverId === socketId) {
      room.receiverId = undefined;
      io.to(room.senderId).emit("peer:left");
    }
  }
  socketRooms.delete(socketId);
}

io.on("connection", (socket) => {
  socket.on("room:create", (ack?: (result: { code?: string; error?: string }) => void) => {
    leaveRoom(socket.id);
    let code = makeCode();
    while (rooms.has(code)) code = makeCode();
    rooms.set(code, { senderId: socket.id, createdAt: Date.now() });
    socketRooms.set(socket.id, code);
    socket.join(code);
    ack?.({ code });
  });

  socket.on("room:join", (rawCode: string, ack?: (result: { ok: boolean; error?: string }) => void) => {
    const code = String(rawCode ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const room = rooms.get(code);
    if (!room || Date.now() - room.createdAt > 30 * 60 * 1000) {
      ack?.({ ok: false, error: "That room code is invalid or has expired." });
      return;
    }
    if (room.senderId === socket.id || room.receiverId) {
      ack?.({ ok: false, error: "This room already has a connected receiver." });
      return;
    }
    leaveRoom(socket.id);
    room.receiverId = socket.id;
    socketRooms.set(socket.id, code);
    socket.join(code);
    io.to(room.senderId).emit("peer:joined");
    ack?.({ ok: true });
  });

  for (const event of ["rtc:offer", "rtc:answer", "rtc:ice"] as const) {
    socket.on(event, (payload: unknown) => {
      const code = socketRooms.get(socket.id);
      const room = code ? rooms.get(code) : undefined;
      if (!room) return;
      const target = socket.id === room.senderId ? room.receiverId : room.senderId;
      if (target) io.to(target).emit(event, payload);
    });
  }

  socket.on("disconnect", () => leaveRoom(socket.id));
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (now - room.createdAt > 30 * 60 * 1000) {
      if (room.receiverId) io.to(room.receiverId).emit("room:expired");
      io.to(room.senderId).emit("room:expired");
      rooms.delete(code);
      socketRooms.delete(room.senderId);
      if (room.receiverId) socketRooms.delete(room.receiverId);
    }
  }
}, 60_000).unref();

httpServer.listen(PORT, () => {
  console.log(`INSTA-SEND signalling server listening on :${PORT}`);
});