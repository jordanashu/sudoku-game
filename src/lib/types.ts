import type { Difficulty } from './sudoku.ts';
import type {
  ActivityEventRecord,
  ActivityReviewStatus,
  ParticipantActivitySummary,
} from './activity.ts';

export type GameStatus = 'waiting' | 'active' | 'paused' | 'ended' | 'closed';
export type ParticipantStatus = 'waiting' | 'playing' | 'completed' | 'incomplete';
export type EndedReason = 'first_completion' | 'time_expired' | 'teacher_ended' | 'teacher_closed';

export interface PublicRoomSummary {
  id: number;
  roomCode: string;
  teacherName: string;
  schoolName: string;
  gameTitle: string;
  className: string;
  difficulty: Difficulty;
  durationSeconds: number;
  maxParticipants: number;
  allowLateJoin: boolean;
  leaderboardVisible: boolean;
  allowPause: boolean;
  disableRightClick: boolean;
  disableCopyPaste: boolean;
  monitorRightClick: boolean;
  monitorTabSwitch: boolean;
  monitorWindowFocus: boolean;
  monitorWindowResize: boolean;
  fullscreenMode: boolean;
  realtimeAlerts: boolean;
  gameStatus: GameStatus;
  startTime: string | null;
  endTime: string | null;
  pausedRemainingMs: number | null;
  endedAt: string | null;
  endedReason: EndedReason | null;
  winnerName: string | null;
  createdAt: string;
  serverNow: string;
  totalJoined: number;
  activeCount: number;
  completedCount: number;
  playingCount: number;
}

export interface LiveParticipantRow {
  participantId: number;
  studentName: string;
  className: string;
  status: ParticipantStatus;
  joinedAt: string;
  score: number;
  correctEntries: number;
  incorrectEntries: number;
  totalMistakes: number;
  totalEditable: number;
  completionTimeSec: number | null;
  completedAt: string | null;
  accuracy: number;
  rank?: number;
}

export interface LeaderboardEntry {
  rank: number;
  participantId: number;
  studentName: string;
  className: string;
  status: 'completed' | 'incomplete';
  completionTimeSec: number | null;
  incorrectEntries: number;
  totalMistakes: number;
  correctEntries: number;
  totalEditable: number;
  accuracy: number;
  score: number;
}

export interface TeacherRoomPayload {
  room: PublicRoomSummary;
  puzzle: number[];
  participants: LiveParticipantRow[];
  results: LeaderboardEntry[];
  activitySummaries: ParticipantActivitySummary[];
}

export interface StudentRoomPayload {
  room: PublicRoomSummary;
  participant: {
    id: number;
    studentName: string;
    className: string;
    status: ParticipantStatus;
  };
  puzzle: number[];
  boardState: number[];
  invalidIndices: number[];
  score: number;
  correctEntries: number;
  incorrectEntries: number;
  totalMistakes: number;
  totalEditable: number;
  accuracy: number;
  completionTimeSec: number | null;
  leaderboard: LeaderboardEntry[];
}

export interface ResultsRoomPayload {
  room: PublicRoomSummary;
  results: LeaderboardEntry[];
  totalParticipants: number;
  completedCount: number;
  incompleteCount: number;
}

export interface TeacherHistoryItem {
  id: number;
  roomCode: string;
  gameTitle: string;
  className: string;
  difficulty: Difficulty;
  gameStatus: GameStatus;
  durationSeconds: number;
  totalParticipants: number;
  completedCount: number;
  firstWinner: string | null;
  secondWinner: string | null;
  thirdWinner: string | null;
  endedReason: EndedReason | null;
  createdAt: string;
  endedAt: string | null;
}

export type WsServerMessage =
  | {
      type: 'room:state';
      room: PublicRoomSummary;
    }
  | {
      type: 'participants:snapshot';
      participants: LiveParticipantRow[];
    }
  | {
      type: 'participant:updated';
      participant: LiveParticipantRow;
      counts: {
        totalJoined: number;
        activeCount: number;
        completedCount: number;
        playingCount: number;
      };
    }
  | {
      type: 'leaderboard:updated';
      leaderboard: LeaderboardEntry[];
    }
  | {
      type: 'room:ended';
      room: PublicRoomSummary;
      results: LeaderboardEntry[];
    }
  | {
      type: 'activity:logged';
      event: ActivityEventRecord;
      summary: ParticipantActivitySummary;
    }
  | {
      type: 'activity:review_updated';
      participantId: number;
      reviewStatus: ActivityReviewStatus;
      summary: ParticipantActivitySummary;
    }
  | {
      type: 'fullscreen:updated';
      participantId: number;
      inFullscreen: boolean;
      summary: ParticipantActivitySummary;
    }
  | {
      type: 'error';
      message: string;
    };
