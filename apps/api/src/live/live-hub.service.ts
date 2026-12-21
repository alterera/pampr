import type { LiveEvents } from '@pampr/contracts';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { Response } from 'express';

/** Tabs one person can have open in a room. */
const MOST_PER_PERSON = 3;

interface Viewer {
  userId: string;
  res: Response;
}

/**
 * Who is in which live room right now, and the open connections to them. Kept in memory, which is right while the API
 * runs as one container (ARCHITECTURE.md). A viewer is a signed-in person with the room open, counted once.
 */
@Injectable()
export class LiveHub implements OnModuleDestroy {
  private readonly rooms = new Map<string, Set<Viewer>>();

  /** Keeps the connection open until they leave. */
  join(roomId: string, userId: string, res: Response) {
    const room = this.rooms.get(roomId) ?? new Set<Viewer>();
    this.rooms.set(roomId, room);
    const mine = [...room].filter((v) => v.userId === userId);
    for (const old of mine.slice(0, Math.max(0, mine.length - MOST_PER_PERSON + 1))) old.res.end();

    const viewer = { userId, res };
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    room.add(viewer);
    res.on('close', () => {
      room.delete(viewer);
      if (!room.size && this.rooms.get(roomId) === room) this.rooms.delete(roomId);
      this.count(roomId);
    });
    this.count(roomId);
  }

  viewers(roomId: string): number {
    return new Set([...(this.rooms.get(roomId) ?? [])].map((v) => v.userId)).size;
  }

  /** Rooms with someone in them. */
  open(): string[] {
    return [...this.rooms.keys()];
  }

  /** `data` can depend on who gets it. */
  send<E extends keyof LiveEvents>(roomId: string, event: E, data: LiveEvents[E] | ((userId: string) => LiveEvents[E])) {
    for (const v of this.rooms.get(roomId) ?? []) write(v.res, `event: ${event}\ndata: ${JSON.stringify(typeof data === 'function' ? data(v.userId) : data)}\n\n`);
  }

  /** A comment line, so proxies don't close a quiet connection. */
  ping(roomId: string) {
    for (const v of this.rooms.get(roomId) ?? []) write(v.res, ': ping\n\n');
  }

  close(roomId: string) {
    this.send(roomId, 'closed', {});
    for (const v of this.rooms.get(roomId) ?? []) v.res.end();
  }

  onModuleDestroy() {
    for (const room of this.rooms.values()) for (const v of room) v.res.end();
  }

  private count(roomId: string) {
    this.send(roomId, 'viewers', { viewers: this.viewers(roomId) });
  }
}

function write(res: Response, chunk: string) {
  if (!res.writableEnded && !res.destroyed) res.write(chunk);
}
