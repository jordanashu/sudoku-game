import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  formatActivityDurationMs,
  formatActivityType,
  formatReviewStatusLabel,
  type ParticipantActivitySummary,
} from './activity.ts';
import { capitalize, escapeCsvCell, formatDuration, sanitizeSpreadsheetCell } from './format.ts';
import type { LeaderboardEntry, PublicRoomSummary } from './types.ts';

function safeFileName(title: string, code: string, ext: string, prefix = 'sudoku'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
  return `${prefix}-${slug || 'challenge'}-${code}.${ext}`;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return '-';
  }
}

export function downloadCsvReport(room: PublicRoomSummary, results: LeaderboardEntry[]): void {
  const completedCount = results.filter((r) => r.status === 'completed').length;
  const incompleteCount = Math.max(0, results.length - completedCount);

  const metaRows = [
    ['Report', 'Sudoku Classroom Challenge'],
    ['School Name', room.schoolName || 'N/A'],
    ['Teacher Name', room.teacherName || 'N/A'],
    ['Class / Section', room.className || 'N/A'],
    ['Game Title', room.gameTitle],
    ['Room Code', room.roomCode],
    ['Difficulty', capitalize(room.difficulty)],
    ['Duration', formatDuration(room.durationSeconds)],
    ['Generated At', new Date().toLocaleString()],
    ['Total Participants', results.length],
    ['Completed', completedCount],
    ['Incomplete', incompleteCount],
    [],
    [
      'Rank',
      'Student Name',
      'Class / Section',
      'Status',
      'Completion Time',
      'Mistakes',
      'Accuracy (%)',
      'Final Score',
    ],
  ];

  const dataRows = results.map((r) => [
    r.rank,
    r.studentName,
    r.className || '-',
    capitalize(r.status),
    formatDuration(r.completionTimeSec),
    r.totalMistakes,
    `${r.accuracy}%`,
    r.score,
  ]);

  const csvContent = [...metaRows, ...dataRows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFileName(room.gameTitle, room.roomCode, 'csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadExcelReport(
  room: PublicRoomSummary,
  results: LeaderboardEntry[],
  activitySummaries?: ParticipantActivitySummary[],
): void {
  const completedCount = results.filter((r) => r.status === 'completed').length;
  const incompleteCount = Math.max(0, results.length - completedCount);
  const top3 = results.slice(0, 3);
  const activityMap = new Map(
    (activitySummaries ?? []).map((s) => [s.participantId, s]),
  );
  const includeActivity = Boolean(activitySummaries && activitySummaries.length > 0);

  const summaryRows = [
    ['Sudoku Classroom Challenge — Official Report'],
    ['School Name', room.schoolName || 'N/A'],
    ['Teacher Name', room.teacherName || 'N/A'],
    ['Class / Section', room.className || 'N/A'],
    ['Game Title', room.gameTitle],
    ['Room Code', room.roomCode],
    ['Difficulty', capitalize(room.difficulty)],
    ['Duration', formatDuration(room.durationSeconds)],
    ['Date / Time', new Date().toLocaleString()],
    [],
    ['Summary Statistics'],
    ['Total Participants', results.length],
    ['Completed Participants', completedCount],
    ['Incomplete Participants', incompleteCount],
    [],
    ['Top Three Winners'],
    ['1st Position (Gold)', top3[0]?.studentName || '-'],
    ['2nd Position (Silver)', top3[1]?.studentName || '-'],
    ['3rd Position (Bronze)', top3[2]?.studentName || '-'],
  ];

  const baseHeader = [
    'Rank',
    'Student Name',
    'Class / Section',
    'Status',
    'Completion Time',
    'Correct Cells',
    'Total Editable',
    'Mistakes',
    'Accuracy (%)',
    'Final Score',
  ];
  const activityHeader = includeActivity
    ? [
        'Tab Switches',
        'Right Clicks',
        'Focus Lost',
        'Window Resizes',
        'Fullscreen Exits',
        'Total Events',
        'Review Status',
      ]
    : [];

  const rankingRows = [
    [...baseHeader, ...activityHeader],
    ...results.map((r) => {
      const act = activityMap.get(r.participantId);
      const base = [
        r.rank,
        r.studentName,
        r.className || '-',
        capitalize(r.status),
        formatDuration(r.completionTimeSec),
        r.correctEntries,
        r.totalEditable,
        r.totalMistakes,
        r.accuracy,
        r.score,
      ];
      if (!includeActivity) return base;
      return [
        ...base,
        act?.tabSwitchCount ?? 0,
        act?.rightClickCount ?? 0,
        act?.focusLostCount ?? 0,
        act?.windowResizeCount ?? 0,
        act?.fullscreenExitCount ?? 0,
        act?.totalSuspiciousCount ?? 0,
        act ? formatReviewStatusLabel(act.severity, act.reviewStatus) : 'Normal',
      ];
    }),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(
    summaryRows.map((row) => row.map((cell) => sanitizeSpreadsheetCell(cell))),
  );
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 36 }];
  const wsRankings = XLSX.utils.aoa_to_sheet(
    rankingRows.map((row) => row.map((cell) => sanitizeSpreadsheetCell(cell))),
  );
  wsRankings['!cols'] = [
    { wch: 8 },
    { wch: 24 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
    ...(includeActivity
      ? [
          { wch: 14 },
          { wch: 14 },
          { wch: 12 },
          { wch: 14 },
          { wch: 16 },
          { wch: 14 },
          { wch: 14 },
        ]
      : []),
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
  XLSX.utils.book_append_sheet(wb, wsRankings, 'Rankings');
  XLSX.writeFile(wb, safeFileName(room.gameTitle, room.roomCode, 'xlsx'));
}

export function downloadPdfReport(
  room: PublicRoomSummary,
  results: LeaderboardEntry[],
  activitySummaries?: ParticipantActivitySummary[],
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const completedCount = results.filter((r) => r.status === 'completed').length;
  const incompleteCount = Math.max(0, results.length - completedCount);
  const activityMap = new Map(
    (activitySummaries ?? []).map((s) => [s.participantId, s]),
  );
  const includeActivity = Boolean(activitySummaries && activitySummaries.length > 0);

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 82, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Sudoku Classroom Challenge', 40, 38);
  doc.setFontSize(11);
  doc.setTextColor(203, 213, 225);
  doc.text(`${room.gameTitle}  ·  Room Code: ${room.roomCode}`, 40, 60);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  let y = 108;
  const metaLeft = [
    `School: ${room.schoolName || 'N/A'}`,
    `Teacher: ${room.teacherName || 'N/A'}`,
    `Class / Section: ${room.className || 'N/A'}`,
  ];
  const metaRight = [
    `Difficulty: ${capitalize(room.difficulty)}`,
    `Duration: ${formatDuration(room.durationSeconds)}`,
    `Generated: ${new Date().toLocaleString()}`,
  ];

  metaLeft.forEach((line, idx) => doc.text(line, 40, y + idx * 16));
  metaRight.forEach((line, idx) => doc.text(line, 320, y + idx * 16));
  y += 62;

  // Summary bar
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(40, y, 515, 44, 6, 6, 'F');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Total Participants: ${results.length}`, 56, y + 26);
  doc.text(`Completed: ${completedCount}`, 230, y + 26);
  doc.text(`Incomplete: ${incompleteCount}`, 370, y + 26);
  y += 64;

  // Top 3 Winners
  const top3 = results.slice(0, 3);
  if (top3.length > 0) {
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Top Three Winners', 40, y);
    y += 14;
    const labels = ['1st Place (Gold)', '2nd Place (Silver)', '3rd Place (Bronze)'];
    top3.forEach((winner, idx) => {
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text(
        `${labels[idx]}: ${winner.studentName}  —  Time: ${formatDuration(winner.completionTimeSec)}  ·  Accuracy: ${winner.accuracy}%  ·  Score: ${winner.score}`,
        48,
        y + idx * 16,
      );
    });
    y += top3.length * 16 + 14;
  }

  autoTable(doc, {
    startY: y,
    head: [
      includeActivity
        ? ['Rank', 'Student', 'Class', 'Status', 'Time', 'Mistakes', 'Accuracy', 'Score', 'Events', 'Review']
        : ['Rank', 'Student Name', 'Class', 'Status', 'Time', 'Mistakes', 'Accuracy', 'Score'],
    ],
    body: results.map((r) => {
      const base = [
        `#${r.rank}`,
        r.studentName,
        r.className || '-',
        capitalize(r.status),
        formatDuration(r.completionTimeSec),
        String(r.totalMistakes),
        `${r.accuracy}%`,
        String(r.score),
      ];
      if (!includeActivity) return base;
      const act = activityMap.get(r.participantId);
      return [
        ...base,
        String(act?.totalSuspiciousCount ?? 0),
        act ? formatReviewStatusLabel(act.severity, act.reviewStatus) : 'Normal',
      ];
    }),
    styles: {
      fontSize: includeActivity ? 8 : 9,
      cellPadding: includeActivity ? 5 : 6,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 40, right: 40 },
  });

  if (includeActivity) {
    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Note: Activity event counts are browser-based review indicators only, not proof of cheating.',
      40,
      Math.min(finalY + 22, doc.internal.pageSize.getHeight() - 30),
    );
  }

  doc.save(safeFileName(room.gameTitle, room.roomCode, 'pdf'));
}

