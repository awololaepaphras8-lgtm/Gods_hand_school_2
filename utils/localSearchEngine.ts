import {
  AppState,
  ClassTimetable,
  ExamTimetable,
  GradeLevel,
  ParentAccount,
  StudentAccount,
  TeacherAccount,
  UserRole,
} from '../types';
import {
  DEFAULT_BANK_ACCOUNT_CONFIG,
  GRADE_ORDER,
  STANDARD_SUBJECTS,
  expandLegacySssGradesList,
} from '../constants';
import { getGradeLookupAliases, normalizeCourseName } from './courseUtils';

export type SearchCategory =
  | 'all'
  | 'programs_fees'
  | 'subjects_timetables'
  | 'students'
  | 'payments_results'
  | 'staff_parents'
  | 'school_info';

export type PortalTargetView =
  | 'home'
  | 'portal'
  | 'apply'
  | 'admin'
  | 'teacherLogin'
  | 'teacher'
  | 'studentAuth'
  | 'feeChecker'
  | 'resultChecker'
  | 'about'
  | 'parentAuth'
  | 'parentPortal'
  | 'studentReceipts'
  | 'parentStaffChat'
  | 'communityHub'
  | 'attendanceScanning';

export interface SearchRecordDetail {
  label: string;
  value: string;
}

export interface SearchableRecord {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  categoryLabel: string;
  icon: string;
  title: string;
  subtitle: string;
  description: string;
  grade?: string;
  term?: string;
  status?: 'confirmed' | 'pending' | 'published' | 'active';
  amount?: number;
  scoreValue?: number;
  keywords: string[];
  targetView?: PortalTargetView;
  actionLabel?: string;
  details: SearchRecordDetail[];
}

export interface SearchFilters {
  query: string;
  category: SearchCategory;
  gradeFilter: string;
  termFilter: string;
  statusFilter: 'ALL' | 'confirmed' | 'pending' | 'published';
}

export interface SearchResultMatch {
  record: SearchableRecord;
  relevance: number;
  matchedTerms: string[];
}

export interface SearchContextInput {
  state: AppState;
  role: UserRole;
  currentStudent?: StudentAccount | null;
  currentParent?: ParentAccount | null;
  currentTeacher?: TeacherAccount | null;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'for',
  'in',
  'of',
  'on',
  'at',
  'to',
  'is',
  'are',
  'what',
  'where',
  'how',
  'much',
  'can',
  'i',
  'my',
  'our',
  'with',
]);

const SYNONYM_MAP: Record<string, string[]> = {
  primary: ['basic'],
  basic: ['primary'],
  sss: ['ss', 'senior', 'secondary'],
  ss: ['sss', 'senior', 'secondary'],
  jss: ['junior', 'secondary'],
  creche: ['crèche', 'daycare', 'early'],
  'crèche': ['creche', 'daycare', 'early'],
  prenursery: ['pre-nursery', 'kg'],
  'pre-nursery': ['prenursery', 'kg'],
  art: ['arts', 'literature', 'government', 'crs'],
  arts: ['art', 'literature', 'government', 'crs'],
  commercial: ['commerce', 'accounting', 'economics'],
  commerce: ['commercial', 'accounting', 'economics'],
  science: ['physics', 'chemistry', 'biology', 'further mathematics'],
  fee: ['fees', 'tuition', 'naira', 'payment', 'cost', 'price', 'schedule'],
  fees: ['fee', 'tuition', 'naira', 'payment', 'cost', 'price', 'schedule'],
  tuition: ['fee', 'fees', 'payment', 'installment'],
  result: ['results', 'report', 'grade', 'score', 'checker'],
  results: ['result', 'report', 'grade', 'score', 'checker'],
  timetable: ['schedule', 'exam', 'period', 'date'],
  exam: ['timetable', 'test', 'terminal', 'mock'],
  receipt: ['receipts', 'payment', 'bank', 'confirmed'],
  location: ['address', 'apata', 'ibadan', 'wire', 'owode', 'campus'],
  address: ['location', 'apata', 'ibadan', 'wire', 'owode'],
  apata: ['ibadan', 'wire', 'owode', 'campus'],
  ibadan: ['apata', 'oyo', 'wire', 'school'],
  contact: ['phone', 'whatsapp', 'email', 'call'],
  phone: ['contact', 'whatsapp', 'call', '08056507252'],
  whatsapp: ['contact', 'phone', '07085596586'],
  admission: ['apply', 'enroll', 'registration', 'form'],
  homework: ['assignment', 'assignments'],
  assignment: ['homework', 'assignments'],
};

const normalizeText = (raw: string): string =>
  (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9₦]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const formatNaira = (amount?: number): string => {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '';
  return `₦${amount.toLocaleString()}`;
};

const levenshteinWithin = (a: string, b: string, maxDist = 2): boolean => {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;

  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  const curr = new Array(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return false;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length] <= maxDist;
};

