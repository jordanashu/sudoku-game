import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  HttpError,
  assertTeacherToken,
  createRoom,
  finalizeRoomResults,
  getPublicRoomInfo,
  getResultsRoomPayload,
  getStudentRoomPayload,
  getTeacherActivitySummaries,
  getTeacherHistoryByUid,
  getTeacherRoomPayload,
  joinRoomAsStudent,
  listActiveRoomsForExpiryCheck,
  logStudentActivityEvent,
  restoreRoomByTeacher,
  softDeleteRoomByTeacher,
  submitStudentBoardMove,
  updateParticipantActivityReview,
  updateRoomStatusByTeacher,
  updateStudentActivityDuration,
  updateStudentFullscreenState,
} from './src/db/rooms.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { ACTIVITY_TYPES } from './src/lib/activity.ts';
import { isValidRoomCode } from './src/lib/format.ts';
import type { WsServerMessage } from './src/lib/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Baseline security headers (omitting X-Frame-Options to preserve iframe embedding)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Bounded sliding-window in-memory rate limiter (no external dependency needed)
interface RateBucket {
  timestamps: number[];
  windowMs: number;
  expiresAt: number;
}
const MAX_RATE_BUCKETS = 10_000;
const rateBuckets = new Map<string, RateBucket>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(key);
  const active = existing
    ? existing.timestamps.filter((ts) => now - ts < windowMs)
    : [];
  if (active.length >= maxRequests) {
    return false;
  }
  if (!existing && rateBuckets.size >= MAX_RATE_BUCKETS) {
    // Evict oldest entry to prevent unbounded memory growth
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
  }
  active.push(now);
  rateBuckets.set(key, {
    timestamps: active,
    windowMs,
    expiresAt: now + windowMs,
  });
  return true;
}

function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    if (!checkRateLimit(key, maxRequests, windowMs)) {
      res.status(429).json({ error: 'Too many requests. Please slow down briefly.' });
      return;
    }
    next();
  };
}

// Periodic cleanup of expired rate limit buckets using each bucket's own window
setInterval(() => {
  const now = Date.now();
  for (const [k, bucket] of rateBuckets.entries()) {
    const active = bucket.timestamps.filter((ts) => now - ts < bucket.windowMs);
    if (active.length === 0) rateBuckets.delete(k);
    else {
      bucket.timestamps = active;
      bucket.expiresAt = Math.max(...active) + bucket.windowMs;
    }
  }
}, 60_000).unref();

// --- WebSocket Room Channels ---
interface ClientMeta {
  ws: WebSocket;
  roomCode: string;
  role: 'teacher' | 'student' | 'viewer';
}

const roomChannels = new Map<string, Set<ClientMeta>>();
const activeRoomDeadlines = new Map<string, number>();

function trackActiveRoom(roomCode: string, gameStatus: string, endTimeIso: string | null) {
  if (gameStatus === 'active' && endTimeIso) {
    activeRoomDeadlines.set(roomCode, new Date(endTimeIso).getTime());
  } else {
    activeRoomDeadlines.delete(roomCode);
  }
}

function broadcastToRoom(
  roomCode: string,
  message: WsServerMessage,
  roles?: Array<ClientMeta['role']>,
) {
  const clients = roomChannels.get(roomCode);
  if (!clients || clients.size === 0) return;
  const raw = JSON.stringify(message);
  for (const client of clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (roles && !roles.includes(client.role)) continue;
    client.ws.send(raw);
  }
}

// Hydrate active room deadlines once at startup lazily without crashing on missing tables
setTimeout(async () => {
  try {
    const active = await listActiveRoomsForExpiryCheck();
    for (const r of active) {
      if (r.endTime) {
        activeRoomDeadlines.set(r.roomCode, r.endTime.getTime());
      }
    }
  } catch {
    // Non-fatal
  }
}, 3000).unref();

// Authoritative server timer sweep: only queries DB when a tracked room expires!
setInterval(async () => {
  const now = Date.now();
  for (const [roomCode, deadlineMs] of activeRoomDeadlines.entries()) {
    if (now >= deadlineMs) {
      activeRoomDeadlines.delete(roomCode);
      try {
        const finalized = await finalizeRoomResults(roomCode, 'ended', {
          endedReason: 'time_expired',
        });
        if (finalized.changed) {
          broadcastToRoom(roomCode, {
            type: 'room:ended',
            room: finalized.room,
            results: finalized.results,
          });
        }
      } catch (err) {
        console.error('Auto-finalize sweep failed for room', roomCode, err);
      }
    }
  }
}, 1000).unref();

