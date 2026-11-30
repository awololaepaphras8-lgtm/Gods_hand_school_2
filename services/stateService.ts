
import { AppState, UserPagesAccessState, SchoolBankAccountConfig, CallRecording, GradingCriterion, ResultCheckerFeeRecord, ExamTimetable } from '../types';
import { INITIAL_FEES, APP_STORAGE_KEY, DEFAULT_BANK_ACCOUNT_CONFIG, DEFAULT_GRADING_CRITERIA, GRADE_ORDER, expandLegacySssGradesList } from '../constants';
import { INITIAL_DEFAULT_TIMETABLES, createDefaultClassTimetable } from '../constants/timetableDefaults';
import { INITIAL_STUDENT_HASH, INITIAL_PARENT_HASH } from '../utils/authSecurity';

const migrateStandaloneSssExamTimetable = (et: ExamTimetable): ExamTimetable => {
  const legacyRegex = /^sss?\s*([1-3])\s*\(commerce\s*(?:&|and)\s*arts?\)$/i;
  const rawCols = (et.columns && et.columns.length > 0) ? et.columns : [...GRADE_ORDER];
  const nextCols: string[] = [];
  rawCols.forEach(col => {
    const m = (col || '').trim().match(legacyRegex);
    if (m) {
      const num = m[1];
      const artCol = `SS ${num} (Art)`;
      const commCol = `SS ${num} (Commercial)`;
      if (!nextCols.includes(artCol)) nextCols.push(artCol);
      if (!nextCols.includes(commCol)) nextCols.push(commCol);
    } else if (!nextCols.includes(col)) {
      nextCols.push(col);
    }
  });

  const nextRows = (et.rows || []).map(row => {
    const map = { ...(row.subjectsByGrade || {}) };
    let changed = false;
    Object.keys(map).forEach(key => {
      const m = key.trim().match(legacyRegex);
      if (m) {
        const num = m[1];
        const artKey = `SS ${num} (Art)`;
        const commKey = `SS ${num} (Commercial)`;
        if (map[artKey] === undefined) map[artKey] = map[key];
        if (map[commKey] === undefined) map[commKey] = map[key];
        delete map[key];
        changed = true;
      }
    });
    return changed ? { ...row, subjectsByGrade: map } : row;
  });

  return {
    ...et,
    columns: nextCols,
    rows: nextRows,
  };
};

