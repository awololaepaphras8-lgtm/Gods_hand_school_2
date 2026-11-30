
export enum UserRole {
  GUEST = 'GUEST',
  STUDENT = 'STUDENT',
  TEACHER = 'TEACHER',
  ADMIN = 'ADMIN',
  PARENT = 'PARENT'
}

export type GradeLevel = 
  | 'Crèche'
  | 'Prenursery 1' | 'Prenursery 2'
  | 'Pre-Nursery 1' | 'Pre-Nursery 2'
  | 'Nursery 1' | 'Nursery 2'
  | 'Basic 1' | 'Basic 2' | 'Basic 3' | 'Basic 4' | 'Basic 5'
  | 'JSS 1' | 'JSS 2' | 'JSS 3'
  | 'SS 1 (Science)' | 'SS 1 (Art)' | 'SS 1 (Commercial)'
  | 'SS 2 (Science)' | 'SS 2 (Art)' | 'SS 2 (Commercial)'
  | 'SS 3 (Science)' | 'SS 3 (Art)' | 'SS 3 (Commercial)'
  | 'SS 1 (Commerce & Arts)' | 'SS 1 (Commerce and Arts)'
  | 'SS 2 (Commerce & Arts)' | 'SS 2 (Commerce and Arts)'
  | 'SS 3 (Commerce & Arts)' | 'SS 3 (Commerce and Arts)'
  | 'KG 1' | 'KG 2'
  | 'Primary 1' | 'Primary 2' | 'Primary 3' | 'Primary 4' | 'Primary 5'
  | 'SSS 1' | 'SSS 2' | 'SSS 3'
  | (string & {});

export interface FeeStructure {
  [key: string]: number;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  date: string;
}

export interface Course {
  id: string;
  name: string;
  grade: GradeLevel;
  description: string;
}

export interface StudentApplication {
  id: string;
  name: string;
  email: string;
  grade: GradeLevel;
  paid: boolean;
  timestamp: string;
}

export type StaffPagePermission = 
  | 'overview' 
  | 'students' 
  | 'termStats' 
  | 'grading' 
  | 'attendance' 
  | 'attendanceScanning'
  | 'courses'
  | 'timetable'
  | 'parentMessages';

export const ALL_STAFF_PAGES: { id: StaffPagePermission; label: string; description: string; icon: string }[] = [
  { id: 'overview', label: 'Summary', description: 'Overview metrics & attendance stats', icon: '📊' },
  { id: 'parentMessages', label: 'Parent Messages', description: 'Direct messaging & communications with parents of your pupils', icon: '💬' },
  { id: 'attendanceScanning', label: 'Attendance Scanning', description: 'Real-time device camera QR pass scanner with instant audio & visual validation', icon: '📷' },
  { id: 'attendance', label: 'Mark Attendance', description: 'Checklist roll call and attendance logs', icon: '📋' },
  { id: 'students', label: 'Students & Pupils', description: 'Class list, profiles & student promotion to next class', icon: '👨‍🎓' },
  { id: 'timetable', label: 'Class Timetable', description: 'Weekly class schedule & lesson timetable builder', icon: '🗓️' },
  { id: 'termStats', label: 'Term Attendance', description: 'Term attendance logs and summaries', icon: '📅' },
  { id: 'grading', label: 'Grading', description: 'Score entry and academic result upload', icon: '📝' },
  { id: 'courses', label: 'Curriculum', description: 'Course management and syllabus duplication', icon: '📚' },
];

export interface TimetablePeriod {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  startTime: string; // e.g. "08:00 AM" or "08:00"
  endTime: string;   // e.g. "08:45 AM" or "08:45"
  subject: string;
  teacherName?: string;
  room?: string;
}