// --- Input Schemas ---
const createRoomSchema = z.object({
  teacherName: z.string().max(80).optional().default(''),
  schoolName: z.string().max(120).optional().default(''),
  gameTitle: z.string().trim().min(2, 'Please enter a game title.').max(120),
  className: z.string().max(80).optional().default(''),
  difficulty: z.enum(['easy', 'medium', 'hard', 'expert']),
  durationMinutes: z.number().min(1).max(120),
  maxParticipants: z.number().int().min(2).max(500).default(100),
  allowLateJoin: z.boolean().default(true),
  leaderboardVisible: z.boolean().default(true),
  allowPause: z.boolean().default(true),
  disableRightClick: z.boolean().default(true),
  disableCopyPaste: z.boolean().default(true),
  monitorRightClick: z.boolean().default(true),
  monitorTabSwitch: z.boolean().default(true),
  monitorWindowFocus: z.boolean().default(true),
  monitorWindowResize: z.boolean().default(true),
  fullscreenMode: z.boolean().default(true),
  realtimeAlerts: z.boolean().default(true),
  startImmediately: z.boolean().default(false),
});

const joinRoomSchema = z.object({
  studentName: z.string().trim().min(2, 'Student full name is required.').max(80),
  className: z.string().max(80).optional().default(''),
});

const roomActionSchema = z.object({
  action: z.enum(['start', 'pause', 'resume', 'end', 'close']),
});

const moveSchema = z.object({
  cellIndex: z.number().int().min(0).max(80).nullable().optional(),
  value: z.number().int().min(0).max(9).nullable().optional(),
  resetAll: z.boolean().optional().default(false),
});

const activityLogSchema = z.object({
  eventType: z.enum(ACTIVITY_TYPES),
  durationMs: z.number().finite().min(0).max(7_200_000).nullable().optional(),
  details: z.string().max(120).optional().default(''),
});

const activityReviewSchema = z.object({
  reviewStatus: z.enum(['auto', 'normal', 'review', 'cleared']),
});

function readBearer(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice('Bearer '.length).trim();
}

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof HttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (error instanceof z.ZodError) {
    const first = error.issues[0]?.message || 'Invalid input.';
    res.status(400).json({ error: first });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

// --- API Routes ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', serverNow: new Date().toISOString() });
});

app.post(
  '/api/rooms',
  rateLimit('create_room', 20, 60_000),
  optionalAuth,
  async (req: AuthRequest, res) => {
    try {
      const data = createRoomSchema.parse(req.body);
      const durationSeconds = Math.round(data.durationMinutes * 60);
      const created = await createRoom({
        teacherUid: req.user?.uid ?? null,
        teacherEmail: req.user?.email ?? null,
        teacherName: data.teacherName,
        schoolName: data.schoolName,
        gameTitle: data.gameTitle,
        className: data.className,
        difficulty: data.difficulty,
        durationSeconds,
        maxParticipants: data.maxParticipants,
        allowLateJoin: data.allowLateJoin,
        leaderboardVisible: data.leaderboardVisible,
        allowPause: data.allowPause,
        disableRightClick: data.disableRightClick,
        disableCopyPaste: data.disableCopyPaste,
        monitorRightClick: data.monitorRightClick,
        monitorTabSwitch: data.monitorTabSwitch,
        monitorWindowFocus: data.monitorWindowFocus,
        monitorWindowResize: data.monitorWindowResize,
        fullscreenMode: data.fullscreenMode,
        realtimeAlerts: data.realtimeAlerts,
        startImmediately: data.startImmediately,
      });
      trackActiveRoom(created.room.roomCode, created.room.gameStatus, created.room.endTime);
      res.status(201).json(created);
    } catch (error) {
      handleRouteError(res, error, 'Could not create room.');
    }
  },
);

app.get('/api/rooms/:code', rateLimit('room_info', 120, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const room = await getPublicRoomInfo(code);
    trackActiveRoom(room.roomCode, room.gameStatus, room.endTime);
    res.json({ room });
  } catch (error) {
    handleRouteError(res, error, 'Could not load room info.');
  }
});

app.get('/api/rooms/:code/teacher', rateLimit('teacher_read', 90, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const teacherToken = readBearer(req);
    const payload = await getTeacherRoomPayload(code, teacherToken);
    trackActiveRoom(payload.room.roomCode, payload.room.gameStatus, payload.room.endTime);
    res.json(payload);
  } catch (error) {
    handleRouteError(res, error, 'Could not load teacher dashboard.');
  }
});