export const DEFAULT_EXAM_TIMETABLES: ExamTimetable[] = [
  {
    id: 'EXAM-FIRST-TERM-2026',
    title: 'First Term Terminal Examination Timetable',
    examType: 'Terminal Exam',
    term: 'First Term',
    academicYear: '2025/2026 Academic Session',
    columns: [...GRADE_ORDER],
    published: true,
    notes: 'All pupils and students must arrive at 07:45 AM with complete writing materials and clearance pass. Electronic devices are strictly prohibited in examination halls.',
    updatedAt: new Date().toISOString(),
    updatedBy: 'School Administrator',
    rows: [
      {
        id: 'EXR-1',
        date: '2026-12-07',
        day: 'Monday',
        timeSlot: '08:30 - 10:00',
        sessionLabel: 'Paper 1 (Morning)',
        subjectsByGrade: {
          'Crèche': 'Rhyme & Action',
          'Prenursery 1': 'Oral Phonics',
          'Prenursery 2': 'Phonics & Rhymes',
          'Nursery 1': 'Number Work',
          'Nursery 2': 'Number Work',
          'Basic 1': 'Mathematics',
          'Basic 2': 'Mathematics',
          'Basic 3': 'Mathematics',
          'Basic 4': 'Mathematics',
          'Basic 5': 'Mathematics',
          'JSS 1': 'Mathematics',
          'JSS 2': 'Mathematics',
          'JSS 3': 'Mathematics',
          'SS 1 (Science)': 'Mathematics',
          'SS 1 (Art)': 'Mathematics',
          'SS 1 (Commercial)': 'Mathematics',
          'SS 2 (Science)': 'Mathematics',
          'SS 2 (Art)': 'Mathematics',
          'SS 2 (Commercial)': 'Mathematics',
          'SS 3 (Science)': 'Mathematics',
          'SS 3 (Art)': 'Mathematics',
          'SS 3 (Commercial)': 'Mathematics'
        }
      },
      {
        id: 'EXR-2',
        date: '2026-12-07',
        day: 'Monday',
        timeSlot: '10:30 - 12:00',
        sessionLabel: 'Paper 2 (Midday)',
        subjectsByGrade: {
          'Crèche': 'Color Identification',
          'Prenursery 1': 'Scribbling & Shapes',
          'Prenursery 2': 'Letter Work',
          'Nursery 1': 'Letter Work',
          'Nursery 2': 'Letter Work',
          'Basic 1': 'Civic Education',
          'Basic 2': 'Civic Education',
          'Basic 3': 'Civic Education',
          'Basic 4': 'Civic Education',
          'Basic 5': 'Civic Education',
          'JSS 1': 'Civic Education',
          'JSS 2': 'Civic Education',
          'JSS 3': 'Civic Education',
          'SS 1 (Science)': 'Civic Education',
          'SS 1 (Art)': 'Civic Education',
          'SS 1 (Commercial)': 'Civic Education',
          'SS 2 (Science)': 'Civic Education',
          'SS 2 (Art)': 'Civic Education',
          'SS 2 (Commercial)': 'Civic Education',
          'SS 3 (Science)': 'Civic Education',
          'SS 3 (Art)': 'Civic Education',
          'SS 3 (Commercial)': 'Civic Education'
        }
      },
      {
        id: 'EXR-3',
        date: '2026-12-08',
        day: 'Tuesday',
        timeSlot: '08:30 - 10:00',
        sessionLabel: 'Paper 1 (Morning)',
        subjectsByGrade: {
          'Crèche': 'Picture Naming',
          'Prenursery 1': 'Number Counting',
          'Prenursery 2': 'Number Recognition',
          'Nursery 1': 'Health Habits',
          'Nursery 2': 'Social Habits',
          'Basic 1': 'English Language',
          'Basic 2': 'English Language',
          'Basic 3': 'English Language',
          'Basic 4': 'English Language',
          'Basic 5': 'English Language',
          'JSS 1': 'English Language',
          'JSS 2': 'English Language',
          'JSS 3': 'English Language',
          'SS 1 (Science)': 'English Language',
          'SS 1 (Art)': 'English Language',
          'SS 1 (Commercial)': 'English Language',
          'SS 2 (Science)': 'English Language',
          'SS 2 (Art)': 'English Language',
          'SS 2 (Commercial)': 'English Language',
          'SS 3 (Science)': 'English Language',
          'SS 3 (Art)': 'English Language',
          'SS 3 (Commercial)': 'English Language'
        }
      },
      {
        id: 'EXR-4',
        date: '2026-12-08',
        day: 'Tuesday',
        timeSlot: '10:30 - 12:00',
        sessionLabel: 'Paper 2 (Midday)',
        subjectsByGrade: {
          'Nursery 1': 'Bible Stories',
          'Nursery 2': 'Christian Rel. Knowledge',
          'Basic 1': 'Basic Science & Technology',
          'Basic 2': 'Basic Science & Technology',
          'Basic 3': 'Basic Science & Technology',
          'Basic 4': 'Basic Science & Technology',
          'Basic 5': 'Basic Science & Technology',
          'JSS 1': 'Basic Science',
          'JSS 2': 'Basic Science',
          'JSS 3': 'Basic Science',
          'SS 1 (Science)': 'Biology',
          'SS 1 (Art)': 'Literature-in-English',
          'SS 1 (Commercial)': 'Commerce',
          'SS 2 (Science)': 'Biology',
          'SS 2 (Art)': 'Literature-in-English',
          'SS 2 (Commercial)': 'Commerce',
          'SS 3 (Science)': 'Biology',
          'SS 3 (Art)': 'Literature-in-English',
          'SS 3 (Commercial)': 'Commerce'
        }
      },
      {
        id: 'EXR-5',
        date: '2026-12-09',
        day: 'Wednesday',
        timeSlot: '08:30 - 10:00',
        sessionLabel: 'Paper 1 (Morning)',
        subjectsByGrade: {
          'Basic 1': 'Quantitative Reasoning',
          'Basic 2': 'Quantitative Reasoning',
          'Basic 3': 'Quantitative Reasoning',
          'Basic 4': 'Quantitative Reasoning',
          'Basic 5': 'Quantitative Reasoning',
          'JSS 1': 'Business Studies',
          'JSS 2': 'Business Studies',
          'JSS 3': 'Business Studies',
          'SS 1 (Science)': 'Economics',
          'SS 1 (Art)': 'Government',
          'SS 1 (Commercial)': 'Financial Accounting',
          'SS 2 (Science)': 'Economics',
          'SS 2 (Art)': 'Government',
          'SS 2 (Commercial)': 'Financial Accounting',
          'SS 3 (Science)': 'Economics',
          'SS 3 (Art)': 'Government',
          'SS 3 (Commercial)': 'Financial Accounting'
        }
      }
    ]
  }
];