export interface ClassTimetable {
  id: string;
  grade: GradeLevel;
  term?: string;
  academicYear?: string;
  periods: TimetablePeriod[];
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ExamTimetableRow {
  id: string;
  date: string;
  day: string;
  timeSlot: string;
  sessionLabel: string;
  isBreak?: boolean;
  subjectsByGrade: Record<string, string>;
}

export interface ExamTimetable {
  id: string;
  title: string;
  examType: 'Terminal Exam' | 'Mid-Term Test' | 'Mock Exam' | 'Entrance Exam';
  term: string;
  academicYear: string;
  columns: string[];
  rows: ExamTimetableRow[];
  notes?: string;
  published: boolean;
  updatedAt: string;
  updatedBy: string;
}

export type TeacherAssignmentRole = 'class_teacher' | 'subject_teacher' | 'both';

export interface TeacherAccount {
  id: string;
  username: string;
  password: string;
  createdAt: string;
  assignmentRole?: TeacherAssignmentRole;
  assignedGrades: GradeLevel[];
  classTeacherGrade?: GradeLevel; // Designated specific class where staff is the assigned Class Teacher
  assignedSubjects?: string[]; // Array of subject names, e.g. ['Mathematics', 'English Language']
  assignedCourses: string[]; // Array of Course IDs
  allowedPages?: StaffPagePermission[];
  canCreateStudents?: boolean;
}

export interface TermQrInfo {
  count: number;
  qrCodeValue: string;
  generatedAt: string;
}

export interface ParentAccount {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  relationship?: 'Father' | 'Mother' | 'Guardian' | 'Other';
  address?: string;
  childrenStudentIds: string[]; // List of StudentAccount.id values
  createdAt: string;
}

export interface StudentAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  grade: GradeLevel;
  admissionYear?: number;
  createdAt: string;
  entryAllowed?: boolean;
  qrCodeVersion?: number;
  qrGenerations?: { [term: string]: TermQrInfo };
  activeTerm?: string;
  parentEmail?: string;
  parentId?: string;
  balance?: number;
  photo?: string; // Base64 or image URL profile photo
  gender?: 'Male' | 'Female' | 'Other';
  nin?: string; // 11-digit National Identification Number
  dateOfBirth?: string;
  bloodGroup?: string;
  emergencyContact?: string;
  phone?: string;
  createdBy?: string;
}

export interface StudentResult {
  id: string;
  studentId?: string;
  studentName: string;
  grade: GradeLevel;
  subject: string;
  score: number;
  caScore?: number;
  examScore?: number;
  gradeLetter?: string;
  remark?: string;
  teacherComment?: string;
  position?: string | number;
  term: string;
  session?: string;
  teacherName: string;
  date: string;
  published?: boolean;
}

export interface ResultPublishRequest {
  id: string;
  teacherName: string;
  grade: GradeLevel;
  term: string;
  session?: string;
  subject?: string;
  studentCount: number;
  scoreCount: number;
  status: 'pending' | 'approved' | 'rejected';
  timestamp: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminFeedback?: string;
}

export type PaymentType = 'full' | 'installment_1' | 'installment_2' | 'result_fee';
export type PaymentStatus = 'pending' | 'confirmed' | 'declined' | 'paid';

export interface PaymentChatMessage {
  id: string;
  sender: 'student' | 'admin';
  senderName: string;
  message: string;
  timestamp: string;
}

export interface FeePayment {
  id: string;
  studentId: string;
  studentName: string;
  amount: number;
  amountPaid?: number; // explicit amount paid (defaults to amount)
  amountRemaining?: number; // remaining balance after this payment
  totalExpected?: number; // total assessment / fee expected for term
  term?: string;
  session?: string;
  receiptNumber?: string;
  grade: GradeLevel;
  type: PaymentType;
  date: string;
  status?: PaymentStatus;
  receiptImage?: string; // base64 or receipt image URL
  receiptFileName?: string;
  bankName?: string;
  payerName?: string;
  transactionRef?: string;
  studentNote?: string;
  adminNote?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  receiptFileType?: string;
  receiptUploadedAt?: string;
  messages?: PaymentChatMessage[];
}

export interface AttendanceRecord {
  studentId: string;
  date: string;
  markedBy: string;
  term?: string;
}

export type AdminSectionKey = 
  | 'attendance'
  | 'payments'
  | 'directGrading'
  | 'resultPublish'
  | 'pageAccess'
  | 'fees'
  | 'applications'
  | 'teachers'
  | 'courses'
  | 'calendar'
  | 'examTimetable'
  | 'announcements'
  | 'parents'
  | 'gradingCriteria'
  | 'cbt'
  | 'export';

