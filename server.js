const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { WebSocketServer } = require('ws');

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const rooms = new Map();
// Heartbeat interval in ms
const HEARTBEAT_INTERVAL = 30000;

app.prepare().then(() => {
  const server = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  });

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, request) => {
    // Setup heartbeat for this connection
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    const params = new URL(request.url, `http://${request.headers.host}`).searchParams;
    const roomId = params.get('roomId');
    const peerId = params.get('peerId');

    if (!roomId || !peerId) {
      ws.close();
      return;
    }

    console.log(`Peer ${peerId} joined room ${roomId}`);

    if (!rooms.has(roomId)) {
      rooms.set(roomId, new Map());
    }

    const room = rooms.get(roomId);

    // If this peerId already exists, replace the previous connection cleanly
    const existing = room.get(peerId);
    if (existing && existing !== ws) {
      try {
        existing.close(1000, 'replaced by new connection');
      } catch {}
    }

    room.set(peerId, ws);

    // Broadcast updated peer list to all peers in the room
    const broadcastPeerList = () => {
      const peerIds = Array.from(room.keys());
      const peerListMessage = JSON.stringify({ type: 'peer-list', peers: peerIds });
      room.forEach((clientWs) => {
        if (clientWs.readyState === 1) {
          clientWs.send(peerListMessage);
        }
      });
    };

    // Send initial peer list to new peer
    broadcastPeerList();

    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        // Ignore client keepalive pings
        if (data && data.type === 'ping') return;
        
        // Broadcast to all other peers in the room
        room.forEach((clientWs, clientPeerId) => {
          if (clientPeerId !== peerId && clientWs.readyState === 1) {
            clientWs.send(JSON.stringify(data));
          }
        });
      } catch (error) {
        console.error('Error processing message:', error);
      }
    });

    ws.on('close', (code, reason) => {
      console.log(`Peer ${peerId} left room ${roomId} - Code: ${code}, Reason: ${reason || 'none'}`);
      room.delete(peerId);
      
      // Broadcast updated peer list after someone leaves
      if (room.size > 0) {
        broadcastPeerList();
      }
      
      if (room.size === 0) {
        rooms.delete(roomId);
      }
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for peer ${peerId}:`, error);
    });
  });

  // Server-level heartbeat to terminate dead connections
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      // @ts-ignore augment property
      if (ws.isAlive === false) {
        try {
          ws.terminate();
        } catch {}
        return;
      }
      // @ts-ignore augment property
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {}
    });
  }, HEARTBEAT_INTERVAL);

  server.on('upgrade', (request, socket, head) => {
    const { pathname } = parse(request.url, true);

    // Use a dedicated WS path to avoid clashing with Next API routes
    if (pathname === '/ws/signaling' || pathname === '/api/signaling') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  server.listen(port, (err) => {
    if (err) throw err;
    console.log(`> Ready on http://${hostname}:${port}`);
  });
  server.on('close', () => clearInterval(interval));
});