export const DEFAULT_RESULT_CHECKER_FEES: ResultCheckerFeeRecord[] = [
  {
    id: 'rcf-first-term-2025-2026',
    term: 'First Term',
    session: '2025/2026 Academic Session',
    feeAmount: 1000,
    feeKobo: 100000,
    description: 'First Term Terminal Report Card Clearance Pass',
    isActive: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'School Administrator'
  },
  {
    id: 'rcf-second-term-2025-2026',
    term: 'Second Term',
    session: '2025/2026 Academic Session',
    feeAmount: 1000,
    feeKobo: 100000,
    description: 'Second Term Terminal Report Card Clearance Pass',
    isActive: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'School Administrator'
  },
  {
    id: 'rcf-third-term-2025-2026',
    term: 'Third Term',
    session: '2025/2026 Academic Session',
    feeAmount: 1000,
    feeKobo: 100000,
    description: 'Third Term Terminal Report Card Clearance Pass',
    isActive: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'School Administrator'
  }
];

const DEFAULT_STATE: AppState = {
  fees: INITIAL_FEES,
  activeTerm: 'First Term',
  resultCheckerFees: DEFAULT_RESULT_CHECKER_FEES,
  announcements: [
    {
      id: '1',
      title: 'Welcome to the New Session',
      content: 'We are excited to welcome all students and pupils back to school. God is our strength!',
      date: new Date().toLocaleDateString()
    }
  ],
  applications: [],
  teachers: [],
  studentAccounts: [
    {
      id: 'GHS20268001',
      name: 'Samuel Adebayo',
      email: 'samuel@Godshand.sch.ng',
      password: INITIAL_STUDENT_HASH,
      grade: 'Primary 4',
      createdAt: new Date().toISOString(),
      entryAllowed: true,
      activeTerm: 'First Term',
      admissionYear: 2026
    },
    {
      id: 'GHS202611001',
      name: 'Grace Adebayo',
      email: 'grace@Godshand.sch.ng',
      password: INITIAL_STUDENT_HASH,
      grade: 'JSS 2',
      createdAt: new Date().toISOString(),
      entryAllowed: true,
      activeTerm: 'First Term',
      admissionYear: 2026
    }
  ],
  parents: [
    {
      id: 'PAR-1',
      fullName: 'Mrs. Folashade Adebayo',
      email: 'parent@Godshand.sch.ng',
      phone: '08034567890',
      password: INITIAL_PARENT_HASH,
      relationship: 'Mother',
      address: 'Oluwatedo Area, Wire & Cable, Apata, Ibadan',
      childrenStudentIds: ['GHS20268001', 'GHS202611001', 'STU-1', 'STU-2'],
      createdAt: new Date().toISOString()
    }
  ],
  payments: [
    {
      id: 'PAY-SAMPLE1',
      studentId: 'GHS20268001',
      studentName: 'Samuel Adebayo',
      amount: 22500,
      grade: 'Primary 4',
      type: 'installment_1',
      date: new Date(Date.now() - 86400000 * 3).toISOString(),
      status: 'confirmed',
      bankName: 'First Bank of Nigeria',
      payerName: 'Mrs. Folashade Adebayo',
      transactionRef: 'FBN-TRX-893201',
      studentNote: 'First term 1st installment for Samuel',
      reviewedBy: 'School Bursar'
    }
  ],
  attendance: [
    {
      studentId: 'GHS20268001',
      date: new Date().toLocaleDateString(),
      markedBy: 'Mr. Benson (Gate Officer)',
      term: 'First Term'
    }
  ],
  courses: [
    { id: 'c1', name: 'Mathematics', grade: 'Primary 1', description: 'Basic arithmetic and numbers.' },
    { id: 'c2', name: 'English Language', grade: 'Primary 1', description: 'Grammar and phonetics.' }
  ],
  results: [
    {
      id: 'res-1',
      studentId: 'GHS20268001',
      studentName: 'Samuel Adebayo',
      grade: 'Primary 4',
      subject: 'Mathematics',
      score: 92,
      caScore: 36,
      examScore: 56,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mr. Benson',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-2',
      studentId: 'GHS20268001',
      studentName: 'Samuel Adebayo',
      grade: 'Primary 4',
      subject: 'English Language',
      score: 88,
      caScore: 34,
      examScore: 54,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mrs. Taiwo',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-3',
      studentId: 'GHS20268001',
      studentName: 'Samuel Adebayo',
      grade: 'Primary 4',
      subject: 'Basic Science & Technology',
      score: 91,
      caScore: 35,
      examScore: 56,
      term: 'Second Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mr. Benson',
      date: new Date().toLocaleDateString(),
      published: false
    },
    {
      id: 'res-4',
      studentId: 'GHS20268001',
      studentName: 'Samuel Adebayo',
      grade: 'Primary 4',
      subject: 'Mathematics',
      score: 94,
      caScore: 38,
      examScore: 56,
      term: 'Third Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mr. Benson',
      date: new Date().toLocaleDateString(),
      published: false
    },
    {
      id: 'res-5',
      studentId: 'GHS202611001',
      studentName: 'Grace Adebayo',
      grade: 'JSS 2',
      subject: 'Basic Science',
      score: 95,
      caScore: 38,
      examScore: 57,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-6',
      studentId: 'GHS202611001',
      studentName: 'Grace Adebayo',
      grade: 'JSS 2',
      subject: 'Mathematics',
      score: 89,
      caScore: 35,
      examScore: 54,
      term: 'Second Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: false
    },
    {
      id: 'res-7',
      studentId: 'GHS202611001',
      studentName: 'Grace Adebayo',
      grade: 'JSS 2',
      subject: 'English Language',
      score: 93,
      caScore: 37,
      examScore: 56,
      term: 'Third Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mrs. Taiwo',
      date: new Date().toLocaleDateString(),
      published: false
    },
    {
      id: 'res-8',
      studentId: 'STU-101',
      studentName: 'Emmanuel Okafor',
      grade: 'Basic 1',
      subject: 'Mathematics',
      score: 84,
      caScore: 32,
      examScore: 52,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Miss Comfort',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-9',
      studentId: 'STU-102',
      studentName: 'Blessing Adeleke',
      grade: 'Basic 2',
      subject: 'English Language',
      score: 86,
      caScore: 34,
      examScore: 52,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Miss Comfort',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-10',
      studentId: 'STU-103',
      studentName: 'Daniel Ajayi',
      grade: 'Basic 3',
      subject: 'Quantitative Reasoning',
      score: 82,
      caScore: 30,
      examScore: 52,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mr. Benson',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-11',
      studentId: 'STU-104',
      studentName: 'Favour Babatunde',
      grade: 'Basic 5',
      subject: 'Basic Science',
      score: 90,
      caScore: 36,
      examScore: 54,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Mr. Benson',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-12',
      studentId: 'STU-105',
      studentName: 'Joshua Adeleke',
      grade: 'JSS 1',
      subject: 'Mathematics',
      score: 85,
      caScore: 33,
      examScore: 52,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-13',
      studentId: 'STU-106',
      studentName: 'Miracle Ojo',
      grade: 'JSS 3',
      subject: 'Basic Technology',
      score: 88,
      caScore: 35,
      examScore: 53,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-14',
      studentId: 'STU-107',
      studentName: 'Precious Alabi',
      grade: 'SS 1 (Science)',
      subject: 'Physics',
      score: 91,
      caScore: 36,
      examScore: 55,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-15',
      studentId: 'STU-108',
      studentName: 'Victoria Balogun',
      grade: 'SS 2 (Science)',
      subject: 'Chemistry',
      score: 89,
      caScore: 35,
      examScore: 54,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    },
    {
      id: 'res-16',
      studentId: 'STU-109',
      studentName: 'David Adeleke',
      grade: 'SS 3 (Science)',
      subject: 'Biology',
      score: 93,
      caScore: 37,
      examScore: 56,
      term: 'First Term',
      session: '2025/2026 Academic Session',
      teacherName: 'Engr. David',
      date: new Date().toLocaleDateString(),
      published: true
    }
  ],
  academicCalendar: `1. Resumption: Jan 10th\n2. Mid-Term Break: Feb 15th - 17th\n3. Examination Period: March 20th - 30th\n4. Vacation: April 5th`,
  resultPublishRequests: [
    {
      id: 'PUB-REQ-SEED-P4-T1',
      teacherName: 'Mr. Benson',
      grade: 'Primary 4',
      term: 'First Term',
      session: '2025/2026 Academic Session',
      studentCount: 1,
      scoreCount: 2,
      status: 'approved',
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000).toISOString(),
      reviewedBy: 'School Proprietor (pro01)'
    },
    {
      id: 'PUB-REQ-SEED-P4-T2',
      teacherName: 'Mr. Benson',
      grade: 'Primary 4',
      term: 'Second Term',
      session: '2025/2026 Academic Session',
      studentCount: 1,
      scoreCount: 1,
      status: 'pending',
      timestamp: new Date(Date.now() - 3600000 * 6).toISOString()
    },
    {
      id: 'PUB-REQ-SEED-JSS2-T1',
      teacherName: 'Engr. David',
      grade: 'JSS 2',
      term: 'First Term',
      session: '2025/2026 Academic Session',
      studentCount: 1,
      scoreCount: 1,
      status: 'approved',
      timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000).toISOString(),
      reviewedBy: 'School Proprietor (pro01)'
    }
  ],
  timedStaffDelegations: [],
  userPagesAccess: {
    allPagesClosed: false,
    globalClosedMessage: 'The user portal is temporarily undergoing scheduled administrative maintenance by the School Proprietor. Please check back shortly.',
    pages: {
      apply: { isOpen: true, closedReason: '' },
      feeChecker: { isOpen: true, closedReason: '' },
      resultChecker: { isOpen: true, closedReason: '' },
      studentReceipts: { isOpen: true, closedReason: '' },
      parentPortal: { isOpen: true, closedReason: '' },
      studentPortal: { isOpen: true, closedReason: '' },
      parentStaffChat: { isOpen: true, closedReason: '' },
      communityHub: { isOpen: true, closedReason: '' },
      about: { isOpen: true, closedReason: '' },
    }
  },
  timetables: INITIAL_DEFAULT_TIMETABLES,
  examTimetables: DEFAULT_EXAM_TIMETABLES,
  parentStaffMessages: [
    {
      id: 'PSM-1',
      parentId: 'PAR-1',
      parentName: 'Mrs. Folashade Adebayo',
      parentEmail: 'parent@Godshand.sch.ng',
      staffId: 'staff',
      staffName: 'Mr. David Adeleke (Primary 4 Class Teacher)',
      studentId: 'STU-1',
      studentName: 'Samuel Adebayo',
      studentGrade: 'Primary 4',
      subject: 'Academic Progress & Homework Inquiry',
      message: 'Good morning Mr. Adeleke, please I would like to confirm Samuel\'s homework submission for Mathematics yesterday.',
      senderRole: 'parent',
      senderId: 'PAR-1',
      timestamp: new Date(Date.now() - 3600000 * 4).toISOString(),
      read: true,
      status: 'read',
      readAt: new Date(Date.now() - 3600000 * 3.8).toISOString(),
      deliveredAt: new Date(Date.now() - 3600000 * 3.9).toISOString(),
      reactions: { '👍': ['staff'] },
      priority: 'inquiry'
    },
    {
      id: 'PSM-2',
      parentId: 'PAR-1',
      parentName: 'Mrs. Folashade Adebayo',
      parentEmail: 'parent@Godshand.sch.ng',
      staffId: 'staff',
      staffName: 'Mr. David Adeleke (Primary 4 Class Teacher)',
      studentId: 'STU-1',
      studentName: 'Samuel Adebayo',
      studentGrade: 'Primary 4',
      subject: 'Academic Progress & Homework Inquiry',
      message: 'Good afternoon Mrs. Adebayo! Yes, Samuel submitted his arithmetic exercises on time and scored 95%. He is doing exceptionally well in class.',
      senderRole: 'teacher',
      senderId: 'staff',
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
      read: true,
      status: 'read',
      readAt: new Date(Date.now() - 3600000 * 1.9).toISOString(),
      deliveredAt: new Date(Date.now() - 3600000 * 1.95).toISOString(),
      reactions: { '❤️': ['PAR-1'] },
      priority: 'normal',
      replyToId: 'PSM-1'
    }
  ],
  chatMessages: [
    {
      id: 'CM-1',
      channelId: 'general',
      senderId: 'ADMIN-1',
      senderName: 'School Administrator',
      senderRole: 'ADMIN' as any,
      message: 'Welcome to God\'s Hand International Model School Live Community Hub! Have Faith In God.',
      timestamp: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'CM-2',
      channelId: 'general',
      senderId: 'PAR-1',
      senderName: 'Mrs. Folashade Adebayo',
      senderRole: 'PARENT' as any,
      message: 'Amen! Proud to be part of the God\'s Hand Model School family.',
      timestamp: new Date(Date.now() - 3600000 * 12).toISOString()
    },
    {
      id: 'CM-3',
      channelId: 'pta',
      senderId: 'ADMIN-1',
      senderName: 'School Administrator',
      senderRole: 'ADMIN' as any,
      message: 'Notice: Next Virtual PTA General Assembly scheduled for this Saturday at 10:00 AM. Click the Meetings tab to join.',
      timestamp: new Date(Date.now() - 3600000 * 6).toISOString()
    }
  ],
  meetings: [
    {
      id: 'MTG-1',
      title: 'Termly General PTA Virtual Assembly & Orientation',
      roomCode: 'GHS-PTA-2026',
      hostName: 'Proprietor & Head of School',
      hostRole: 'ADMIN' as any,
      description: 'Review of academic calendar, terminal results release, and student gate security protocol.',
      scheduledTime: 'Saturday 10:00 AM',
      status: 'active',
      participantsCount: 14,
      meetingLink: 'https://www.godshandmodelschool.com/meet/GHS-PTA-2026',
      createdAt: new Date().toISOString()
    },
    {
      id: 'MTG-2',
      title: 'Primary 4 Mathematics & Science Virtual Clinic',
      roomCode: 'GHS-PRI4-STUDY',
      hostName: 'Mr. David Adeleke (Class Teacher)',
      hostRole: 'TEACHER' as any,
      description: 'Continuous assessment review and tutorial questions for Primary 4 pupils.',
      scheduledTime: 'Friday 4:00 PM',
      status: 'upcoming',
      participantsCount: 8,
      meetingLink: 'https://www.godshandmodelschool.com/meet/GHS-PRI4-STUDY',
      createdAt: new Date().toISOString()
    }
  ],
  callSessions: [],
  adminEvents: [
    {
      id: 'EVT-1',
      action: 'SYSTEM_INITIALIZED',
      details: 'Real-time database sync and multi-user live gateway activated.',
      performedBy: 'System Administrator',
      timestamp: new Date().toISOString()
    }
  ],
  bankAccountConfig: DEFAULT_BANK_ACCOUNT_CONFIG,
  callRecordings: [],
  assignmentSubmissions: [],
  assignments: [
    {
      id: 'ASN-B5-001',
      title: 'Basic 5 Fractions, Decimals & Word Problems Practice',
      subject: 'Mathematics',
      grade: 'Basic 5',
      description: 'Answer all questions clearly in your homework notebooks:\n1. Simplify: 3/4 + 5/8 - 1/2.\n2. Convert 0.75 and 0.325 into common fractions in their lowest terms.\n3. A farmer harvested 240 bags of maize. He sold 3/5 of them in the Apata market and shared 1/4 of the remaining bags among his workers. How many bags are left?\n4. Calculate the perimeter and area of a rectangular school garden measuring 18.5m by 12.4m.',
      assignmentType: 'written',
      dueDate: new Date(Date.now() + 86400000 * 5).toISOString(),
      totalPoints: 50,
      term: 'First Term',
      academicYear: '2024/2025',
      status: 'active',
      createdBy: 'School Administrator',
      createdByRole: 'admin',
      createdAt: new Date().toISOString()
    },
    {
      id: 'ASN-JSS2-001',
      title: 'JSS 2 Narrative Essay: "The Importance of Hard Work & Faith in God"',
      subject: 'English Language',
      grade: 'JSS 2',
      description: 'Write an inspiring narrative essay of not less than 250 words on the topic: "The Importance of Hard Work & Faith in God".\n\nGuidelines:\n- Introduce your setting and main character.\n- Describe a challenge faced and how perseverance, faith, and discipline brought success.\n- Ensure correct use of punctuation, paragraphing, and rich vocabulary.\n- Underline 5 modal verbs and 5 adjectives used in your story.',
      assignmentType: 'written',
      dueDate: new Date(Date.now() + 86400000 * 7).toISOString(),
      totalPoints: 50,
      term: 'First Term',
      academicYear: '2024/2025',
      status: 'active',
      createdBy: 'School Administrator',
      createdByRole: 'admin',
      createdAt: new Date().toISOString()
    },
    {
      id: 'ASN-JSS3-001',
      title: 'JSS 3 Basic Technology: Workshop Machine Tools & Safety Protocols (Diagram)',
      subject: 'Basic Technology',
      grade: 'JSS 3',
      description: 'Study the workshop machine and hand tools diagram. Identify all numbered items (1 to 10), state their primary safety rules, and describe proper care and storage techniques when working in the school wood and metal workshops.',
      assignmentType: 'picture',
      attachmentName: 'JSS3_Workshop_Tools_Diagram.png',
      attachmentType: 'picture',
      dueDate: new Date(Date.now() + 86400000 * 6).toISOString(),
      totalPoints: 40,
      term: 'First Term',
      academicYear: '2024/2025',
      status: 'active',
      createdBy: 'School Administrator',
      createdByRole: 'admin',
      createdAt: new Date().toISOString()
    },
    {
      id: 'ASN-SS1-001',
      title: 'SS 1 Physics: Linear Motion & Newton\'s Laws Problem Worksheet',
      subject: 'Physics',
      grade: 'SSS 1',
      description: 'Download the attached worksheet. Solve the 8 numerical problems on Newton\'s second law, impulse, and conservation of linear momentum. Show full step-by-step mathematical working with appropriate S.I. units for force, velocity, and acceleration.',
      assignmentType: 'document',
      attachmentName: 'SS1_Physics_Worksheet_Newton_Laws.pdf',
      attachmentType: 'document',
      attachmentSizeBytes: 142000,
      dueDate: new Date(Date.now() + 86400000 * 8).toISOString(),
      totalPoints: 100,
      term: 'First Term',
      academicYear: '2024/2025',
      status: 'active',
      createdBy: 'School Administrator',
      createdByRole: 'admin',
      createdAt: new Date().toISOString()
    },
    {
      id: 'ASN-SS3-001',
      title: 'SS 3 Terminal Examination Preparatory Mock Revision Assessment',
      subject: 'Mathematics',
      grade: 'SSS 3',
      description: 'Comprehensive WAEC/NECO Standard Revision:\n- Section A: Solve the 10 theory problems on Quadratic Equations, Matrices, and Trigonometry.\n- Section B: Refer to the attached graph sheet diagram for question 7 (Circle Geometry theorem proof).\nEnsure all calculations are neat and legible.',
      assignmentType: 'hybrid',
      attachmentName: 'SS3_Circle_Geometry_Reference_Graph.png',
      attachmentType: 'picture',
      dueDate: new Date(Date.now() + 86400000 * 10).toISOString(),
      totalPoints: 100,
      term: 'First Term',
      academicYear: '2024/2025',
      status: 'active',
      createdBy: 'School Administrator',
      createdByRole: 'admin',
      createdAt: new Date().toISOString()
    }
  ],
  gradingCriteria: DEFAULT_GRADING_CRITERIA,
  cbtExams: [],
  cbtAttempts: []
};