app.post('/api/rooms/:code/control', rateLimit('teacher_control', 40, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const teacherToken = readBearer(req);
    const { action } = roomActionSchema.parse(req.body);
    const result = await updateRoomStatusByTeacher(code, teacherToken, action);
    trackActiveRoom(result.room.roomCode, result.room.gameStatus, result.room.endTime);

    if (action === 'end' || action === 'close') {
      broadcastToRoom(code, {
        type: 'room:ended',
        room: result.room,
        results: result.results ?? [],
      });
    } else {
      broadcastToRoom(code, {
        type: 'room:state',
        room: result.room,
      });
      broadcastToRoom(
        code,
        {
          type: 'participants:snapshot',
          participants: result.participants,
        },
        ['teacher'],
      );
    }

    res.json(result);
  } catch (error) {
    handleRouteError(res, error, 'Could not update room state.');
  }
});

app.post(
  '/api/rooms/:code/join',
  rateLimit('join_room', 60, 60_000),
  async (req, res) => {
    try {
      const code = req.params.code.trim();
      if (!isValidRoomCode(code)) {
        throw new HttpError(400, 'Room code must be 6 digits.');
      }
      const data = joinRoomSchema.parse(req.body);
      const joined = await joinRoomAsStudent(code, data.studentName, data.className);
      trackActiveRoom(
        joined.payload.room.roomCode,
        joined.payload.room.gameStatus,
        joined.payload.room.endTime,
      );

      broadcastToRoom(code, {
        type: 'room:state',
        room: joined.payload.room,
      });
      broadcastToRoom(
        code,
        {
          type: 'participant:updated',
          participant: joined.liveRow,
          counts: {
            totalJoined: joined.payload.room.totalJoined,
            activeCount: joined.payload.room.activeCount,
            completedCount: joined.payload.room.completedCount,
            playingCount: joined.payload.room.playingCount,
          },
        },
        ['teacher'],
      );

      res.status(201).json(joined);
    } catch (error) {
      handleRouteError(res, error, 'Could not join room.');
    }
  },
);

app.get('/api/rooms/:code/student', rateLimit('student_read', 120, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const token = readBearer(req);
    const payload = await getStudentRoomPayload(code, token);
    trackActiveRoom(payload.room.roomCode, payload.room.gameStatus, payload.room.endTime);
    res.json(payload);
  } catch (error) {
    handleRouteError(res, error, 'Could not load student game state.');
  }
});

app.post(
  '/api/rooms/:code/move',
  rateLimit('move', 240, 60_000),
  async (req, res) => {
    try {
      const code = req.params.code.trim();
      if (!isValidRoomCode(code)) {
        throw new HttpError(400, 'Room code must be 6 digits.');
      }
      const token = readBearer(req);
      const data = moveSchema.parse(req.body);
      const moved = await submitStudentBoardMove(
        code,
        token,
        data.cellIndex ?? null,
        data.value ?? null,
        data.resetAll,
      );

      broadcastToRoom(
        code,
        {
          type: 'participant:updated',
          participant: moved.liveRow,
          counts: {
            totalJoined: moved.roomSummary.totalJoined,
            activeCount: moved.roomSummary.activeCount,
            completedCount: moved.roomSummary.completedCount,
            playingCount: moved.roomSummary.playingCount,
          },
        },
        ['teacher'],
      );

      if (moved.autoEnded) {
        activeRoomDeadlines.delete(code);
        broadcastToRoom(code, {
          type: 'room:ended',
          room: moved.roomSummary,
          results: moved.leaderboard,
        });
      } else {
        if (moved.roomSummary.leaderboardVisible || moved.justCompleted) {
          broadcastToRoom(
            code,
            {
              type: 'leaderboard:updated',
              leaderboard: moved.leaderboard,
            },
            moved.roomSummary.leaderboardVisible ? undefined : ['teacher'],
          );
        }

        if (moved.justCompleted) {
          broadcastToRoom(code, {
            type: 'room:state',
            room: moved.roomSummary,
          });
        }
      }

      res.json(moved.payload);
    } catch (error) {
      handleRouteError(res, error, 'Could not save move.');
    }
  },
);

app.get('/api/rooms/:code/results', rateLimit('results_read', 90, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const payload = await getResultsRoomPayload(code);
    res.json(payload);
  } catch (error) {
    handleRouteError(res, error, 'Could not load final results.');
  }
});

