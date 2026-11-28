import { ClassTimetable, Course, ExamTimetable, GradeLevel, TeacherAssignmentRole } from '../types';

/**
 * Normalizes a course or subject title so that redundant class suffixes
 * (e.g. "for JSS 1", "for SS 2", " - JSS 1", "(JSS 1)") are stripped away cleanly.
 * Ensures "Mathematics for JSS 1" and "Mathematics for SS 2" become simply "Mathematics".
 */
export function normalizeCourseName(rawName: string): string {
  if (!rawName) return '';
  let name = rawName.trim();

  // Pattern 1: Suffix with "for/in/to <grade>" e.g. "Mathematics for JSS 1", "English for Primary 5"
  name = name.replace(/\s+(?:for|in|to)\s+(?:cr[èe]che|prenursery|pre-nursery|nursery|basic|primary|jss|sss|ss|kg)\s*\d*[^)]*$/i, '');

  // Pattern 2: Parentheses suffix e.g. "Mathematics (JSS 1)", "Civic Education (SS2)"
  name = name.replace(/\s*\(\s*(?:cr[èe]che|prenursery|pre-nursery|nursery|basic|primary|jss|sss|ss|kg)[^)]*\)$/i, '');

  // Pattern 3: Dash / hyphen suffix e.g. "Mathematics - JSS 1", "Basic Science - Primary 4"
  name = name.replace(/\s*[-–—]\s*(?:cr[èe]che|prenursery|pre-nursery|nursery|basic|primary|jss|sss|ss|kg).*$/i, '');

  // Pattern 4: Bare grade suffix e.g. "Mathematics JSS1", "English SSS 2"
  name = name.replace(/\s+(?:cr[èe]che|prenursery|pre-nursery|nursery|basic|primary|jss|sss|ss|kg)\s*\d+$/i, '');

  // Clean trailing punctuation and spaces
  name = name.replace(/[-–—,:;()]+$/, '').trim();

  // Return formatted name; preserve proper casing if already title-cased, otherwise clean up
  if (name.length > 0) {
    // Standardize leading letter of each word to uppercase
    return name
      .split(/\s+/)
      .map(word => {
        // preserve uppercase acronyms like ICT, CRS, IRS, PHE
        if (/^[A-Z]{2,5}$/.test(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }

  return rawName.trim();
}

const NON_SUBJECT_TIMETABLE_TERMS = new Set([
  '',
  '-',
  '—',
  '–',
  'n/a',
  'na',
  'none',
  'nil',
  'break',
  'short break',
  'snack break',
  'long break',
  'long break & lunch',
  'lunch',
  'lunch break',
  'rest',
  'rest & play',
  'play',
  'play time',
  'no exam',
  'general revision',
  'revision',
  'assembly',
  'morning assembly',
  'friday assembly',
  'devotion',
  'morning devotion',
  'dismissal',
  'dismissal prep',
  'closing',
  'video & cartoons',
  'club activities',
  'sports & clubs',
  'library period',
  'weekly review',
  'free period'
]);

/**
 * Checks whether a timetable cell value is a break/activity placeholder rather than an academic subject.
 */
export function isNonSubjectTimetableSlot(rawSubject?: string | null): boolean {
  if (!rawSubject) return true;
  const trimmed = rawSubject.replace(/\s+/g, ' ').trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if (NON_SUBJECT_TIMETABLE_TERMS.has(lower)) return true;
  if (/\b(short break|snack break|long break|lunch break|no exam|rest & play|dismissal prep)\b/i.test(lower)) {
    return true;
  }
  return false;
}

/**
 * Generates normalized grade lookup keys (supporting legacy/alias names such as Primary <-> Basic,
 * SSS <-> SS, Commerce & Arts <-> Commerce and Arts, and level group keys).
 */
export function getGradeLookupAliases(grade: string): string[] {
  const g = (grade || '').replace(/\s+/g, ' ').trim();
  if (!g) return [];
  const lower = g.toLowerCase();
  const keys = new Set<string>([lower]);

  // Basic <-> Primary
  const basicMatch = lower.match(/^(?:basic|primary)\s*(\d+)$/i);
  if (basicMatch) {
    const num = basicMatch[1];
    keys.add(`basic ${num}`);
    keys.add(`basic${num}`);
    keys.add(`primary ${num}`);
    keys.add(`primary${num}`);
    if (Number(num) >= 1 && Number(num) <= 5) {
      keys.add('basic 1–5');
      keys.add('basic 1-5');
    }
  }

  // JSS 1-3
  const jssMatch = lower.match(/^jss\s*(\d+)$/i);
  if (jssMatch) {
    const num = jssMatch[1];
    keys.add(`jss ${num}`);
    keys.add(`jss${num}`);
    keys.add('jss 1–3');
    keys.add('jss 1-3');
  }

  // SS / SSS 1-3 (standalone Science, Art, Commercial + legacy compatibility)
  const ssStreamMatch = lower.match(/^sss?\s*(\d+)\s*\((.+)\)$/i);
  if (ssStreamMatch) {
    const num = ssStreamMatch[1];
    const stream = ssStreamMatch[2].replace(/\s*&\s*/g, ' and ').trim();
    const streamAmp = stream.replace(/\band\b/g, '&');
    keys.add(`ss ${num} (${stream})`);
    keys.add(`ss${num} (${stream})`);
    keys.add(`sss ${num} (${stream})`);
    keys.add(`ss ${num} (${streamAmp})`);
    keys.add(`ss${num} (${streamAmp})`);
    keys.add(`sss ${num} (${streamAmp})`);
    if (stream === 'art' || stream === 'arts') {
      keys.add(`ss ${num} (art)`);
      keys.add(`ss${num} (art)`);
      keys.add(`ss ${num} (arts)`);
      keys.add(`ss${num} (arts)`);
    } else if (stream === 'commercial' || stream === 'commerce') {
      keys.add(`ss ${num} (commercial)`);
      keys.add(`ss${num} (commercial)`);
      keys.add(`ss ${num} (commerce)`);
      keys.add(`ss${num} (commerce)`);
    }
    keys.add(`sss ${num}`);
    keys.add(`ss ${num}`);
    keys.add('ss 1–3');
    keys.add('ss 1-3');
  } else {
    const ssPlainMatch = lower.match(/^sss?\s*(\d+)$/i);
    if (ssPlainMatch) {
      const num = ssPlainMatch[1];
      keys.add(`ss ${num}`);
      keys.add(`ss${num}`);
      keys.add(`sss ${num}`);
      keys.add(`sss${num}`);
      keys.add(`ss ${num} (science)`);
      keys.add(`ss ${num} (art)`);
      keys.add(`ss ${num} (commercial)`);
      keys.add('ss 1–3');
      keys.add('ss 1-3');
    }
  }

  // Prenursery / Pre-Nursery / Creche
  if (/^cr[èe]che$/i.test(lower)) {
    keys.add('crèche');
    keys.add('creche');
  }
  const preMatch = lower.match(/^pre-?nursery\s*(\d+)$/i);
  if (preMatch) {
    keys.add(`prenursery ${preMatch[1]}`);
    keys.add(`pre-nursery ${preMatch[1]}`);
  }
  const nursMatch = lower.match(/^nursery\s*(\d+)$/i);
  if (nursMatch) {
    keys.add(`nursery ${nursMatch[1]}`);
  }

  return Array.from(keys);
}

/**
 * Extracts strictly the subjects present in the timetable for a single class/grade.
 * Prioritizes Admin Exam Timetables (`examTimetables`) when subjects exist for that class,
 * and falls back to the Weekly Class Timetable (`timetables`) if no exam timetable entries exist.
 */
export function getTimetableSubjectsForGrade(
  grade: string,
  examTimetables: ExamTimetable[] = [],
  timetables: ClassTimetable[] = [],
  term?: string
): string[] {
  const aliases = getGradeLookupAliases(grade);
  if (aliases.length === 0) return [];
  const aliasSet = new Set(aliases);
  const normalizedTerm = (term || '').trim().toLowerCase();

  const collectFromExamTables = (tables: ExamTimetable[]): string[] => {
    const map = new Map<string, string>();
    tables.forEach(tt => {
      (tt.rows || []).forEach(row => {
        if (row.isBreak) return;
        const mapEntries = Object.entries(row.subjectsByGrade || {});
        mapEntries.forEach(([colGrade, rawSubj]) => {
          const colKey = (colGrade || '').replace(/\s+/g, ' ').trim().toLowerCase();
          if (!aliasSet.has(colKey)) return;
          if (isNonSubjectTimetableSlot(rawSubj)) return;
          const clean = normalizeCourseName(rawSubj);
          if (clean && !isNonSubjectTimetableSlot(clean)) {
            const key = clean.toLowerCase();
            if (!map.has(key)) map.set(key, clean);
          }
        });
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  };

  // 1. Prefer exam timetables matching active/selected term; fallback to all exam timetables
  const matchingTermExamTables = normalizedTerm
    ? (examTimetables || []).filter(t => (t.term || '').trim().toLowerCase() === normalizedTerm)
    : [];

  const examFromTerm = collectFromExamTables(matchingTermExamTables);
  if (examFromTerm.length > 0) {
    return examFromTerm;
  }

  const examFromAll = collectFromExamTables(examTimetables || []);
  if (examFromAll.length > 0) {
    return examFromAll;
  }

  // 2. Fallback to Weekly Class Timetable if no exam timetable subjects exist for this class
  const matchingGradeClassTables = (timetables || []).filter(tt => {
    const ttKey = (tt.grade || '').replace(/\s+/g, ' ').trim().toLowerCase();
    return aliasSet.has(ttKey);
  });

  const termFilteredClassTables = normalizedTerm
    ? matchingGradeClassTables.filter(tt => (tt.term || '').trim().toLowerCase() === normalizedTerm)
    : [];

  const targetClassTables = termFilteredClassTables.length > 0 ? termFilteredClassTables : matchingGradeClassTables;

  const classMap = new Map<string, string>();
  targetClassTables.forEach(tt => {
    (tt.periods || []).forEach(period => {
      if (isNonSubjectTimetableSlot(period.subject)) return;
      const clean = normalizeCourseName(period.subject);
      if (clean && !isNonSubjectTimetableSlot(clean)) {
        const key = clean.toLowerCase();
        if (!classMap.has(key)) classMap.set(key, clean);
      }
    });
  });

  return Array.from(classMap.values()).sort((a, b) => a.localeCompare(b));
}

/**
 * Computes deduplicated timetable subjects across multiple assigned classes/grades,
 * along with the list of classes each subject belongs to in the timetable.
 */
export function getTimetableSubjectsForGrades(
  grades: string[],
  examTimetables: ExamTimetable[] = [],
  timetables: ClassTimetable[] = [],
  term?: string
): { name: string; grades: GradeLevel[] }[] {
  const map = new Map<string, { name: string; grades: GradeLevel[] }>();

  (grades || []).forEach(grade => {
    const subjects = getTimetableSubjectsForGrade(grade, examTimetables, timetables, term);
    subjects.forEach(subj => {
      const key = subj.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: subj, grades: [grade as GradeLevel] });
      } else {
        const entry = map.get(key)!;
        if (!entry.grades.includes(grade as GradeLevel)) {
          entry.grades.push(grade as GradeLevel);
        }
      }
    });
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export interface DistinctStaffCourse {
  id: string;
  name: string;
  description: string;
  grades: GradeLevel[];
  primaryGrade: GradeLevel;
  originalCourse: Course;
}

/**
 * Filters and deduplicates school courses for a specific staff member.
 * 1. Strictly restricts courses to those assigned to the staff member's class(es) or subjects.
 * 2. Deduplicates by normalized course title: e.g. Mathematics is listed ONCE, never repeating
 *    "Mathematics for JSS 1" and "Mathematics for SS 2".
 */
export function getStaffAssignedCourses(
  allCourses: Course[] = [],
  teacher: {
    assignedGrades?: GradeLevel[];
    assignedCourses?: string[];
    assignedSubjects?: string[];
    classTeacherGrade?: GradeLevel;
    assignmentRole?: TeacherAssignmentRole;
  }
): DistinctStaffCourse[] {
  const assignedGrades = teacher.assignedGrades || [];
  const assignedSubjects = (teacher.assignedSubjects || []).map(s => normalizeCourseName(s).toLowerCase());
  const assignedCourseIds = teacher.assignedCourses || [];

  // 1. Filter: Course must belong to the staff's assigned grade(s), specific assigned subjects, or assigned IDs
  const relevantCourses = allCourses.filter(course => {
    // If teacher has assigned courses by ID
    if (assignedCourseIds.length > 0 && assignedCourseIds.includes(course.id)) {
      return true;
    }

    const normName = normalizeCourseName(course.name).toLowerCase();

    // If teacher has assigned subjects
    if (assignedSubjects.length > 0 && assignedSubjects.includes(normName)) {
      // Must also match grade if assignedGrades is set
      if (assignedGrades.length === 0 || assignedGrades.includes(course.grade)) {
        return true;
      }
    }

    // Standard class teacher or general grade assignment
    if (assignedGrades.length > 0 && assignedGrades.includes(course.grade)) {
      return true;
    }

    return false;
  });

  // 2. Deduplicate: Group by normalized course title so a subject like "Mathematics" appears ONLY ONCE
  const grouped = new Map<string, DistinctStaffCourse>();

  for (const course of relevantCourses) {
    const cleanName = normalizeCourseName(course.name);
    const key = cleanName.toLowerCase();

    if (!grouped.has(key)) {
      grouped.set(key, {
        id: course.id,
        name: cleanName,
        description: course.description || '',
        grades: [course.grade],
        primaryGrade: course.grade,
        originalCourse: course
      });
    } else {
      const existing = grouped.get(key)!;
      if (!existing.grades.includes(course.grade)) {
        existing.grades.push(course.grade);
      }
      if (!existing.description && course.description) {
        existing.description = course.description;
      }
    }
  }

  // Sort alphabetically by course name
  return Array.from(grouped.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Deduplicates any general course array by normalized course title.
 * Used for school-wide subject selectors, marksheet subject dropdowns, and admin curriculum views.
 */
export function deduplicateCourses(courses: Course[]): { name: string; grades: GradeLevel[]; courses: Course[] }[] {
  const map = new Map<string, { name: string; grades: GradeLevel[]; courses: Course[] }>();

  for (const c of courses) {
    const clean = normalizeCourseName(c.name);
    const key = clean.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        name: clean,
        grades: [c.grade],
        courses: [c]
      });
    } else {
      const entry = map.get(key)!;
      if (!entry.grades.includes(c.grade)) {
        entry.grades.push(c.grade);
      }
      entry.courses.push(c);
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