export const stateService = {
  getState: (): AppState => {
    const saved = localStorage.getItem(APP_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STATE,
          ...parsed,
          gradingCriteria: (parsed.gradingCriteria && parsed.gradingCriteria.length > 0) ? parsed.gradingCriteria : DEFAULT_GRADING_CRITERIA,
          fees: {
            ...INITIAL_FEES,
            ...(parsed.fees || {})
          },
          teachers: (parsed.teachers || []).map((t: any) => ({
            ...t,
            assignedGrades: expandLegacySssGradesList(t.assignedGrades || []),
            classTeacherGrade: t.classTeacherGrade && /commerce\s*(?:&|and)\s*arts?/i.test(t.classTeacherGrade)
              ? t.classTeacherGrade.replace(/\(commerce\s*(?:&|and)\s*arts?\)/i, '(Art)')
              : t.classTeacherGrade,
          })),
          studentAccounts: (parsed.studentAccounts && parsed.studentAccounts.length > 0) ? parsed.studentAccounts : DEFAULT_STATE.studentAccounts,
          parents: (parsed.parents && parsed.parents.length > 0) ? parsed.parents : (DEFAULT_STATE.parents || []),
          payments: parsed.payments || [],
          attendance: parsed.attendance || [],
          courses: parsed.courses || DEFAULT_STATE.courses,
          results: parsed.results || DEFAULT_STATE.results,
          academicCalendar: parsed.academicCalendar || DEFAULT_STATE.academicCalendar,
          activeTerm: parsed.activeTerm || 'First Term',
          bankAccountConfig: parsed.bankAccountConfig || DEFAULT_BANK_ACCOUNT_CONFIG,
          callRecordings: parsed.callRecordings || [],
          assignments: (parsed.assignments && parsed.assignments.length > 0) ? parsed.assignments : (DEFAULT_STATE.assignments || []),
          assignmentSubmissions: parsed.assignmentSubmissions || [],
          resultPublishRequests: parsed.resultPublishRequests || [],
          timedStaffDelegations: parsed.timedStaffDelegations || [],
          timetables: (() => {
            const base = (parsed.timetables && parsed.timetables.length > 0) ? [...parsed.timetables] : [...DEFAULT_STATE.timetables];
            // Ensure standalone SS 1/2/3 Science, Art, Commercial weekly timetables exist
            const ssGrades = GRADE_ORDER.filter(g => /^SS\s+[1-3]\s*\(/i.test(g));
            ssGrades.forEach(g => {
              if (!base.some(t => t.grade === g)) {
                base.push(createDefaultClassTimetable(g, parsed.activeTerm || 'First Term'));
              }
            });
            return base;
          })(),
          examTimetables: (parsed.examTimetables && parsed.examTimetables.length > 0)
            ? parsed.examTimetables.map((et: ExamTimetable) => {
                // Upgrade untouched legacy seed timetable so Basic 1-5, JSS 1-3, and SS 1-3 share identical subjects
                if (
                  et.id === 'EXAM-FIRST-TERM-2026' &&
                  et.rows?.some(r => r.id === 'EXR-2' && r.subjectsByGrade?.['Basic 1'] === 'Civic Education' && r.subjectsByGrade?.['Basic 3'] === 'Social Studies' && r.subjectsByGrade?.['SS 1 (Science)'] === 'Physics')
                ) {
                  return DEFAULT_EXAM_TIMETABLES[0];
                }
                return migrateStandaloneSssExamTimetable(et);
              })
            : DEFAULT_EXAM_TIMETABLES,
          parentStaffMessages: (parsed.parentStaffMessages && parsed.parentStaffMessages.length > 0) ? parsed.parentStaffMessages : DEFAULT_STATE.parentStaffMessages,
          chatMessages: (parsed.chatMessages && parsed.chatMessages.length > 0) ? parsed.chatMessages : DEFAULT_STATE.chatMessages,
          meetings: (parsed.meetings && parsed.meetings.length > 0) ? parsed.meetings : DEFAULT_STATE.meetings,
          callSessions: parsed.callSessions || [],
          adminEvents: parsed.adminEvents || DEFAULT_STATE.adminEvents,
          resultCheckerFees: (parsed.resultCheckerFees && parsed.resultCheckerFees.length > 0) ? parsed.resultCheckerFees : DEFAULT_STATE.resultCheckerFees,
          resultCheckerFeesByGrade: parsed.resultCheckerFeesByGrade || {},
          cbtExams: parsed.cbtExams || [],
          cbtAttempts: parsed.cbtAttempts || [],
          userPagesAccess: {
            ...DEFAULT_STATE.userPagesAccess,
            ...(parsed.userPagesAccess || {}),
            pages: {
              ...(DEFAULT_STATE.userPagesAccess?.pages || {}),
              ...(parsed.userPagesAccess?.pages || {})
            }
          }
        };
      } catch (e) {
        console.error("Failed to parse state", e);
      }
    }
    return DEFAULT_STATE;
  },

  saveState: (state: AppState): void => {
    localStorage.setItem(APP_STORAGE_KEY, JSON.stringify(state));
  },

  updateUserPagesAccess: (access: UserPagesAccessState): void => {
    try {
      const current = stateService.getState();
      const updated = { ...current, userPagesAccess: access };
      stateService.saveState(updated);
    } catch (e) {
      console.error("Failed to update user pages access", e);
    }
  },

  updateBankAccountConfig: (config: SchoolBankAccountConfig): void => {
    try {
      const current = stateService.getState();
      const updated = { ...current, bankAccountConfig: config };
      stateService.saveState(updated);
    } catch (e) {
      console.error("Failed to update bank account config", e);
    }
  },

  updateResultCheckerFee: (feeRecord: ResultCheckerFeeRecord): void => {
    try {
      const current = stateService.getState();
      const list = current.resultCheckerFees || DEFAULT_RESULT_CHECKER_FEES;
      const exists = list.some(f => f.id === feeRecord.id || (f.term === feeRecord.term && f.session === feeRecord.session));
      const updatedList = exists
        ? list.map(f => (f.id === feeRecord.id || (f.term === feeRecord.term && f.session === feeRecord.session)) ? { ...f, ...feeRecord } : f)
        : [...list, feeRecord];
      const updated = { ...current, resultCheckerFees: updatedList };
      stateService.saveState(updated);
    } catch (e) {
      console.error("Failed to update result checker fee in local state", e);
    }
  },

  addCallRecording: (recording: CallRecording): void => {
    try {
      const current = stateService.getState();
      const existing = current.callRecordings || [];
      const updated = { ...current, callRecordings: [recording, ...existing] };
      stateService.saveState(updated);
    } catch (e) {
      console.error("Failed to add call recording", e);
    }
  },

  deleteCallRecording: (recordingId: string): void => {
    try {
      const current = stateService.getState();
      const existing = current.callRecordings || [];
      const updated = { ...current, callRecordings: existing.filter(r => r.id !== recordingId) };
      stateService.saveState(updated);
    } catch (e) {
      console.error("Failed to delete call recording", e);
    }
  }
};