// Anti-cheating monitoring: student activity ingestion (rate-limited, teacher-only broadcast)
app.post(
  '/api/rooms/:code/activity',
  rateLimit('activity_log', 60, 60_000),
  async (req, res) => {
    try {
      const code = req.params.code.trim();
      if (!isValidRoomCode(code)) {
        throw new HttpError(400, 'Room code must be 6 digits.');
      }
      const token = readBearer(req);
      const data = activityLogSchema.parse(req.body);
      const result = await logStudentActivityEvent(
        code,
        token,
        data.eventType,
        data.durationMs ?? null,
        data.details,
      );

      if (result.recorded && result.event && result.summary) {
        broadcastToRoom(
          code,
          {
            type: 'activity:logged',
            event: result.event,
            summary: result.summary,
          },
          ['teacher'],
        );
      }

      res.status(result.recorded ? 201 : 200).json({
        recorded: result.recorded,
        eventId: result.event?.id ?? null,
      });
    } catch (error) {
      handleRouteError(res, error, 'Could not record activity event.');
    }
  },
);

const activityDurationSchema = z.object({
  durationMs: z.number().finite().min(0).max(7_200_000),
});

app.patch(
  '/api/rooms/:code/activity/:eventId/duration',
  rateLimit('activity_duration', 60, 60_000),
  async (req, res) => {
    try {
      const code = req.params.code.trim();
      if (!isValidRoomCode(code)) {
        throw new HttpError(400, 'Room code must be 6 digits.');
      }
      const eventId = Number(req.params.eventId);
      if (!Number.isInteger(eventId) || eventId <= 0) {
        throw new HttpError(400, 'Invalid event ID.');
      }
      const token = readBearer(req);
      const { durationMs } = activityDurationSchema.parse(req.body);
      const result = await updateStudentActivityDuration(code, token, eventId, durationMs);
      if (result.updated && result.event && result.summary) {
        broadcastToRoom(
          code,
          {
            type: 'activity:logged',
            event: result.event,
            summary: result.summary,
          },
          ['teacher'],
        );
      }
      res.json({ updated: result.updated });
    } catch (error) {
      handleRouteError(res, error, 'Could not update activity duration.');
    }
  },
);

const fullscreenStateSchema = z.object({
  inFullscreen: z.boolean(),
});

app.patch(
  '/api/rooms/:code/fullscreen',
  rateLimit('fullscreen_state', 60, 60_000),
  async (req, res) => {
    try {
      const code = req.params.code.trim();
      if (!isValidRoomCode(code)) {
        throw new HttpError(400, 'Room code must be 6 digits.');
      }
      const token = readBearer(req);
      const { inFullscreen } = fullscreenStateSchema.parse(req.body);
      const result = await updateStudentFullscreenState(code, token, inFullscreen);
      if (result.updated && result.summary) {
        broadcastToRoom(
          code,
          {
            type: 'fullscreen:updated',
            participantId: result.participantId,
            inFullscreen,
            summary: result.summary,
          },
          ['teacher'],
        );
      }
      res.json({ ok: true, inFullscreen });
    } catch (error) {
      handleRouteError(res, error, 'Could not update fullscreen status.');
    }
  },
);

// Anti-cheating monitoring: authorized teacher report retrieval
app.get('/api/rooms/:code/activity', rateLimit('activity_read', 90, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const teacherToken = readBearer(req);
    const payload = await getTeacherActivitySummaries(code, teacherToken);
    res.json(payload);
  } catch (error) {
    handleRouteError(res, error, 'Could not load activity monitoring report.');
  }
});

// Anti-cheating monitoring: authorized teacher review status update
app.patch('/api/rooms/:code/activity/:participantId/review', rateLimit('activity_review', 60, 60_000), async (req, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const participantId = Number(req.params.participantId);
    if (!Number.isInteger(participantId) || participantId <= 0) {
      throw new HttpError(400, 'Invalid participant ID.');
    }
    const teacherToken = readBearer(req);
    const { reviewStatus } = activityReviewSchema.parse(req.body);
    const summary = await updateParticipantActivityReview(
      code,
      teacherToken,
      participantId,
      reviewStatus,
    );

    broadcastToRoom(
      code,
      {
        type: 'activity:review_updated',
        participantId,
        reviewStatus,
        summary,
      },
      ['teacher'],
    );

    res.json({ summary });
  } catch (error) {
    handleRouteError(res, error, 'Could not update teacher review status.');
  }
});

app.get('/api/teacher/history', rateLimit('history_read', 60, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    const history = await getTeacherHistoryByUid(req.user!.uid);
    res.json({ rooms: history });
  } catch (error) {
    handleRouteError(res, error, 'Could not load teacher room history.');
  }
});