export function downloadAntiCheatExcelReport(
  room: PublicRoomSummary,
  summaries: ParticipantActivitySummary[],
): void {
  const wb = XLSX.utils.book_new();

  const totalEvents = summaries.reduce((sum, s) => sum + s.totalSuspiciousCount, 0);
  const reviewCount = summaries.filter((s) => s.severity === 'review').length;
  const minorCount = summaries.filter((s) => s.severity === 'minor').length;
  const normalCount = summaries.filter((s) => s.severity === 'normal').length;

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['Sudoku Classroom Challenge — Anti-Cheating Activity Report'],
    ['School Name', sanitizeSpreadsheetCell(room.schoolName || 'N/A')],
    ['Teacher Name', sanitizeSpreadsheetCell(room.teacherName || 'N/A')],
    ['Class / Section', sanitizeSpreadsheetCell(room.className || 'N/A')],
    ['Game Title', sanitizeSpreadsheetCell(room.gameTitle)],
    ['Room Code', room.roomCode],
    ['Game Status', capitalize(room.gameStatus)],
    ['Generated At', new Date().toLocaleString()],
    [],
    ['Monitoring Overview'],
    ['Total Students Monitored', summaries.length],
    ['Normal (Green)', normalCount],
    ['Minor Activity (Yellow)', minorCount],
    ['Review Needed (Red)', reviewCount],
    ['Total Activity Events Logged', totalEvents],
    [],
    [
      'Fairness & Privacy Notice',
      'Browser events (tab switches, focus changes, right-clicks, resizes, fullscreen exits) are indicators for teacher review only, not proof of cheating. No screenshots, keystrokes, or browsing history are captured.',
    ],
  ]);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 64 }];

  const countsSheet = XLSX.utils.aoa_to_sheet([
    [
      'Student Name',
      'Class / Section',
      'Room Code',
      'Game Status',
      'Tab Switches',
      'Right Clicks',
      'Focus Lost',
      'Window Resizes',
      'Fullscreen Exits',
      'Total Suspicious Events',
      'Last Activity',
      'Last Activity Timestamp',
      'Teacher Review Status',
    ],
    ...summaries.map((s) => [
      sanitizeSpreadsheetCell(s.studentName),
      sanitizeSpreadsheetCell(s.className || '-'),
      s.roomCode,
      capitalize(s.participantStatus),
      s.tabSwitchCount,
      s.rightClickCount,
      s.focusLostCount,
      s.windowResizeCount,
      s.fullscreenExitCount,
      s.totalSuspiciousCount,
      sanitizeSpreadsheetCell(s.lastActivityLabel),
      formatTimestamp(s.lastActivityAt),
      formatReviewStatusLabel(s.severity, s.reviewStatus),
    ]),
  ]);
  countsSheet['!cols'] = [
    { wch: 22 },
    { wch: 15 },
    { wch: 11 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 12 },
    { wch: 15 },
    { wch: 16 },
    { wch: 22 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
  ];

  const allEvents = summaries
    .flatMap((s) =>
      s.events.map((ev) => ({
        studentName: s.studentName,
        className: s.className || '-',
        eventType: formatActivityType(ev.eventType),
        duration: formatActivityDurationMs(ev.durationMs),
        details: ev.details || '-',
        timestamp: formatTimestamp(ev.createdAt),
        rawTime: new Date(ev.createdAt).getTime(),
      })),
    )
    .sort((a, b) => b.rawTime - a.rawTime);

  const timelineSheet = XLSX.utils.aoa_to_sheet([
    ['Student Name', 'Class / Section', 'Activity Type', 'Duration', 'Details', 'Timestamp'],
    ...allEvents.map((e) => [
      sanitizeSpreadsheetCell(e.studentName),
      sanitizeSpreadsheetCell(e.className),
      sanitizeSpreadsheetCell(e.eventType),
      e.duration,
      sanitizeSpreadsheetCell(e.details),
      e.timestamp,
    ]),
  ]);
  timelineSheet['!cols'] = [
    { wch: 22 },
    { wch: 15 },
    { wch: 18 },
    { wch: 12 },
    { wch: 36 },
    { wch: 24 },
  ];

  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');
  XLSX.utils.book_append_sheet(wb, countsSheet, 'Activity Counts');
  XLSX.utils.book_append_sheet(wb, timelineSheet, 'Event Timeline');
  XLSX.writeFile(wb, safeFileName(room.gameTitle, room.roomCode, 'xlsx', 'sudoku-activity'));
}

