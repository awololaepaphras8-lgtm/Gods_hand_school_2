import React, { useState, useMemo, useRef, useEffect } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Course, ExamTimetable, ExamTimetableRow } from '../types';
import { GRADE_ORDER, STANDARD_SUBJECTS } from '../constants';

interface AdminExamTimetableSpreadsheetProps {
  examTimetables: ExamTimetable[];
  courses: Course[];
  activeTerm?: string;
  adminName?: string;
  onSaveExamTimetable: (timetable: ExamTimetable) => void;
  onDeleteExamTimetable?: (id: string) => void;
}

type ColumnGroupKey = 'all' | 'unified' | 'early' | 'basic' | 'jss' | 'ss';

const BASIC_GROUP_COL = 'Basic 1–5';
const JSS_GROUP_COL = 'JSS 1–3';
const SS_GROUP_COL = 'SS 1–3';

const BASIC_GRADES = ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5'];
const JSS_GRADES = ['JSS 1', 'JSS 2', 'JSS 3'];
const SS_GRADES = [
  'SS 1 (Science)',
  'SS 1 (Art)',
  'SS 1 (Commercial)',
  'SS 2 (Science)',
  'SS 2 (Art)',
  'SS 2 (Commercial)',
  'SS 3 (Science)',
  'SS 3 (Art)',
  'SS 3 (Commercial)',
];

const getLevelGroupKey = (colName: string): 'basic' | 'jss' | 'ss' | null => {
  if (colName === BASIC_GROUP_COL) return 'basic';
  if (colName === JSS_GROUP_COL) return 'jss';
  if (colName === SS_GROUP_COL) return 'ss';
  const lower = colName.trim().toLowerCase();
  if (/^basic\s*[1-5](\s*[–-]\s*[1-5])?$/i.test(lower) || /^primary\s*[1-5]$/i.test(lower)) return 'basic';
  if (/^jss\s*[1-3](\s*[–-]\s*[1-3])?$/i.test(lower)) return 'jss';
  if (/^sss?\s*[1-3](\s*[–-]\s*[1-3])?/i.test(lower)) return 'ss';
  return null;
};

const getGroupMembersForColumns = (groupKey: 'basic' | 'jss' | 'ss', columns: string[]): string[] => {
  const canonical = groupKey === 'basic' ? BASIC_GRADES : groupKey === 'jss' ? JSS_GRADES : SS_GRADES;
  const matchingExisting = columns.filter(
    c => c !== BASIC_GROUP_COL && c !== JSS_GROUP_COL && c !== SS_GROUP_COL && getLevelGroupKey(c) === groupKey
  );
  return Array.from(new Set([...canonical, ...matchingExisting]));
};

const COLUMN_GROUPS: { key: ColumnGroupKey; label: string }[] = [
  { key: 'all', label: 'All Classes' },
  { key: 'unified', label: 'Grouped (Basic 1–5 · JSS 1–3 · SS 1–3)' },
  { key: 'early', label: 'Crèche & Nursery' },
  { key: 'basic', label: 'Basic (1–5)' },
  { key: 'jss', label: 'JSS (1–3)' },
  { key: 'ss', label: 'SS (1–3)' },
];

const DEFAULT_TIME_SLOTS = [
  { timeSlot: '08:30 - 10:00', sessionLabel: 'Paper 1 (Morning)' },
  { timeSlot: '10:30 - 12:00', sessionLabel: 'Paper 2 (Midday)' },
  { timeSlot: '12:30 - 02:00', sessionLabel: 'Paper 3 (Afternoon)' },
];

const getDayNameFromDate = (dateStr: string): string => {
  if (!dateStr) return 'Monday';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Monday';
  return new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(parsed);
};

const getExcelColumnLetter = (index: number): string => {
  let col = '';
  let n = index;
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
};

const createBlankExamTimetable = (
  term: string = 'First Term',
  adminName: string = 'School Administrator'
): ExamTimetable => {
  const id = `EXAM-${Date.now()}`;
  const todayIso = new Date().toISOString().split('T')[0];
  return {
    id,
    title: `${term} Examination Timetable`,
    examType: 'Terminal Exam',
    term,
    academicYear: '2025/2026 Academic Session',
    columns: [...GRADE_ORDER],
    rows: [
      {
        id: `EXR-${Date.now()}-1`,
        date: todayIso,
        day: getDayNameFromDate(todayIso),
        timeSlot: '08:30 - 10:00',
        sessionLabel: 'Paper 1 (Morning)',
        subjectsByGrade: {},
      },
      {
        id: `EXR-${Date.now()}-2`,
        date: todayIso,
        day: getDayNameFromDate(todayIso),
        timeSlot: '10:30 - 12:00',
        sessionLabel: 'Paper 2 (Midday)',
        subjectsByGrade: {},
      },
    ],
    notes: 'All pupils and students must be seated 15 minutes before each paper with complete writing materials.',
    published: false,
    updatedAt: new Date().toISOString(),
    updatedBy: adminName,
  };
};

