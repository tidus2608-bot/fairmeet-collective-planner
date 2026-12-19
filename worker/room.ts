// One Durable Object per meetup. It holds the participants' WebSocket
// connections (with hibernation, so idle rooms cost nothing) and fans out two
// kinds of events: "changed" after any write to the meetup, so every open
// screen refetches, and "typing" for the chat typing indicator.

interface Attachment {
  userId: string;
  name: string;
}

export class MeetupRoom {
  constructor(private state: DurableObjectState, _env: Env) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/notify' && request.method === 'POST') {
      const event = await request.text();
      for (const ws of this.state.getWebSockets()) {
        try {
          ws.send(event);
        } catch {
          // a closed socket is dropped by the runtime
        }
      }
      return new Response(null, { status: 204 });
    }

    if (url.pathname === '/kick' && request.method === 'POST') {
      // Close one user's sockets (they left), or all of them (meetup deleted).
      // Code 4003 tells the client not to reconnect.
      const userId = url.searchParams.get('userId');
      const sockets = userId ? this.state.getWebSockets(userId) : this.state.getWebSockets();
      for (const ws of sockets) {
        try {
          ws.close(4003, 'removed');
        } catch {
          // already closed
        }
      }
      return new Response(null, { status: 204 });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }
    const userId = url.searchParams.get('userId') ?? '';
    const name = url.searchParams.get('name') ?? '';
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.state.acceptWebSocket(server, [userId]);
    server.serializeAttachment({ userId, name } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > 500) return;
    let data: { type?: string };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    if (data.type === 'ping') {
      ws.send('{"type":"pong"}');
      return;
    }
    if (data.type !== 'typing') return;
    const me = ws.deserializeAttachment() as Attachment | null;
    if (!me?.userId) return;
    const event = JSON.stringify({ type: 'typing', userId: me.userId, name: me.name });
    for (const other of this.state.getWebSockets()) {
      if (other === ws) continue;
      try {
        other.send(event);
      } catch {
        // ignore
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'closing');
    } catch {
      // already closed
    }
  }
}