export interface GradingCriterion {
  id: string;
  gradeLetter: string; // e.g. 'A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9'
  minScore: number;    // e.g. 75
  maxScore: number;    // e.g. 100
  remark: string;      // e.g. 'Excellence', 'Very Good', 'Good', 'Credit', etc.
  description?: string;
  color?: string;      // Color hex e.g. '#16a34a'
}

export interface AdminSectionConfig {
  id: AdminSectionKey;
  label: string;
  description: string;
  icon: string;
}

export const ALL_ADMIN_SECTIONS: AdminSectionConfig[] = [
  { id: 'attendance', label: 'Gate Attendance & Scanner', description: 'Monitor live gate scans, logs & attendance rolls', icon: '📷' },
  { id: 'payments', label: 'Fee Verification & Receipts', description: 'Verify bank payments, input amount paid/balance & approve receipts', icon: '💳' },
  { id: 'directGrading', label: 'Direct Student Grades Entry', description: 'Input test, exam, or full grades directly for any pupil in school', icon: '✍️' },
  { id: 'gradingCriteria', label: 'Grading Criteria & Academic Standards', description: 'Configure score ranges, remarks (Excellence, Good) and GPA weights', icon: '🏆' },
  { id: 'resultPublish', label: 'Terminal Result Releases', description: 'Approve assessment scores and broadcast to pupils', icon: '📜' },
  { id: 'pageAccess', label: 'User Pages Access Control', description: 'Close/open user pages or lock the entire public portal', icon: '🔒' },
  { id: 'fees', label: 'School Fees Schedule', description: 'Configure school fee amounts per grade level', icon: '💰' },
  { id: 'applications', label: 'Admissions & Gate Clearance', description: 'Review new admissions and toggle gate entry passes', icon: '📋' },
  { id: 'teachers', label: 'Staff & Classroom Directory', description: 'Staff records, classroom & syllabus assignments', icon: '👔' },
  { id: 'courses', label: 'Curriculum & Subjects', description: 'Manage courses, syllabi and grade duplications', icon: '📚' },
  { id: 'calendar', label: 'Academic Calendar', description: 'Manage term resumption, examinations & vacation dates', icon: '📅' },
  { id: 'examTimetable', label: 'Exam Timetable Spreadsheet', description: 'Build, edit, import and publish exam timetables in spreadsheet format', icon: '🗓️' },
  { id: 'cbt', label: 'Online CBT Exams', description: 'Create timed objective CBT exams, paste questions, launch links & view scores', icon: '💻' },
  { id: 'announcements', label: 'School Bulletins', description: 'Publish announcements to parents and students', icon: '📢' },
  { id: 'parents', label: 'Parent Accounts & Links', description: 'Link registered parents to pupils and view family hubs', icon: '👨‍👩‍👧‍👦' },
  { id: 'export', label: 'Data Export & Reports', description: 'Generate comprehensive backups, CSVs and student registers', icon: '📊' },
];

export type UserPageKey = 
  | 'apply'
  | 'feeChecker'
  | 'resultChecker'
  | 'studentReceipts'
  | 'parentPortal'
  | 'studentPortal'
  | 'about'
  | 'parentStaffChat'
  | 'communityHub';

export interface PageAccessItem {
  isOpen: boolean;
  closedReason?: string;
  lastUpdated?: string;
}

export interface UserPagesAccessState {
  allPagesClosed: boolean;
  globalClosedMessage?: string;
  pages: {
    [key in UserPageKey]?: PageAccessItem;
  };
}

