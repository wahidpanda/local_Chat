const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

// In-memory state
const rooms = new Map();     // roomId -> { name, users: Map<socketId, userInfo> }
const userRooms = new Map(); // socketId -> roomId

function getRoomInfo(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  return {
    id: roomId,
    name: room.name,
    users: Array.from(room.users.values())
  };
}

io.on('connection', (socket) => {
  console.log(`[+] Connected: ${socket.id}`);

  // --- Room discovery ---
  socket.on('get_rooms', () => {
    const list = Array.from(rooms.entries()).map(([id, r]) => ({
      id,
      name: r.name,
      userCount: r.users.size
    }));
    socket.emit('rooms_list', list);
  });

  // --- Create room ---
  socket.on('create_room', ({ roomName, username, avatar }) => {
    const roomId = uuidv4().slice(0, 8).toUpperCase();
    const userInfo = { id: socket.id, username, avatar, joinedAt: Date.now() };

    rooms.set(roomId, { name: roomName, users: new Map([[socket.id, userInfo]]) });
    userRooms.set(socket.id, roomId);
    socket.join(roomId);

    socket.emit('room_joined', { roomId, ...getRoomInfo(roomId) });
    io.emit('rooms_updated', Array.from(rooms.entries()).map(([id, r]) => ({
      id, name: r.name, userCount: r.users.size
    })));

    console.log(`[Room] Created: ${roomId} "${roomName}" by ${username}`);
  });

  // --- Join room ---
  socket.on('join_room', ({ roomId, username, avatar }) => {
    const room = rooms.get(roomId);
    if (!room) {
      socket.emit('error', { message: 'Room not found' });
      return;
    }

    const userInfo = { id: socket.id, username, avatar, joinedAt: Date.now() };
    room.users.set(socket.id, userInfo);
    userRooms.set(socket.id, roomId);
    socket.join(roomId);

    socket.emit('room_joined', { roomId, ...getRoomInfo(roomId) });
    socket.to(roomId).emit('user_joined', userInfo);
    io.emit('rooms_updated', Array.from(rooms.entries()).map(([id, r]) => ({
      id, name: r.name, userCount: r.users.size
    })));

    console.log(`[Room] ${username} joined ${roomId}`);
  });

  // --- Send message ---
  socket.on('send_message', ({ content, type = 'text' }) => {
    const roomId = userRooms.get(socket.id);
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room) return;

    const user = room.users.get(socket.id);
    const message = {
      id: uuidv4(),
      senderId: socket.id,
      username: user?.username || 'Unknown',
      avatar: user?.avatar || '?',
      content,
      type,
      timestamp: Date.now()
    };

    io.to(roomId).emit('new_message', message);
  });

  // --- Typing indicator ---
  socket.on('typing', ({ isTyping }) => {
    const roomId = userRooms.get(socket.id);
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;
    const user = room.users.get(socket.id);
    socket.to(roomId).emit('user_typing', { userId: socket.id, username: user?.username, isTyping });
  });

  // --- WebRTC signaling ---
  socket.on('webrtc_offer', ({ targetId, offer }) => {
    io.to(targetId).emit('webrtc_offer', { fromId: socket.id, offer });
  });

  socket.on('webrtc_answer', ({ targetId, answer }) => {
    io.to(targetId).emit('webrtc_answer', { fromId: socket.id, answer });
  });

  socket.on('webrtc_ice', ({ targetId, candidate }) => {
    io.to(targetId).emit('webrtc_ice', { fromId: socket.id, candidate });
  });

  // --- Disconnect ---
  socket.on('disconnect', () => {
    const roomId = userRooms.get(socket.id);
    if (roomId) {
      const room = rooms.get(roomId);
      if (room) {
        const user = room.users.get(socket.id);
        room.users.delete(socket.id);
        socket.to(roomId).emit('user_left', { id: socket.id, username: user?.username });

        if (room.users.size === 0) {
          rooms.delete(roomId);
          console.log(`[Room] Deleted empty room: ${roomId}`);
        }

        io.emit('rooms_updated', Array.from(rooms.entries()).map(([id, r]) => ({
          id, name: r.name, userCount: r.users.size
        })));
      }
      userRooms.delete(socket.id);
    }
    console.log(`[-] Disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const ifaces = os.networkInterfaces();
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║         LocalChat Server Started     ║`);
  console.log(`╠══════════════════════════════════════╣`);
  console.log(`║  Local:   http://localhost:${PORT}       ║`);
  Object.entries(ifaces).forEach(([name, addrs]) => {
    addrs?.filter(a => a.family === 'IPv4' && !a.internal).forEach(a => {
      console.log(`║  Network: http://${a.address}:${PORT}  ║`);
    });
  });
  console.log(`╚══════════════════════════════════════╝`);
  console.log(`\n  Share the Network URL with others on the same WiFi!\n`);
});