const tokenizeQuery = (query: string): string[] => {
  const norm = normalizeText(query);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter(Boolean);
  const filtered = rawTokens.filter(t => !STOP_WORDS.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
};

const getFeeForGrade = (fees: Record<string, number>, grade: string): number => {
  if (!fees) return 0;
  if (typeof fees[grade] === 'number') return fees[grade];
  const lower = grade.toLowerCase();
  const matchedKey = Object.keys(fees).find(k => k.toLowerCase() === lower);
  return matchedKey ? fees[matchedKey] : 0;
};

const getDivisionInfo = (grade: string): { division: string; summary: string } => {
  if (grade === 'Crèche' || grade.startsWith('Prenursery')) {
    return {
      division: 'Early Childhood Care',
      summary: 'Foundational rhymes, phonics, number work, motor skills, and health habits.',
    };
  }
  if (grade.startsWith('Nursery')) {
    return {
      division: 'Nursery Division',
      summary: 'Early literacy, numeracy, handwriting, social habits, and primary readiness.',
    };
  }
  if (grade.startsWith('Basic')) {
    return {
      division: 'Basic (Primary) Division',
      summary: 'Mathematics, English Language, Basic Science & Technology, Social Studies, Civic Education, and ICT.',
    };
  }
  if (grade.startsWith('JSS')) {
    return {
      division: 'Junior Secondary Division',
      summary: 'Mathematics, English, Basic Science, Basic Technology, Business Studies, Home Economics, and ICT.',
    };
  }
  if (grade.includes('(Science)')) {
    return {
      division: 'Senior Secondary — Standalone Science Stream',
      summary: 'Mathematics, English, Physics, Chemistry, Biology, Further Mathematics, Geography, Technical Drawing, and ICT.',
    };
  }
  if (grade.includes('(Art)')) {
    return {
      division: 'Senior Secondary — Standalone Art Stream',
      summary: 'Mathematics, English, Literature-in-English, Government, CRS, Yoruba Language, French, and Civic Education.',
    };
  }
  if (grade.includes('(Commercial)')) {
    return {
      division: 'Senior Secondary — Standalone Commercial Stream',
      summary: 'Mathematics, English, Commerce, Financial Accounting, Economics, Government, and ICT.',
    };
  }
  return {
    division: 'Academic Program',
    summary: "God's Hand International Model School academic class program.",
  };
};

export function buildSearchableIndex(ctx: SearchContextInput): SearchableRecord[] {
  const { state, role, currentStudent, currentParent, currentTeacher } = ctx;
  const records: SearchableRecord[] = [];
  const bankConfig = state.bankAccountConfig || DEFAULT_BANK_ACCOUNT_CONFIG;
  const activeTerm = state.activeTerm || 'First Term';

  // 1. PROGRAMS & CLASS TUITION FEES (Visible to ALL roles)
  GRADE_ORDER.forEach(grade => {
    const amount = getFeeForGrade(state.fees, grade);
    const { division, summary } = getDivisionInfo(grade);
    const aliases = getGradeLookupAliases(grade);
    records.push({
      id: `prog-${grade}`,
      category: 'programs_fees',
      categoryLabel: 'Program & Fee',
      icon: '💳',
      title: `${grade} — ${formatNaira(amount)} / term`,
      subtitle: `${division} • Installment Plans Available`,
      description: `${summary} Termly tuition: ${formatNaira(amount)}. Bank: ${bankConfig.bankName} (${bankConfig.accountNumber}).`,
      grade,
      term: activeTerm,
      status: 'published',
      amount,
      keywords: [grade, division, summary, `${amount}`, ...aliases, 'tuition', 'school fees'],
      targetView: 'feeChecker',
      actionLabel: 'Open Fee Checker',
      details: [
        { label: 'Class / Program', value: grade },
        { label: 'Division', value: division },
        { label: 'Published Termly Fee', value: formatNaira(amount) },
        { label: 'Payment Account', value: `${bankConfig.bankName} — ${bankConfig.accountNumber}` },
        { label: 'Core Curriculum', value: summary },
      ],
    });
  });

  // Result Checker Digital Pass Info
  const rcFee = bankConfig.resultCheckerFee || 1000;
  records.push({
    id: 'prog-result-checker-pass',
    category: 'programs_fees',
    categoryLabel: 'Portal Service Fee',
    icon: '📜',
    title: `Parent Terminal Result Checker Pass — ${formatNaira(rcFee)} / term`,
    subtitle: 'Digital Report Card Access • Admin-Approved Scores',
    description: `Parents can check and download Admin-approved terminal report cards online for ${formatNaira(rcFee)} per term.`,
    term: activeTerm,
    status: 'published',
    amount: rcFee,
    keywords: ['result checker', 'report card', 'terminal result', '1000', 'score', 'parent'],
    targetView: 'resultChecker',
    actionLabel: 'Open Result Checker',
    details: [
      { label: 'Service', value: 'Parent Terminal Result Checker' },
      { label: 'Termly Pass Fee', value: formatNaira(rcFee) },
      { label: 'Availability', value: 'Unlocks permanently for the paid term once Admin approves results' },
    ],
  });

  // 2. CURRICULUM SUBJECTS & COURSES (Visible to ALL roles, deduplicated cleanly per grade)
  const seenCourseKeys = new Set<string>();
  (state.courses || []).forEach(course => {
    const cleanName = normalizeCourseName(course.name);
    const dedupKey = `${cleanName.toLowerCase()}::${(course.grade || '').toLowerCase()}`;
    if (seenCourseKeys.has(dedupKey)) return;
    seenCourseKeys.add(dedupKey);

    records.push({
      id: `course-${course.id}`,
      category: 'subjects_timetables',
      categoryLabel: 'Subject / Course',
      icon: '📚',
      title: `${cleanName} (${course.grade})`,
      subtitle: 'School Curriculum Subject',
      description: course.description || `Core academic curriculum subject for ${course.grade}.`,
      grade: course.grade,
      status: 'published',
      keywords: [cleanName, course.name, course.grade, course.description || '', ...getGradeLookupAliases(course.grade)],
      targetView: role === UserRole.TEACHER ? 'teacher' : role === UserRole.ADMIN ? 'admin' : 'about',
      actionLabel: role === UserRole.TEACHER ? 'View in Teacher Desk' : role === UserRole.ADMIN ? 'Manage Curriculum' : 'View School Curriculum',
      details: [
        { label: 'Subject', value: cleanName },
        { label: 'Class', value: course.grade },
        { label: 'Syllabus Objective', value: course.description || 'Core curriculum subject' },
      ],
    });
  });

  // Also include STANDARD_SUBJECTS not yet explicitly listed so guests/parents can search any offered subject
  STANDARD_SUBJECTS.forEach(subj => {
    const hasMatch = (state.courses || []).some(
      c => normalizeCourseName(c.name).toLowerCase() === subj.toLowerCase()
    );
    if (!hasMatch) {
      records.push({
        id: `std-subj-${subj}`,
        category: 'subjects_timetables',
        categoryLabel: 'Curriculum Subject',
        icon: '📖',
        title: subj,
        subtitle: "Offered across God's Hand Academic Divisions",
        description: `${subj} is part of the Nigerian-British curriculum at God's Hand International Model School.`,
        status: 'published',
        keywords: [subj, 'subject', 'curriculum', 'course'],
        targetView: 'about',
        actionLabel: 'Explore Programs',
        details: [
          { label: 'Subject Title', value: subj },
          { label: 'Curriculum Standard', value: 'Nigerian-British Integrated Syllabus' },
        ],
      });
    }
  });

  // 3. CLASS TIMETABLES & EXAM TIMETABLES
  (state.timetables || []).forEach((tt: ClassTimetable) => {
    const uniqueSubjects = Array.from(
      new Set(
        (tt.periods || [])
          .map(p => p.subject)
          .filter(s => s && !/break|lunch|rest|assembly|dismissal/i.test(s))
      )
    );
    records.push({
      id: `tt-${tt.id}`,
      category: 'subjects_timetables',
      categoryLabel: 'Class Timetable',
      icon: '🗓️',
      title: `${tt.grade} Weekly Timetable (${tt.term || activeTerm})`,
      subtitle: `${tt.periods?.length || 0} Scheduled Periods • ${tt.academicYear || 'Current Session'}`,
      description:
        uniqueSubjects.length > 0
          ? `Subjects: ${uniqueSubjects.slice(0, 10).join(', ')}${uniqueSubjects.length > 10 ? '...' : ''}`
          : tt.notes || 'Weekly lesson schedule.',
      grade: tt.grade,
      term: tt.term || activeTerm,
      status: 'published',
      keywords: [tt.grade, tt.term || '', ...uniqueSubjects, ...getGradeLookupAliases(tt.grade), 'timetable'],
      targetView: role === UserRole.STUDENT ? 'portal' : role === UserRole.TEACHER ? 'teacher' : role === UserRole.ADMIN ? 'admin' : 'about',
      actionLabel: role === UserRole.STUDENT ? 'Open Student Hub' : 'View Schedule',
      details: [
        { label: 'Class', value: tt.grade },
        { label: 'Term', value: tt.term || activeTerm },
        { label: 'Subjects Covered', value: uniqueSubjects.join(', ') || 'Standard weekly periods' },
        { label: 'Notes', value: tt.notes || 'Punctual arrival at 7:45 AM' },
      ],
    });
  });

  (state.examTimetables || []).forEach((et: ExamTimetable) => {
    const canSeeUnpublished = role === UserRole.ADMIN || role === UserRole.TEACHER;
    if (!et.published && !canSeeUnpublished) return;

    const allExamSubjects = new Set<string>();
    (et.rows || []).forEach(r => {
      if (r.isBreak) return;
      Object.values(r.subjectsByGrade || {}).forEach(s => {
        if (s && s.trim() && s.trim() !== '-' && !/break|no exam/i.test(s)) {
          allExamSubjects.add(s.trim());
        }
      });
    });

    records.push({
      id: `exam-tt-${et.id}`,
      category: 'subjects_timetables',
      categoryLabel: 'Exam Timetable',
      icon: '📝',
      title: et.title || `${et.examType} (${et.term})`,
      subtitle: `${et.examType} • ${et.term} • ${et.published ? 'Published' : 'Draft'}`,
      description: `${et.rows?.length || 0} exam slots across ${et.columns?.length || 0} classes. Subjects include ${Array.from(allExamSubjects).slice(0, 8).join(', ')}.`,
      term: et.term,
      status: et.published ? 'published' : 'pending',
      keywords: [et.title, et.examType, et.term, ...(et.columns || []), ...Array.from(allExamSubjects), 'exam', 'timetable'],
      targetView: role === UserRole.ADMIN ? 'admin' : role === UserRole.PARENT ? 'parentPortal' : role === UserRole.STUDENT ? 'portal' : 'about',
      actionLabel: role === UserRole.ADMIN ? 'Edit Exam Spreadsheet' : 'View Timetable',
      details: [
        { label: 'Exam Schedule', value: et.title },
        { label: 'Type & Term', value: `${et.examType} • ${et.term} (${et.academicYear})` },
        { label: 'Classes Covered', value: (et.columns || []).join(', ') || 'All classes' },
        { label: 'Publication Status', value: et.published ? 'Published to Portal' : 'Admin Draft' },
      ],
    });
  });

  // 4. SCHOOL INFO, LOCATION, ANNOUNCEMENTS & FAQs (Visible to ALL roles)
  records.push(
    {
      id: 'info-campus-location',
      category: 'school_info',
      categoryLabel: 'Campus Location & Contact',
      icon: '📍',
      title: "God's Hand International Model School — Wire & Cable, Apata, Ibadan",
      subtitle: 'Oluwatedo Ire-Akari, Orisunmibare Area, Owode, Ibadan (200261)',
      description:
        'Campus in Apata, Ibadan serving Wire & Cable, Owode, Omi-Adio, Kuola, and Bembo. Open Monday–Friday, 07:30 AM – 03:30 PM. Phone: 08056507252 • WhatsApp: 07085596586.',
      status: 'published',
      keywords: [
        "god's hand",
        'godshand',
        'oluwatedo',
        'ire-akari',
        'orisunmibare',
        'owode',
        'wire and cable',
        'apata',
        'ibadan',
        'oyo state',
        '200261',
        '08056507252',
        '07085596586',
        'godshandschool70@gmail.com',
        'address',
        'location',
        'hours',
      ],
      targetView: 'about',
      actionLabel: 'View About & Campus Info',
      details: [
        { label: 'Campus Address', value: 'Oluwatedo Ire-Akari, Orisunmibare Area, Owode, Wire & Cable Axis, Apata, Ibadan' },
        { label: 'Phone Line', value: '+234 805 650 7252' },
        { label: 'WhatsApp Desk', value: '+234 708 559 6586' },
        { label: 'Official Email', value: 'Godshandschool70@gmail.com' },
        { label: 'School Hours', value: 'Monday – Friday, 07:30 AM – 03:30 PM' },
      ],
    },
    {
      id: 'info-bank-payment',
      category: 'school_info',
      categoryLabel: 'Payment & Bank FAQ',
      icon: '🏦',
      title: `Official School Tuition Bank Account — ${bankConfig.bankName}`,
      subtitle: `Acct: ${bankConfig.accountNumber} • ${bankConfig.accountName}`,
      description:
        bankConfig.paymentInstructions ||
        'Pay tuition in full or installments via bank transfer or direct deposit, then upload receipt in the portal for confirmation.',
      status: 'published',
      keywords: [bankConfig.bankName, bankConfig.accountNumber, bankConfig.accountName, 'bank', 'transfer', 'receipt', 'installment'],
      targetView: 'feeChecker',
      actionLabel: 'Check Fees & Pay Info',
      details: [
        { label: 'Bank Name', value: bankConfig.bankName },
        { label: 'Account Number', value: bankConfig.accountNumber },
        { label: 'Account Name', value: bankConfig.accountName },
        { label: 'Payment Guide', value: bankConfig.paymentInstructions || 'Include Student Name and ID in narration.' },
      ],
    },
    {
      id: 'info-calendar',
      category: 'school_info',
      categoryLabel: 'Academic Calendar',
      icon: '📅',
      title: 'Official Academic Calendar & Term Schedule',
      subtitle: `${activeTerm} • Resumption, CA Tests, Mid-Term & Exam Dates`,
      description: state.academicCalendar || 'View key resumption, assessment, examination, and holiday dates.',
      term: activeTerm,
      status: 'published',
      keywords: ['calendar', 'resumption', 'mid-term', 'examination', 'vacation', 'carol', 'dates', activeTerm],
      targetView: 'home',
      actionLabel: 'View on Home',
      details: [
        { label: 'Current Term', value: activeTerm },
        { label: 'Calendar Highlights', value: state.academicCalendar || 'Available on homepage' },
      ],
    },
    {
      id: 'info-admissions',
      category: 'school_info',
      categoryLabel: 'Admissions & Portals',
      icon: '🎓',
      title: 'Online Admission Application, Student ID & Parent Portal',
      subtitle: 'Enroll for Crèche, Nursery, Basic 1–5, JSS 1–3, and SS 1–3 (Science, Art, Commercial)',
      description:
        'Register student accounts, link children to Parent Portal, download PDF Student ID cards, use QR gate passes, and download verified fee receipts.',
      status: 'published',
      keywords: ['admission', 'apply', 'register', 'portal', 'student id', 'qr pass', 'receipts', 'science', 'art', 'commercial'],
      targetView: 'apply',
      actionLabel: 'Go to Admission & Fees',
      details: [
        { label: 'Divisions', value: 'Crèche, Pre-Nursery, Nursery, Basic 1–5, JSS 1–3, SS 1–3 (Science, Art, Commercial)' },
        { label: 'Digital Features', value: 'Student ID Card PDF, QR Gate Pass, Parent Portal, Result Checker' },
      ],
    }
  );

  (state.announcements || []).forEach(ann => {
    records.push({
      id: `ann-${ann.id}`,
      category: 'school_info',
      categoryLabel: 'School Bulletin',
      icon: '📢',
      title: ann.title,
      subtitle: `Published ${ann.date}`,
      description: ann.content,
      status: 'published',
      keywords: [ann.title, ann.content, ann.date, 'announcement', 'bulletin', 'notice'],
      targetView: 'home',
      actionLabel: 'View Bulletins',
      details: [
        { label: 'Date', value: ann.date },
        { label: 'Bulletin', value: ann.content },
      ],
    });
  });

  // 5. ROLE-SCOPED PRIVATE / OPERATIONAL DATA
  const teacherAuthorizedGrades = currentTeacher
    ? expandLegacySssGradesList(currentTeacher.assignedGrades || [])
    : [];
  const parentChildIds = new Set(currentParent?.childrenStudentIds || []);

  const canAccessStudent = (s: StudentAccount): boolean => {
    if (role === UserRole.ADMIN) return true;
    if (role === UserRole.TEACHER) {
      if (teacherAuthorizedGrades.length === 0) return false;
      const studentAliases = new Set(getGradeLookupAliases(s.grade));
      return teacherAuthorizedGrades.some(g => studentAliases.has(g.toLowerCase()));
    }
    if (role === UserRole.PARENT) return parentChildIds.has(s.id);
    if (role === UserRole.STUDENT && currentStudent) return s.id === currentStudent.id;
    return false;
  };

  // Students (strictly role-scoped; never exposed to GUEST)
  if (role !== UserRole.GUEST) {
    (state.studentAccounts || []).filter(canAccessStudent).forEach(student => {
      const fee = getFeeForGrade(state.fees, student.grade);
      records.push({
        id: `stu-${student.id}`,
        category: 'students',
        categoryLabel: 'Student Record',
        icon: '👨‍🎓',
        title: `${student.name} (${student.id})`,
        subtitle: `${student.grade} • Gate Entry: ${student.entryAllowed === false ? 'Pending' : 'Cleared'}`,
        description: `Student ID: ${student.id} • Class: ${student.grade} • Term: ${student.activeTerm || activeTerm}${typeof student.balance === 'number' ? ` • Balance: ${formatNaira(student.balance)}` : ''}`,
        grade: student.grade,
        term: student.activeTerm || activeTerm,
        status: student.entryAllowed === false ? 'pending' : 'confirmed',
        amount: fee,
        keywords: [
          student.name,
          student.id,
          student.grade,
          student.email || '',
          student.parentEmail || '',
          student.nin || '',
          ...getGradeLookupAliases(student.grade),
        ],
        targetView:
          role === UserRole.ADMIN
            ? 'admin'
            : role === UserRole.TEACHER
            ? 'teacher'
            : role === UserRole.PARENT
            ? 'parentPortal'
            : 'portal',
        actionLabel:
          role === UserRole.ADMIN
            ? 'View in Admin Panel'
            : role === UserRole.TEACHER
            ? 'View in Teacher Desk'
            : role === UserRole.PARENT
            ? 'Open Parent Dashboard'
            : 'Open Student Hub',
        details: [
          { label: 'Full Name', value: student.name },
          { label: 'Student ID', value: student.id },
          { label: 'Class', value: student.grade },
          { label: 'Active Term', value: student.activeTerm || activeTerm },
          { label: 'Gate Pass Status', value: student.entryAllowed === false ? 'Clearance Pending' : 'Allowed / Cleared' },
          ...(typeof student.balance === 'number'
            ? [{ label: 'Outstanding Balance', value: formatNaira(student.balance) }]
            : []),
        ],
      });
    });
  }

  // Fee Payments (strictly role-scoped)
  if (role !== UserRole.GUEST) {
    const visibleStudentIds = new Set(
      (state.studentAccounts || []).filter(canAccessStudent).map(s => s.id)
    );
    (state.payments || []).forEach(payment => {
      const allowed =
        role === UserRole.ADMIN ||
        (role === UserRole.PARENT && visibleStudentIds.has(payment.studentId)) ||
        (role === UserRole.STUDENT &&
          currentStudent &&
          (payment.studentId === currentStudent.id ||
            payment.studentName.toLowerCase() === currentStudent.name.toLowerCase()));
      if (!allowed) return;

      const payStatus: 'confirmed' | 'pending' =
        payment.status === 'confirmed' || payment.status === 'paid' ? 'confirmed' : 'pending';

      records.push({
        id: `pay-${payment.id}`,
        category: 'payments_results',
        categoryLabel: 'Fee Payment',
        icon: payStatus === 'confirmed' ? '✅' : '⏳',
        title: `${payment.studentName} — ${formatNaira(payment.amount)} (${payStatus.toUpperCase()})`,
        subtitle: `${payment.grade} • ${payment.bankName || 'Bank Transfer'} • Ref: ${payment.transactionRef || payment.id}`,
        description: `Payment type: ${payment.type} • Date: ${payment.date} • Term: ${payment.term || activeTerm}`,
        grade: payment.grade,
        term: payment.term || activeTerm,
        status: payStatus,
        amount: payment.amount,
        keywords: [
          payment.studentName,
          payment.studentId,
          payment.grade,
          payment.bankName || '',
          payment.transactionRef || '',
          payment.receiptNumber || '',
          payment.payerName || '',
          payment.type,
          payStatus,
        ],
        targetView:
          role === UserRole.ADMIN
            ? 'admin'
            : payStatus === 'confirmed'
            ? 'studentReceipts'
            : 'feeChecker',
        actionLabel:
          role === UserRole.ADMIN
            ? 'Review in Admin'
            : payStatus === 'confirmed'
            ? 'Download Receipt'
            : 'Check Payment Status',
        details: [
          { label: 'Student', value: `${payment.studentName} (${payment.studentId})` },
          { label: 'Class', value: payment.grade },
          { label: 'Amount Paid', value: formatNaira(payment.amount) },
          { label: 'Status', value: payStatus.toUpperCase() },
          { label: 'Bank / Reference', value: `${payment.bankName || 'N/A'} • ${payment.transactionRef || payment.id}` },
          { label: 'Date', value: payment.date },
        ],
      });
    });
  }

  // Academic Results (strictly role-scoped)
  if (role !== UserRole.GUEST) {
    const allowedStudentSet = new Set(
      (state.studentAccounts || []).filter(canAccessStudent).map(s => s.id)
    );
    const allowedStudentNames = new Set(
      (state.studentAccounts || []).filter(canAccessStudent).map(s => s.name.trim().toLowerCase())
    );

    (state.results || []).forEach(res => {
      const belongs =
        role === UserRole.ADMIN ||
        (role === UserRole.TEACHER &&
          teacherAuthorizedGrades.some(g =>
            getGradeLookupAliases(res.grade).includes(g.toLowerCase())
          )) ||
        ((role === UserRole.PARENT || role === UserRole.STUDENT) &&
          res.published !== false &&
          ((res.studentId && allowedStudentSet.has(res.studentId)) ||
            allowedStudentNames.has((res.studentName || '').trim().toLowerCase())));

      if (!belongs) return;

      records.push({
        id: `res-${res.id}`,
        category: 'payments_results',
        categoryLabel: 'Academic Result',
        icon: '📊',
        title: `${res.studentName} — ${res.subject}: ${res.score}%`,
        subtitle: `${res.grade} • ${res.term} • ${res.published === false ? 'Pending Approval' : 'Published'}`,
        description: `CA: ${res.caScore ?? '-'} • Exam: ${res.examScore ?? '-'} • Recorded by ${res.teacherName}`,
        grade: res.grade,
        term: res.term,
        status: res.published === false ? 'pending' : 'published',
        scoreValue: res.score,
        keywords: [
          res.studentName,
          res.studentId || '',
          res.subject,
          res.grade,
          res.term,
          res.teacherName,
          res.gradeLetter || '',
        ],
        targetView:
          role === UserRole.ADMIN
            ? 'admin'
            : role === UserRole.TEACHER
            ? 'teacher'
            : 'resultChecker',
        actionLabel:
          role === UserRole.PARENT || role === UserRole.STUDENT
            ? 'Open Result Checker'
            : 'View Gradebook',
        details: [
          { label: 'Student', value: res.studentName },
          { label: 'Subject', value: res.subject },
          { label: 'Class & Term', value: `${res.grade} • ${res.term}` },
          { label: 'Score Breakdown', value: `CA: ${res.caScore ?? '-'} | Exam: ${res.examScore ?? '-'} | Total: ${res.score}%` },
          { label: 'Status', value: res.published === false ? 'Pending Admin Approval' : 'Published' },
        ],
      });
    });
  }

  // Homework & Assignments (strictly role-scoped)
  if (role !== UserRole.GUEST) {
    (state.assignments || []).forEach(asg => {
      const asgAliases = getGradeLookupAliases(asg.grade);
      const allowed =
        role === UserRole.ADMIN ||
        (role === UserRole.TEACHER &&
          teacherAuthorizedGrades.some(g => asgAliases.includes(g.toLowerCase()))) ||
        (role === UserRole.STUDENT &&
          currentStudent &&
          getGradeLookupAliases(currentStudent.grade).some(a => asgAliases.includes(a))) ||
        (role === UserRole.PARENT &&
          (state.studentAccounts || [])
            .filter(s => parentChildIds.has(s.id))
            .some(c => getGradeLookupAliases(c.grade).some(a => asgAliases.includes(a))));

      if (!allowed) return;

      records.push({
        id: `asg-${asg.id}`,
        category: 'subjects_timetables',
        categoryLabel: 'Assignment',
        icon: '📘',
        title: `${asg.title} — ${asg.subject}`,
        subtitle: `${asg.grade} • Due ${asg.dueDate} • ${asg.totalPoints} marks`,
        description: asg.description,
        grade: asg.grade,
        term: asg.term,
        status: asg.status === 'active' ? 'active' : 'pending',
        keywords: [asg.title, asg.subject, asg.grade, asg.term, asg.description, 'assignment', 'homework'],
        targetView:
          role === UserRole.ADMIN
            ? 'admin'
            : role === UserRole.TEACHER
            ? 'teacher'
            : role === UserRole.PARENT
            ? 'parentPortal'
            : 'portal',
        actionLabel: 'Open Assignments',
        details: [
          { label: 'Assignment', value: asg.title },
          { label: 'Subject & Class', value: `${asg.subject} • ${asg.grade}` },
          { label: 'Due Date', value: asg.dueDate },
          { label: 'Total Marks', value: `${asg.totalPoints} marks` },
        ],
      });
    });
  }

  // Staff, Parents & Admissions (Admin sees all without passwords; other authenticated roles see non-sensitive teacher roles)
  if (role === UserRole.ADMIN) {
    (state.teachers || []).forEach(teacher => {
      const classes = expandLegacySssGradesList(teacher.assignedGrades || []);
      const subjects = teacher.assignedSubjects || [];
      records.push({
        id: `staff-${teacher.id}`,
        category: 'staff_parents',
        categoryLabel: 'Staff Account',
        icon: '👩‍🏫',
        title: `${teacher.username}${teacher.classTeacherGrade ? ` (Class Teacher: ${teacher.classTeacherGrade})` : ''}`,
        subtitle: `Role: ${(teacher.assignmentRole || 'class_teacher').replace('_', ' ')} • ${classes.length} class(es)`,
        description: `Classes: ${classes.join(', ') || 'None'} • Subjects: ${subjects.join(', ') || 'All class timetable subjects'}`,
        grade: teacher.classTeacherGrade || classes[0],
        status: 'active',
        keywords: [teacher.username, teacher.classTeacherGrade || '', ...classes, ...subjects, 'staff', 'teacher'],
        targetView: 'admin',
        actionLabel: 'Manage Staff Directory',
        details: [
          { label: 'Staff Username', value: teacher.username },
          { label: 'Assignment Role', value: (teacher.assignmentRole || 'class_teacher').replace('_', ' ') },
          ...(teacher.classTeacherGrade ? [{ label: 'Class Teacher Of', value: teacher.classTeacherGrade }] : []),
          { label: 'Classes Taught', value: classes.join(', ') || 'None' },
          { label: 'Assigned Subjects', value: subjects.join(', ') || 'Class Timetable Subjects' },
        ],
      });
    });

    (state.parents || []).forEach(parent => {
      records.push({
        id: `par-${parent.id}`,
        category: 'staff_parents',
        categoryLabel: 'Parent Account',
        icon: '👨‍👩‍👧‍👦',
        title: `${parent.fullName} (${parent.id})`,
        subtitle: `${parent.relationship || 'Guardian'} • ${parent.phone} • ${parent.childrenStudentIds?.length || 0} child(ren)`,
        description: `Email: ${parent.email} • Linked Student IDs: ${(parent.childrenStudentIds || []).join(', ') || 'None'}`,
        status: 'active',
        keywords: [parent.fullName, parent.email, parent.phone, parent.id, ...(parent.childrenStudentIds || []), 'parent'],
        targetView: 'admin',
        actionLabel: 'View in Parent Directory',
        details: [
          { label: 'Parent Name', value: parent.fullName },
          { label: 'Phone / Email', value: `${parent.phone} • ${parent.email}` },
          { label: 'Linked Children', value: (parent.childrenStudentIds || []).join(', ') || 'None linked yet' },
        ],
      });
    });

    (state.applications || []).forEach(app => {
      records.push({
        id: `app-${app.id}`,
        category: 'payments_results',
        categoryLabel: 'Admission Application',
        icon: '📝',
        title: `${app.name} — ${app.grade}`,
        subtitle: `${app.paid ? 'Paid / Cleared' : 'Payment Pending'} • ${app.timestamp}`,
        description: `Applicant Email: ${app.email} • Grade Applied: ${app.grade}`,
        grade: app.grade,
        status: app.paid ? 'confirmed' : 'pending',
        keywords: [app.name, app.email, app.grade, 'application', 'admission', app.id],
        targetView: 'admin',
        actionLabel: 'Review Admission',
        details: [
          { label: 'Applicant', value: app.name },
          { label: 'Email', value: app.email },
          { label: 'Target Class', value: app.grade },
          { label: 'Status', value: app.paid ? 'Cleared' : 'Pending' },
        ],
      });
    });
  } else if (role === UserRole.TEACHER || role === UserRole.PARENT) {
    (state.teachers || []).forEach(teacher => {
      const classes = expandLegacySssGradesList(teacher.assignedGrades || []);
      const subjects = teacher.assignedSubjects || [];
      records.push({
        id: `staff-dir-${teacher.id}`,
        category: 'staff_parents',
        categoryLabel: 'Academic Staff',
        icon: '👩‍🏫',
        title: teacher.username,
        subtitle: `${teacher.classTeacherGrade ? `Class Teacher: ${teacher.classTeacherGrade}` : classes.join(', ') || 'Teaching Staff'}`,
        description: `Subjects: ${subjects.join(', ') || 'Assigned Class Curriculum'}`,
        grade: teacher.classTeacherGrade || classes[0],
        status: 'active',
        keywords: [teacher.username, teacher.classTeacherGrade || '', ...classes, ...subjects, 'teacher', 'staff'],
        targetView: role === UserRole.PARENT ? 'parentStaffChat' : 'teacher',
        actionLabel: role === UserRole.PARENT ? 'Message Staff' : 'Open Teacher Desk',
        details: [
          { label: 'Teacher', value: teacher.username },
          { label: 'Classes', value: classes.join(', ') || 'Assigned Classes' },
          { label: 'Subjects', value: subjects.join(', ') || 'Assigned Subjects' },
        ],
      });
    });
  }

  return records;
}

const scoreRecord = (record: SearchableRecord, rawQuery: string, tokens: string[]): { score: number; matched: string[] } => {
  if (tokens.length === 0) {
    return { score: 10, matched: [] };
  }

  const normQuery = normalizeText(rawQuery);
  const titleNorm = normalizeText(record.title);
  const subtitleNorm = normalizeText(record.subtitle);
  const descNorm = normalizeText(record.description);
  const gradeNorm = normalizeText(record.grade || '');
  const keywordsNorm = normalizeText(record.keywords.join(' '));
  const combinedNorm = `${titleNorm} ${subtitleNorm} ${descNorm} ${gradeNorm} ${keywordsNorm}`;
  const combinedWords = combinedNorm.split(' ').filter(Boolean);

  let score = 0;
  const matchedSet = new Set<string>();

  // Exact full phrase boost
  if (normQuery.length >= 2) {
    if (titleNorm.includes(normQuery)) {
      score += 130;
      matchedSet.add(normQuery);
    } else if (subtitleNorm.includes(normQuery) || gradeNorm.includes(normQuery)) {
      score += 90;
      matchedSet.add(normQuery);
    } else if (combinedNorm.includes(normQuery)) {
      score += 60;
      matchedSet.add(normQuery);
    }
  }

  let matchedTokenCount = 0;

  for (const token of tokens) {
    let tokenMatched = false;

    if (titleNorm.startsWith(token) || titleNorm.includes(` ${token}`)) {
      score += 55;
      tokenMatched = true;
      matchedSet.add(token);
    } else if (titleNorm.includes(token)) {
      score += 42;
      tokenMatched = true;
      matchedSet.add(token);
    } else if (gradeNorm.includes(token) || subtitleNorm.includes(token)) {
      score += 34;
      tokenMatched = true;
      matchedSet.add(token);
    } else if (keywordsNorm.includes(token) || descNorm.includes(token)) {
      score += 24;
      tokenMatched = true;
      matchedSet.add(token);
    } else {
      // Synonym expansion check
      const synonyms = SYNONYM_MAP[token] || [];
      let synonymHit = false;
      for (const syn of synonyms) {
        const synNorm = normalizeText(syn);
        if (combinedNorm.includes(synNorm)) {
          score += 20;
          synonymHit = true;
          tokenMatched = true;
          matchedSet.add(syn);
          break;
        }
      }

      // Fuzzy edit-distance fallback for typos (e.g. mathmatics -> mathematics)
      if (!synonymHit && token.length >= 4) {
        const fuzzyHit = combinedWords.find(w => levenshteinWithin(token, w, token.length >= 7 ? 2 : 1));
        if (fuzzyHit) {
          score += 16;
          tokenMatched = true;
          matchedSet.add(fuzzyHit);
        }
      }
    }

    if (tokenMatched) {
      matchedTokenCount += 1;
    }
  }

  // Require strong token coverage for multi-word queries so irrelevant items don't clutter results
  const requiredMatches = tokens.length <= 2 ? tokens.length : Math.ceil(tokens.length * 0.65);
  if (matchedTokenCount < requiredMatches) {
    return { score: 0, matched: [] };
  }

  if (matchedTokenCount === tokens.length && tokens.length > 1) {
    score += 35;
  }

  return { score, matched: Array.from(matchedSet) };
};

export function executeLocalSearch(
  index: SearchableRecord[],
  filters: SearchFilters
): SearchResultMatch[] {
  const tokens = tokenizeQuery(filters.query);

  const matches: SearchResultMatch[] = [];

  for (const record of index) {
    // 1. Category filter
    if (filters.category !== 'all' && record.category !== filters.category) {
      continue;
    }

    // 2. Grade filter (supports aliases like Basic <-> Primary or SS stream matching)
    if (filters.gradeFilter && filters.gradeFilter !== 'ALL') {
      if (!record.grade) continue;
      const filterAliases = new Set(getGradeLookupAliases(filters.gradeFilter));
      const recordAliases = getGradeLookupAliases(record.grade);
      const exactMatch =
        record.grade.toLowerCase() === filters.gradeFilter.toLowerCase() ||
        recordAliases.some(a => filterAliases.has(a));
      if (!exactMatch) continue;
    }

    // 3. Term filter
    if (filters.termFilter && filters.termFilter !== 'ALL') {
      if (!record.term || record.term.toLowerCase() !== filters.termFilter.toLowerCase()) {
        continue;
      }
    }

    // 4. Status filter
    if (filters.statusFilter && filters.statusFilter !== 'ALL') {
      if (record.status !== filters.statusFilter) {
        continue;
      }
    }

    // 5. Intelligent query scoring
    const { score, matched } = scoreRecord(record, filters.query, tokens);
    if (score > 0) {
      matches.push({
        record,
        relevance: score,
        matchedTerms: matched,
      });
    }
  }

  matches.sort((a, b) => {
    if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    return a.record.title.localeCompare(b.record.title);
  });

  return matches;
}
