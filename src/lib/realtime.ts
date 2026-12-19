// One WebSocket per open meetup, shared by every component that listens.
// The Worker's Durable Object sends {type:"changed"} after any write and
// relays {type:"typing"} between participants. Reconnects with backoff.

export type RealtimeEvent =
  | { type: 'changed'; scope?: 'meetup' | 'chat' }
  | { type: 'typing'; userId: string; name: string }
  | { type: 'pong' };

type Listener = (e: RealtimeEvent) => void;

interface Room {
  ws: WebSocket | null;
  listeners: Set<Listener>;
  retry: number;
  timer: ReturnType<typeof setTimeout> | null;
  ping: ReturnType<typeof setInterval> | null;
  closed: boolean;
}

const rooms = new Map<string, Room>();

function connect(meetupId: string, room: Room) {
  if (room.closed) return;
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${window.location.host}/api/meetups/${meetupId}/ws`);
  room.ws = ws;
  ws.onopen = () => {
    // A reconnect may have missed events, so ask everyone to refetch.
    if (room.retry > 0) room.listeners.forEach((l) => l({ type: 'changed' }));
    room.retry = 0;
    room.ping = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('{"type":"ping"}');
    }, 30_000);
  };
  ws.onmessage = (msg) => {
    try {
      const event = JSON.parse(String(msg.data)) as RealtimeEvent;
      room.listeners.forEach((l) => l(event));
    } catch {
      // ignore malformed events
    }
  };
  ws.onclose = (event) => {
    if (room.ping) clearInterval(room.ping);
    room.ping = null;
    room.ws = null;
    if (room.closed) return;
    // 4003: the server removed us (we left the meetup, or it was deleted).
    if (event.code === 4003) {
      room.closed = true;
      if (rooms.get(meetupId) === room) rooms.delete(meetupId);
      room.listeners.forEach((l) => l({ type: 'changed' }));
      return;
    }
    const delay = Math.min(30_000, 1000 * 2 ** room.retry);
    room.retry += 1;
    room.timer = setTimeout(() => connect(meetupId, room), delay);
  };
}

export function subscribeMeetup(meetupId: string, listener: Listener): () => void {
  let room = rooms.get(meetupId);
  if (!room) {
    room = { ws: null, listeners: new Set(), retry: 0, timer: null, ping: null, closed: false };
    rooms.set(meetupId, room);
    connect(meetupId, room);
  }
  room.listeners.add(listener);
  const r = room;
  return () => {
    r.listeners.delete(listener);
    if (r.listeners.size === 0) {
      r.closed = true;
      if (r.timer) clearTimeout(r.timer);
      if (r.ping) clearInterval(r.ping);
      r.ws?.close();
      if (rooms.get(meetupId) === r) rooms.delete(meetupId);
    }
  };
}

export function sendTyping(meetupId: string) {
  const ws = rooms.get(meetupId)?.ws;
  if (ws && ws.readyState === WebSocket.OPEN) ws.send('{"type":"typing"}');
}
