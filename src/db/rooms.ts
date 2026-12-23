import crypto from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import { gameAttempts, gameResults, participants, rooms, users } from './schema.ts';
import {
  evaluateBoard,
  generateSudoku,
  rankParticipants,
  sanitizeBoardAgainstPuzzle,
  type Difficulty,
} from '../lib/sudoku.ts';
import type {
  EndedReason,
  GameStatus,
  LeaderboardEntry,
  LiveParticipantRow,
  ParticipantStatus,
  PublicRoomSummary,
  ResultsRoomPayload,
  StudentRoomPayload,
  TeacherHistoryItem,
  TeacherRoomPayload,
} from '../lib/types.ts';

export class HttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function verifyTokenHash(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseBoard(jsonStr: string): number[] {
  try {
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed) && parsed.length === 81) {
      return parsed.map((n) => (Number.isInteger(n) && n >= 0 && n <= 9 ? n : 0));
    }
  } catch {
    // Fallback empty board if malformed
  }
  return Array<number>(81).fill(0);
}

function toPublicSummary(
  room: typeof rooms.$inferSelect,
  rows: Array<{ status: string }>,
): PublicRoomSummary {
  const totalJoined = rows.length;
  const completedCount = rows.filter((r) => r.status === 'completed').length;
  const playingCount = rows.filter((r) => r.status === 'playing').length;
  const activeCount = rows.filter(
    (r) => r.status === 'waiting' || r.status === 'playing' || r.status === 'completed',
  ).length;

  return {
    id: room.id,
    roomCode: room.roomCode,
    teacherName: room.teacherName,
    schoolName: room.schoolName,
    gameTitle: room.gameTitle,
    className: room.className,
    difficulty: room.difficulty as Difficulty,
    durationSeconds: room.durationSeconds,
    maxParticipants: room.maxParticipants,
    allowLateJoin: room.allowLateJoin,
    leaderboardVisible: room.leaderboardVisible,
    allowPause: room.allowPause,
    gameStatus: room.gameStatus as GameStatus,
    startTime: room.startTime ? room.startTime.toISOString() : null,
    endTime: room.endTime ? room.endTime.toISOString() : null,
    pausedRemainingMs: room.pausedRemainingMs,
    endedAt: room.endedAt ? room.endedAt.toISOString() : null,
    endedReason: (room.endedReason as EndedReason | null) ?? null,
    winnerName: room.winnerName ?? null,
    createdAt: room.createdAt.toISOString(),
    serverNow: new Date().toISOString(),
    totalJoined,
    activeCount,
    completedCount,
    playingCount,
  };
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const [row] = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again.', { cause: error });
  }
}

export interface CreateRoomInput {
  teacherUid?: string | null;
  teacherEmail?: string | null;
  teacherName?: string;
  schoolName?: string;
  gameTitle: string;
  className?: string;
  difficulty: Difficulty;
  durationSeconds: number;
  maxParticipants: number;
  allowLateJoin: boolean;
  leaderboardVisible: boolean;
  allowPause: boolean;
  startImmediately: boolean;
}

export async function createRoom(input: CreateRoomInput): Promise<{
  room: PublicRoomSummary;
  teacherToken: string;
  puzzle: number[];
}> {
  try {
    if (input.teacherUid && input.teacherEmail) {
      await getOrCreateUser(input.teacherUid, input.teacherEmail);
    }

    const generated = generateSudoku(input.difficulty);
    const teacherToken = generateOpaqueToken();
    const teacherTokenHash = hashToken(teacherToken);

    const now = new Date();
    const startTime = input.startImmediately ? now : null;
    const endTime = input.startImmediately
      ? new Date(now.getTime() + input.durationSeconds * 1000)
      : null;

    let createdRoom: typeof rooms.$inferSelect | null = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateSixDigitCode();
      try {
        const [inserted] = await db
          .insert(rooms)
          .values({
            roomCode: code,
            teacherUid: input.teacherUid ?? null,
            teacherTokenHash,
            teacherName: (input.teacherName ?? '').trim(),
            schoolName: (input.schoolName ?? '').trim(),
            gameTitle: input.gameTitle.trim(),
            className: (input.className ?? '').trim(),
            difficulty: input.difficulty,
            durationSeconds: input.durationSeconds,
            maxParticipants: input.maxParticipants,
            allowLateJoin: input.allowLateJoin,
            leaderboardVisible: input.leaderboardVisible,
            allowPause: input.allowPause,
            gameStatus: input.startImmediately ? 'active' : 'waiting',
            puzzleData: JSON.stringify(generated.puzzle),
            solutionData: JSON.stringify(generated.solution),
            startTime,
            endTime,
          })
          .returning();
        createdRoom = inserted;
        break;
      } catch (err: unknown) {
        const pgErr = err as { code?: string; cause?: { code?: string } };
        const codeErr = pgErr?.code ?? pgErr?.cause?.code;
        if (codeErr === '23505') continue;
        throw err;
      }
    }

    if (!createdRoom) {
      throw new HttpError(500, 'Could not allocate a unique room code. Please try again.');
    }

    return {
      room: toPublicSummary(createdRoom, []),
      teacherToken,
      puzzle: generated.puzzle,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database createRoom failed:', error);
    throw new Error('Could not create room. Please try again.', { cause: error });
  }
}

