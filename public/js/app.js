// ============================================================
// LocalChat — Frontend App
// ============================================================

const AVATARS = [
  '🐺','🦊','🐼','🐨','🦁','🐯','🦋','🐸',
  '🦄','🐙','🦀','🐬','🦅','🦜','🐉','🌙',
  '⚡','🔥','🌊','🍀','🎭','🧩','🚀','🎯'
];

// State
let socket = null;
let myUsername = '';
let myAvatar = AVATARS[0];
let currentRoomId = null;
let currentRoomName = '';
let roomMembers = [];
let typingTimer = null;
let isTyping = false;
let typingUsers = new Map();

// ============================================================
// Utility
// ============================================================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function esc(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

// ============================================================
// Screen 1: Identity
// ============================================================
function initIdentityScreen() {
  const grid = document.getElementById('avatarGrid');
  AVATARS.forEach((em, i) => {
    const btn = document.createElement('button');
    btn.className = 'avatar-option' + (i === 0 ? ' selected' : '');
    btn.textContent = em;
    btn.setAttribute('aria-label', em);
    btn.addEventListener('click', () => {
      document.querySelectorAll('.avatar-option').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      myAvatar = em;
      const preview = document.getElementById('avatarPreview');
      preview.textContent = em;
      preview.classList.remove('pop');
      void preview.offsetWidth;
      preview.classList.add('pop');
    });
    grid.appendChild(btn);
  });

  const usernameInput = document.getElementById('usernameInput');
  const continueBtn   = document.getElementById('continueBtn');

  usernameInput.addEventListener('input', () => {
    continueBtn.disabled = usernameInput.value.trim().length < 1;
  });

  continueBtn.addEventListener('click', () => {
    const name = usernameInput.value.trim();
    if (!name) return;
    myUsername = name;
    connectSocket();
  });

  usernameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') continueBtn.click();
  });
}

// ============================================================
// Socket Connection
// ============================================================
function connectSocket() {
  const statusEl = document.getElementById('networkStatus');
  const dotEl    = document.querySelector('.net-dot');

  socket = io({ transports: ['websocket', 'polling'] });

  socket.on('connect', () => {
    dotEl.classList.add('connected');
    statusEl.textContent = 'Connected to local network ✓';
    showScreen('screen-lobby');
    initLobbyScreen();
    socket.emit('get_rooms');
  });

  socket.on('connect_error', () => {
    dotEl.classList.add('error');
    dotEl.classList.remove('connected');
    statusEl.textContent = 'Connection failed. Is the server running?';
  });

  socket.on('disconnect', () => {
    dotEl.classList.remove('connected');
    dotEl.classList.add('error');
    statusEl.textContent = 'Disconnected. Reconnecting…';
  });

  // Lobby events
  socket.on('rooms_list', renderRooms);
  socket.on('rooms_updated', renderRooms);

  // Room events
  socket.on('room_joined', onRoomJoined);
  socket.on('user_joined', onUserJoined);
  socket.on('user_left',   onUserLeft);
  socket.on('new_message', onNewMessage);
  socket.on('user_typing', onUserTyping);

  socket.on('error', ({ message }) => {
    alert('Error: ' + message);
  });
}

// ============================================================
// Screen 2: Lobby
// ============================================================
function initLobbyScreen() {
  // Set user info
  document.getElementById('myAvatarDisplay').textContent = myAvatar;
  document.getElementById('myNameDisplay').textContent = myUsername;

  // Share URL
  const urlEl = document.getElementById('shareUrl');
  urlEl.textContent = window.location.href;

  const copyBtn = document.getElementById('copyUrlBtn');
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      copyBtn.textContent = 'Copied!';
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
        copyBtn.classList.remove('copied');
      }, 2000);
    });
  });

  // Create room modal
  document.getElementById('openCreateRoomBtn').addEventListener('click', () => {
    document.getElementById('createRoomModal').classList.remove('hidden');
    document.getElementById('roomNameInput').focus();
  });
  document.getElementById('closeCreateRoomBtn').addEventListener('click', () => {
    document.getElementById('createRoomModal').classList.add('hidden');
  });
  document.getElementById('createRoomModal').addEventListener('click', e => {
    if (e.target === document.getElementById('createRoomModal'))
      document.getElementById('createRoomModal').classList.add('hidden');
  });

  document.getElementById('createRoomBtn').addEventListener('click', createRoom);
  document.getElementById('roomNameInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') createRoom();
  });

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', () => {
    if (socket) socket.disconnect();
    showScreen('screen-identity');
  });
}

function createRoom() {
  const nameInput = document.getElementById('roomNameInput');
  const name = nameInput.value.trim();
  if (!name) return;
  socket.emit('create_room', { roomName: name, username: myUsername, avatar: myAvatar });
  document.getElementById('createRoomModal').classList.add('hidden');
  nameInput.value = '';
}

function renderRooms(rooms) {
  const list = document.getElementById('roomsList');
  if (!rooms || rooms.length === 0) {
    list.innerHTML = '<div class="rooms-empty">No rooms yet. Create one!</div>';
    return;
  }
  list.innerHTML = rooms.map(r => `
    <div class="room-item" data-id="${esc(r.id)}">
      <div class="room-item-dot"></div>
      <div class="room-item-name">${esc(r.name)}</div>
      <div class="room-item-meta">${r.userCount} online</div>
    </div>
  `).join('');

  list.querySelectorAll('.room-item').forEach(el => {
    el.addEventListener('click', () => {
      const roomId = el.dataset.id;
      socket.emit('join_room', { roomId, username: myUsername, avatar: myAvatar });
    });
  });
}