export const ALL_USER_PAGES: { id: UserPageKey; label: string; description: string; icon: string }[] = [
  { id: 'apply', label: 'School Fees Payment Portal', description: 'Direct tuition and fees payment gateway with receipt upload', icon: '💳' },
  { id: 'feeChecker', label: 'Check School Fees', description: 'Term fee schedule, balance inquiry, and installment breakdown', icon: '💰' },
  { id: 'resultChecker', label: 'Terminal Result Checker', description: 'Student assessment score reports and terminal report cards', icon: '📜' },
  { id: 'studentReceipts', label: 'Student Receipts Download Portal', description: 'Download official stamped school fee receipts and audit logs', icon: '📑' },
  { id: 'parentPortal', label: 'Parent Portal & Family Hub', description: 'Guardian overview, child attendance and family payment clearance', icon: '👨‍👩‍👧‍👦' },
  { id: 'studentPortal', label: 'Students & Pupils Hub', description: 'Student dashboard, gate QR codes and digital ID cards', icon: '💻' },
  { id: 'parentStaffChat', label: 'Parent-Staff Direct Messaging', description: 'Direct communications channel between parents, class teachers & school admin', icon: '💬' },
  { id: 'communityHub', label: 'Live Chat, Meetings & Calls', description: 'School-wide community rooms, virtual PTA meetings & direct calls', icon: '📞' },
  { id: 'about', label: 'About School & Campus Tour', description: 'School history, campus facilities and photo galleries', icon: '🏛️' },
];

export interface ParentStaffMessage {
  id: string;
  parentId: string;
  parentName: string;
  parentEmail?: string;
  staffId: string; // teacher username, 'ADMIN', 'BURSAR', 'HEAD_TEACHER', etc.
  staffName: string;
  studentId?: string;
  studentName?: string;
  studentGrade?: GradeLevel;
  subject?: string;
  message: string;
  senderRole: 'parent' | 'teacher' | 'admin';
  senderId?: string; // Transmitter user identifier (e.g. parent.id, teacher.username, 'admin')
  timestamp: string;
  read?: boolean;
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'seen';
  deliveredAt?: string;
  readAt?: string;
  seenAt?: string;
  isEdited?: boolean;
  editedAt?: string;
  reactions?: { [emoji: string]: string[] };
  priority?: 'normal' | 'urgent' | 'inquiry';
  replyToId?: string;
}

export interface ChatChannelMessage {
  id: string;
  channelId: string; // 'general', 'pta', 'study', 'staff', 'sports'
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  message: string;
  timestamp: string;
  attachmentUrl?: string;
  reactions?: { [emoji: string]: string[] };
}

export interface ChatChannel {
  id: string;
  name: string;
  description: string;
  icon: string;
  topic?: string;
  allowedRoles?: UserRole[];
}

export interface MeetingSession {
  id: string;
  title: string;
  roomCode: string;
  hostName: string;
  hostRole: UserRole;
  description?: string;
  scheduledTime?: string;
  status: 'active' | 'upcoming' | 'ended';
  participantsCount?: number;
  meetingLink?: string;
  createdAt: string;
}

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerRole: UserRole;
  receiverId: string;
  receiverName: string;
  receiverRole: UserRole;
  type: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'ended' | 'declined' | 'missed';
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
}

export interface AdminRealtimeEvent {
  id: string;
  action: string;
  details: string;
  performedBy: string;
  timestamp: string;
}

export interface TimedStaffDelegation {
  id: string;
  teacherUsername: string;
  teacherName: string;
  grantedSections: AdminSectionKey[];
  grantedAt: string; // ISO string
  expiresAt: string; // ISO string
  durationMinutes: number;
  grantedBy: string;
  purpose?: string;
  status: 'active' | 'revoked' | 'expired';
}

export interface SchoolBankAccountConfig {
  bankName: string;
  accountNumber: string;
  accountName: string;
  paymentInstructions?: string;
  paystackPublicKey?: string; // Optional Paystack public key (pk_test_... or pk_live_...)
  resultCheckerFee?: number; // Configurable terminal report card access fee in Naira (default 1000)
  updatedAt?: string;
  updatedBy?: string;
}

