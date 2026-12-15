const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: process.env.PORT || 8080 });
const rooms = new Map();

wss.on('connection', (ws) => {
  let roomCode = null;
  let playerId = Math.random().toString(36).slice(2, 10);
  let me = null;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }

    if (msg.t === 'create' || msg.t === 'join') {
      roomCode = msg.code.trim().toUpperCase();
      if (!rooms.has(roomCode)) rooms.set(roomCode, new Map());
      const room = rooms.get(roomCode);
      if (msg.t === 'join' && !room.has('__host')) {
        return ws.send(JSON.stringify({ t: 'error', msg: 'Комната не найдена' }));
      }
      if (room.size >= 4) return ws.send(JSON.stringify({ t: 'error', msg: 'Комната заполнена' }));
      if (msg.t === 'create') room.set('__host', true);

      me = {
        id: playerId,
        name: msg.name,
        emoji: msg.emoji,
        body: msg.body,
        comb: msg.comb,
        hat: msg.hat,
        x: 0, y: 0, z: 0, r: 0
      };
      room.set(playerId, ws);
      ws._me = me;
      ws.send(JSON.stringify({ t: 'joined', id: playerId, code: roomCode, map: msg.map || 'city' }));

      room.forEach((client, key) => {
        if (key !== '__host' && key !== playerId && client.readyState === 1) {
          ws.send(JSON.stringify({ t: 'pj', p: client._me }));
        }
      });
      broadcast(roomCode, { t: 'pj', p: me }, ws);
      return;
    }

    if (roomCode && rooms.has(roomCode)) {
      broadcast(roomCode, msg, ws);
    }
  });

  ws.on('close', () => {
    if (roomCode && rooms.has(roomCode)) {
      const room = rooms.get(roomCode);
      room.delete(playerId);
      if (room.size <= 1) rooms.delete(roomCode);
      else broadcast(roomCode, { t: 'pl', id: playerId });
    }
  });
});

function broadcast(code, msg, exclude) {
  const room = rooms.get(code);
  if (!room) return;
  const data = JSON.stringify(msg);
  room.forEach((client, key) => {
    if (key !== '__host' && client !== exclude && client.readyState === 1) {
      client.send(data);
    }
  });
}

console.log('Server running on port', process.env.PORT || 8080);