// ============================================================
// Screen 3: Chat
// ============================================================
function onRoomJoined({ roomId, name, users }) {
  currentRoomId   = roomId;
  currentRoomName = name;
  roomMembers     = users || [];

  document.getElementById('chatRoomName').textContent = name;
  document.getElementById('roomIdTag').textContent    = roomId;

  updateMembersDisplay();

  // Clear messages
  const body = document.getElementById('chatBody');
  body.innerHTML = `
    <div class="chat-welcome" id="chatWelcome">
      <div class="welcome-icon">💬</div>
      <p>You've joined <strong>${esc(name)}</strong>. Say hello!</p>
    </div>`;

  showScreen('screen-chat');
  initChatScreen();
}

function initChatScreen() {
  const input   = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');
  const backBtn = document.getElementById('backToLobbyBtn');

  // Remove old listeners by cloning
  const newSend = sendBtn.cloneNode(true);
  sendBtn.parentNode.replaceChild(newSend, sendBtn);
  const newBack = backBtn.cloneNode(true);
  backBtn.parentNode.replaceChild(newBack, backBtn);
  const newInput = input.cloneNode(true);
  input.parentNode.replaceChild(newInput, input);

  const inp = document.getElementById('messageInput');
  const sb  = document.getElementById('sendBtn');
  const bb  = document.getElementById('backToLobbyBtn');

  function sendMessage() {
    const text = inp.value.trim();
    if (!text) return;
    socket.emit('send_message', { content: text, type: 'text' });
    inp.value = '';
    inp.style.height = 'auto';
    sendTyping(false);
  }

  sb.addEventListener('click', sendMessage);

  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Auto-resize textarea
  inp.addEventListener('input', () => {
    inp.style.height = 'auto';
    inp.style.height = Math.min(inp.scrollHeight, 140) + 'px';
    handleTyping();
  });

  bb.addEventListener('click', () => {
    currentRoomId = null;
    typingUsers.clear();
    showScreen('screen-lobby');
    socket.emit('get_rooms');
  });

  inp.focus();
}

function handleTyping() {
  if (!isTyping) {
    isTyping = true;
    sendTyping(true);
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    isTyping = false;
    sendTyping(false);
  }, 1500);
}

function sendTyping(state) {
  if (socket && currentRoomId) {
    socket.emit('typing', { isTyping: state });
  }
}

function onUserJoined(user) {
  if (!roomMembers.find(m => m.id === user.id)) {
    roomMembers.push(user);
  }
  updateMembersDisplay();
  appendSysMsg(`${user.avatar || ''} ${user.username} joined the room`);
}

function onUserLeft({ id, username }) {
  roomMembers = roomMembers.filter(m => m.id !== id);
  typingUsers.delete(id);
  updateMembersDisplay();
  updateTypingBar();
  appendSysMsg(`${username} left the room`);
}

function updateMembersDisplay() {
  const stack = document.getElementById('membersStack');
  const meta  = document.getElementById('chatRoomMeta');
  const show  = roomMembers.slice(0, 5);

  stack.innerHTML = show.map(u => `
    <div class="member-bubble" title="${esc(u.username)}">${esc(u.avatar || '?')}</div>
  `).join('');

  meta.textContent = `${roomMembers.length} member${roomMembers.length !== 1 ? 's' : ''}`;
}

function onNewMessage(msg) {
  const body = document.getElementById('chatBody');

  // Remove welcome msg
  const welcome = document.getElementById('chatWelcome');
  if (welcome) welcome.remove();

  const isSelf = msg.senderId === socket.id;
  const group  = document.createElement('div');
  group.className = `msg-group ${isSelf ? 'self' : 'other'}`;

  group.innerHTML = `
    <div class="msg-meta">
      <span class="msg-avatar">${esc(msg.avatar || '?')}</span>
      <span class="msg-name">${esc(msg.username)}</span>
      <span class="msg-time">${formatTime(msg.timestamp)}</span>
    </div>
    <div class="bubble">${esc(msg.content).replace(/\n/g,'<br>')}</div>
  `;

  body.appendChild(group);
  body.scrollTop = body.scrollHeight;
}

function appendSysMsg(text) {
  const body = document.getElementById('chatBody');
  if (!body) return;
  const el = document.createElement('div');
  el.className = 'sys-msg';
  el.textContent = text;
  body.appendChild(el);
  body.scrollTop = body.scrollHeight;
}

function onUserTyping({ userId, username, isTyping }) {
  if (isTyping) {
    typingUsers.set(userId, username);
  } else {
    typingUsers.delete(userId);
  }
  updateTypingBar();
}

function updateTypingBar() {
  const bar = document.getElementById('typingBar');
  if (!bar) return;
  const names = Array.from(typingUsers.values());
  if (names.length === 0) {
    bar.textContent = '';
  } else if (names.length === 1) {
    bar.textContent = `${names[0]} is typing…`;
  } else {
    bar.textContent = `${names.slice(0,-1).join(', ')} and ${names[names.length-1]} are typing…`;
  }
}

// ============================================================
// Init
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  initIdentityScreen();
  showScreen('screen-identity');
});