async function getRoomRowByCode(roomCode: string) {
  const [room] = await db
    .select()
    .from(rooms)
    .where(and(eq(rooms.roomCode, roomCode), isNull(rooms.deletedAt)))
    .limit(1);
  if (!room) {
    throw new HttpError(404, 'Room not found. Please verify the 6-digit code.');
  }
  return room;
}

async function fetchLiveParticipantRows(roomId: number): Promise<LiveParticipantRow[]> {
  const rows = await db
    .select({
      participantId: participants.id,
      studentName: participants.studentName,
      className: participants.className,
      status: participants.status,
      joinedAt: participants.joinedAt,
      score: gameAttempts.score,
      correctEntries: gameAttempts.correctEntries,
      incorrectEntries: gameAttempts.incorrectEntries,
      totalMistakes: gameAttempts.totalMistakes,
      totalEditable: gameAttempts.totalEditable,
      completionTimeSec: gameAttempts.completionTimeSec,
      completedAt: gameAttempts.completedAt,
    })
    .from(participants)
    .leftJoin(gameAttempts, eq(gameAttempts.participantId, participants.id))
    .where(eq(participants.roomId, roomId))
    .orderBy(asc(participants.joinedAt));

  return rows.map((r) => {
    const correct = r.correctEntries ?? 0;
    const incorrect = r.incorrectEntries ?? 0;
    const mistakes = r.totalMistakes ?? 0;
    const denom = Math.max(1, correct + Math.max(incorrect, mistakes));
    const accuracy =
      correct + incorrect === 0 && mistakes === 0
        ? 0
        : Math.round((correct / denom) * 100);

    return {
      participantId: r.participantId,
      studentName: r.studentName,
      className: r.className,
      status: r.status as ParticipantStatus,
      joinedAt: r.joinedAt.toISOString(),
      score: r.score ?? 0,
      correctEntries: correct,
      incorrectEntries: incorrect,
      totalMistakes: mistakes,
      totalEditable: r.totalEditable ?? 0,
      completionTimeSec: r.completionTimeSec ?? null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      accuracy,
    };
  });
}

async function buildLiveLeaderboard(roomId: number): Promise<LeaderboardEntry[]> {
  const rows = await fetchLiveParticipantRows(roomId);
  const rankable = rows.map((r) => ({
    participantId: r.participantId,
    studentName: r.studentName,
    className: r.className,
    status: (r.status === 'completed' ? 'completed' : 'incomplete') as 'completed' | 'incomplete',
    completionTimeSec: r.completionTimeSec,
    incorrectEntries: r.incorrectEntries,
    totalMistakes: r.totalMistakes,
    correctEntries: r.correctEntries,
    totalEditable: r.totalEditable,
    score: r.score,
    accuracy: r.accuracy,
  }));
  return rankParticipants(rankable);
}

async function fetchStoredResults(roomId: number): Promise<LeaderboardEntry[]> {
  const rows = await db
    .select({
      rank: gameResults.rank,
      participantId: gameResults.participantId,
      studentName: participants.studentName,
      className: participants.className,
      status: gameResults.status,
      completionTimeSec: gameResults.completionTimeSec,
      incorrectEntries: gameResults.incorrectEntries,
      totalMistakes: gameResults.totalMistakes,
      correctEntries: gameResults.correctEntries,
      totalEditable: gameResults.totalEditable,
      accuracy: gameResults.accuracy,
      score: gameResults.score,
    })
    .from(gameResults)
    .innerJoin(participants, eq(participants.id, gameResults.participantId))
    .where(eq(gameResults.roomId, roomId))
    .orderBy(asc(gameResults.rank));

  return rows.map((r) => ({
    ...r,
    status: r.status === 'completed' ? 'completed' : 'incomplete',
  }));
}

