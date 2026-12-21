import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { capitalize, escapeCsvCell, formatDuration } from './format.ts';
import type { LeaderboardEntry, PublicRoomSummary } from './types.ts';

function safeFileName(title: string, code: string, ext: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);
  return `sudoku-${slug || 'challenge'}-${code}.${ext}`;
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

export function downloadExcelReport(room: PublicRoomSummary, results: LeaderboardEntry[]): void {
  const completedCount = results.filter((r) => r.status === 'completed').length;
  const incompleteCount = Math.max(0, results.length - completedCount);
  const top3 = results.slice(0, 3);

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

  const rankingRows = [
    [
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
    ],
    ...results.map((r) => [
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
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 36 }];
  const wsRankings = XLSX.utils.aoa_to_sheet(rankingRows);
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
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
  XLSX.utils.book_append_sheet(wb, wsRankings, 'Rankings');
  XLSX.writeFile(wb, safeFileName(room.gameTitle, room.roomCode, 'xlsx'));
}

export function downloadPdfReport(room: PublicRoomSummary, results: LeaderboardEntry[]): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const completedCount = results.filter((r) => r.status === 'completed').length;
  const incompleteCount = Math.max(0, results.length - completedCount);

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
    head: [['Rank', 'Student Name', 'Class', 'Status', 'Time', 'Mistakes', 'Accuracy', 'Score']],
    body: results.map((r) => [
      `#${r.rank}`,
      r.studentName,
      r.className || '-',
      capitalize(r.status),
      formatDuration(r.completionTimeSec),
      String(r.totalMistakes),
      `${r.accuracy}%`,
      String(r.score),
    ]),
    styles: {
      fontSize: 9,
      cellPadding: 6,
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

  doc.save(safeFileName(room.gameTitle, room.roomCode, 'pdf'));
}
