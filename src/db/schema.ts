import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rooms = pgTable(
  'rooms',
  {
    id: serial('id').primaryKey(),
    roomCode: text('room_code').notNull().unique(),
    teacherUid: text('teacher_uid'),
    teacherTokenHash: text('teacher_token_hash').notNull(),
    teacherName: text('teacher_name').notNull().default(''),
    schoolName: text('school_name').notNull().default(''),
    gameTitle: text('game_title').notNull(),
    className: text('class_name').notNull().default(''),
    difficulty: text('difficulty').notNull(), // easy | medium | hard | expert
    durationSeconds: integer('duration_seconds').notNull(),
    maxParticipants: integer('max_participants').notNull().default(100),
    allowLateJoin: boolean('allow_late_join').notNull().default(true),
    leaderboardVisible: boolean('leaderboard_visible').notNull().default(true),
    allowPause: boolean('allow_pause').notNull().default(true),
    gameStatus: text('game_status').notNull().default('waiting'), // waiting | active | paused | ended | closed
    puzzleData: text('puzzle_data').notNull(), // JSON number[81]
    solutionData: text('solution_data').notNull(), // JSON number[81] (server-only)
    startTime: timestamp('start_time'),
    endTime: timestamp('end_time'),
    pausedRemainingMs: integer('paused_remaining_ms'),
    endedAt: timestamp('ended_at'),
    endedReason: text('ended_reason'), // first_completion | time_expired | teacher_ended | teacher_closed
    winnerName: text('winner_name'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('rooms_room_code_idx').on(table.roomCode),
    index('rooms_teacher_uid_idx').on(table.teacherUid),
    index('rooms_game_status_idx').on(table.gameStatus),
    index('rooms_deleted_at_idx').on(table.deletedAt),
  ],
);

export const participants = pgTable(
  'participants',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => rooms.id, { onDelete: 'cascade' })
      .notNull(),
    studentName: text('student_name').notNull(),
    normalizedName: text('normalized_name').notNull(),
    className: text('class_name').notNull().default(''),
    sessionTokenHash: text('session_token_hash').notNull(),
    status: text('status').notNull().default('waiting'), // waiting | playing | completed | incomplete
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    index('participants_room_id_idx').on(table.roomId),
    uniqueIndex('participants_room_normalized_name_idx').on(
      table.roomId,
      table.normalizedName,
    ),
    uniqueIndex('participants_session_token_hash_idx').on(table.sessionTokenHash),
  ],
);

export const gameAttempts = pgTable(
  'game_attempts',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => rooms.id, { onDelete: 'cascade' })
      .notNull(),
    participantId: integer('participant_id')
      .references(() => participants.id, { onDelete: 'cascade' })
      .notNull(),
    boardState: text('board_state').notNull(), // JSON number[81]
    score: integer('score').notNull().default(0),
    correctEntries: integer('correct_entries').notNull().default(0),
    incorrectEntries: integer('incorrect_entries').notNull().default(0),
    totalMistakes: integer('total_mistakes').notNull().default(0),
    totalEditable: integer('total_editable').notNull().default(0),
    completionTimeSec: integer('completion_time_sec'),
    completedAt: timestamp('completed_at'),
    attemptStatus: text('attempt_status').notNull().default('playing'), // playing | completed | incomplete
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('game_attempts_room_id_idx').on(table.roomId),
    uniqueIndex('game_attempts_participant_id_idx').on(table.participantId),
  ],
);

export const gameResults = pgTable(
  'game_results',
  {
    id: serial('id').primaryKey(),
    roomId: integer('room_id')
      .references(() => rooms.id, { onDelete: 'cascade' })
      .notNull(),
    participantId: integer('participant_id')
      .references(() => participants.id, { onDelete: 'cascade' })
      .notNull(),
    rank: integer('rank').notNull(),
    score: integer('score').notNull(),
    completionTimeSec: integer('completion_time_sec'),
    incorrectEntries: integer('incorrect_entries').notNull().default(0),
    totalMistakes: integer('total_mistakes').notNull().default(0),
    correctEntries: integer('correct_entries').notNull().default(0),
    totalEditable: integer('total_editable').notNull().default(0),
    accuracy: integer('accuracy').notNull().default(0),
    status: text('status').notNull(), // completed | incomplete
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('game_results_room_id_idx').on(table.roomId),
    uniqueIndex('game_results_room_participant_idx').on(
      table.roomId,
      table.participantId,
    ),
  ],
);

export const roomsRelations = relations(rooms, ({ many }) => ({
  participants: many(participants),
  attempts: many(gameAttempts),
  results: many(gameResults),
}));

export const participantsRelations = relations(participants, ({ one }) => ({
  room: one(rooms, {
    fields: [participants.roomId],
    references: [rooms.id],
  }),
  attempt: one(gameAttempts, {
    fields: [participants.id],
    references: [gameAttempts.participantId],
  }),
  result: one(gameResults, {
    fields: [participants.id],
    references: [gameResults.participantId],
  }),
}));
