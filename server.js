const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: process.env.PORT || 8080 });
const rooms = new Map(); // код -> { players, items }

const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const broadcast = (room, msg, exclude) => room.players.forEach((p, ws) => { if (ws !== exclude) send(ws, msg); });

wss.on('connection', (ws) => {
  const id = Math.random().toString(36).slice(2, 10);
  let code = null;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg) return;

    if (msg.t === 'create' || msg.t === 'join') {
      if (code) return;
      const c = String(msg.code || '').trim().toUpperCase();
      let room = rooms.get(c);
      if (!c) return send(ws, { t: 'error', msg: 'Введи код' });
      if (msg.t === 'join' && !room) return send(ws, { t: 'error', msg: 'Комната не найдена' });
      if (msg.t === 'create' && room) return send(ws, { t: 'error', msg: 'Такой код уже занят' });
      if (room && room.players.size >= 4) return send(ws, { t: 'error', msg: 'Комната заполнена' });
      if (!room) { room = { players: new Map(), items: new Map(), map: msg.map || 'city' }; rooms.set(c, room);
        if (Array.isArray(msg.items)) msg.items.slice(0, 300).forEach(i => room.items.set(i.uid, i)); }

      code = c;
      const me = { id, name: msg.name, emoji: msg.emoji, body: msg.body, comb: msg.comb, hat: msg.hat, x: 0, y: 0, z: 0, r: 0, a: 0 };
      send(ws, { t: 'joined', id, code: c, map: room.map, players: [...room.players.values()], items: [...room.items.values()] });
      room.players.set(ws, me);
      broadcast(room, { t: 'pj', p: me }, ws);
      return;
    }

    const room = rooms.get(code);
    if (!room) return;
    const me = room.players.get(ws);

    if (msg.t === 'p') {
      Object.assign(me, { x: msg.x, y: msg.y, z: msg.z, r: msg.r, a: msg.a });
      broadcast(room, { ...msg, id }, ws);
    } else if (msg.t === 'place') {
      if (room.items.size >= 300) return;
      room.items.set(msg.uid, { uid: msg.uid, id: msg.id, x: msg.x, z: msg.z, ry: msg.ry, s: msg.s });
      broadcast(room, msg, ws);
    } else if (msg.t === 'move') {
      const item = room.items.get(msg.uid);
      if (item) Object.assign(item, msg, { t: undefined, id: item.id });
      broadcast(room, msg, ws);
    }
  });

  ws.on('close', () => {
    const room = rooms.get(code);
    if (!room) return;
    room.players.delete(ws);
    if (room.players.size === 0) rooms.delete(code);
    else broadcast(room, { t: 'pl', id });
  });
});

console.log('Server running on port', process.env.PORT || 8080);