export const AdminExamTimetableSpreadsheet: React.FC<AdminExamTimetableSpreadsheetProps> = ({
  examTimetables = [],
  courses = [],
  activeTerm = 'First Term',
  adminName = 'School Administrator',
  onSaveExamTimetable,
  onDeleteExamTimetable,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => examTimetables[0]?.id || '');

  const currentSaved = useMemo(
    () => examTimetables.find(t => t.id === selectedId) || examTimetables[0] || null,
    [examTimetables, selectedId]
  );

  const [draft, setDraft] = useState<ExamTimetable>(() =>
    currentSaved
      ? JSON.parse(JSON.stringify(currentSaved))
      : createBlankExamTimetable(activeTerm, adminName)
  );

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [columnGroup, setColumnGroup] = useState<ColumnGroupKey>('all');
  const [syncBasic, setSyncBasic] = useState(true);
  const [syncJss, setSyncJss] = useState(true);
  const [syncSS, setSyncSS] = useState(false);
  const [selectedSsClasses, setSelectedSsClasses] = useState<string[]>([...SS_GRADES]);
  const [viewMode, setViewMode] = useState<'spreadsheet' | 'cards'>('spreadsheet');
  const [activeCell, setActiveCell] = useState<{ rowIdx: number; colKey: string } | null>(null);
  const [showWeekGenerator, setShowWeekGenerator] = useState(false);
  const [genStartDate, setGenStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [genDaysCount, setGenDaysCount] = useState(5);
  const [genPapersPerDay, setGenPapersPerDay] = useState(2);
  const [genReplaceExisting, setGenReplaceExisting] = useState(false);
  const [showAddColumnInput, setShowAddColumnInput] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Sync draft when user picks another timetable (only if switching ID or initial load)
  useEffect(() => {
    if (currentSaved && currentSaved.id !== draft.id) {
      setDraft(JSON.parse(JSON.stringify(currentSaved)));
      setHasUnsavedChanges(false);
      setActiveCell(null);
    }
  }, [currentSaved, draft.id]);

  // Keep selectedId aligned if external deletion or hydration occurs
  useEffect(() => {
    if (examTimetables.length > 0 && !examTimetables.some(t => t.id === selectedId)) {
      setSelectedId(examTimetables[0].id);
    }
  }, [examTimetables, selectedId]);

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => {
      setStatusBanner(prev => (prev?.text === text ? null : prev));
    }, 5500);
  };

  // Subject suggestions for datalist autocomplete
  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>(STANDARD_SUBJECTS);
    courses.forEach(c => {
      if (c.name?.trim()) set.add(c.name.trim());
    });
    [
      'Number Work',
      'Letter Work',
      'Phonics & Rhymes',
      'Rhyme & Action',
      'Color Identification',
      'Health Habits',
      'Social Habits',
      'Quantitative Reasoning',
      'Verbal Reasoning',
      'Handwriting',
      'Dictation & Spelling',
      'Basic Science',
      'Basic Technology',
      'General Revision',
      'No Exam',
    ].forEach(s => set.add(s));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [courses]);

  // Columns currently displayed in the spreadsheet based on group filter (normalizing any legacy Commerce & Arts column into standalone Art & Commercial)
  const allColumns = useMemo(() => {
    const raw = (draft.columns && draft.columns.length > 0) ? draft.columns : [...GRADE_ORDER];
    const expanded: string[] = [];
    raw.forEach(col => {
      const m = (col || '').trim().match(/^sss?\s*([1-3])\s*\(commerce\s*(?:&|and)\s*arts?\)$/i);
      if (m) {
        const num = m[1];
        [`SS ${num} (Art)`, `SS ${num} (Commercial)`].forEach(c => {
          if (!expanded.includes(c)) expanded.push(c);
        });
      } else if (!expanded.includes(col)) {
        expanded.push(col);
      }
    });
    return expanded;
  }, [draft.columns]);

  const visibleColumns = useMemo(() => {
    if (columnGroup === 'unified') {
      const earlyCols = allColumns.filter(col => {
        const lower = col.toLowerCase();
        return lower.includes('crèche') || lower.includes('creche') || lower.includes('prenursery') || lower.includes('pre-nursery') || lower.includes('nursery');
      });
      const customCols = allColumns.filter(col => !GRADE_ORDER.includes(col as any));
      return [...earlyCols, BASIC_GROUP_COL, JSS_GROUP_COL, SS_GROUP_COL, ...customCols];
    }
    if (columnGroup === 'all') return allColumns;
    return allColumns.filter(col => {
      const lower = col.toLowerCase();
      const isCustom = !GRADE_ORDER.includes(col as any);
      if (isCustom) return true;
      if (columnGroup === 'early') {
        return lower.includes('crèche') || lower.includes('creche') || lower.includes('prenursery') || lower.includes('pre-nursery') || lower.includes('nursery');
      }
      if (columnGroup === 'basic') {
        return lower.startsWith('basic') || lower.startsWith('primary');
      }
      if (columnGroup === 'jss') {
        return lower.startsWith('jss');
      }
      if (columnGroup === 'ss') {
        return lower.startsWith('ss');
      }
      return true;
    });
  }, [allColumns, columnGroup]);

  // All editable column keys in spreadsheet order (metadata cols + visible class cols)
  const metaColumns: { key: string; label: string; widthClass: string }[] = [
    { key: '__date', label: 'Exam Date', widthClass: 'min-w-[138px]' },
    { key: '__day', label: 'Day', widthClass: 'min-w-[108px]' },
    { key: '__timeSlot', label: 'Time Slot', widthClass: 'min-w-[132px]' },
    { key: '__sessionLabel', label: 'Paper / Session', widthClass: 'min-w-[144px]' },
  ];

  const orderedColumnKeys = useMemo(
    () => [...metaColumns.map(m => m.key), ...visibleColumns],
    [visibleColumns]
  );

  const updateDraft = (updater: (prev: ExamTimetable) => ExamTimetable) => {
    setDraft(prev => updater(prev));
    setHasUnsavedChanges(true);
  };

  const allSsColumns = useMemo(
    () => getGroupMembersForColumns('ss', allColumns),
    [allColumns]
  );

  const getCellValue = (row: ExamTimetableRow, colKey: string): string => {
    if (colKey === '__date') return row.date || '';
    if (colKey === '__day') return row.day || '';
    if (colKey === '__timeSlot') return row.timeSlot || '';
    if (colKey === '__sessionLabel') return row.sessionLabel || '';
    if (colKey === BASIC_GROUP_COL || colKey === JSS_GROUP_COL || colKey === SS_GROUP_COL) {
      const gk = getLevelGroupKey(colKey)!;
      const members = gk === 'ss' && selectedSsClasses.length > 0
        ? selectedSsClasses
        : getGroupMembersForColumns(gk, allColumns);
      for (const m of members) {
        if (row.subjectsByGrade?.[m]) return row.subjectsByGrade[m];
      }
      return '';
    }
    return row.subjectsByGrade?.[colKey] || '';
  };

  const applySubjectValueWithGroupSync = (
    subjectsByGrade: Record<string, string>,
    colKey: string,
    value: string
  ): Record<string, string> => {
    const nextMap = { ...subjectsByGrade };
    const isVirtualGroup = colKey === BASIC_GROUP_COL || colKey === JSS_GROUP_COL || colKey === SS_GROUP_COL;
    const groupKey = getLevelGroupKey(colKey);

    if (groupKey === 'basic' && (isVirtualGroup || syncBasic)) {
      getGroupMembersForColumns('basic', allColumns).forEach(m => {
        nextMap[m] = value;
      });
    } else if (groupKey === 'jss' && (isVirtualGroup || syncJss)) {
      getGroupMembersForColumns('jss', allColumns).forEach(m => {
        nextMap[m] = value;
      });
    } else if (groupKey === 'ss') {
      const targets = selectedSsClasses.length > 0 ? selectedSsClasses : allSsColumns;
      if (isVirtualGroup || (syncSS && targets.includes(colKey))) {
        targets.forEach(m => {
          nextMap[m] = value;
        });
      } else {
        // Edit ONLY this SS class cell without touching other previously typed SS cells
        nextMap[colKey] = value;
      }
    } else {
      nextMap[colKey] = value;
    }
    return nextMap;
  };

  const setCellValue = (rowIdx: number, colKey: string, value: string) => {
    updateDraft(prev => {
      const nextRows = prev.rows.map((r, idx) => {
        if (idx !== rowIdx) return r;
        if (colKey === '__date') {
          return { ...r, date: value, day: getDayNameFromDate(value) || r.day };
        }
        if (colKey === '__day') return { ...r, day: value };
        if (colKey === '__timeSlot') return { ...r, timeSlot: value };
        if (colKey === '__sessionLabel') return { ...r, sessionLabel: value };
        return {
          ...r,
          subjectsByGrade: applySubjectValueWithGroupSync(r.subjectsByGrade || {}, colKey, value),
        };
      });
      return { ...prev, rows: nextRows };
    });
  };

  // Multi-cell paste from Excel / Google Sheets (TSV)
  const handleCellPaste = (e: React.ClipboardEvent<HTMLInputElement>, startRowIdx: number, startColKey: string) => {
    const pastedText = e.clipboardData.getData('text/plain');
    if (!pastedText || (!pastedText.includes('\t') && !pastedText.includes('\n'))) {
      return; // Single-value paste handled natively
    }
    e.preventDefault();

    const matrix = pastedText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line, i, arr) => i < arr.length - 1 || line.length > 0)
      .map(line => line.split('\t'));

    const startColIdx = orderedColumnKeys.indexOf(startColKey);
    if (startColIdx === -1) return;

    updateDraft(prev => {
      const nextRows = [...prev.rows];
      matrix.forEach((rowCells, rOffset) => {
        const targetRowIdx = startRowIdx + rOffset;
        while (nextRows.length <= targetRowIdx) {
          const last = nextRows[nextRows.length - 1];
          nextRows.push({
            id: `EXR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: last?.date || new Date().toISOString().split('T')[0],
            day: last?.day || 'Monday',
            timeSlot: last?.timeSlot || '08:30 - 10:00',
            sessionLabel: last?.sessionLabel || 'Paper 1',
            subjectsByGrade: {},
          });
        }
        const rowCopy = {
          ...nextRows[targetRowIdx],
          subjectsByGrade: { ...nextRows[targetRowIdx].subjectsByGrade },
        };
        rowCells.forEach((cellVal, cOffset) => {
          const colKey = orderedColumnKeys[startColIdx + cOffset];
          if (!colKey) return;
          const cleanVal = cellVal.trim();
          if (colKey === '__date') {
            rowCopy.date = cleanVal;
            rowCopy.day = getDayNameFromDate(cleanVal) || rowCopy.day;
          } else if (colKey === '__day') {
            rowCopy.day = cleanVal;
          } else if (colKey === '__timeSlot') {
            rowCopy.timeSlot = cleanVal;
          } else if (colKey === '__sessionLabel') {
            rowCopy.sessionLabel = cleanVal;
          } else {
            rowCopy.subjectsByGrade = applySubjectValueWithGroupSync(rowCopy.subjectsByGrade, colKey, cleanVal);
          }
        });
        nextRows[targetRowIdx] = rowCopy;
      });
      return { ...prev, rows: nextRows };
    });
    showToast('info', `Pasted ${matrix.length} row(s) from clipboard into the spreadsheet.`);
  };

  // Keyboard navigation across spreadsheet cells (Enter / ArrowUp / ArrowDown)
  const focusCell = (rowIdx: number, colKey: string) => {
    const key = `${rowIdx}::${colKey}`;
    const el = cellRefs.current[key];
    if (el) {
      el.focus();
      setActiveCell({ rowIdx, colKey });
    }
  };

  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number, colKey: string) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (rowIdx + 1 < draft.rows.length) {
        focusCell(rowIdx + 1, colKey);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIdx - 1 >= 0) {
        focusCell(rowIdx - 1, colKey);
      }
    }
  };

  // Row manipulation
  const handleAddRow = (isBreak: boolean = false) => {
    const lastRow = draft.rows[draft.rows.length - 1];
    let nextDate = lastRow?.date || new Date().toISOString().split('T')[0];
    if (!isBreak && lastRow && lastRow.sessionLabel?.toLowerCase().includes('paper 2')) {
      const d = new Date(`${nextDate}T00:00:00`);
      if (!Number.isNaN(d.getTime())) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() === 6) d.setDate(d.getDate() + 2);
        if (d.getDay() === 0) d.setDate(d.getDate() + 1);
        nextDate = d.toISOString().split('T')[0];
      }
    }

    const newRow: ExamTimetableRow = isBreak
      ? {
          id: `EXR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: lastRow?.date || nextDate,
          day: getDayNameFromDate(lastRow?.date || nextDate),
          timeSlot: '10:00 - 10:30',
          sessionLabel: 'Short Break / Invigilation Handover',
          isBreak: true,
          subjectsByGrade: {},
        }
      : {
          id: `EXR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: nextDate,
          day: getDayNameFromDate(nextDate),
          timeSlot: lastRow?.sessionLabel?.includes('Paper 1') ? '10:30 - 12:00' : '08:30 - 10:00',
          sessionLabel: lastRow?.sessionLabel?.includes('Paper 1') ? 'Paper 2 (Midday)' : 'Paper 1 (Morning)',
          subjectsByGrade: {},
        };

    updateDraft(prev => ({ ...prev, rows: [...prev.rows, newRow] }));
  };

  const handleDuplicateRow = (rowIdx: number) => {
    updateDraft(prev => {
      const target = prev.rows[rowIdx];
      if (!target) return prev;
      const clone: ExamTimetableRow = {
        ...target,
        id: `EXR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        subjectsByGrade: { ...target.subjectsByGrade },
      };
      const next = [...prev.rows];
      next.splice(rowIdx + 1, 0, clone);
      return { ...prev, rows: next };
    });
  };

  const handleMoveRow = (rowIdx: number, dir: -1 | 1) => {
    const targetIdx = rowIdx + dir;
    if (targetIdx < 0 || targetIdx >= draft.rows.length) return;
    updateDraft(prev => {
      const next = [...prev.rows];
      const [moved] = next.splice(rowIdx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, rows: next };
    });
  };

  const handleDeleteRow = (rowIdx: number) => {
    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.filter((_, idx) => idx !== rowIdx),
    }));
  };

  const handleToggleBreakRow = (rowIdx: number) => {
    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.map((r, idx) =>
        idx === rowIdx ? { ...r, isBreak: !r.isBreak } : r
      ),
    }));
  };

  // Fill active cell's subject across all visible class columns in the same row
  const handleFillRowAcross = () => {
    if (!activeCell || activeCell.colKey.startsWith('__')) {
      showToast('info', 'Select a class subject cell first to fill across all visible classes in that row.');
      return;
    }
    const row = draft.rows[activeCell.rowIdx];
    if (!row) return;
    const val = getCellValue(row, activeCell.colKey);
    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.map((r, idx) => {
        if (idx !== activeCell.rowIdx) return r;
        let nextMap = { ...r.subjectsByGrade };
        visibleColumns.forEach(col => {
          nextMap = applySubjectValueWithGroupSync(nextMap, col, val);
        });
        return { ...r, subjectsByGrade: nextMap };
      }),
    }));
    showToast('info', `Copied "${val || '(blank)'}" across ${visibleColumns.length} visible class columns.`);
  };

  const toggleSsClassSelection = (gradeName: string) => {
    setSelectedSsClasses(prev =>
      prev.includes(gradeName)
        ? prev.filter(g => g !== gradeName)
        : [...prev, gradeName]
    );
  };

  // Copy active cell's subject to ONLY the selected SS 1–3 classes in the active row (leaves syncSS off for free individual edits afterwards)
  const handleCopyActiveToSelectedSs = () => {
    if (!activeCell || activeCell.colKey.startsWith('__')) {
      showToast('info', 'Select a subject cell in the row first, then click "Copy to Selected SS 1–3".');
      return;
    }
    if (selectedSsClasses.length === 0) {
      showToast('error', 'Select at least one SS 1–3 class first.');
      return;
    }
    const row = draft.rows[activeCell.rowIdx];
    if (!row) return;
    const val = getCellValue(row, activeCell.colKey);
    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.map((r, idx) => {
        if (idx !== activeCell.rowIdx) return r;
        const nextMap = { ...(r.subjectsByGrade || {}) };
        selectedSsClasses.forEach(ssCol => {
          nextMap[ssCol] = val;
        });
        return { ...r, subjectsByGrade: nextMap };
      }),
    }));
    setSyncSS(false);
    showToast(
      'success',
      `Applied "${val || '(blank)'}" to ${selectedSsClasses.length} selected SS 1–3 class(es) on Row ${activeCell.rowIdx + 1}. You can now edit any individual SS cell freely.`
    );
  };

  // Make the chosen SS 1–3 classes share the same subject across all rows without locking future individual edits
  const handleSyncSelectedSsAllRows = () => {
    if (selectedSsClasses.length === 0) {
      showToast('error', 'Select at least one SS 1–3 class to apply.');
      return;
    }
    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.map((r, idx) => {
        if (r.isBreak) return r;
        const nextMap = { ...(r.subjectsByGrade || {}) };
        const preferred =
          activeCell?.rowIdx === idx && !activeCell.colKey.startsWith('__')
            ? getCellValue(r, activeCell.colKey).trim()
            : '';
        const sharedSubject =
          preferred || selectedSsClasses.map(m => nextMap[m]?.trim()).find(Boolean) || '';
        if (sharedSubject) {
          selectedSsClasses.forEach(m => {
            nextMap[m] = sharedSubject;
          });
        }
        return { ...r, subjectsByGrade: nextMap };
      }),
    }));
    setSyncSS(false);
    showToast(
      'success',
      `Made ${selectedSsClasses.length} selected SS 1–3 class(es) match across all rows. Individual editing remains unlocked.`
    );
  };

  // Sync all existing rows for Basic 1–5 and JSS 1–3
  const handleSyncAllGroupSubjects = () => {
    const basicMembers = getGroupMembersForColumns('basic', allColumns);
    const jssMembers = getGroupMembersForColumns('jss', allColumns);

    updateDraft(prev => ({
      ...prev,
      rows: prev.rows.map(r => {
        if (r.isBreak) return r;
        const nextMap = { ...(r.subjectsByGrade || {}) };
        [basicMembers, jssMembers].forEach(members => {
          const sharedSubject = members.map(m => nextMap[m]?.trim()).find(Boolean) || '';
          if (sharedSubject) {
            members.forEach(m => {
              nextMap[m] = sharedSubject;
            });
          }
        });
        return { ...r, subjectsByGrade: nextMap };
      }),
    }));
    showToast('success', 'Synchronized Basic 1–5 and JSS 1–3 across all rows.');
  };

  // Auto-generate exam week rows
  const handleGenerateExamWeek = () => {
    const start = new Date(`${genStartDate}T00:00:00`);
    if (Number.isNaN(start.getTime())) {
      showToast('error', 'Please select a valid start date.');
      return;
    }

    const generatedRows: ExamTimetableRow[] = [];
    const cursor = new Date(start);
    let daysAdded = 0;

    while (daysAdded < genDaysCount) {
      const dow = cursor.getDay();
      if (dow !== 0 && dow !== 6) {
        const dateStr = cursor.toISOString().split('T')[0];
        const dayStr = getDayNameFromDate(dateStr);
        for (let p = 0; p < genPapersPerDay; p++) {
          const slot = DEFAULT_TIME_SLOTS[p] || {
            timeSlot: `${String(8 + p * 2).padStart(2, '0')}:30 - ${String(10 + p * 2).padStart(2, '0')}:00`,
            sessionLabel: `Paper ${p + 1}`,
          };
          generatedRows.push({
            id: `EXR-${Date.now()}-${daysAdded}-${p}-${Math.random().toString(36).slice(2, 5)}`,
            date: dateStr,
            day: dayStr,
            timeSlot: slot.timeSlot,
            sessionLabel: slot.sessionLabel,
            subjectsByGrade: {},
          });
        }
        daysAdded++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    updateDraft(prev => ({
      ...prev,
      rows: genReplaceExisting ? generatedRows : [...prev.rows, ...generatedRows],
    }));
    setShowWeekGenerator(false);
    showToast('success', `Generated ${generatedRows.length} exam slots across ${genDaysCount} school days.`);
  };

  // Custom column management
  const handleAddCustomColumn = () => {
    const trimmed = newColumnName.trim();
    if (!trimmed) return;
    if (allColumns.includes(trimmed)) {
      showToast('error', `Column "${trimmed}" already exists in this sheet.`);
      return;
    }
    updateDraft(prev => ({
      ...prev,
      columns: [...allColumns, trimmed],
    }));
    setNewColumnName('');
    setShowAddColumnInput(false);
    showToast('success', `Added column "${trimmed}" to the spreadsheet.`);
  };

  const handleRemoveCustomColumn = (colName: string) => {
    if (GRADE_ORDER.includes(colName as any)) return;
    updateDraft(prev => ({
      ...prev,
      columns: allColumns.filter(c => c !== colName),
    }));
  };

  // Create, duplicate, delete, save
  const handleCreateNewSheet = () => {
    const fresh = createBlankExamTimetable(activeTerm, adminName);
    setDraft(fresh);
    setSelectedId(fresh.id);
    setHasUnsavedChanges(true);
    setActiveCell(null);
    showToast('info', 'Created a new blank exam timetable sheet. Edit cells and click Save & Broadcast.');
  };

  const handleDuplicateSheet = () => {
    const copy: ExamTimetable = {
      ...JSON.parse(JSON.stringify(draft)),
      id: `EXAM-${Date.now()}`,
      title: `${draft.title} (Copy)`,
      published: false,
      updatedAt: new Date().toISOString(),
      updatedBy: adminName,
    };
    setDraft(copy);
    setSelectedId(copy.id);
    setHasUnsavedChanges(true);
    showToast('info', 'Duplicated current spreadsheet as a new draft.');
  };

  const handleSave = (publishState?: boolean) => {
    const finalPayload: ExamTimetable = {
      ...draft,
      title: draft.title.trim() || `${draft.term} Examination Timetable`,
      published: publishState !== undefined ? publishState : draft.published,
      columns: allColumns,
      updatedAt: new Date().toISOString(),
      updatedBy: adminName,
    };
    setDraft(finalPayload);
    setSelectedId(finalPayload.id);
    setHasUnsavedChanges(false);
    onSaveExamTimetable(finalPayload);
    showToast(
      'success',
      finalPayload.published
        ? `Saved & published "${finalPayload.title}" to Students, Parents, and Staff in real time!`
        : `Saved "${finalPayload.title}" as an Admin draft.`
    );
  };

  const handleConfirmDeleteSheet = () => {
    if (!confirmDeleteId) return;
    if (onDeleteExamTimetable) {
      onDeleteExamTimetable(confirmDeleteId);
    }
    const remaining = examTimetables.filter(t => t.id !== confirmDeleteId);
    setConfirmDeleteId(null);
    if (remaining.length > 0) {
      setSelectedId(remaining[0].id);
      setDraft(JSON.parse(JSON.stringify(remaining[0])));
    } else {
      const fresh = createBlankExamTimetable(activeTerm, adminName);
      setDraft(fresh);
      setSelectedId(fresh.id);
    }
    setHasUnsavedChanges(false);
    showToast('info', 'Exam timetable removed.');
  };

  // Excel / CSV Import
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rowsAoa: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });

      // Find header row (first row with >= 2 non-empty cells)
      const headerIdx = rowsAoa.findIndex(r => r.filter(c => String(c).trim() !== '').length >= 2);
      if (headerIdx === -1) {
        showToast('error', 'The uploaded file appears empty or lacks a valid table header.');
        return;
      }

      const headers = rowsAoa[headerIdx].map(h => String(h).trim());
      const dateCol = headers.findIndex(h => h.toLowerCase() === 'date' || h.toLowerCase().includes('exam date'));
      const dayCol = headers.findIndex(h => h.toLowerCase() === 'day');
      const timeCol = headers.findIndex(h => h.toLowerCase().includes('time'));
      const sessionCol = headers.findIndex(h => h.toLowerCase().includes('paper') || h.toLowerCase().includes('session'));

      const metaIndices = new Set([dateCol, dayCol, timeCol, sessionCol].filter(i => i >= 0));
      const importedCols: string[] = [];
      const isGroupedImportHeader = (header: string) =>
        /^(basic\s*1\s*[–-]\s*5|primary\s*1\s*[–-]\s*5|jss\s*1\s*[–-]\s*3|sss?\s*1\s*[–-]\s*3)$/i.test(header.trim());

      headers.forEach((h, i) => {
        if (!metaIndices.has(i) && h && !isGroupedImportHeader(h)) {
          importedCols.push(h);
        }
      });

      const mergedColumns = Array.from(new Set([...allColumns, ...importedCols]));
      const importedRows: ExamTimetableRow[] = [];

      for (let r = headerIdx + 1; r < rowsAoa.length; r++) {
        const line = rowsAoa[r];
        if (!line || line.every(cell => String(cell).trim() === '')) continue;

        const rawDate = dateCol >= 0 ? String(line[dateCol] ?? '').trim() : '';
        const rawDay = dayCol >= 0 ? String(line[dayCol] ?? '').trim() : getDayNameFromDate(rawDate);
        const rawTime = timeCol >= 0 ? String(line[timeCol] ?? '').trim() : '08:30 - 10:00';
        const rawSession = sessionCol >= 0 ? String(line[sessionCol] ?? '').trim() : 'Paper 1';

        let subjectsByGrade: Record<string, string> = {};
        headers.forEach((h, i) => {
          if (!metaIndices.has(i) && h) {
            const val = String(line[i] ?? '').trim();
            if (val) {
              if (/^(basic|primary)\s*1\s*[–-]\s*5$/i.test(h)) {
                BASIC_GRADES.forEach(g => { subjectsByGrade[g] = val; });
              } else if (/^jss\s*1\s*[–-]\s*3$/i.test(h)) {
                JSS_GRADES.forEach(g => { subjectsByGrade[g] = val; });
              } else if (/^sss?\s*1\s*[–-]\s*3$/i.test(h)) {
                SS_GRADES.forEach(g => { subjectsByGrade[g] = val; });
              } else {
                subjectsByGrade = applySubjectValueWithGroupSync(subjectsByGrade, h, val);
              }
            }
          }
        });

        importedRows.push({
          id: `EXR-IMP-${Date.now()}-${r}`,
          date: rawDate,
          day: rawDay || 'Monday',
          timeSlot: rawTime || '08:30 - 10:00',
          sessionLabel: rawSession || 'Paper 1',
          isBreak: rawSession.toLowerCase().includes('break'),
          subjectsByGrade,
        });
      }

      if (importedRows.length === 0) {
        showToast('error', 'No data rows were detected below the header row.');
        return;
      }

      updateDraft(prev => ({
        ...prev,
        columns: mergedColumns,
        rows: importedRows,
      }));
      showToast('success', `Imported ${importedRows.length} rows and ${importedCols.length} class columns from "${file.name}".`);
    } catch (err) {
      console.error('Excel/CSV import failed:', err);
      showToast('error', 'Could not parse that spreadsheet file. Please upload a valid .xlsx, .xls, or .csv file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Excel (.xlsx) Export
  const handleExportExcel = () => {
    const colsToExport = visibleColumns;
    const aoa: any[][] = [
      ["GOD'S HAND INTERNATIONAL MODEL SCHOOL - EXAMINATION TIMETABLE"],
      [`Title: ${draft.title}`, `Type: ${draft.examType}`, `Term: ${draft.term}`, `Session: ${draft.academicYear}`],
      [],
      ['Exam Date', 'Day', 'Time Slot', 'Paper / Session', ...colsToExport],
      ...draft.rows.map(row => [
        row.date,
        row.day,
        row.timeSlot,
        row.sessionLabel,
        ...colsToExport.map(col => getCellValue(row, col) || (row.isBreak ? 'BREAK' : '')),
      ]),
    ];

    if (draft.notes?.trim()) {
      aoa.push([], ['Instructions:', draft.notes.trim()]);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Exam Timetable');
    const safeName = (draft.title || 'Exam_Timetable').replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(wb, `${safeName}.xlsx`);
    showToast('success', 'Excel spreadsheet (.xlsx) downloaded.');
  };

  // CSV Export
  const handleExportCSV = () => {
    const colsToExport = visibleColumns;
    const escape = (v: string) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header = ['Exam Date', 'Day', 'Time Slot', 'Paper / Session', ...colsToExport].map(escape).join(',');
    const lines = draft.rows.map(row =>
      [
        row.date,
        row.day,
        row.timeSlot,
        row.sessionLabel,
        ...colsToExport.map(col => getCellValue(row, col) || (row.isBreak ? 'BREAK' : '')),
      ]
        .map(escape)
        .join(',')
    );
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draft.title || 'Exam_Timetable').replace(/[^a-zA-Z0-9_-]+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', 'CSV spreadsheet downloaded.');
  };

  // Landscape PDF Export
  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const colsToExport = visibleColumns;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text("GOD'S HAND INTERNATIONAL MODEL SCHOOL", 40, 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`${draft.title}  •  ${draft.term}  •  ${draft.academicYear}`, 40, 54);

    autoTable(doc, {
      startY: 68,
      head: [['Date', 'Day', 'Time Slot', 'Session', ...colsToExport]],
      body: draft.rows.map(row => [
        row.date,
        row.day,
        row.timeSlot,
        row.sessionLabel,
        ...colsToExport.map(col => getCellValue(row, col) || (row.isBreak ? 'BREAK' : '—')),
      ]),
      styles: { fontSize: colsToExport.length > 10 ? 6.5 : 8, cellPadding: 4, lineColor: [203, 213, 225], lineWidth: 0.5 },
      headStyles: { fillColor: [30, 58, 138], textColor: [250, 204, 21], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 30, right: 30 },
    });

    if (draft.notes?.trim()) {
      const finalY = (doc as any).lastAutoTable?.finalY || 460;
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(`Instructions: ${draft.notes.trim()}`, 40, Math.min(finalY + 20, 560), { maxWidth: 760 });
    }

    const safeName = (draft.title || 'Exam_Timetable').replace(/[^a-zA-Z0-9_-]+/g, '_');
    doc.save(`${safeName}.pdf`);
    showToast('success', 'Landscape PDF timetable downloaded.');
  };

  // Active cell display helper
  const activeCellCoordinate = useMemo(() => {
    if (!activeCell) return 'None';
    const cIdx = orderedColumnKeys.indexOf(activeCell.colKey);
    const colLetter = cIdx >= 0 ? getExcelColumnLetter(cIdx) : '?';
    return `${colLetter}${activeCell.rowIdx + 1}`;
  }, [activeCell, orderedColumnKeys]);

  const activeCellHeaderLabel = useMemo(() => {
    if (!activeCell) return 'Click any cell to edit or paste from Excel';
    const metaMatch = metaColumns.find(m => m.key === activeCell.colKey);
    const row = draft.rows[activeCell.rowIdx];
    const colTitle = metaMatch ? metaMatch.label : activeCell.colKey;
    return `${colTitle} · Row ${activeCell.rowIdx + 1}${row?.day ? ` (${row.day})` : ''}`;
  }, [activeCell, draft.rows]);

  const activeCellValue = useMemo(() => {
    if (!activeCell) return '';
    const row = draft.rows[activeCell.rowIdx];
    return row ? getCellValue(row, activeCell.colKey) : '';
  }, [activeCell, draft.rows]);

  return (
    <div className="space-y-6 w-full max-w-full">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b-2 border-slate-100 pb-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl sm:text-3xl shrink-0">🗓️</span>
            <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-blue-900 font-serif break-words whitespace-normal">
              Exam Timetable Spreadsheet
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 break-words whitespace-normal">
            Create, edit, paste from Excel, import/export, and publish official examination timetables in a multi-class spreadsheet grid.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-blue-950 font-black text-xs uppercase tracking-wider rounded-xl border border-slate-300 transition-all flex items-center gap-1.5"
          >
            <span>💾</span>
            <span>Save Draft</span>
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            <span>📢</span>
            <span>Save & Publish Timetable</span>
          </button>
        </div>
      </div>

      {/* Status Toast Banner */}
      {statusBanner && (
        <div
          className={`p-4 rounded-2xl border-2 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : statusBanner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-blue-50 border-blue-300 text-blue-950'
          }`}
        >
          <span className="break-words whitespace-normal">{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-black/5 font-black flex items-center justify-center shrink-0"
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sheet Switcher & Management Bar */}
      <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1.5">
            <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
              Saved Exam Timetable Sheets ({examTimetables.length})
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={draft.id}
                onChange={(e) => {
                  const chosen = examTimetables.find(t => t.id === e.target.value);
                  if (chosen) {
                    setSelectedId(chosen.id);
                    setDraft(JSON.parse(JSON.stringify(chosen)));
                    setHasUnsavedChanges(false);
                    setActiveCell(null);
                  }
                }}
                className="flex-1 min-w-[220px] min-h-[44px] px-3.5 py-2 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950 outline-none focus:border-blue-900"
              >
                {!examTimetables.some(t => t.id === draft.id) && (
                  <option value={draft.id}>{draft.title} (Unsaved New Sheet)</option>
                )}
                {examTimetables.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.term} ({t.published ? 'Published' : 'Draft'})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleCreateNewSheet}
                className="min-h-[44px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-xs transition-all"
              >
                + New Sheet
              </button>
              <button
                type="button"
                onClick={handleDuplicateSheet}
                className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-black text-xs uppercase tracking-wider rounded-xl transition-all"
              >
                Duplicate
              </button>
              {examTimetables.some(t => t.id === draft.id) && (
                confirmDeleteId === draft.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleConfirmDeleteSheet}
                      className="min-h-[44px] px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase rounded-xl"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 text-slate-600 font-bold text-xs rounded-xl"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(draft.id)}
                    className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                  >
                    Delete Sheet
                  </button>
                )
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-semibold">
            <span>
              Status:{' '}
              <strong className={draft.published ? 'text-emerald-700' : 'text-amber-700'}>
                {draft.published ? 'Published to Portals' : 'Admin Draft'}
              </strong>
            </span>
            {hasUnsavedChanges && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-bold">Unsaved edits</span>
              </>
            )}
          </div>
        </div>

        {/* Timetable Metadata Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
              Examination Title
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => updateDraft(prev => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. First Term Examination Timetable"
              className="w-full min-h-[44px] px-3 py-2 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950 outline-none focus:border-blue-900"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
              Exam Category
            </label>
            <select
              value={draft.examType}
              onChange={(e) => updateDraft(prev => ({ ...prev, examType: e.target.value as ExamTimetable['examType'] }))}
              className="w-full min-h-[44px] px-3 py-2 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950 outline-none focus:border-blue-900"
            >
              <option value="Terminal Exam">Terminal Exam</option>
              <option value="Mid-Term Test">Mid-Term Test</option>
              <option value="Mock Exam">Mock Exam</option>
              <option value="Entrance Exam">Entrance Exam</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
              Academic Term
            </label>
            <select
              value={draft.term}
              onChange={(e) => updateDraft(prev => ({ ...prev, term: e.target.value }))}
              className="w-full min-h-[44px] px-3 py-2 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950 outline-none focus:border-blue-900"
            >
              <option value="First Term">First Term</option>
              <option value="Second Term">Second Term</option>
              <option value="Third Term">Third Term</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
              Academic Session
            </label>
            <input
              type="text"
              value={draft.academicYear}
              onChange={(e) => updateDraft(prev => ({ ...prev, academicYear: e.target.value }))}
              placeholder="2025/2026 Academic Session"
              className="w-full min-h-[44px] px-3 py-2 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs sm:text-sm text-blue-950 outline-none focus:border-blue-900"
            />
          </div>
        </div>
      </div>

      {/* Spreadsheet Controls & Import/Export Toolbar */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-3 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Row & Template Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleAddRow(false)}
              className="min-h-[44px] px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5"
            >
              <span>➕</span>
              <span>Add Exam Row</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddRow(true)}
              className="min-h-[44px] px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-black text-xs uppercase tracking-wider rounded-xl border border-amber-300 transition-all flex items-center gap-1.5"
            >
              <span>☕</span>
              <span>Add Break Row</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWeekGenerator(v => !v)}
              className="min-h-[44px] px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 font-black text-xs uppercase tracking-wider rounded-xl border border-indigo-200 transition-all flex items-center gap-1.5"
            >
              <span>⚡</span>
              <span>Generate Exam Week</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddColumnInput(v => !v)}
              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-xs uppercase tracking-wider rounded-xl border border-slate-300 transition-all"
            >
              + Column
            </button>
          </div>

          {/* Import / Export / View Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-blue-950 font-black text-xs uppercase tracking-wider rounded-xl border border-slate-300 transition-all flex items-center gap-1.5"
              title="Import existing .xlsx or .csv exam schedule"
            >
              <span>📥</span>
              <span>Import Excel/CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5"
            >
              <span>📊</span>
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="min-h-[44px] px-3.5 py-2 bg-slate-700 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="min-h-[44px] px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center gap-1.5"
            >
              <span>🖨️</span>
              <span>PDF</span>
            </button>

            <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('spreadsheet')}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-black uppercase ${
                  viewMode === 'spreadsheet' ? 'bg-blue-900 text-yellow-400' : 'text-slate-600'
                }`}
              >
                Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-black uppercase ${
                  viewMode === 'cards' ? 'bg-blue-900 text-yellow-400' : 'text-slate-600'
                }`}
              >
                Cards
              </button>
            </div>
          </div>
        </div>

        {/* Inline Exam Week Generator Panel */}
        {showWeekGenerator && (
          <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-indigo-950 uppercase tracking-wider">
                ⚡ Auto-Generate Exam Week Rows
              </h4>
              <button
                type="button"
                onClick={() => setShowWeekGenerator(false)}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-950"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase block mb-1">Start Date</label>
                <input
                  type="date"
                  value={genStartDate}
                  onChange={(e) => setGenStartDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-blue-950"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase block mb-1">School Days (1–10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={genDaysCount}
                  onChange={(e) => setGenDaysCount(Math.max(1, Math.min(10, Number(e.target.value) || 5)))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-blue-950"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-600 uppercase block mb-1">Papers Per Day (1–3)</label>
                <select
                  value={genPapersPerDay}
                  onChange={(e) => setGenPapersPerDay(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-blue-950"
                >
                  <option value={1}>1 Paper / Day</option>
                  <option value={2}>2 Papers / Day</option>
                  <option value={3}>3 Papers / Day</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genReplaceExisting}
                    onChange={(e) => setGenReplaceExisting(e.target.checked)}
                    className="w-4 h-4 accent-blue-900"
                  />
                  <span>Replace existing rows</span>
                </label>
                <button
                  type="button"
                  onClick={handleGenerateExamWeek}
                  className="min-h-[44px] px-4 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase rounded-xl"
                >
                  Generate Rows
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Add Custom Column Input */}
        {showAddColumnInput && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newColumnName}
              onChange={(e) => setNewColumnName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomColumn();
                }
              }}
              placeholder="Enter new column name (e.g. Hall / Venue, Chief Invigilator, JSS 1A)"
              className="flex-1 min-w-[220px] min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-blue-950"
            />
            <button
              type="button"
              onClick={handleAddCustomColumn}
              className="min-h-[44px] px-4 py-2 bg-blue-900 text-yellow-400 font-black text-xs uppercase rounded-xl"
            >
              Add Column
            </button>
            <button
              type="button"
              onClick={() => setShowAddColumnInput(false)}
              className="min-h-[44px] px-3 py-2 bg-white border border-slate-300 text-slate-600 font-bold text-xs rounded-xl"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Class Group Column Filter Tabs & Shared-Subject Sync */}
        <div className="flex flex-col gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {COLUMN_GROUPS.map(g => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setColumnGroup(g.key)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                    columnGroup === g.key
                      ? 'bg-blue-900 text-yellow-400 shadow-xs'
                      : 'text-slate-600 hover:text-blue-950'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 font-semibold">
              {draft.rows.length} rows · {visibleColumns.length} visible columns · Tip: Paste cells directly from Excel
            </span>
          </div>

          {/* Shared Subject & Granular SS 1–3 Selector Bar */}
          <div className="space-y-3 p-3.5 bg-blue-50/80 border border-blue-200 rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-blue-950">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncBasic}
                    onChange={(e) => setSyncBasic(e.target.checked)}
                    className="w-4 h-4 accent-indigo-900 rounded cursor-pointer shrink-0"
                  />
                  <span>🔗 Basic 1–5 Live Sync</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncJss}
                    onChange={(e) => setSyncJss(e.target.checked)}
                    className="w-4 h-4 accent-emerald-800 rounded cursor-pointer shrink-0"
                  />
                  <span>🔗 JSS 1–3 Live Sync</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncSS}
                    onChange={(e) => setSyncSS(e.target.checked)}
                    className="w-4 h-4 accent-purple-800 rounded cursor-pointer shrink-0"
                  />
                  <span>
                    🔗 SS 1–3 Live Sync While Typing{' '}
                    <span className="font-medium text-slate-600">
                      ({syncSS ? 'linked typing' : 'OFF = edit each SS cell individually'})
                    </span>
                  </span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleSyncAllGroupSubjects}
                className="min-h-[36px] px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-[11px] uppercase tracking-wider rounded-lg transition-all shrink-0"
              >
                Sync Basic 1–5 &amp; JSS 1–3 Rows
              </button>
            </div>

            {/* Choose Which SS 1–3 Classes Share the Same Subject */}
            <div className="pt-2.5 border-t border-blue-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-black text-purple-950 uppercase tracking-wider">
                  🎯 Choose Which SS 1–3 Classes Are Made the Same ({selectedSsClasses.length}/{allSsColumns.length} selected):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses([...allSsColumns])}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    All SS 1–3
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => c.toLowerCase().includes('science')))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    Science Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => /\(art\)/i.test(c)))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    Art Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => /\(commercial\)/i.test(c)))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    Commercial Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => c.toLowerCase().startsWith('ss 1') || c.toLowerCase().startsWith('ss1')))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    SS 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => c.toLowerCase().startsWith('ss 2') || c.toLowerCase().startsWith('ss2')))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    SS 2
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses(allSsColumns.filter(c => c.toLowerCase().startsWith('ss 3') || c.toLowerCase().startsWith('ss3')))}
                    className="px-2.5 py-1 bg-white hover:bg-purple-100 border border-purple-300 text-purple-950 rounded-md text-[10px] font-black uppercase"
                  >
                    SS 3
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSsClasses([])}
                    className="px-2.5 py-1 bg-white hover:bg-rose-50 border border-slate-300 text-slate-600 rounded-md text-[10px] font-black uppercase"
                  >
                    None
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {allSsColumns.map(ssCol => {
                    const checked = selectedSsClasses.includes(ssCol);
                    return (
                      <label
                        key={ssCol}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-all ${
                          checked
                            ? 'bg-purple-900 text-yellow-300 border-purple-950 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-300 hover:border-purple-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSsClassSelection(ssCol)}
                          className="w-3.5 h-3.5 accent-yellow-400 cursor-pointer"
                        />
                        <span>{ssCol}</span>
                      </label>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleSyncSelectedSsAllRows}
                  disabled={selectedSsClasses.length === 0}
                  className="min-h-[38px] px-3.5 py-1.5 bg-purple-900 hover:bg-purple-800 disabled:opacity-40 text-yellow-300 font-black text-[11px] uppercase tracking-wider rounded-lg transition-all shrink-0"
                  title="Make all selected SS 1–3 classes have the same subject across every row, while still allowing individual edits afterwards"
                >
                  Make Selected SS 1–3 Same (All Rows)
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Excel-style Formula Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 bg-slate-50 border border-slate-300 rounded-xl">
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 bg-white border border-slate-300 rounded-md font-mono text-xs font-black text-blue-950 min-w-[52px] text-center">
              {activeCellCoordinate}
            </span>
            <span className="text-xs font-bold text-slate-500 italic">fx</span>
          </div>
          <input
            type="text"
            disabled={!activeCell}
            value={activeCellValue}
            onChange={(e) => {
              if (activeCell) {
                setCellValue(activeCell.rowIdx, activeCell.colKey, e.target.value);
              }
            }}
            list="exam-subject-suggestions"
            placeholder={activeCellHeaderLabel}
            className="flex-1 min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs font-bold text-blue-950 outline-none focus:border-blue-900 disabled:bg-slate-100 disabled:text-slate-400"
          />
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!activeCell || activeCell.colKey.startsWith('__') || selectedSsClasses.length === 0}
              onClick={handleCopyActiveToSelectedSs}
              className="min-h-[40px] px-3 py-1.5 bg-purple-900 hover:bg-purple-800 disabled:opacity-40 text-yellow-300 border border-purple-950 rounded-lg text-[11px] font-black uppercase"
              title="Copy active cell subject to only the checked SS 1–3 classes in this row, then edit any class individually"
            >
              Copy to Selected SS 1–3
            </button>
            <button
              type="button"
              disabled={!activeCell || activeCell.colKey.startsWith('__')}
              onClick={handleFillRowAcross}
              className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-blue-50 disabled:opacity-40 text-blue-950 border border-slate-300 rounded-lg text-[11px] font-black uppercase"
              title="Copy active subject across all visible class columns in this row"
            >
              Fill Row Across
            </button>
            <button
              type="button"
              disabled={!activeCell}
              onClick={() => activeCell && setCellValue(activeCell.rowIdx, activeCell.colKey, '')}
              className="min-h-[40px] px-3 py-1.5 bg-white hover:bg-rose-50 disabled:opacity-40 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-black uppercase"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Autocomplete Datalist for Subjects */}
      <datalist id="exam-subject-suggestions">
        {subjectSuggestions.map(subj => (
          <option key={subj} value={subj} />
        ))}
      </datalist>

      {/* SPREADSHEET GRID VIEW */}
      {viewMode === 'spreadsheet' ? (
        <div className="w-full max-w-full overflow-x-auto rounded-2xl border-2 border-slate-300 bg-white shadow-sm">
          <table className="w-full border-collapse text-xs">
            <thead>
              {/* Excel Column Letters Row */}
              <tr className="bg-slate-200 text-slate-600 border-b border-slate-300 select-none">
                <th className="sticky left-0 z-20 bg-slate-200 border-r border-slate-300 px-2 py-1 text-center font-mono text-[10px] font-black w-20">
                  Row
                </th>
                {orderedColumnKeys.map((colKey, colIdx) => (
                  <th
                    key={`letter-${colKey}`}
                    className="border-r border-slate-300 px-2 py-1 text-center font-mono text-[10px] font-black"
                  >
                    {getExcelColumnLetter(colIdx)}
                  </th>
                ))}
              </tr>

              {/* Column Header Names */}
              <tr className="bg-blue-900 text-white border-b-2 border-blue-950">
                <th className="sticky left-0 z-20 bg-blue-950 border-r border-blue-800 px-2 py-2.5 text-center font-black text-[10px] uppercase tracking-wider text-yellow-400 min-w-[92px]">
                  # / Actions
                </th>
                {metaColumns.map(m => (
                  <th
                    key={m.key}
                    className={`border-r border-blue-800 px-2.5 py-2.5 text-left font-black text-[11px] uppercase tracking-wider text-yellow-300 ${m.widthClass}`}
                  >
                    {m.label}
                  </th>
                ))}
                {visibleColumns.map(col => {
                  const isVirtualGroup = col === BASIC_GROUP_COL || col === JSS_GROUP_COL || col === SS_GROUP_COL;
                  const isCustom = !isVirtualGroup && !GRADE_ORDER.includes(col as any);
                  const levelGroup = getLevelGroupKey(col);
                  const isSsSelected = levelGroup === 'ss' && (isVirtualGroup || selectedSsClasses.includes(col));
                  const isGroupSynced =
                    isVirtualGroup ||
                    (levelGroup === 'basic' && syncBasic) ||
                    (levelGroup === 'jss' && syncJss) ||
                    (levelGroup === 'ss' && syncSS && isSsSelected);
                  return (
                    <th
                      key={col}
                      className={`border-r border-blue-800 px-2.5 py-2 text-left font-black text-[11px] uppercase tracking-wider text-white min-w-[162px] ${
                        levelGroup === 'basic'
                          ? 'bg-indigo-900'
                          : levelGroup === 'jss'
                          ? 'bg-emerald-900'
                          : levelGroup === 'ss'
                          ? isSsSelected
                            ? 'bg-purple-900'
                            : 'bg-slate-800'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="min-w-0">
                          <span className="truncate block">{col}</span>
                          {levelGroup === 'basic' && (isGroupSynced) && (
                            <span className="block text-[9px] font-bold text-yellow-300/90 normal-case tracking-normal">
                              🔗 Same Subject (Basic 1–5)
                            </span>
                          )}
                          {levelGroup === 'jss' && (isGroupSynced) && (
                            <span className="block text-[9px] font-bold text-yellow-300/90 normal-case tracking-normal">
                              🔗 Same Subject (JSS 1–3)
                            </span>
                          )}
                          {levelGroup === 'ss' && !isVirtualGroup && (
                            <button
                              type="button"
                              onClick={() => toggleSsClassSelection(col)}
                              className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold normal-case tracking-normal transition-colors ${
                                isSsSelected
                                  ? 'bg-purple-950/80 text-yellow-300 hover:bg-purple-700'
                                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                              }`}
                              title="Click to include or exclude this class from SS 1–3 batch sync"
                            >
                              {isSsSelected
                                ? syncSS
                                  ? '🔗 Synced SS Group'
                                  : '✓ In SS Group (Edit Solo)'
                                : '✎ Independent'}
                            </button>
                          )}
                          {col === SS_GROUP_COL && (
                            <span className="block text-[9px] font-bold text-yellow-300/90 normal-case tracking-normal">
                              🎯 Updates {selectedSsClasses.length} selected SS class(es)
                            </span>
                          )}
                        </div>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomColumn(col)}
                            className="text-[10px] text-rose-300 hover:text-white px-1 rounded"
                            title={`Remove custom column ${col}`}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {draft.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={1 + orderedColumnKeys.length}
                    className="py-12 px-6 text-center text-slate-500 text-xs font-bold"
                  >
                    No exam rows in this sheet yet. Click "Add Exam Row", "Generate Exam Week", or "Import Excel/CSV".
                  </td>
                </tr>
              ) : (
                draft.rows.map((row, rowIdx) => (
                  <tr
                    key={row.id}
                    className={`border-b border-slate-300 transition-colors ${
                      row.isBreak
                        ? 'bg-amber-50/90 hover:bg-amber-100/70'
                        : rowIdx % 2 === 0
                        ? 'bg-white hover:bg-blue-50/30'
                        : 'bg-slate-50/60 hover:bg-blue-50/30'
                    }`}
                  >
                    {/* Row Index & Quick Row Tools */}
                    <td className="sticky left-0 z-10 bg-slate-100 border-r border-slate-300 px-1.5 py-1 text-center align-middle">
                      <div className="flex items-center justify-center gap-0.5">
                        <span className="font-mono font-black text-slate-600 text-[11px] w-5">
                          {rowIdx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMoveRow(rowIdx, -1)}
                          disabled={rowIdx === 0}
                          className="w-5 h-6 rounded hover:bg-slate-200 disabled:opacity-30 text-[10px] font-black text-slate-600"
                          title="Move row up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveRow(rowIdx, 1)}
                          disabled={rowIdx === draft.rows.length - 1}
                          className="w-5 h-6 rounded hover:bg-slate-200 disabled:opacity-30 text-[10px] font-black text-slate-600"
                          title="Move row down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(rowIdx)}
                          className="w-5 h-6 rounded hover:bg-blue-100 text-[10px] font-black text-blue-800"
                          title="Duplicate row"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBreakRow(rowIdx)}
                          className={`w-5 h-6 rounded text-[10px] ${
                            row.isBreak ? 'bg-amber-300 text-amber-950' : 'hover:bg-amber-100 text-amber-700'
                          }`}
                          title="Toggle Break / Exam Row"
                        >
                          ☕
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(rowIdx)}
                          className="w-5 h-6 rounded hover:bg-rose-100 text-[10px] font-black text-rose-600"
                          title="Delete row"
                        >
                          ✕
                        </button>
                      </div>
                    </td>

                    {/* Date Cell */}
                    <td className="border-r border-slate-300 p-0">
                      <input
                        ref={(el) => { cellRefs.current[`${rowIdx}::__date`] = el; }}
                        type="date"
                        value={row.date}
                        onFocus={() => setActiveCell({ rowIdx, colKey: '__date' })}
                        onChange={(e) => setCellValue(rowIdx, '__date', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIdx, '__date')}
                        onPaste={(e) => handleCellPaste(e, rowIdx, '__date')}
                        className={`w-full min-h-[40px] px-2 py-1.5 bg-transparent font-mono text-xs font-bold text-blue-950 outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-700 ${
                          activeCell?.rowIdx === rowIdx && activeCell?.colKey === '__date' ? 'ring-2 ring-inset ring-blue-700 bg-blue-50/70' : ''
                        }`}
                      />
                    </td>

                    {/* Day Cell */}
                    <td className="border-r border-slate-300 p-0">
                      <input
                        ref={(el) => { cellRefs.current[`${rowIdx}::__day`] = el; }}
                        type="text"
                        value={row.day}
                        onFocus={() => setActiveCell({ rowIdx, colKey: '__day' })}
                        onChange={(e) => setCellValue(rowIdx, '__day', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIdx, '__day')}
                        onPaste={(e) => handleCellPaste(e, rowIdx, '__day')}
                        className={`w-full min-h-[40px] px-2 py-1.5 bg-transparent text-xs font-bold text-slate-700 outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-700 ${
                          activeCell?.rowIdx === rowIdx && activeCell?.colKey === '__day' ? 'ring-2 ring-inset ring-blue-700 bg-blue-50/70' : ''
                        }`}
                      />
                    </td>

                    {/* Time Slot Cell */}
                    <td className="border-r border-slate-300 p-0">
                      <input
                        ref={(el) => { cellRefs.current[`${rowIdx}::__timeSlot`] = el; }}
                        type="text"
                        value={row.timeSlot}
                        onFocus={() => setActiveCell({ rowIdx, colKey: '__timeSlot' })}
                        onChange={(e) => setCellValue(rowIdx, '__timeSlot', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIdx, '__timeSlot')}
                        onPaste={(e) => handleCellPaste(e, rowIdx, '__timeSlot')}
                        placeholder="08:30 - 10:00"
                        className={`w-full min-h-[40px] px-2 py-1.5 bg-transparent font-mono text-xs font-bold text-blue-900 outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-700 ${
                          activeCell?.rowIdx === rowIdx && activeCell?.colKey === '__timeSlot' ? 'ring-2 ring-inset ring-blue-700 bg-blue-50/70' : ''
                        }`}
                      />
                    </td>

                    {/* Paper / Session Cell */}
                    <td className="border-r border-slate-300 p-0">
                      <input
                        ref={(el) => { cellRefs.current[`${rowIdx}::__sessionLabel`] = el; }}
                        type="text"
                        value={row.sessionLabel}
                        onFocus={() => setActiveCell({ rowIdx, colKey: '__sessionLabel' })}
                        onChange={(e) => setCellValue(rowIdx, '__sessionLabel', e.target.value)}
                        onKeyDown={(e) => handleCellKeyDown(e, rowIdx, '__sessionLabel')}
                        onPaste={(e) => handleCellPaste(e, rowIdx, '__sessionLabel')}
                        placeholder="Paper 1 (Morning)"
                        className={`w-full min-h-[40px] px-2 py-1.5 bg-transparent text-xs font-bold outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-700 ${
                          row.isBreak ? 'text-amber-900 italic' : 'text-slate-700'
                        } ${
                          activeCell?.rowIdx === rowIdx && activeCell?.colKey === '__sessionLabel' ? 'ring-2 ring-inset ring-blue-700 bg-blue-50/70' : ''
                        }`}
                      />
                    </td>

                    {/* Class / Grade Subject Cells */}
                    {visibleColumns.map(col => {
                      const val = getCellValue(row, col);
                      const isActive = activeCell?.rowIdx === rowIdx && activeCell?.colKey === col;
                      return (
                        <td key={`${row.id}-${col}`} className="border-r border-slate-300 p-0">
                          <input
                            ref={(el) => { cellRefs.current[`${rowIdx}::${col}`] = el; }}
                            type="text"
                            list="exam-subject-suggestions"
                            value={val}
                            onFocus={() => setActiveCell({ rowIdx, colKey: col })}
                            onChange={(e) => setCellValue(rowIdx, col, e.target.value)}
                            onKeyDown={(e) => handleCellKeyDown(e, rowIdx, col)}
                            onPaste={(e) => handleCellPaste(e, rowIdx, col)}
                            placeholder={row.isBreak ? 'Break' : '—'}
                            className={`w-full min-h-[40px] px-2.5 py-1.5 bg-transparent text-xs font-semibold outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-700 ${
                              val ? 'text-blue-950 font-bold' : 'text-slate-400'
                            } ${isActive ? 'ring-2 ring-inset ring-blue-700 bg-blue-50/70' : ''}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* MOBILE / COMPACT ROW CARDS VIEW */
        <div className="space-y-4">
          {draft.rows.map((row, rowIdx) => (
            <div
              key={row.id}
              className={`rounded-2xl border-2 p-4 space-y-3 ${
                row.isBreak ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-mono font-black text-xs text-blue-950">
                  Row #{rowIdx + 1} · {row.day} ({row.date}) · {row.timeSlot}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDuplicateRow(rowIdx)}
                    className="min-h-[36px] px-2.5 py-1 bg-slate-100 text-blue-900 rounded-lg text-xs font-bold"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(rowIdx)}
                    className="min-h-[36px] px-2.5 py-1 bg-rose-50 text-rose-700 rounded-lg text-xs font-bold"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase block mb-1">Date</label>
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => setCellValue(rowIdx, '__date', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase block mb-1">Day</label>
                  <input
                    type="text"
                    value={row.day}
                    onChange={(e) => setCellValue(rowIdx, '__day', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase block mb-1">Time Slot</label>
                  <input
                    type="text"
                    value={row.timeSlot}
                    onChange={(e) => setCellValue(rowIdx, '__timeSlot', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase block mb-1">Paper / Session</label>
                  <input
                    type="text"
                    value={row.sessionLabel}
                    onChange={(e) => setCellValue(rowIdx, '__sessionLabel', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
                {visibleColumns.map(col => (
                  <div key={`${row.id}-card-${col}`}>
                    <label className="text-[10px] font-black text-blue-900 uppercase block mb-1 truncate">
                      {col}
                    </label>
                    <input
                      type="text"
                      list="exam-subject-suggestions"
                      value={getCellValue(row, col)}
                      onChange={(e) => setCellValue(rowIdx, col, e.target.value)}
                      placeholder="Enter subject..."
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-blue-950"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* General Exam Instructions & Save Bar */}
      <div className="bg-slate-50 border-2 border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-black text-blue-950 uppercase tracking-wider block">
            📌 Examination Rules & Instructions (Printed on PDF & Shown to Students/Parents)
          </label>
          <textarea
            rows={2}
            value={draft.notes || ''}
            onChange={(e) => updateDraft(prev => ({ ...prev, notes: e.target.value }))}
            placeholder="Enter examination rules, arrival time, and clearance instructions..."
            className="w-full px-3.5 py-2.5 bg-white border-2 border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 outline-none focus:border-blue-900"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <span className="text-xs text-slate-500 font-medium">
            Last updated: {draft.updatedAt ? new Date(draft.updatedAt).toLocaleString() : 'Not saved yet'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="min-h-[44px] px-4 py-2 bg-white hover:bg-slate-100 text-blue-950 border border-slate-300 font-black text-xs uppercase rounded-xl"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="min-h-[44px] px-6 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase rounded-xl shadow-md"
            >
              📢 Save & Publish Timetable
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
