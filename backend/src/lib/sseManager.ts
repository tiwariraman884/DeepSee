/**
 * DeepSea SSE (Server-Sent Events) Manager
 * ==========================================
 * Ye WebSocket ka simpler alternative hai — server se client ki taraf
 * ek-direction mein real-time data push karna.
 *
 * Sensor se data aata hai → ML detect karta hai → SSE se dashboard update hota hai
 * Total latency: typically < 50ms end-to-end
 *
 * Production mein ye Redis Pub/Sub ya Socket.io se replace ho sakta hai
 * for multi-server scaling (horizontal scaling ke liye).
 */

import type { Response } from "express";

/**
 * Hard ceiling on concurrent SSE clients per process.
 *
 * Each client holds a socket and a Response object open indefinitely. There was
 * no cap: an unauthenticated client could open /api/sensors/stream in a loop
 * until the process ran out of file descriptors or heap, taking the API down
 * with it. 200 is comfortably above the real dashboard's needs (one or two per
 * browser tab) and well below any descriptor limit.
 *
 * The route is unauthenticated by design (it is a public read-only feed), so the
 * cap — not authentication — is what bounds the resource here.
 */
export const MAX_SSE_CLIENTS = Number(process.env.MAX_SSE_CLIENTS ?? 200);

export interface SSEClient {
  id: string;
  res: Response;
  connectedAt: Date;
  lastPing: Date;
  /**
   * Session that opened this stream, when the endpoint is authenticated.
   *
   * Without this an SSE connection outlives the session that created it: the
   * revocation check runs only when the request is accepted, so a client that
   * connected before a logout or password change kept receiving events forever
   * on an already-open socket. See disconnectSessions().
   */
  jti?: string;
  userId?: string;
  ver?: number | null;
}

class SSEManager {
  private clients = new Map<string, SSEClient>();
  private clientCounter = 0;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  /** Lifetime broadcast() calls (telemetry for System Intelligence). */
  private broadcastCount = 0;

  constructor() {
    // Send heartbeat every 15s to keep connections alive (prevents nginx timeout).
    // unref()'d: it must never keep the process alive on its own — in production
    // the HTTP server holds the event loop, and in Jest it otherwise surfaces
    // as an open handle.
    this.heartbeatInterval = setInterval(() => {
      this.broadcast("heartbeat", { ts: new Date().toISOString(), clients: this.clients.size });
    }, 15000);
    this.heartbeatInterval.unref?.();
  }

  /** Register a new SSE client. Returns null when the connection cap is hit. */
  addClient(res: Response, session?: { jti?: string; userId?: string; ver?: number | null }): string | null {
    if (this.clients.size >= MAX_SSE_CLIENTS) {
      // Refuse BEFORE writing SSE headers so the caller can still send a real
      // HTTP status (a 200 with an immediate close looks like a working stream
      // to every EventSource client, which then retries forever).
      console.warn(
        `[SSE] Connection refused — cap of ${MAX_SSE_CLIENTS} reached (active: ${this.clients.size})`
      );
      return null;
    }

    const id = `sse-${++this.clientCounter}-${Date.now()}`;

    // SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");   // Nginx buffering off karo
    res.flushHeaders();

    const client: SSEClient = {
      id, res, connectedAt: new Date(), lastPing: new Date(),
      ...(session?.jti ? { jti: session.jti } : {}),
      ...(session?.userId ? { userId: session.userId } : {}),
      ...(session && "ver" in session ? { ver: session.ver } : {}),
    };
    this.clients.set(id, client);

    console.log(`[SSE] Client connected: ${id} (total: ${this.clients.size})`);

    // Send initial connection event
    this.sendToClient(client, "connected", {
      clientId: id,
      message: "DeepSea Guardian real-time stream connected",
      ts: new Date().toISOString(),
    });

    return id;
  }

  /**
   * Terminate every stream belonging to the given session(s).
   *
   * Called after a revocation or a session-version bump so that ALREADY-OPEN
   * connections stop immediately instead of streaming until the client happens
   * to reconnect. Matching is by `jti` (one token) or by `userId` (all of a
   * user's streams, used for password change/reset).
   */
  disconnectSessions(criteria: { jti?: string; userId?: string }): number {
    if (!criteria.jti && !criteria.userId) return 0;
    let closed = 0;
    for (const [id, client] of this.clients) {
      const matches =
        (criteria.jti && client.jti === criteria.jti) ||
        (criteria.userId && client.userId === criteria.userId);
      if (!matches) continue;
      try {
        // A `session_revoked` event lets the client stop retrying instead of
        // treating the close as a network blip and reconnecting in a loop.
        client.res.write(`event: session_revoked\ndata: ${JSON.stringify({ reason: "session_revoked" })}\n\n`);
        client.res.end();
      } catch { /* already gone */ }
      this.clients.delete(id);
      closed++;
    }
    if (closed > 0) {
      console.log(`[SSE] Disconnected ${closed} stream(s) for revoked session`);
    }
    return closed;
  }

  /** Remove a client (called on connection close) */
  removeClient(id: string): void {
    this.clients.delete(id);
    console.log(`[SSE] Client disconnected: ${id} (remaining: ${this.clients.size})`);
  }

  /** Send event to a specific client */
  private sendToClient(client: SSEClient, event: string, data: unknown): void {
    try {
      client.res.write(`event: ${event}\n`);
      client.res.write(`data: ${JSON.stringify(data)}\n\n`);
      client.lastPing = new Date();
    } catch {
      // Client disconnected mid-write — remove them
      this.clients.delete(client.id);
    }
  }

  /** Broadcast event to ALL connected clients (like Redis PUBLISH) */
  broadcast(event: string, data: unknown): void {
    this.broadcastCount++;
    if (this.clients.size === 0) return;

    const deadClients: string[] = [];

    for (const [id, client] of this.clients) {
      try {
        client.res.write(`event: ${event}\n`);
        client.res.write(`data: ${JSON.stringify(data)}\n\n`);
        client.lastPing = new Date();
      } catch {
        deadClients.push(id);
      }
    }

    // Clean up dead connections
    for (const id of deadClients) {
      this.clients.delete(id);
    }
  }

  /** Get manager statistics */
  getStats() {
    return {
      activeClients: this.clients.size,
      eventsBroadcast: this.broadcastCount,
      clients: Array.from(this.clients.values()).map(c => ({
        id: c.id,
        connectedAt: c.connectedAt,
        lastPing: c.lastPing,
      })),
    };
  }

  /**
   * Test/QA hook: stop the heartbeat interval so test processes can exit
   * gracefully (the 15s interval otherwise keeps the event loop alive).
   * Production never calls this — the singleton lives for the process lifetime.
   */
  shutdownForTests(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.clients.clear();
  }
}

// Singleton — ek hi instance pure server mein
export const sseManager = new SSEManager();
export default sseManager;