app.delete('/api/teacher/history/:code', rateLimit('history_delete', 30, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const deleted = await softDeleteRoomByTeacher(code, req.user!.uid);
    activeRoomDeadlines.delete(code);
    res.json({ ok: true, ...deleted });
  } catch (error) {
    handleRouteError(res, error, 'Could not delete classroom game history.');
  }
});

app.post('/api/teacher/history/:code/restore', rateLimit('history_restore', 30, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    const code = req.params.code.trim();
    if (!isValidRoomCode(code)) {
      throw new HttpError(400, 'Room code must be 6 digits.');
    }
    const restored = await restoreRoomByTeacher(code, req.user!.uid);
    res.json({ ok: true, ...restored });
  } catch (error) {
    handleRouteError(res, error, 'Could not restore classroom game history.');
  }
});

// --- Server Boot with Vite Middleware in Dev ---
const httpServer = http.createServer(app);
const MAX_WS_PER_IP = 150;
const wsCountsByIp = new Map<string, number>();

function isAllowedWsOrigin(req: http.IncomingMessage): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader) return true; // Non-browser clients / same-origin probes
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (!rawHost) return false;
    return originHost === rawHost;
  } catch {
    return false;
  }
}

const wss = new WebSocketServer({
  server: httpServer,
  path: '/ws',
  maxPayload: 16 * 1024,
});

wss.on('connection', async (ws, req) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const clientIp = forwarded || req.socket.remoteAddress || 'unknown';
  let meta: ClientMeta | null = null;
  let countedIp = false;

  const releaseIpSlot = () => {
    if (!countedIp) return;
    countedIp = false;
    const next = (wsCountsByIp.get(clientIp) ?? 1) - 1;
    if (next <= 0) wsCountsByIp.delete(clientIp);
    else wsCountsByIp.set(clientIp, next);
  };

  try {
    if (!isAllowedWsOrigin(req)) {
      ws.close(1008, 'Forbidden origin');
      return;
    }
    if (!checkRateLimit(`ws_connect:${clientIp}`, 60, 60_000)) {
      ws.close(1008, 'Too many connections');
      return;
    }
    const activeForIp = wsCountsByIp.get(clientIp) ?? 0;
    if (activeForIp >= MAX_WS_PER_IP) {
      ws.close(1008, 'Connection limit reached');
      return;
    }
    wsCountsByIp.set(clientIp, activeForIp + 1);
    countedIp = true;

    const url = new URL(req.url ?? '/ws', 'http://localhost:3000');
    const roomCode = (url.searchParams.get('room') ?? '').trim();
    const roleParam = url.searchParams.get('role') ?? 'viewer';
    const token = (url.searchParams.get('token') ?? '').trim();

    if (!isValidRoomCode(roomCode)) {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid room code.' }));
      ws.close(1008, 'Invalid room code');
      releaseIpSlot();
      return;
    }

    let role: ClientMeta['role'] = 'viewer';
    if (roleParam === 'teacher') {
      await assertTeacherToken(roomCode, token);
      role = 'teacher';
    } else if (roleParam === 'student') {
      await getStudentRoomPayload(roomCode, token);
      role = 'student';
    }

    meta = { ws, roomCode, role };
    let set = roomChannels.get(roomCode);
    if (!set) {
      set = new Set();
      roomChannels.set(roomCode, set);
    }
    set.add(meta);

    // Send initial authoritative room snapshot
    const roomInfo = await getPublicRoomInfo(roomCode);
    ws.send(JSON.stringify({ type: 'room:state', room: roomInfo }));
  } catch (err) {
    releaseIpSlot();
    const msg = err instanceof HttpError ? err.message : 'Unable to connect to room channel.';
    try {
      ws.send(JSON.stringify({ type: 'error', message: msg }));
      ws.close(1008, msg);
    } catch {
      // Ignore closed socket
    }
    return;
  }

  ws.on('close', () => {
    releaseIpSlot();
    if (!meta) return;
    const set = roomChannels.get(meta.roomCode);
    if (set) {
      set.delete(meta);
      if (set.size === 0) roomChannels.delete(meta.roomCode);
    }
  });

  ws.on('error', () => {
    releaseIpSlot();
    if (!meta) return;
    const set = roomChannels.get(meta.roomCode);
    if (set) {
      set.delete(meta);
      if (set.size === 0) roomChannels.delete(meta.roomCode);
    }
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { dotfiles: 'ignore' }));
      app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Sudoku Classroom Challenge server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