export function downloadAntiCheatPdfReport(
  room: PublicRoomSummary,
  summaries: ParticipantActivitySummary[],
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const totalEvents = summaries.reduce((sum, s) => sum + s.totalSuspiciousCount, 0);
  const reviewCount = summaries.filter((s) => s.severity === 'review').length;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 78, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Anti-Cheating Activity Report', 40, 34);
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(`${room.gameTitle}  ·  Room Code: ${room.roomCode}  ·  Authorized Teacher Copy`, 40, 56);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(`School: ${room.schoolName || 'N/A'}`, 40, 102);
  doc.text(`Teacher: ${room.teacherName || 'N/A'}`, 260, 102);
  doc.text(`Class: ${room.className || 'N/A'}`, 460, 102);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 610, 102);

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(40, 116, 762, 34, 6, 6, 'F');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Students Monitored: ${summaries.length}`, 56, 137);
  doc.text(`Total Logged Events: ${totalEvents}`, 240, 137);
  doc.text(`Flagged for Review: ${reviewCount}`, 430, 137);

  autoTable(doc, {
    startY: 164,
    head: [
      [
        'Student',
        'Tab Switches',
        'Right Clicks',
        'Focus Lost',
        'Resizes',
        'Fullscreen Exits',
        'Total Events',
        'Last Activity',
        'Status',
      ],
    ],
    body: summaries.map((s) => [
      s.studentName,
      String(s.tabSwitchCount),
      String(s.rightClickCount),
      String(s.focusLostCount),
      String(s.windowResizeCount),
      String(s.fullscreenExitCount),
      String(s.totalSuspiciousCount),
      formatTimestamp(s.lastActivityAt),
      formatReviewStatusLabel(s.severity, s.reviewStatus),
    ]),
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 40, right: 40 },
  });

  const allEvents = summaries
    .flatMap((s) =>
      s.events.map((ev) => ({
        studentName: s.studentName,
        type: formatActivityType(ev.eventType),
        duration: formatActivityDurationMs(ev.durationMs),
        details: ev.details || '-',
        timestamp: formatTimestamp(ev.createdAt),
        rawTime: new Date(ev.createdAt).getTime(),
      })),
    )
    .sort((a, b) => b.rawTime - a.rawTime);

  let nextY =
    ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 220) + 22;

  if (allEvents.length > 0) {
    if (nextY > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      nextY = 48;
    }
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text('Detailed Activity Event Timeline', 40, nextY);
    autoTable(doc, {
      startY: nextY + 10,
      head: [['Student', 'Activity', 'Duration', 'Details', 'Timestamp']],
      body: allEvents.slice(0, 250).map((e) => [
        e.studentName,
        e.type,
        e.duration,
        e.details,
        e.timestamp,
      ]),
      styles: { fontSize: 8, cellPadding: 4, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
    });
    nextY =
      ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY) + 18;
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Fairness Note: Browser events are review indicators only, not proof of cheating. No screenshots, keystrokes, or browsing history are stored.',
    40,
    Math.min(nextY, doc.internal.pageSize.getHeight() - 24),
  );

  doc.save(safeFileName(room.gameTitle, room.roomCode, 'pdf', 'sudoku-activity'));
}