export async function finalizeRoomResults(
  roomCode: string,
  nextStatus: 'ended' | 'closed' = 'ended',
  options?: {
    endedReason?: EndedReason;
    winnerName?: string | null;
  },
): Promise<{
  room: PublicRoomSummary;
  results: LeaderboardEntry[];
  changed: boolean;
}> {
  try {
    const room = await getRoomRowByCode(roomCode);
    const alreadyEnded = room.gameStatus === 'ended' || room.gameStatus === 'closed';
    if (alreadyEnded && nextStatus === 'ended') {
      const rows = await fetchLiveParticipantRows(room.id);
      const stored = await fetchStoredResults(room.id);
      return {
        room: toPublicSummary(room, rows),
        results: stored,
        changed: false,
      };
    }

    const now = new Date();
    const resolvedReason: EndedReason =
      options?.endedReason ??
      (room.endedReason as EndedReason | null) ??
      (nextStatus === 'closed' ? 'teacher_closed' : 'teacher_ended');

    const whereClause =
      options?.endedReason === 'first_completion'
        ? and(eq(rooms.id, room.id), eq(rooms.gameStatus, 'active'))
        : eq(rooms.id, room.id);

    const [updatedRoom] = await db
      .update(rooms)
      .set({
        gameStatus: nextStatus,
        endedAt: room.endedAt ?? now,
        endedReason: resolvedReason,
        winnerName:
          options?.winnerName !== undefined ? options.winnerName : room.winnerName,
        pausedRemainingMs: null,
      })
      .where(whereClause)
      .returning();

    if (!updatedRoom) {
      const latestRoom = await getRoomRowByCode(roomCode);
      const rows = await fetchLiveParticipantRows(latestRoom.id);
      const stored = await fetchStoredResults(latestRoom.id);
      return {
        room: toPublicSummary(latestRoom, rows),
        results: stored,
        changed: false,
      };
    }

    // Mark any unfinished participants & attempts as incomplete
    const allParticipants = await fetchLiveParticipantRows(room.id);
    for (const p of allParticipants) {
      if (p.status !== 'completed') {
        await db
          .update(participants)
          .set({ status: 'incomplete' })
          .where(eq(participants.id, p.participantId));
        await db
          .update(gameAttempts)
          .set({ attemptStatus: 'incomplete', updatedAt: now })
          .where(eq(gameAttempts.participantId, p.participantId));
      }
    }

    const refreshedRows = await fetchLiveParticipantRows(room.id);
    const ranked = rankParticipants(
      refreshedRows.map((r) => ({
        participantId: r.participantId,
        studentName: r.studentName,
        className: r.className,
        status: (r.status === 'completed' ? 'completed' : 'incomplete') as 'completed' | 'incomplete',
        completionTimeSec: r.completionTimeSec,
        incorrectEntries: r.incorrectEntries,
        totalMistakes: r.totalMistakes,
        correctEntries: r.correctEntries,
        totalEditable: r.totalEditable,
        score: r.score,
        accuracy: r.accuracy,
      })),
    );

    // Persist authoritative rankings atomically per participant
    for (const entry of ranked) {
      await db
        .insert(gameResults)
        .values({
          roomId: room.id,
          participantId: entry.participantId,
          rank: entry.rank,
          score: entry.score,
          completionTimeSec: entry.completionTimeSec,
          incorrectEntries: entry.incorrectEntries,
          totalMistakes: entry.totalMistakes,
          correctEntries: entry.correctEntries,
          totalEditable: entry.totalEditable,
          accuracy: entry.accuracy,
          status: entry.status,
        })
        .onConflictDoUpdate({
          target: [gameResults.roomId, gameResults.participantId],
          set: {
            rank: entry.rank,
            score: entry.score,
            completionTimeSec: entry.completionTimeSec,
            incorrectEntries: entry.incorrectEntries,
            totalMistakes: entry.totalMistakes,
            correctEntries: entry.correctEntries,
            totalEditable: entry.totalEditable,
            accuracy: entry.accuracy,
            status: entry.status,
          },
        });
    }

    return {
      room: toPublicSummary(updatedRoom, refreshedRows),
      results: ranked,
      changed: true,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database finalizeRoomResults failed:', error);
    throw new Error('Failed to finalize room results.', { cause: error });
  }
}

export async function finalizeExpiredIfNeeded(roomCode: string) {
  const room = await getRoomRowByCode(roomCode);
  if (
    room.gameStatus === 'active' &&
    room.endTime &&
    room.endTime.getTime() <= Date.now()
  ) {
    return await finalizeRoomResults(roomCode, 'ended', { endedReason: 'time_expired' });
  }
  return null;
}

export async function listActiveRoomsForExpiryCheck(): Promise<
  Array<{ roomCode: string; endTime: Date | null }>
> {
  try {
    return await db
      .select({ roomCode: rooms.roomCode, endTime: rooms.endTime })
      .from(rooms)
      .where(and(eq(rooms.gameStatus, 'active'), isNull(rooms.deletedAt)));
  } catch (error) {
    console.error('Failed to query active rooms:', error);
    return [];
  }
}

export async function getPublicRoomInfo(roomCode: string): Promise<PublicRoomSummary> {
  try {
    await finalizeExpiredIfNeeded(roomCode);
    const room = await getRoomRowByCode(roomCode);
    const rows = await db
      .select({ status: participants.status })
      .from(participants)
      .where(eq(participants.roomId, room.id));
    return toPublicSummary(room, rows);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database getPublicRoomInfo failed:', error);
    throw new Error('Failed to load room details.', { cause: error });
  }
}

export async function assertTeacherToken(roomCode: string, teacherToken: string) {
  const room = await getRoomRowByCode(roomCode);
  if (!teacherToken || !verifyTokenHash(teacherToken, room.teacherTokenHash)) {
    throw new HttpError(403, 'Unauthorized teacher access token for this room.');
  }
  return room;
}

export async function getTeacherRoomPayload(
  roomCode: string,
  teacherToken: string,
): Promise<TeacherRoomPayload> {
  try {
    await assertTeacherToken(roomCode, teacherToken);
    await finalizeExpiredIfNeeded(roomCode);
    const room = await getRoomRowByCode(roomCode);
    const participantRows = await fetchLiveParticipantRows(room.id);
    const results =
      room.gameStatus === 'ended' || room.gameStatus === 'closed'
        ? await fetchStoredResults(room.id)
        : await buildLiveLeaderboard(room.id);

    const rankMap = new Map(results.map((r) => [r.participantId, r.rank]));
    const enriched = participantRows.map((p) => ({
      ...p,
      rank: rankMap.get(p.participantId),
    }));

    return {
      room: toPublicSummary(room, participantRows),
      puzzle: parseBoard(room.puzzleData),
      participants: enriched,
      results,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database getTeacherRoomPayload failed:', error);
    throw new Error('Failed to load teacher dashboard.', { cause: error });
  }
}

export async function updateRoomStatusByTeacher(
  roomCode: string,
  teacherToken: string,
  action: 'start' | 'pause' | 'resume' | 'end' | 'close',
): Promise<{
  room: PublicRoomSummary;
  results?: LeaderboardEntry[];
  participants: LiveParticipantRow[];
}> {
  try {
    const room = await assertTeacherToken(roomCode, teacherToken);
    const now = new Date();

    if (action === 'start') {
      if (room.gameStatus !== 'waiting') {
        throw new HttpError(400, 'Game can only be started from the waiting state.');
      }
      const endTime = new Date(now.getTime() + room.durationSeconds * 1000);
      await db
        .update(rooms)
        .set({
          gameStatus: 'active',
          startTime: now,
          endTime,
          pausedRemainingMs: null,
        })
        .where(eq(rooms.id, room.id));

      await db
        .update(participants)
        .set({ status: 'playing' })
        .where(and(eq(participants.roomId, room.id), eq(participants.status, 'waiting')));
    } else if (action === 'pause') {
      if (!room.allowPause) {
        throw new HttpError(400, 'Pausing is disabled for this room.');
      }
      if (room.gameStatus !== 'active' || !room.endTime) {
        throw new HttpError(400, 'Only an active game can be paused.');
      }
      const remainingMs = Math.max(0, room.endTime.getTime() - now.getTime());
      await db
        .update(rooms)
        .set({
          gameStatus: 'paused',
          pausedRemainingMs: remainingMs,
        })
        .where(eq(rooms.id, room.id));
    } else if (action === 'resume') {
      if (room.gameStatus !== 'paused') {
        throw new HttpError(400, 'Only a paused game can be resumed.');
      }
      const remainingMs = Math.max(1000, room.pausedRemainingMs ?? room.durationSeconds * 1000);
      await db
        .update(rooms)
        .set({
          gameStatus: 'active',
          endTime: new Date(now.getTime() + remainingMs),
          pausedRemainingMs: null,
        })
        .where(eq(rooms.id, room.id));
    } else if (action === 'end' || action === 'close') {
      const finalized = await finalizeRoomResults(
        roomCode,
        action === 'close' ? 'closed' : 'ended',
        { endedReason: action === 'close' ? 'teacher_closed' : 'teacher_ended' },
      );
      const updatedRows = await fetchLiveParticipantRows(room.id);
      return {
        room: finalized.room,
        results: finalized.results,
        participants: updatedRows,
      };
    }

    const updatedRoom = await getRoomRowByCode(roomCode);
    const updatedRows = await fetchLiveParticipantRows(room.id);
    return {
      room: toPublicSummary(updatedRoom, updatedRows),
      participants: updatedRows,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database updateRoomStatusByTeacher failed:', error);
    throw new Error('Failed to update room status.', { cause: error });
  }
}

export async function joinRoomAsStudent(
  roomCode: string,
  studentName: string,
  className: string = '',
): Promise<{
  participantToken: string;
  payload: StudentRoomPayload;
  liveRow: LiveParticipantRow;
}> {
  try {
    await finalizeExpiredIfNeeded(roomCode);
    const room = await getRoomRowByCode(roomCode);

    if (room.gameStatus === 'closed') {
      throw new HttpError(400, 'This room has been closed by the teacher.');
    }
    if (room.gameStatus === 'ended') {
      throw new HttpError(400, 'This game has already ended. View the final leaderboard instead.');
    }
    if ((room.gameStatus === 'active' || room.gameStatus === 'paused') && !room.allowLateJoin) {
      throw new HttpError(400, 'Late joining is disabled for this room.');
    }

    const existingRows = await db
      .select({ id: participants.id, normalizedName: participants.normalizedName })
      .from(participants)
      .where(eq(participants.roomId, room.id));

    if (existingRows.length >= room.maxParticipants) {
      throw new HttpError(400, `Room is full (${room.maxParticipants} max participants).`);
    }

    const cleanName = studentName.trim().replace(/\s+/g, ' ');
    const norm = normalizeName(cleanName);
    if (existingRows.some((r) => r.normalizedName === norm)) {
      throw new HttpError(
        409,
        `"${cleanName}" is already joined in this room. Please add your last initial to join uniquely.`,
      );
    }

    const participantToken = generateOpaqueToken();
    const sessionTokenHash = hashToken(participantToken);
    const initialStatus: ParticipantStatus =
      room.gameStatus === 'active' || room.gameStatus === 'paused' ? 'playing' : 'waiting';

    const puzzle = parseBoard(room.puzzleData);
    const totalEditable = puzzle.filter((v) => v === 0).length;

    const [participant] = await db
      .insert(participants)
      .values({
        roomId: room.id,
        studentName: cleanName,
        normalizedName: norm,
        className: className.trim(),
        sessionTokenHash,
        status: initialStatus,
      })
      .returning();

    await db.insert(gameAttempts).values({
      roomId: room.id,
      participantId: participant.id,
      boardState: JSON.stringify(puzzle),
      score: 0,
      correctEntries: 0,
      incorrectEntries: 0,
      totalMistakes: 0,
      totalEditable,
      attemptStatus: initialStatus === 'waiting' ? 'playing' : initialStatus,
    });

    const payload = await getStudentRoomPayload(roomCode, participantToken);
    const liveRows = await fetchLiveParticipantRows(room.id);
    const liveRow = liveRows.find((r) => r.participantId === participant.id)!;

    return { participantToken, payload, liveRow };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const pgErr = error as { code?: string; cause?: { code?: string } };
    if ((pgErr?.code ?? pgErr?.cause?.code) === '23505') {
      throw new HttpError(409, 'A student with that name has already joined this room.');
    }
    console.error('Database joinRoomAsStudent failed:', error);
    throw new Error('Could not join room. Please try again.', { cause: error });
  }
}

async function resolveParticipant(roomCode: string, participantToken: string) {
  const room = await getRoomRowByCode(roomCode);
  if (!participantToken) {
    throw new HttpError(401, 'Missing participant session token.');
  }
  const tokenHash = hashToken(participantToken);
  const [participant] = await db
    .select()
    .from(participants)
    .where(and(eq(participants.roomId, room.id), eq(participants.sessionTokenHash, tokenHash)))
    .limit(1);

  if (!participant) {
    throw new HttpError(403, 'Invalid participant session token.');
  }
  return { room, participant };
}

export async function getStudentRoomPayload(
  roomCode: string,
  participantToken: string,
): Promise<StudentRoomPayload> {
  try {
    await finalizeExpiredIfNeeded(roomCode);
    const { room, participant } = await resolveParticipant(roomCode, participantToken);
    const puzzle = parseBoard(room.puzzleData);
    const solution = parseBoard(room.solutionData);

    const [attempt] = await db
      .select()
      .from(gameAttempts)
      .where(eq(gameAttempts.participantId, participant.id))
      .limit(1);

    const boardState = attempt ? parseBoard(attempt.boardState) : puzzle.slice();
    const evaluation = evaluateBoard(
      puzzle,
      solution,
      boardState,
      attempt?.totalMistakes ?? 0,
    );

    const allParticipants = await fetchLiveParticipantRows(room.id);
    const leaderboard =
      room.leaderboardVisible || room.gameStatus === 'ended' || room.gameStatus === 'closed'
        ? room.gameStatus === 'ended' || room.gameStatus === 'closed'
          ? await fetchStoredResults(room.id)
          : await buildLiveLeaderboard(room.id)
        : [];

    return {
      room: toPublicSummary(room, allParticipants),
      participant: {
        id: participant.id,
        studentName: participant.studentName,
        className: participant.className,
        status: participant.status as ParticipantStatus,
      },
      puzzle,
      boardState,
      invalidIndices: evaluation.invalidIndices,
      score: evaluation.score,
      correctEntries: evaluation.correctEntries,
      incorrectEntries: evaluation.incorrectEntries,
      totalMistakes: attempt?.totalMistakes ?? 0,
      totalEditable: evaluation.totalEditable,
      accuracy: evaluation.accuracy,
      completionTimeSec: attempt?.completionTimeSec ?? null,
      leaderboard,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database getStudentRoomPayload failed:', error);
    throw new Error('Failed to load game state.', { cause: error });
  }
}

export async function submitStudentBoardMove(
  roomCode: string,
  participantToken: string,
  cellIndex: number | null,
  value: number | null,
  resetAll: boolean = false,
): Promise<{
  payload: StudentRoomPayload;
  liveRow: LiveParticipantRow;
  roomSummary: PublicRoomSummary;
  leaderboard: LeaderboardEntry[];
  justCompleted: boolean;
  autoEnded: boolean;
}> {
  try {
    const expired = await finalizeExpiredIfNeeded(roomCode);
    if (expired) {
      throw new HttpError(400, 'Time has expired! Your board is locked.');
    }

    const { room, participant } = await resolveParticipant(roomCode, participantToken);

    if (room.gameStatus !== 'active') {
      throw new HttpError(
        400,
        room.gameStatus === 'paused'
          ? 'The game is currently paused by the teacher.'
          : room.endedReason === 'first_completion'
            ? 'Game Over! Another participant has completed the Sudoku challenge.'
            : 'The game is not active.',
      );
    }

    const now = new Date();
    if (room.endTime && now.getTime() > room.endTime.getTime()) {
      await finalizeRoomResults(roomCode, 'ended', { endedReason: 'time_expired' });
      throw new HttpError(400, 'Time has expired! Your board is locked.');
    }

    if (participant.status === 'completed') {
      throw new HttpError(400, 'You have already completed this puzzle.');
    }

    const puzzle = parseBoard(room.puzzleData);
    const solution = parseBoard(room.solutionData);

    const txResult = await db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(gameAttempts)
        .where(eq(gameAttempts.participantId, participant.id))
        .for('update')
        .limit(1);

      let nextBoard = attempt ? parseBoard(attempt.boardState) : puzzle.slice();
      let totalMistakes = attempt?.totalMistakes ?? 0;

      if (resetAll) {
        nextBoard = puzzle.slice();
      } else {
        if (cellIndex === null || !Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= 81) {
          throw new HttpError(400, 'Invalid cell index.');
        }
        if (puzzle[cellIndex] !== 0) {
          throw new HttpError(400, 'Pre-filled clue cells cannot be modified.');
        }
        if (value === null || !Number.isInteger(value) || value < 0 || value > 9) {
          throw new HttpError(400, 'Cell value must be between 0 and 9.');
        }

        const prevValue = nextBoard[cellIndex];
        nextBoard[cellIndex] = value;

        // Track total mistakes whenever a student places a new wrong digit
        if (value !== 0 && value !== prevValue && value !== solution[cellIndex]) {
          totalMistakes++;
        }
      }

      const sanitizedBoard = sanitizeBoardAgainstPuzzle(puzzle, nextBoard);
      const evaluation = evaluateBoard(puzzle, solution, sanitizedBoard, totalMistakes);

      let completionTimeSec: number | null = attempt?.completionTimeSec ?? null;
      let completedAt: Date | null = attempt?.completedAt ?? null;
      let nextStatus: ParticipantStatus = 'playing';
      let justCompleted = false;

      if (evaluation.isComplete) {
        const startMs = room.startTime ? room.startTime.getTime() : now.getTime();
        completionTimeSec = Math.min(
          room.durationSeconds,
          Math.max(1, Math.round((now.getTime() - startMs) / 1000)),
        );
        completedAt = now;
        nextStatus = 'completed';
        justCompleted = true;
      }

      await tx
        .insert(gameAttempts)
        .values({
          roomId: room.id,
          participantId: participant.id,
          boardState: JSON.stringify(sanitizedBoard),
          score: evaluation.score,
          correctEntries: evaluation.correctEntries,
          incorrectEntries: evaluation.incorrectEntries,
          totalMistakes,
          totalEditable: evaluation.totalEditable,
          completionTimeSec,
          completedAt,
          attemptStatus: nextStatus,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: gameAttempts.participantId,
          set: {
            boardState: JSON.stringify(sanitizedBoard),
            score: evaluation.score,
            correctEntries: evaluation.correctEntries,
            incorrectEntries: evaluation.incorrectEntries,
            totalMistakes,
            totalEditable: evaluation.totalEditable,
            completionTimeSec,
            completedAt,
            attemptStatus: nextStatus,
            updatedAt: now,
          },
        });

      await tx
        .update(participants)
        .set({ status: nextStatus })
        .where(eq(participants.id, participant.id));

      return {
        sanitizedBoard,
        evaluation,
        totalMistakes,
        completionTimeSec,
        nextStatus,
        justCompleted,
      };
    });

    const { sanitizedBoard, evaluation, totalMistakes, completionTimeSec, nextStatus, justCompleted } = txResult;

    // Trigger automatic game ending strictly on a server-validated complete puzzle
    let autoEnded = false;
    let roomSummary: PublicRoomSummary;
    let leaderboard: LeaderboardEntry[];

    if (justCompleted) {
      const finalized = await finalizeRoomResults(roomCode, 'ended', {
        endedReason: 'first_completion',
        winnerName: participant.studentName,
      });

      if (!finalized.changed) {
        // Another participant beat this request in the atomic race window
        await db
          .update(participants)
          .set({ status: 'incomplete' })
          .where(eq(participants.id, participant.id));
        await db
          .update(gameAttempts)
          .set({ attemptStatus: 'incomplete', updatedAt: now })
          .where(eq(gameAttempts.participantId, participant.id));
        throw new HttpError(
          409,
          'Game Over! Another participant has completed the Sudoku challenge.',
        );
      }

      autoEnded = true;
      roomSummary = finalized.room;
      leaderboard = finalized.results;
    } else {
      const liveRows = await fetchLiveParticipantRows(room.id);
      roomSummary = toPublicSummary(room, liveRows);
      leaderboard = await buildLiveLeaderboard(room.id);
    }

    const liveRows = await fetchLiveParticipantRows(room.id);
    const liveRow = liveRows.find((r) => r.participantId === participant.id)!;

    const studentPayload: StudentRoomPayload = {
      room: roomSummary,
      participant: {
        id: participant.id,
        studentName: participant.studentName,
        className: participant.className,
        status: nextStatus,
      },
      puzzle,
      boardState: sanitizedBoard,
      invalidIndices: evaluation.invalidIndices,
      score: evaluation.score,
      correctEntries: evaluation.correctEntries,
      incorrectEntries: evaluation.incorrectEntries,
      totalMistakes,
      totalEditable: evaluation.totalEditable,
      accuracy: evaluation.accuracy,
      completionTimeSec,
      leaderboard: room.leaderboardVisible || autoEnded ? leaderboard : [],
    };

    return {
      payload: studentPayload,
      liveRow,
      roomSummary,
      leaderboard,
      justCompleted,
      autoEnded,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database submitStudentBoardMove failed:', error);
    throw new Error('Failed to save your move. Please try again.', { cause: error });
  }
}

export async function getResultsRoomPayload(roomCode: string): Promise<ResultsRoomPayload> {
  try {
    await finalizeExpiredIfNeeded(roomCode);
    const room = await getRoomRowByCode(roomCode);
    const liveRows = await fetchLiveParticipantRows(room.id);

    const isFinal = room.gameStatus === 'ended' || room.gameStatus === 'closed';
    const results = isFinal
      ? await fetchStoredResults(room.id)
      : room.leaderboardVisible
        ? await buildLiveLeaderboard(room.id)
        : [];

    const completedCount = results.filter((r) => r.status === 'completed').length;
    const totalParticipants = liveRows.length;
    const incompleteCount = Math.max(0, totalParticipants - completedCount);

    return {
      room: toPublicSummary(room, liveRows),
      results,
      totalParticipants,
      completedCount,
      incompleteCount,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database getResultsRoomPayload failed:', error);
    throw new Error('Failed to load final leaderboard.', { cause: error });
  }
}

export async function getTeacherHistoryByUid(uid: string): Promise<TeacherHistoryItem[]> {
  try {
    const rows = await db
      .select({
        id: rooms.id,
        roomCode: rooms.roomCode,
        gameTitle: rooms.gameTitle,
        className: rooms.className,
        difficulty: rooms.difficulty,
        gameStatus: rooms.gameStatus,
        durationSeconds: rooms.durationSeconds,
        endedReason: rooms.endedReason,
        winnerName: rooms.winnerName,
        createdAt: rooms.createdAt,
        endedAt: rooms.endedAt,
      })
      .from(rooms)
      .where(and(eq(rooms.teacherUid, uid), isNull(rooms.deletedAt)))
      .orderBy(desc(rooms.createdAt))
      .limit(50);

    if (rows.length === 0) return [];

    const roomIds = rows.map((r) => r.id);
    const participantRows = await db
      .select({
        roomId: participants.roomId,
        status: participants.status,
      })
      .from(participants)
      .where(inArray(participants.roomId, roomIds));

    const resultRows = await db
      .select({
        roomId: gameResults.roomId,
        rank: gameResults.rank,
        studentName: participants.studentName,
      })
      .from(gameResults)
      .innerJoin(participants, eq(participants.id, gameResults.participantId))
      .where(inArray(gameResults.roomId, roomIds))
      .orderBy(asc(gameResults.rank));

    const countMap = new Map<number, { total: number; completed: number }>();
    for (const p of participantRows) {
      const cur = countMap.get(p.roomId) ?? { total: 0, completed: 0 };
      cur.total++;
      if (p.status === 'completed') cur.completed++;
      countMap.set(p.roomId, cur);
    }

    const winnersMap = new Map<number, { first: string | null; second: string | null; third: string | null }>();
    for (const wr of resultRows) {
      const cur = winnersMap.get(wr.roomId) ?? { first: null, second: null, third: null };
      if (wr.rank === 1) cur.first = wr.studentName;
      else if (wr.rank === 2) cur.second = wr.studentName;
      else if (wr.rank === 3) cur.third = wr.studentName;
      winnersMap.set(wr.roomId, cur);
    }

    return rows.map((r) => {
      const counts = countMap.get(r.id) ?? { total: 0, completed: 0 };
      const winners = winnersMap.get(r.id) ?? { first: null, second: null, third: null };
      return {
        id: r.id,
        roomCode: r.roomCode,
        gameTitle: r.gameTitle,
        className: r.className,
        difficulty: r.difficulty as Difficulty,
        gameStatus: r.gameStatus as GameStatus,
        durationSeconds: r.durationSeconds,
        totalParticipants: counts.total,
        completedCount: counts.completed,
        firstWinner: winners.first ?? r.winnerName ?? null,
        secondWinner: winners.second,
        thirdWinner: winners.third,
        endedReason: (r.endedReason as EndedReason | null) ?? null,
        createdAt: r.createdAt.toISOString(),
        endedAt: r.endedAt ? r.endedAt.toISOString() : null,
      };
    });
  } catch (error) {
    console.error('Database getTeacherHistoryByUid failed:', error);
    throw new Error('Failed to load room history.', { cause: error });
  }
}

export async function softDeleteRoomByTeacher(
  roomCode: string,
  teacherUid: string,
): Promise<{ roomCode: string; deletedAt: string }> {
  try {
    return await db.transaction(async (tx) => {
      const [room] = await tx
        .select({
          id: rooms.id,
          roomCode: rooms.roomCode,
          teacherUid: rooms.teacherUid,
          deletedAt: rooms.deletedAt,
        })
        .from(rooms)
        .where(and(eq(rooms.roomCode, roomCode), isNull(rooms.deletedAt)))
        .for('update')
        .limit(1);

      if (!room) {
        throw new HttpError(404, 'Room history record not found.');
      }

      if (!room.teacherUid || room.teacherUid !== teacherUid) {
        throw new HttpError(403, 'You are not authorized to delete this classroom game history.');
      }

      const now = new Date();
      await tx
        .update(rooms)
        .set({ deletedAt: now })
        .where(and(eq(rooms.id, room.id), eq(rooms.teacherUid, teacherUid)));

      return { roomCode: room.roomCode, deletedAt: now.toISOString() };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database softDeleteRoomByTeacher failed:', error);
    throw new Error('Failed to delete classroom game history.', { cause: error });
  }
}

export async function restoreRoomByTeacher(
  roomCode: string,
  teacherUid: string,
): Promise<{ roomCode: string }> {
  try {
    return await db.transaction(async (tx) => {
      const [room] = await tx
        .select({
          id: rooms.id,
          roomCode: rooms.roomCode,
          teacherUid: rooms.teacherUid,
        })
        .from(rooms)
        .where(eq(rooms.roomCode, roomCode))
        .for('update')
        .limit(1);

      if (!room) {
        throw new HttpError(404, 'Room record not found.');
      }
      if (!room.teacherUid || room.teacherUid !== teacherUid) {
        throw new HttpError(403, 'You are not authorized to restore this room.');
      }

      await tx
        .update(rooms)
        .set({ deletedAt: null })
        .where(and(eq(rooms.id, room.id), eq(rooms.teacherUid, teacherUid)));

      return { roomCode: room.roomCode };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Database restoreRoomByTeacher failed:', error);
    throw new Error('Failed to restore classroom game history.', { cause: error });
  }
}