export interface ResultCheckerFeeRecord {
  id: string;
  term: string; // 'First Term' | 'Second Term' | 'Third Term'
  session: string; // e.g. '2025/2026 Academic Session'
  grade?: GradeLevel; // Optional per-class override
  feeAmount: number; // in Naira e.g. 1000
  feeKobo?: number; // feeAmount * 100 e.g. 100000
  description?: string;
  isActive?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CallRecording {
  id: string;
  roomCode: string;
  roomTitle: string;
  hostName: string;
  cameraRole: 'admin' | 'spotlight_1' | 'spotlight_2' | 'spotlight_3';
  cameraLabel: string;
  recordedByName: string;
  recordedByRole: string;
  durationSeconds: number;
  blobUrl?: string;
  fileSizeBytes: number;
  mimeType: string;
  createdAt: string;
  downloadFileName?: string;
}

export type AssignmentType = 'written' | 'document' | 'picture' | 'hybrid';

export interface AssignmentAttachment {
  name: string;
  url: string; // Base64 Data URL or public link
  type: 'document' | 'picture';
  mimeType?: string;
  sizeBytes?: number;
}

export interface Assignment {
  id: string;
  title: string;
  subject: string;
  grade: GradeLevel;
  description: string; // Written questions, rubric, instructions
  assignmentType: AssignmentType;
  attachmentUrl?: string; // Primary document or picture
  attachmentName?: string;
  attachmentType?: 'document' | 'picture';
  attachmentSizeBytes?: number;
  additionalAttachments?: AssignmentAttachment[];
  dueDate: string; // ISO date or YYYY-MM-DD
  totalPoints: number; // e.g. 20, 50, 100 marks
  term: string; // e.g. 'First Term'
  academicYear?: string; // '2024/2025'
  status: 'active' | 'closed' | 'draft' | 'archived';
  createdBy: string;
  createdByRole: 'admin' | 'teacher';
  createdAt: string;
  updatedAt?: string;
  submissionsCount?: number;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  grade: GradeLevel;
  writtenAnswer?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentType?: 'document' | 'picture';
  submittedAt: string;
  status: 'submitted' | 'graded' | 'late';
  score?: number;
  feedback?: string;
  gradedBy?: string;
  gradedAt?: string;
}

export type CbtOptionKey = 'A' | 'B' | 'C' | 'D';

export interface CbtQuestion {
  id: string;
  examId: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: CbtOptionKey;
  questionOrder: number;
  createdAt?: string;
}

export interface CbtExam {
  id: string;
  title: string;
  subject: string;
  grade: GradeLevel | string;
  durationMinutes: number;
  questionsPerStudent?: number;
  shuffleQuestions?: boolean;
  isPublished: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
  questions: CbtQuestion[];
}

export interface CbtAttempt {
  id: string;
  examId: string;
  studentName: string;
  studentId?: string;
  grade?: string;
  answers: Record<string, CbtOptionKey>;
  score: number;
  totalQuestions: number;
  percentage: number;
  timeTakenSeconds: number;
  submittedReason: 'manual' | 'timeout';
  startedAt?: string;
  submittedAt: string;
}

export interface AppState {
  fees: FeeStructure;
  announcements: Announcement[];
  applications: StudentApplication[];
  teachers: TeacherAccount[];
  studentAccounts: StudentAccount[];
  parents?: ParentAccount[];
  results: StudentResult[];
  courses: Course[];
  payments: FeePayment[];
  attendance: AttendanceRecord[];
  academicCalendar: string;
  activeTerm?: 'First Term' | 'Second Term' | 'Third Term';
  resultPublishRequests?: ResultPublishRequest[];
  timedStaffDelegations?: TimedStaffDelegation[];
  userPagesAccess?: UserPagesAccessState;
  timetables?: ClassTimetable[];
  examTimetables?: ExamTimetable[];
  parentStaffMessages?: ParentStaffMessage[];
  chatMessages?: ChatChannelMessage[];
  meetings?: MeetingSession[];
  callSessions?: CallSession[];
  adminEvents?: AdminRealtimeEvent[];
  bankAccountConfig?: SchoolBankAccountConfig;
  callRecordings?: CallRecording[];
  assignments?: Assignment[];
  assignmentSubmissions?: AssignmentSubmission[];
  gradingCriteria?: GradingCriterion[];
  resultCheckerFees?: ResultCheckerFeeRecord[];
  resultCheckerFeesByGrade?: FeeStructure;
  cbtExams?: CbtExam[];
  cbtAttempts?: CbtAttempt[];
}
