
import React, { useState, useEffect } from 'react';
import { FeeStructure, StudentApplication, Announcement, TeacherAccount, TeacherAssignmentRole, StudentResult, Course, GradeLevel, AttendanceRecord, StudentAccount, FeePayment, StaffPagePermission, ALL_STAFF_PAGES, AppState, ParentAccount, ResultPublishRequest, TimedStaffDelegation, AdminSectionKey, UserPagesAccessState, Assignment, ExamTimetable, CbtExam, CbtAttempt } from '../types';
import { AdminAssignmentsManager } from './AdminAssignmentsManager';
import { GRADE_GROUPS, GRADE_ORDER, STANDARD_SUBJECTS, SSS_BASE_CLASSES, SSS_STREAMS, SssStream } from '../constants';
import { PaymentReviewDashboard } from './PaymentReviewDashboard';
import { AdminStaffDelegationManager } from './AdminStaffDelegationManager';
import { UserPageAccessManager } from './UserPageAccessManager';
import {
  exportCompleteSchoolDataExcel,
  exportCompleteSchoolDataPDF,
  exportCompleteSchoolDataBoth,
  exportCompleteSchoolDatabaseJSON,
  exportStudentsAndPupilsCSV,
  exportStudentsAndPupilsExcel,
  exportFeePaymentsCSV,
  exportFeePaymentsExcel,
  exportAcademicResultsCSV,
  exportAcademicResultsExcel,
  exportAttendanceCSV,
  exportAttendanceExcel,
  exportAdmissionsCSV,
  exportAdmissionsExcel,
  exportStaffRosterCSV,
  exportStaffRosterExcel,
} from '../utils/exportService';
import {
  downloadSupabaseSchemaSql,
  copySupabaseSchemaSql,
  SUPABASE_MASTER_SQL_SCHEMA,
  SUPABASE_STAFF_ASSIGNMENT_SQL,
  copyStaffAssignmentSql,
  downloadStaffAssignmentSql
} from '../utils/supabaseSqlExport';
import { RealtimeSqlViewerModal } from './RealtimeSqlViewerModal';
import { ProphDatabaseAuditorModal } from './ProphDatabaseAuditorModal';
import { AcademicTrendsWidget } from './AcademicTrendsWidget';
import { RecommendedCoursesLibrary } from './RecommendedCoursesLibrary';
import { AdminBankAccountManager } from './AdminBankAccountManager';
import { AttendanceCameraScanner } from './AttendanceCameraScanner';
import { SchoolBankAccountConfig, GradingCriterion } from '../types';
import { DedicatedAppInstallModal } from './DedicatedAppInstallModal';
import { generateSecureTempPassword } from '../utils/authSecurity';
import { AdminGradingCriteriaManager } from './AdminGradingCriteriaManager';
import { StudentIDCardModal } from './StudentIDCardModal';
import { normalizeCourseName } from '../utils/courseUtils';
import { AdminDirectGradeEntry } from './AdminDirectGradeEntry';
import { AdminExamTimetableSpreadsheet } from './AdminExamTimetableSpreadsheet';
import { AdminCbtManager } from './AdminCbtManager';

interface AdminPanelProps {
  fees: FeeStructure;
  applications: StudentApplication[];
  announcements: Announcement[];
  teachers: TeacherAccount[];
  results: StudentResult[];
  courses: Course[];
  attendance: AttendanceRecord[];
  students: StudentAccount[];
  parents?: ParentAccount[];
  calendar: string;
  payments: FeePayment[];
  activeTerm?: 'First Term' | 'Second Term' | 'Third Term';
  onAdvanceTerm?: (nextTerm: 'First Term' | 'Second Term' | 'Third Term') => void;
  resultPublishRequests?: ResultPublishRequest[];
  timedStaffDelegations?: TimedStaffDelegation[];
  userPagesAccess?: UserPagesAccessState;
  onUpdateUserPagesAccess?: (newState: UserPagesAccessState) => void;
  onGrantStaffDelegation?: (delegation: {
    teacherUsername: string;
    teacherName: string;
    grantedSections: AdminSectionKey[];
    durationMinutes: number;
    purpose?: string;
  }) => void;
  onRevokeStaffDelegation?: (delegationId: string) => void;
  allowedAdminSections?: AdminSectionKey[];
  delegationExpiresAt?: string;
  onExitDelegation?: () => void;
  activeStaffName?: string;
  onNavigateToView?: (view: any) => void;
  onUpdateFee: (grade: string, amount: number) => void;
  onUpdateAllFees?: (newFees: { [key: string]: number }, newResultFees?: { [key: string]: number }) => void;
  resultCheckerFeesByGrade?: FeeStructure;
  onAddAnnouncement: (title: string, content: string) => void;
  onUpdateAnnouncement?: (announcement: Announcement) => void;
  onDeleteAnnouncement?: (id: string) => void;
  onCreateTeacher: (teacher: Omit<TeacherAccount, 'id' | 'createdAt'>) => void;
  onAddCourse: (name: string, grade: GradeLevel, description: string) => void;
  onDuplicateCourse: (courseId: string, targetGrades: GradeLevel[]) => void;
  onUpdateCalendar: (content: string) => void;
  onToggleStudentEntry: (studentId: string, allowed: boolean) => void;
  onUpdateTeacherPermissions?: (teacherId: string, allowedPages: StaffPagePermission[]) => void;
  onUpdateTeacher?: (teacherId: string, updates: Partial<TeacherAccount>) => void;
  onDeleteTeacher?: (teacherId: string) => void;
  onAdminLinkChild?: (parentId: string, studentId: string) => boolean | void;
  onAdminUnlinkChild?: (parentId: string, studentId: string) => void;
  onConfirmPayment?: (paymentId: string, adminNote?: string) => void;
  onDeclinePayment?: (paymentId: string, reason: string) => void;
  onConfirmAllPending?: () => void;
  onAddChatMessage?: (paymentId: string, message: string, sender: 'admin' | 'student') => void;
  onApprovePublishRequest?: (requestId: string) => void;
  onRejectPublishRequest?: (requestId: string, feedback: string) => void;
  onBroadcastResultsToClass?: (grade: GradeLevel, term: string) => void;
  bankAccountConfig?: SchoolBankAccountConfig;
  onUpdateBankAccountConfig?: (config: SchoolBankAccountConfig) => void;
  onMarkAttendance?: (studentId: string, term?: string) => boolean;
  onUpdateStudentBalance?: (studentId: string, balance: number) => void;
  onAddStudent?: (student: StudentAccount) => void;
  onAddParent?: (parent: ParentAccount) => void;
  assignments?: Assignment[];
  onAddAssignment?: (assignment: Assignment) => void;
  onUpdateAssignment?: (assignment: Assignment) => void;
  onDeleteAssignment?: (id: string) => void;
  gradingCriteria?: GradingCriterion[];
  onSaveGradingCriteria?: (criteria: GradingCriterion[]) => void;
  onRecordDirectPayment?: (payment: FeePayment) => void;
  onUpdateStudent?: (studentId: string, updates: Partial<StudentAccount>) => void;
  onSaveResult?: (result: StudentResult) => void;
  onDeleteResult?: (resultId: string) => void;
  onBatchSaveResults?: (results: StudentResult[]) => void;
  examTimetables?: ExamTimetable[];
  onSaveExamTimetable?: (timetable: ExamTimetable) => void;
  onDeleteExamTimetable?: (id: string) => void;
  cbtExams?: CbtExam[];
  cbtAttempts?: CbtAttempt[];
  onSaveCbtExam?: (exam: CbtExam) => Promise<{ ok: boolean; error?: string }> | void;
  onDeleteCbtExam?: (examId: string) => void;
  onLaunchCbtExam?: (examId: string) => void;
  initialTab?: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ 
  fees, 
  applications, 
  announcements,
  teachers,
  results,
  courses,
  attendance,
  students,
  parents = [],
  calendar,
  payments,
  activeTerm = 'First Term',
  onAdvanceTerm,
  resultPublishRequests = [],
  onUpdateFee,
  onUpdateAllFees,
  resultCheckerFeesByGrade = {},
  onAddAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
  onCreateTeacher,
  onUpdateTeacher,
  onAddCourse,
  onDuplicateCourse,
  onUpdateCalendar,
  onToggleStudentEntry,
  onUpdateTeacherPermissions,
  onDeleteTeacher,
  onAdminLinkChild,
  onAdminUnlinkChild,
  onConfirmPayment,
  onDeclinePayment,
  onConfirmAllPending,
  onAddChatMessage,
  onApprovePublishRequest,
  onRejectPublishRequest,
  onBroadcastResultsToClass,
  timedStaffDelegations = [],
  userPagesAccess,
  onUpdateUserPagesAccess,
  onGrantStaffDelegation,
  onRevokeStaffDelegation,
  allowedAdminSections,
  delegationExpiresAt,
  onExitDelegation,
  activeStaffName,
  onNavigateToView,
  bankAccountConfig,
  onUpdateBankAccountConfig,
  onMarkAttendance,
  onUpdateStudentBalance,
  onAddStudent,
  onAddParent,
  assignments = [],
  onAddAssignment,
  onUpdateAssignment,
  onDeleteAssignment,
  gradingCriteria,
  onSaveGradingCriteria,
  onRecordDirectPayment,
  onUpdateStudent,
  onSaveResult,
  onDeleteResult,
  onBatchSaveResults,
  examTimetables = [],
  onSaveExamTimetable,
  onDeleteExamTimetable,
  cbtExams = [],
  cbtAttempts = [],
  onSaveCbtExam,
  onDeleteCbtExam,
  onLaunchCbtExam,
  initialTab
}) => {
  // Admin Provisioning State
  const [showAdminAddStudentModal, setShowAdminAddStudentModal] = useState(false);
  const [adminPupilName, setAdminPupilName] = useState('');
  const [adminPupilBaseClass, setAdminPupilBaseClass] = useState<string>('Primary 1');
  const [adminPupilSssStream, setAdminPupilSssStream] = useState<SssStream | ''>('');
  const [adminPupilGrade, setAdminPupilGrade] = useState<GradeLevel>('Primary 1');
  const [adminStudentFormError, setAdminStudentFormError] = useState('');
  const [adminPupilGender, setAdminPupilGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [adminPupilAdmissionYear, setAdminPupilAdmissionYear] = useState<number>(new Date().getFullYear());
  const [adminPupilParentEmail, setAdminPupilParentEmail] = useState('');
  const [adminPupilParentPhone, setAdminPupilParentPhone] = useState('');
  const [adminPupilPassword, setAdminPupilPassword] = useState('');
  const [showAdminPupilPassword, setShowAdminPupilPassword] = useState(false);
  const [adminPupilCreateParent, setAdminPupilCreateParent] = useState(false);
  const [adminPupilParentName, setAdminPupilParentName] = useState('');
  const [adminPupilParentRel, setAdminPupilParentRel] = useState<'Father' | 'Mother' | 'Guardian' | 'Other'>('Mother');

  const isAdminSssSelected = (SSS_BASE_CLASSES as readonly string[]).includes(adminPupilBaseClass);

  const [showAdminAddParentModal, setShowAdminAddParentModal] = useState(false);
  const [adminParentName, setAdminParentName] = useState('');
  const [adminParentEmail, setAdminParentEmail] = useState('');
  const [adminParentPhone, setAdminParentPhone] = useState('');
  const [adminParentRel, setAdminParentRel] = useState<'Father' | 'Mother' | 'Guardian' | 'Other'>('Mother');
  const [adminParentAddress, setAdminParentAddress] = useState('');
  const [adminParentSelectedPupils, setAdminParentSelectedPupils] = useState<string[]>([]);
  const [linkTargetStudentByParent, setLinkTargetStudentByParent] = useState<Record<string, string>>({});

  const handleAdminCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminStudentFormError('');
    if (!adminPupilName.trim()) {
      setAdminStudentFormError('Please enter the student / pupil full name.');
      return;
    }
    if (isAdminSssSelected && !adminPupilSssStream) {
      setAdminStudentFormError(`Please select whether this ${adminPupilBaseClass} student is in Science, Art, or Commercial.`);
      return;
    }
    const resolvedGrade: GradeLevel = isAdminSssSelected
      ? (`${adminPupilBaseClass} (${adminPupilSssStream})` as GradeLevel)
      : (adminPupilBaseClass as GradeLevel);

    const cleanName = adminPupilName.trim();
    const initials = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const studentId = `GHS-${resolvedGrade.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const studentEmail = `${initials}.${Math.floor(100 + Math.random() * 900)}@godshand.edu.ng`;
    // Explicit alphanumeric password entered by admin or securely generated if blank
    const studentPassword = adminPupilPassword.trim() || generateSecureTempPassword();

    let parentObj: ParentAccount | undefined = undefined;
    if (adminPupilCreateParent && (adminPupilParentName.trim() || adminPupilParentPhone.trim() || adminPupilParentEmail.trim())) {
      const parentId = `PAR-${Math.floor(1000 + Math.random() * 9000)}`;
      const tempParentPass = generateSecureTempPassword();
      parentObj = {
        id: parentId,
        fullName: adminPupilParentName.trim() || `${cleanName}'s Parent`,
        email: adminPupilParentEmail.trim() || `${initials}.parent@godshand.edu.ng`,
        phone: adminPupilParentPhone.trim() || '08000000000',
        password: tempParentPass,
        relationship: adminPupilParentRel,
        childrenStudentIds: [studentId],
        createdAt: new Date().toISOString()
      };
      onAddParent?.(parentObj);
    }

    const newStudent: StudentAccount = {
      id: studentId,
      name: cleanName,
      grade: resolvedGrade,
      email: studentEmail,
      password: studentPassword,
      entryAllowed: true,
      activeTerm: activeTerm,
      qrCodeVersion: 1,
      admissionYear: adminPupilAdmissionYear,
      createdAt: new Date().toISOString(),
      parentEmail: parentObj ? parentObj.email : (adminPupilParentEmail.trim() || undefined),
      parentId: parentObj ? parentObj.id : undefined,
      gender: adminPupilGender
    };

    onAddStudent?.(newStudent);
    alert(`✓ Pupil Account Successfully Provisioned by Admin!\n\nName: ${cleanName}\nClass: ${resolvedGrade}\nStudent ID: ${studentId}\nLogin Password: ${studentPassword}\n\nSynchronized to database in real-time.`);
    setAdminPupilName('');
    setAdminPupilParentEmail('');
    setAdminPupilParentPhone('');
    setAdminPupilParentName('');
    setAdminPupilPassword('');
    setAdminPupilCreateParent(false);
    setAdminPupilSssStream('');
    setAdminStudentFormError('');
    setShowAdminAddStudentModal(false);
  };

  const handleAdminCreateParent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminParentName.trim() || !adminParentEmail.trim()) {
      alert("Please provide Parent Name and Email address.");
      return;
    }
    const parentId = `PAR-${Math.floor(1000 + Math.random() * 9000)}`;
    const tempParentPass = generateSecureTempPassword();
    const newParent: ParentAccount = {
      id: parentId,
      fullName: adminParentName.trim(),
      email: adminParentEmail.trim().toLowerCase(),
      phone: adminParentPhone.trim() || '08000000000',
      password: tempParentPass,
      relationship: adminParentRel,
      address: adminParentAddress.trim(),
      childrenStudentIds: adminParentSelectedPupils,
      createdAt: new Date().toISOString()
    };
    onAddParent?.(newParent);
    alert(`✓ Parent Account Successfully Provisioned by Admin!\n\nName: ${newParent.fullName}\nParent ID: ${parentId}\nLogin Email: ${newParent.email}\nPhone: ${newParent.phone}\nTemporary Password: ${tempParentPass}\n\nLinked to ${adminParentSelectedPupils.length} pupil(s). Synchronized in real-time.`);
    setAdminParentName('');
    setAdminParentEmail('');
    setAdminParentPhone('');
    setAdminParentAddress('');
    setAdminParentSelectedPupils([]);
    setShowAdminAddParentModal(false);
  };

  const [showAdminAppDownloadModal, setShowAdminAppDownloadModal] = useState(false);
  const [editingBalanceStudentId, setEditingBalanceStudentId] = useState<string | null>(null);
  const [inputBalanceValue, setInputBalanceValue] = useState<string>('');
  const [balanceSaveSuccessId, setBalanceSaveSuccessId] = useState<string | null>(null);
  const [selectedStudentForIDCard, setSelectedStudentForIDCard] = useState<StudentAccount | null>(null);
  const [activeTab, setActiveTab] = useState<'attendance' | 'attendanceScanning' | 'academicTrends' | 'payments' | 'resultPublish' | 'directGrading' | 'fees' | 'bankAccount' | 'applications' | 'teachers' | 'courses' | 'calendar' | 'examTimetable' | 'cbt' | 'announcements' | 'access' | 'parents' | 'export' | 'delegations' | 'pageAccess' | 'assignments' | 'gradingCriteria'>((initialTab as any) || 'attendance');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [rejectModalRequestId, setRejectModalRequestId] = useState<string | null>(null);
  const [rejectFeedbackText, setRejectFeedbackText] = useState<string>('');
  const [delegationNow, setDelegationNow] = useState<Date>(new Date());
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);
  const [showProphModal, setShowProphModal] = useState<boolean>(false);

  // Clock for delegated session banner
  useEffect(() => {
    if (delegationExpiresAt) {
      const interval = setInterval(() => {
        const n = new Date();
        setDelegationNow(n);
        if (new Date(delegationExpiresAt).getTime() <= n.getTime()) {
          alert("⏱️ Your temporary administrative access delegation has expired.");
          if (onExitDelegation) onExitDelegation();
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [delegationExpiresAt, onExitDelegation]);
  
  // States for forms
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annSaveMsg, setAnnSaveMsg] = useState('');
  const [teacherUser, setTeacherUser] = useState('');
  const [teacherPass, setTeacherPass] = useState('');
  const [staffAssignmentRole, setStaffAssignmentRole] = useState<TeacherAssignmentRole>('class_teacher');
  const [classTeacherGrade, setClassTeacherGrade] = useState<GradeLevel | ''>('');
  const [assignedGrades, setAssignedGrades] = useState<GradeLevel[]>([]);
  const [assignedSubjects, setAssignedSubjects] = useState<string[]>([]);
  const [customSubjectInput, setCustomSubjectInput] = useState<string>('');
  const [assignedCourses, setAssignedCourses] = useState<string[]>([]);
  const [canCreateStudents, setCanCreateStudents] = useState<boolean>(false);
  const [selectedNewPermissions, setSelectedNewPermissions] = useState<StaffPagePermission[]>(ALL_STAFF_PAGES.map(p => p.id));
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);

  // Edit Teacher Assignment Modal State
  const [editingTeacherForAssignment, setEditingTeacherForAssignment] = useState<TeacherAccount | null>(null);
  const [editAssignmentRole, setEditAssignmentRole] = useState<TeacherAssignmentRole>('class_teacher');
  const [editClassTeacherGrade, setEditClassTeacherGrade] = useState<GradeLevel | ''>('');
  const [editAssignedGrades, setEditAssignedGrades] = useState<GradeLevel[]>([]);
  const [editAssignedSubjects, setEditAssignedSubjects] = useState<string[]>([]);
  const [editCustomSubject, setEditCustomSubject] = useState<string>('');
  const [editCanCreateStudents, setEditCanCreateStudents] = useState<boolean>(false);

  // Staff Assignment SQL quick viewer
  const [sqlModalTab, setSqlModalTab] = useState<string>('staffAssignments');
  const [staffSqlCopied, setStaffSqlCopied] = useState(false);
  const [showInlineStaffSql, setShowInlineStaffSql] = useState(false);

  const [courseName, setCourseName] = useState('');
  const [courseGrade, setCourseGrade] = useState<GradeLevel>('Primary 1');
  const [courseDesc, setCourseDesc] = useState('');
  const [tempCalendar, setTempCalendar] = useState(calendar);
  const [calendarSaveMsg, setCalendarSaveMsg] = useState('');
  const [sqlCopied, setSqlCopied] = useState(false);
  const [showSqlPreview, setShowSqlPreview] = useState(false);

  const handleCopySupabaseSql = async () => {
    const ok = await copySupabaseSchemaSql();
    if (ok) {
      setSqlCopied(true);
      setTimeout(() => setSqlCopied(false), 3000);
    }
  };

  const handleCopyStaffAssignmentSql = async () => {
    const ok = await copyStaffAssignmentSql();
    if (ok) {
      setStaffSqlCopied(true);
      setTimeout(() => setStaffSqlCopied(false), 3000);
    }
  };

  useEffect(() => {
    setTempCalendar(calendar);
  }, [calendar]);

  // Fee Configuration state & handlers (Tuition + Per-Class Result Checking Fee)
  const buildDefaultResultFeesMap = () => {
    const baseDefault = bankAccountConfig?.resultCheckerFee && bankAccountConfig.resultCheckerFee > 0
      ? bankAccountConfig.resultCheckerFee
      : 1000;
    const map: { [key: string]: number } = {};
    GRADE_ORDER.forEach(lvl => {
      map[lvl] = (resultCheckerFeesByGrade && resultCheckerFeesByGrade[lvl] > 0)
        ? resultCheckerFeesByGrade[lvl]
        : baseDefault;
    });
    Object.entries(resultCheckerFeesByGrade || {}).forEach(([lvl, amt]) => {
      if (typeof amt === 'number' && amt > 0) map[lvl] = amt;
    });
    return map;
  };

  const [localFees, setLocalFees] = useState<{ [key: string]: number }>(fees);
  const [localResultFees, setLocalResultFees] = useState<{ [key: string]: number }>(buildDefaultResultFeesMap);
  const [bulkResultFeeInput, setBulkResultFeeInput] = useState<string>('1000');
  const [feesSaveMsg, setFeesSaveMsg] = useState('');
  const [isSavingFees, setIsSavingFees] = useState(false);

  useEffect(() => {
    setLocalFees(fees);
  }, [fees]);

  useEffect(() => {
    setLocalResultFees(buildDefaultResultFeesMap());
  }, [resultCheckerFeesByGrade, bankAccountConfig?.resultCheckerFee]);

  const handleUpdateFeeChange = (level: string, value: number) => {
    setLocalFees(prev => ({
      ...prev,
      [level]: value
    }));
    setFeesSaveMsg('');
  };

  const handleUpdateResultFeeChange = (level: string, value: number) => {
    setLocalResultFees(prev => ({
      ...prev,
      [level]: Math.max(0, value)
    }));
    setFeesSaveMsg('');
  };

  const handleApplyAllClassesResultFee = (amount: number) => {
    const clean = Math.max(100, Math.round(amount) || 1000);
    const updated: { [key: string]: number } = {};
    GRADE_ORDER.forEach(lvl => {
      updated[lvl] = clean;
    });
    setLocalResultFees(prev => ({ ...prev, ...updated }));
    setBulkResultFeeInput(String(clean));
    setFeesSaveMsg(`⚡ Set Result Checking Fee to ₦${clean.toLocaleString()} across all classes in editor. Click "Update Fee Configuration" to publish.`);
  };

  const handleSaveAllFees = () => {
    setIsSavingFees(true);
    if (onUpdateAllFees) {
      onUpdateAllFees(localFees, localResultFees);
    } else {
      Object.entries(localFees).forEach(([lvl, amt]) => {
        onUpdateFee(lvl, amt);
      });
    }
    setTimeout(() => {
      setIsSavingFees(false);
      setFeesSaveMsg(`✓ Tuition & per-class result checking fees saved and synchronized across all student, parent, and Paystack result checker portals at ${new Date().toLocaleTimeString()}!`);
      setTimeout(() => setFeesSaveMsg(''), 7000);
    }, 300);
  };

  const handleApplyMandatedPreset = () => {
    const mandatedPreset: { [key: string]: number } = {
      'Crèche': 22000,
      'Pre-Nursery 1': 23000,
      'Pre-Nursery 2': 25000,
      'Nursery 1': 26000,
      'Nursery 2': 28000,
      'Basic 1': 30000,
      'Basic 2': 32000,
      'Basic 3': 34000,
      'Basic 4': 34000,
      'Basic 5': 53000,
      'JSS 1': 50000,
      'JSS 2': 52000,
      'JSS 3': 52000,
      'SS 1 (Science)': 60000,
      'SS 1 (Art)': 57000,
      'SS 1 (Commercial)': 57000,
      'SS 2 (Science)': 65000,
      'SS 2 (Art)': 60000,
      'SS 2 (Commercial)': 60000,
      'SS 3 (Science)': 67000,
      'SS 3 (Art)': 62000,
      'SS 3 (Commercial)': 62000,
    };
    setLocalFees(prev => ({
      ...prev,
      ...mandatedPreset
    }));
    setFeesSaveMsg('⚡ Mandated Nigerian Fee Structure loaded into editor! Click "Update Fee Configuration" to publish.');
  };

  const handleResetFees = () => {
    setLocalFees(fees);
    setLocalResultFees(buildDefaultResultFeesMap());
    setFeesSaveMsg('');
  };

  // Duplication & Filtering states
  const [duplicateCourseId, setDuplicateCourseId] = useState<string | null>(null);
  const [targetDuplicateGrades, setTargetDuplicateGrades] = useState<GradeLevel[]>([]);
  const [courseFilterGrade, setCourseFilterGrade] = useState<string>('ALL');

  // Admin Gate QR Pass Verification State
  const [adminQrInput, setAdminQrInput] = useState('');
  const [adminQrVerificationResult, setAdminQrVerificationResult] = useState<{
    status: 'success' | 'warning' | 'error';
    student?: StudentAccount;
    message: string;
    details?: string;
  } | null>(null);

  const handleVerifyStudentPass = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;

    let targetId = code;
    let passTerm: string = activeTerm || 'First Term';
    if (code.includes('|')) {
      const parts = code.split('|');
      targetId = parts[1] || code;
      if (parts[2]) passTerm = parts[2];
    } else if (code.startsWith('GHS-ATT-')) {
      const parts = code.split('-');
      targetId = `${parts[2]}-${parts[3]}`;
    }

    const matched = students.find(s => 
      s.id.toLowerCase() === targetId.toLowerCase() || 
      s.email.toLowerCase() === targetId.toLowerCase() ||
      s.name.toLowerCase() === targetId.toLowerCase()
    );

    if (!matched) {
      setAdminQrVerificationResult({
        status: 'error',
        message: `Invalid Gate QR Pass: No student matching "${targetId}" found in database.`,
        details: 'Check if student is enrolled or ID format is accurate.'
      });
      return;
    }

    if (matched.entryAllowed === false) {
      setAdminQrVerificationResult({
        status: 'warning',
        student: matched,
        message: `⛔ Entry Denied: ${matched.name} (${matched.grade}) gate clearance is blocked.`,
        details: 'Student access has been paused by bursary/administration.'
      });
      return;
    }

    setAdminQrVerificationResult({
      status: 'success',
      student: matched,
      message: `✓ Valid Gate QR Pass: ${matched.name} (${matched.grade}) is cleared for entry!`,
      details: `Active Term: ${passTerm} • Student ID: ${matched.id}`
    });
  };

  const today = new Date().toLocaleDateString();
  const presentToday = attendance.filter(a => a.date === today);

  const toggleGrade = (g: GradeLevel) => {
    setAssignedGrades(prev => prev.includes(g) ? prev.filter(item => item !== g) : [...prev, g]);
  };

  const toggleSubject = (s: string) => {
    setAssignedSubjects(prev => prev.includes(s) ? prev.filter(item => item !== s) : [...prev, s]);
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubjectInput.trim();
    if (trimmed && !assignedSubjects.includes(trimmed)) {
      setAssignedSubjects(prev => [...prev, trimmed]);
      setCustomSubjectInput('');
    }
  };

  const toggleEditGrade = (g: GradeLevel) => {
    setEditAssignedGrades(prev => prev.includes(g) ? prev.filter(item => item !== g) : [...prev, g]);
  };

  const toggleEditSubject = (s: string) => {
    setEditAssignedSubjects(prev => prev.includes(s) ? prev.filter(item => item !== s) : [...prev, s]);
  };

  const handleAddEditCustomSubject = () => {
    const trimmed = editCustomSubject.trim();
    if (trimmed && !editAssignedSubjects.includes(trimmed)) {
      setEditAssignedSubjects(prev => [...prev, trimmed]);
      setEditCustomSubject('');
    }
  };

  const openEditTeacherAssignmentModal = (teacher: TeacherAccount) => {
    const initialRole: TeacherAssignmentRole = teacher.assignmentRole || 
      (teacher.assignedSubjects && teacher.assignedSubjects.length > 0 && teacher.assignedGrades && teacher.assignedGrades.length > 0 ? 'both' :
       teacher.assignedSubjects && teacher.assignedSubjects.length > 0 ? 'subject_teacher' : 'class_teacher');
    setEditingTeacherForAssignment(teacher);
    setEditAssignmentRole(initialRole);
    setEditClassTeacherGrade(teacher.classTeacherGrade || '');
    setEditAssignedGrades(teacher.assignedGrades || []);
    setEditAssignedSubjects(teacher.assignedSubjects || []);
    setEditCanCreateStudents(!!teacher.canCreateStudents);
    setEditCustomSubject('');
  };

  const handleSaveTeacherAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacherForAssignment) return;

    if (onUpdateTeacher) {
      onUpdateTeacher(editingTeacherForAssignment.id, {
        assignmentRole: editAssignmentRole,
        assignedGrades: editAssignedGrades,
        assignedSubjects: editAssignedSubjects,
        classTeacherGrade: editClassTeacherGrade ? (editClassTeacherGrade as GradeLevel) : undefined,
        canCreateStudents: editCanCreateStudents
      });
      alert(`✓ Staff assignment updated for ${editingTeacherForAssignment.username}!\nRole: ${editAssignmentRole === 'both' ? 'Class & Subject Teacher' : editAssignmentRole === 'subject_teacher' ? 'Subject Teacher' : 'Class Teacher'}${editClassTeacherGrade ? `\nClass Teacher: ${editClassTeacherGrade}` : ''}\nClasses Taught: ${editAssignedGrades.join(', ') || 'None'}\nSubjects: ${editAssignedSubjects.join(', ') || 'None'}`);
    }
    setEditingTeacherForAssignment(null);
  };

  const toggleNewPermission = (pageId: StaffPagePermission) => {
    setSelectedNewPermissions(prev => 
      prev.includes(pageId) ? prev.filter(p => p !== pageId) : [...prev, pageId]
    );
  };

  const toggleCourse = (id: string) => {
    setAssignedCourses(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (teacherUser && teacherPass) {
      onCreateTeacher({ 
        username: teacherUser.trim(), 
        password: teacherPass.trim(),
        assignmentRole: staffAssignmentRole,
        assignedGrades: assignedGrades,
        assignedSubjects: assignedSubjects,
        classTeacherGrade: classTeacherGrade ? (classTeacherGrade as GradeLevel) : undefined,
        assignedCourses,
        allowedPages: selectedNewPermissions,
        canCreateStudents
      });
      setTeacherUser('');
      setTeacherPass('');
      setStaffAssignmentRole('class_teacher');
      setClassTeacherGrade('');
      setAssignedGrades([]);
      setAssignedSubjects([]);
      setCustomSubjectInput('');
      setAssignedCourses([]);
      setCanCreateStudents(false);
      setSelectedNewPermissions(ALL_STAFF_PAGES.map(p => p.id));
      alert("Staff account created with assigned role, designated class teacher grade, classes taught, subjects & permissions!");
    }
  };

  const handleCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (courseName) {
      const cleanCourseTitle = normalizeCourseName(courseName);
      // Check if course already registered for this grade
      const alreadyExists = courses.some(
        c => c.grade === courseGrade && normalizeCourseName(c.name).toLowerCase() === cleanCourseTitle.toLowerCase()
      );
      if (alreadyExists) {
        alert(`Subject "${cleanCourseTitle}" is already registered for ${courseGrade}. Redundant duplicates are prevented.`);
        return;
      }
      onAddCourse(cleanCourseTitle, courseGrade, courseDesc);
      setCourseName('');
      setCourseDesc('');
      alert(`✓ Subject "${cleanCourseTitle}" successfully added to ${courseGrade} curriculum!`);
    }
  };

  const handleAnnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAnnId) {
      if (annTitle.trim() && annContent.trim()) {
        onUpdateAnnouncement?.({
          id: editingAnnId,
          title: annTitle.trim(),
          content: annContent.trim(),
          date: new Date().toLocaleDateString()
        });
        setEditingAnnId(null);
        setAnnTitle('');
        setAnnContent('');
        setAnnSaveMsg('✓ Bulletin words updated and broadcast in real time across all accounts!');
        setTimeout(() => setAnnSaveMsg(''), 5000);
      }
    } else if (annTitle.trim() && annContent.trim()) {
      onAddAnnouncement(annTitle.trim(), annContent.trim());
      setAnnTitle('');
      setAnnContent('');
      setAnnSaveMsg('✓ New bulletin published and broadcast in real time!');
      setTimeout(() => setAnnSaveMsg(''), 5000);
    }
  };

  const handleStartEditAnn = (ann: Announcement) => {
    setEditingAnnId(ann.id);
    setAnnTitle(ann.title);
    setAnnContent(ann.content);
    setAnnSaveMsg('');
  };

  const handleCancelEditAnn = () => {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnContent('');
    setAnnSaveMsg('');
  };

  // Filter tabs if accessing through delegated staff credentials
  const allTabsConfig: { id: any; label: string; adminKey?: AdminSectionKey }[] = [
    { id: 'attendance', label: 'Attendance Hub', adminKey: 'attendance' },
    { id: 'attendanceScanning', label: '📷 Attendance Scanning', adminKey: 'attendance' },
    { id: 'academicTrends', label: '📊 Academic Trends', adminKey: 'resultPublish' },
    { id: 'payments', label: `💳 Fee Verification (${payments.filter(p => p.status === 'pending').length} Pending)`, adminKey: 'payments' },
    { id: 'resultPublish', label: `📢 Result Releases (${resultPublishRequests.filter(r => r.status === 'pending').length} Pending)`, adminKey: 'resultPublish' },
    { id: 'directGrading', label: '✍️ Direct Grades Entry', adminKey: 'directGrading' },
    { id: 'fees', label: 'Fees Config', adminKey: 'fees' },
    { id: 'bankAccount', label: '🏛️ Bank & Payment Account', adminKey: 'fees' },
    { id: 'applications', label: 'Admissions', adminKey: 'applications' },
    { id: 'teachers', label: 'Staff', adminKey: 'teachers' },
    { id: 'courses', label: 'Courses', adminKey: 'courses' },
    { id: 'assignments', label: '📝 Assignments & Homework (Basic 5 - SS 3)', adminKey: 'courses' },
    { id: 'calendar', label: 'Calendar', adminKey: 'calendar' },
    { id: 'examTimetable', label: '🗓️ Exam Timetable (Spreadsheet)', adminKey: 'examTimetable' },
    { id: 'cbt', label: `💻 Online CBT Exams (${cbtExams.length})`, adminKey: 'cbt' },
    { id: 'announcements', label: 'Bulletins', adminKey: 'announcements' },
    { id: 'access', label: 'Students & Pupils Access', adminKey: 'applications' },
    { id: 'pageAccess', label: '🔒 User Pages Access Control', adminKey: 'applications' },
    { id: 'gradingCriteria', label: '🎯 Grading Criteria & Remarks', adminKey: 'gradingCriteria' },
    { id: 'parents', label: '👨‍👩‍👧 Family & Parent Links', adminKey: 'parents' },
    { id: 'export', label: '📥 Data Export / Backup', adminKey: 'export' },
    { id: 'delegations', label: `⏱️ Staff Admin Access (${timedStaffDelegations.filter(d => d.status === 'active' && new Date(d.expiresAt) > delegationNow).length} Active)` }
  ];

  const visibleTabs = allowedAdminSections
    ? allTabsConfig.filter(t => t.adminKey && allowedAdminSections.includes(t.adminKey))
    : allTabsConfig;

  // Auto-switch to first allowed tab if current active tab is restricted
  useEffect(() => {
    if (allowedAdminSections && visibleTabs.length > 0) {
      const isAllowed = visibleTabs.some(t => t.id === activeTab);
      if (!isAllowed) {
        setActiveTab(visibleTabs[0].id);
      }
    }
  }, [allowedAdminSections, visibleTabs]);

  // Compute countdown text for delegation banner
  const getRemainingBannerTime = () => {
    if (!delegationExpiresAt) return '';
    const diff = new Date(delegationExpiresAt).getTime() - delegationNow.getTime();
    if (diff <= 0) return 'Expired';
    const totalSec = Math.floor(diff / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    const h = Math.floor(m / 60);
    if (h > 0) return `${h}h ${m % 60}m ${s}s`;
    return `${m}m ${s}s`;
  };

  return (
    <div className="bg-white rounded-2xl sm:rounded-[2.5rem] shadow-2xl w-full max-w-full overflow-x-hidden border-2 sm:border-4 border-blue-900">
      {/* Delegated Session Top Warning Bar */}
      {delegationExpiresAt && (
        <div className="bg-amber-400 text-blue-950 px-4 sm:px-6 py-3 border-b-2 border-yellow-500 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-lg shrink-0">⏱️</span>
            <span className="text-xs sm:text-sm font-black uppercase tracking-wider break-words whitespace-normal">
              Temporary Delegated Admin Session: {activeStaffName || 'Staff Member'}
            </span>
            <span className="text-xs font-bold text-blue-900 hidden md:inline break-words whitespace-normal">
              (Access restricted strictly to granted sections)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-blue-950 text-white px-3 py-1.5 rounded-full text-xs font-mono font-black flex items-center gap-1.5 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
              <span className="break-words whitespace-normal">Expires in: {getRemainingBannerTime()}</span>
            </div>
            {onExitDelegation && (
              <button
                type="button"
                onClick={onExitDelegation}
                className="min-h-[44px] px-4 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-lg text-xs font-black uppercase tracking-wider transition-all"
              >
                Exit Admin Mode
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-blue-900 px-4 py-6 sm:px-8 sm:py-10 lg:px-10 lg:py-12 text-white">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div className="min-w-0 w-full lg:w-auto">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black mb-3 font-serif break-words whitespace-normal">
              {allowedAdminSections ? `Admin Portal (Delegated Staff Session)` : `Proprietor's Dashboard`}
            </h2>
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <span className="px-3 py-1 bg-yellow-400 text-blue-900 rounded-lg text-xs font-black uppercase tracking-tighter shadow-md break-words whitespace-normal">
                {allowedAdminSections ? 'Temporary Delegated Privileges' : 'School Database Manager'}
              </span>
              <p className="text-blue-100 font-medium text-xs sm:text-sm break-words whitespace-normal">
                {allowedAdminSections ? `Authorized administrative operations for ${activeStaffName || 'Staff'}` : 'Monitoring attendance and academic records.'}
              </p>
            </div>
          </div>
          {!allowedAdminSections && (
            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              {/* Mandated Feature: Move whole app to next term from First, Second, Third */}
              <button
                type="button"
                onClick={() => {
                  const nextTerm: 'First Term' | 'Second Term' | 'Third Term' = 
                    activeTerm === 'First Term' ? 'Second Term' :
                    activeTerm === 'Second Term' ? 'Third Term' :
                    'First Term';
                  
                  const confirmMsg = activeTerm === 'Third Term'
                    ? "Advance whole school app from Third Term to First Term (New Academic Session)? All enrolled students will transition."
                    : `Advance whole school app from ${activeTerm} to ${nextTerm}?`;
                  
                  if (window.confirm(confirmMsg)) {
                    if (onAdvanceTerm) {
                      onAdvanceTerm(nextTerm);
                    }
                  }
                }}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-400 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-lg break-words whitespace-normal text-left"
                title={`Currently on ${activeTerm}. Click to move whole school to next academic term.`}
              >
                <span className="shrink-0">🎓</span>
                <span>Term: {activeTerm} ➔ Next</span>
              </button>

              <button
                type="button"
                onClick={() => setShowProphModal(true)}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 bg-blue-950 hover:bg-blue-800 text-yellow-400 border border-yellow-400/40 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-lg break-words whitespace-normal text-left"
                title="Audit school database for external app 'proph' using Admin Unique ID pro01"
              >
                <span className="px-2 py-0.5 bg-yellow-400 text-blue-950 rounded-lg text-[10px] font-mono font-black shrink-0">ID: pro01</span>
                <span>Audit Database (Proph)</span>
              </button>

              {onNavigateToView && (
                <button
                  type="button"
                  onClick={() => onNavigateToView('communityHub')}
                  className="min-h-[44px] flex items-center gap-1.5 px-4 py-2.5 bg-blue-950 hover:bg-blue-900 text-yellow-400 border border-yellow-400/40 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-lg break-words whitespace-normal"
                  title="Open live chat rooms, virtual meetings and voice/video calling"
                >
                  <span className="shrink-0">💬</span>
                  <span>Live Hub & Calls</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAdminAppDownloadModal(true)}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-900 to-indigo-900 text-yellow-400 rounded-2xl font-black text-xs uppercase tracking-wider hover:brightness-110 transition-all shadow-lg border-2 border-yellow-400 cursor-pointer break-words whitespace-normal"
                title="Download Admin App to open straight to Admin Panel next time"
              >
                <span className="shrink-0">📲</span>
                <span>Download Admin App</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const statePayload: AppState = {
                    fees,
                    applications,
                    announcements,
                    teachers,
                    results,
                    courses,
                    attendance,
                    studentAccounts: students,
                    academicCalendar: calendar,
                    payments
                  };
                  exportCompleteSchoolDataBoth(statePayload);
                  setActiveTab('export');
                }}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 bg-yellow-400 text-blue-900 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-yellow-300 transition-all shadow-lg break-words whitespace-normal"
                title="Download complete school database in both PDF and Excel formats simultaneously"
              >
                <span className="shrink-0">⚡</span>
                <span>Export Data</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Responsive Layout Shell: Mobile Top Bar + Hamburger Drawer (<768px) & Fixed/Sticky Sidebar (>=768px) */}
      <div className="flex flex-col md:flex-row w-full max-w-full">
        {/* Mobile Top Navigation Strip & Hamburger Drawer Trigger (<768px) */}
        <div className="md:hidden border-b-2 border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
              Active Admin Module ({visibleTabs.length})
            </span>
            <p className="text-xs sm:text-sm font-black text-blue-950 break-words whitespace-normal">
              {visibleTabs.find(t => t.id === activeTab)?.label || 'Admin Module'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open Admin Modules Menu"
            className="min-h-[44px] px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-wider shadow-sm flex items-center gap-2 shrink-0"
          >
            <span className="text-base leading-none">☰</span>
            <span>Modules</span>
          </button>
        </div>

        {/* Mobile Hamburger Drawer (<768px) */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside
              aria-label="Admin Modules Drawer"
              className="relative z-10 w-full max-w-xs bg-white h-full overflow-y-auto shadow-2xl border-r-2 border-blue-900/20 flex flex-col"
            >
              <div className="p-4 bg-blue-950 text-white flex items-center justify-between gap-3 sticky top-0 z-10">
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-widest text-yellow-400">Admin Navigation</p>
                  <h4 className="font-serif font-black text-sm text-white break-words whitespace-normal">
                    {visibleTabs.length} Modules Available
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close Admin Drawer"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white font-black flex items-center justify-center shrink-0"
                >
                  ✕
                </button>
              </div>
              <nav className="p-3 flex flex-col gap-1.5 flex-1">
                {visibleTabs.map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id as any);
                      setMobileSidebarOpen(false);
                    }}
                    className={`min-h-[44px] w-full px-3.5 py-2.5 font-black text-xs uppercase tracking-wider transition-all rounded-xl break-words whitespace-normal text-left flex items-center justify-between gap-2 ${
                      activeTab === tab.id
                        ? 'text-blue-950 bg-yellow-400 border-2 border-blue-900 shadow-sm'
                        : 'text-slate-700 bg-slate-50 hover:text-blue-900 hover:bg-blue-50 border border-slate-200'
                    }`}
                  >
                    <span className="break-words whitespace-normal">{tab.label}</span>
                  </button>
                ))}
              </nav>
            </aside>
          </div>
        )}

        {/* Fixed / Sticky Side Navigation (Tablet & Desktop >=768px) */}
        <aside
          aria-label="Proprietor Sidebar Navigation"
          className="hidden md:flex md:flex-col md:w-64 lg:w-72 shrink-0 border-r-2 border-slate-200 bg-slate-50/90 md:sticky md:top-20 md:self-start md:max-h-[calc(100vh-5.5rem)] overflow-y-auto p-3 lg:p-4 gap-1.5"
        >
          <div className="px-2 py-2 mb-1 border-b border-slate-200">
            <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
              Admin Module Menu
            </span>
            <span className="text-xs font-black text-blue-950">
              {visibleTabs.length} Modules
            </span>
          </div>
          {visibleTabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[44px] w-full px-3.5 py-2.5 font-black text-[11px] lg:text-xs uppercase tracking-wider transition-all rounded-xl break-words whitespace-normal text-left ${
                activeTab === tab.id
                  ? 'text-blue-950 bg-yellow-400 border-2 border-blue-900 shadow-sm'
                  : 'text-slate-600 bg-white hover:text-blue-900 hover:bg-blue-50 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </aside>

        <div className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 lg:p-10 overflow-x-hidden">
        {activeTab === 'attendance' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-8 sm:mb-12">
               <div className="p-5 sm:p-8 bg-blue-50 rounded-3xl border-2 border-blue-100 text-center">
                  <p className="text-blue-900 font-black text-[11px] uppercase tracking-widest mb-2 break-words whitespace-normal">Total Scanned Today</p>
                  <p className="text-3xl sm:text-5xl font-black text-blue-900 font-serif">{presentToday.length}</p>
               </div>
               <div className="p-5 sm:p-8 bg-green-50 rounded-3xl border-2 border-green-100 text-center">
                  <p className="text-green-800 font-black text-[11px] uppercase tracking-widest mb-2 break-words whitespace-normal">Total Enrolled</p>
                  <p className="text-3xl sm:text-5xl font-black text-green-800 font-serif">{students.length}</p>
               </div>
               <div className="p-5 sm:p-8 bg-yellow-50 rounded-3xl border-2 border-yellow-100 text-center">
                  <p className="text-yellow-800 font-black text-[11px] uppercase tracking-widest mb-2 break-words whitespace-normal">Presence Rate</p>
                  <p className="text-3xl sm:text-5xl font-black text-yellow-800 font-serif">
                    {students.length > 0 ? Math.round((presentToday.length / students.length) * 100) : 0}%
                  </p>
               </div>
            </div>

            {/* Attendance Camera Scanner Featured Banner */}
            <div className="bg-gradient-to-r from-yellow-400 via-amber-300 to-yellow-500 p-4 sm:p-7 rounded-3xl shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-5 border-2 border-yellow-500">
              <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-950 text-yellow-400 flex items-center justify-center text-2xl sm:text-3xl font-black shadow-lg shrink-0">
                  📷
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-serif font-black text-blue-950 text-lg sm:text-xl break-words whitespace-normal">
                      Live Attendance Camera Scanner
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-950 text-yellow-400 text-[10px] font-black uppercase tracking-wider shrink-0">
                      Camera View
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-blue-950/80 font-bold mt-1 break-words whitespace-normal">
                    Utilize your phone or laptop camera to scan pupil term QR attendance passes with instant audible chimes, vibration, gate entry clearance & real-time attendance sync.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('attendanceScanning')}
                className="w-full md:w-auto min-h-[44px] px-6 py-3 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-xl shrink-0 flex items-center justify-center gap-2 break-words whitespace-normal"
              >
                <span>📷</span>
                <span>Open Camera Scanner</span>
              </button>
            </div>

            {/* Mandated Gate QR Pass Verification Station: Strictly for Admin & Staff */}
            <div className="bg-gradient-to-r from-blue-900 to-indigo-950 rounded-3xl p-4 sm:p-8 text-white shadow-xl space-y-4 border-2 border-yellow-400/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-yellow-400 text-blue-950 flex items-center justify-center font-black text-xl sm:text-2xl shadow-md shrink-0">
                    🔍
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-serif font-black text-lg sm:text-xl text-yellow-400 break-words whitespace-normal">
                        Gate QR Pass Verification Station
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shrink-0">
                        Staff & Admin Authorized
                      </span>
                    </div>
                    <p className="text-xs text-blue-200 mt-1 break-words whitespace-normal">
                      Verify pupil and student digital gate passes, entry authorization status & fee clearance.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('attendanceScanning')}
                    className="min-h-[44px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-1.5"
                    title="Switch to camera scanning view"
                  >
                    <span>📷</span>
                    <span>Use Camera</span>
                  </button>
                  <div className="text-[11px] text-yellow-300/90 font-bold bg-white/10 px-3.5 py-2 rounded-xl border border-white/10 break-words whitespace-normal">
                    <span>Current Gate Session: <strong>{activeTerm}</strong></span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={adminQrInput}
                  onChange={e => setAdminQrInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      handleVerifyStudentPass(adminQrInput);
                    }
                  }}
                  placeholder="Paste or scan Student ID / QR Code (e.g. GHS20268001 or GHS-ATT|...)"
                  className="flex-1 min-h-[44px] px-4 py-3 bg-white/10 border-2 border-white/20 rounded-2xl text-xs sm:text-sm text-white placeholder-blue-300 font-mono focus:outline-none focus:border-yellow-400 transition-colors"
                />

                <button
                  type="button"
                  onClick={() => handleVerifyStudentPass(adminQrInput)}
                  className="min-h-[44px] px-6 py-3 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 shrink-0"
                >
                  <span>✓</span>
                  <span>Verify Gate Pass</span>
                </button>

                {adminQrVerificationResult && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminQrInput('');
                      setAdminQrVerificationResult(null);
                    }}
                    className="min-h-[44px] px-4 py-3 bg-white/10 hover:bg-white/20 text-white rounded-2xl text-xs font-bold transition-all shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>

              {adminQrVerificationResult && (
                <div className={`p-4 rounded-2xl border-2 transition-all ${
                  adminQrVerificationResult.status === 'success'
                    ? 'bg-emerald-950/80 border-emerald-400 text-emerald-100'
                    : adminQrVerificationResult.status === 'warning'
                    ? 'bg-amber-950/80 border-amber-400 text-amber-100'
                    : 'bg-red-950/80 border-red-400 text-red-100'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-serif font-black text-sm sm:text-base break-words whitespace-normal">
                        {adminQrVerificationResult.message}
                      </p>
                      {adminQrVerificationResult.details && (
                        <p className="text-xs opacity-90 mt-1 font-mono break-words whitespace-normal">
                          {adminQrVerificationResult.details}
                        </p>
                      )}
                    </div>

                    {adminQrVerificationResult.student && (
                      <button
                        type="button"
                        onClick={() => {
                          const s = adminQrVerificationResult.student!;
                          onToggleStudentEntry(s.id, !s.entryAllowed);
                          setAdminQrVerificationResult(prev => prev ? {
                            ...prev,
                            message: `Updated: ${s.name} entry status toggled to ${!s.entryAllowed ? 'Allowed' : 'Blocked'}`
                          } : null);
                        }}
                        className="min-h-[44px] px-4 py-2 bg-white text-blue-950 rounded-xl font-black text-xs uppercase tracking-wider shrink-0 hover:bg-yellow-300 transition-all"
                      >
                        Toggle Entry Clearance
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <h3 className="text-2xl font-black text-blue-900 font-serif">Live Attendance Database</h3>
            <p className="text-slate-500 text-sm font-medium mb-6 italic">Record of all students and pupils scanned present by staff today ({today}).</p>

            {/* Mobile Stacked Card View (<768px) */}
            <div className="md:hidden space-y-3">
              {presentToday.length === 0 ? (
                <div className="bg-white rounded-3xl border-2 border-slate-100 py-14 px-6 text-center shadow-sm">
                  <span className="text-5xl block mb-3 opacity-30">📭</span>
                  <p className="font-black text-slate-400 uppercase tracking-widest text-xs break-words whitespace-normal">
                    No students or pupils marked present yet today
                  </p>
                </div>
              ) : (
                presentToday.map((record, i) => {
                  const student = students.find(s => s.id === record.studentId);
                  return (
                    <div key={i} className="bg-white rounded-2xl border-2 border-slate-100 p-4 shadow-sm space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center font-black border-2 border-white shadow-sm shrink-0">
                            {student?.name.charAt(0) || '?'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-black text-blue-900 text-sm break-words whitespace-normal">
                              {student?.name || 'Unknown Student / Pupil'}
                            </p>
                            <span className="inline-block mt-1 px-2.5 py-0.5 bg-yellow-100 text-blue-900 text-[10px] font-black rounded-lg uppercase">
                              {student?.grade || 'Unassigned'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-black uppercase text-slate-400">Marked By</span>
                          <span className="font-bold text-slate-600 inline-flex items-center gap-1.5 break-words whitespace-normal">
                            <span className="w-2 h-2 rounded-full bg-green-500 shrink-0"></span>
                            <span>{record.markedBy}</span>
                          </span>
                        </div>
                        <div className="text-right min-w-0">
                          <span className="block text-[10px] font-black uppercase text-slate-400">Date Verified</span>
                          <span className="font-bold text-slate-500 font-mono">{record.date}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tablet & Desktop Table View (>=768px) */}
            <div className="hidden md:block bg-white rounded-[2rem] border-2 border-slate-100 overflow-x-auto w-full shadow-sm">
              <table className="w-full text-left min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-widest">
                    <th className="px-8 py-5">Student / Pupil Name</th>
                    <th className="px-8 py-5">Grade Level</th>
                    <th className="px-8 py-5">Marked By</th>
                    <th className="px-8 py-5 text-right">Date Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-50">
                  {presentToday.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-24 text-center">
                        <div className="flex flex-col items-center opacity-30">
                          <span className="text-6xl mb-4">📭</span>
                          <p className="font-black text-slate-400 uppercase tracking-widest text-xs">No students or pupils marked present yet today</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    presentToday.map((record, i) => {
                      const student = students.find(s => s.id === record.studentId);
                      return (
                        <tr key={i} className="hover:bg-blue-50/50 transition-colors group">
                          <td className="px-8 py-6">
                            <div className="flex items-center">
                              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center font-black mr-3 border-2 border-white shadow-sm shrink-0">
                                {student?.name.charAt(0)}
                              </div>
                              <span className="font-black text-blue-900 break-words whitespace-normal">{student?.name || 'Unknown Student / Pupil'}</span>
                            </div>
                          </td>
                          <td className="px-8 py-6">
                             <span className="px-3 py-1 bg-yellow-100 text-blue-900 text-[10px] font-black rounded-lg uppercase">{student?.grade}</span>
                          </td>
                          <td className="px-8 py-6">
                            <span className="text-sm font-bold text-slate-500 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-green-500 mr-2 shrink-0"></span>
                              <span className="break-words whitespace-normal">{record.markedBy}</span>
                            </span>
                          </td>
                          <td className="px-8 py-6 text-right font-bold text-slate-400 text-xs font-mono">
                            {record.date}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'attendanceScanning' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
              >
                <span>←</span>
                <span>Back to Attendance Hub</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                <span className="text-xs font-mono font-black text-slate-500">Live Device Gate Scanner</span>
              </div>
            </div>

            <AttendanceCameraScanner
              students={students}
              attendance={attendance}
              activeTerm={activeTerm}
              onMarkAttendance={onMarkAttendance || ((sId, t) => false)}
              parents={parents}
              scannerRole="admin"
              currentUserName={activeStaffName || "School Administrator"}
              onClose={() => setActiveTab('attendance')}
            />
          </div>
        )}

        {activeTab === 'academicTrends' && (
          <div className="space-y-8">
            <AcademicTrendsWidget
              results={results}
              currentTerm={activeTerm}
            />
          </div>
        )}

        {activeTab === 'payments' && (
          <div className="space-y-8">
            <PaymentReviewDashboard 
              payments={payments}
              students={students}
              fees={fees}
              onConfirmPayment={onConfirmPayment || ((id, note) => {})}
              onDeclinePayment={onDeclinePayment || ((id, reason) => {})}
              onConfirmAllPending={onConfirmAllPending || (() => {})}
              onAddChatMessage={onAddChatMessage || ((id, msg, sender) => {})}
              onRecordDirectPayment={onRecordDirectPayment}
            />
          </div>
        )}

        {activeTab === 'resultPublish' && (
          <div className="space-y-8">
            <div className="bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-950 text-white rounded-3xl sm:rounded-[2.5rem] p-5 sm:p-10 border-4 border-yellow-400 shadow-xl">
              <div>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-blue-800 pb-5 mb-6">
                  <div className="min-w-0">
                    <h3 className="font-serif font-black text-xl sm:text-3xl text-yellow-300 break-words whitespace-normal">
                      Staff Result Publication Authorizations
                    </h3>
                    <p className="text-xs sm:text-sm text-blue-200 mt-1 break-words whitespace-normal">
                      Staff request administrative clearance to deliver terminal assessment reports to all pupils at once
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="px-4 py-2 bg-yellow-400 text-blue-950 font-black text-xs uppercase rounded-xl shadow-md">
                      {resultPublishRequests.filter(r => r.status === 'pending').length} Action Required
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                  <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase text-blue-300">Pending Clearances</span>
                    <span className="font-serif font-black text-3xl text-yellow-400">
                      {resultPublishRequests.filter(r => r.status === 'pending').length}
                    </span>
                  </div>
                  <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase text-blue-300">Approved Releases</span>
                    <span className="font-serif font-black text-3xl text-emerald-400">
                      {resultPublishRequests.filter(r => r.status === 'approved').length}
                    </span>
                  </div>
                  <div className="bg-white/10 p-4 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase text-blue-300">Total Recorded Results</span>
                    <span className="font-serif font-black text-3xl text-white">
                      {results.length}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Pending & Historic Publication Clearance Requests */}
            <div className="bg-white rounded-3xl sm:rounded-[2rem] border-2 border-slate-100 shadow-sm">
              <div className="p-4 sm:p-6 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 rounded-t-3xl">
                <div>
                  <h4 className="font-serif font-black text-blue-950 text-lg break-words whitespace-normal">Clearance Requests Roster</h4>
                  <p className="text-xs text-slate-500 font-medium break-words whitespace-normal">Review and grant permissions for staff to send terminal results to all enrolled pupils</p>
                </div>
              </div>

              {/* Mobile Stacked Cards (<768px) */}
              <div className="md:hidden divide-y divide-slate-100">
                {resultPublishRequests.length === 0 ? (
                  <div className="py-14 px-4 text-center text-slate-400 font-bold uppercase text-xs tracking-widest break-words whitespace-normal">
                    No result publication requests submitted yet. Staff can request permission in the Grading Portal.
                  </div>
                ) : (
                  resultPublishRequests.map(req => {
                    const classStudents = students.filter(s => s.grade === req.grade);
                    const classScores = results.filter(r => r.grade === req.grade && r.term.toLowerCase() === req.term.toLowerCase());
                    return (
                      <div key={req.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-black text-blue-950 text-sm break-words whitespace-normal">{req.teacherName}</p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              REQ: {req.id.slice(-6)} • {new Date(req.timestamp).toLocaleDateString()}
                            </p>
                          </div>
                          <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                            req.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : req.status === 'pending'
                                ? 'bg-amber-100 text-amber-900 animate-pulse'
                                : 'bg-rose-100 text-rose-800'
                          }`}>
                            {req.status === 'approved' ? '✓ Authorized' : req.status === 'pending' ? '⏳ Awaiting Review' : '✕ Rejected'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-2xl text-xs">
                          <div>
                            <span className="block text-[10px] font-black uppercase text-slate-400">Class</span>
                            <span className="inline-block mt-0.5 px-2.5 py-0.5 bg-yellow-100 text-blue-900 rounded-md font-black">{req.grade}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-black uppercase text-slate-400">Term</span>
                            <span className="font-bold text-slate-700 break-words whitespace-normal">{req.term}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-black uppercase text-slate-400">Pupils</span>
                            <span className="font-mono font-black text-blue-950 tabular-nums">{classStudents.length}</span>
                          </div>
                          <div>
                            <span className="block text-[10px] font-black uppercase text-slate-400">Scores</span>
                            <span className="font-mono font-black text-indigo-900 tabular-nums">{classScores.length}</span>
                          </div>
                        </div>

                        {req.status === 'rejected' && req.adminFeedback && (
                          <p className="text-xs text-rose-600 italic break-words whitespace-normal">"{req.adminFeedback}"</p>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {req.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onApprovePublishRequest && onApprovePublishRequest(req.id)}
                                className="flex-1 min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-xs flex items-center justify-center gap-1"
                              >
                                <span>✓</span>
                                <span>Authorize</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectModalRequestId(req.id);
                                  setRejectFeedbackText('');
                                }}
                                className="flex-1 min-h-[44px] px-3.5 py-2 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-xl font-black text-xs uppercase tracking-wider transition-all"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onBroadcastResultsToClass && onBroadcastResultsToClass(req.grade, req.term)}
                            className="w-full sm:w-auto flex-1 min-h-[44px] px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-300 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-xs flex items-center justify-center gap-1"
                          >
                            <span>📢</span>
                            <span>Broadcast Now</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Tablet & Desktop Table View (>=768px) */}
              <div className="hidden md:block overflow-x-auto w-full">
                <table className="w-full text-left min-w-[750px]">
                  <thead>
                    <tr className="bg-slate-50/80 text-slate-400 text-[11px] font-black uppercase tracking-wider border-b border-slate-100">
                      <th className="px-6 py-4">Submitted</th>
                      <th className="px-6 py-4">Staff Member</th>
                      <th className="px-6 py-4">Target Class</th>
                      <th className="px-6 py-4">Academic Term</th>
                      <th className="px-6 py-4 text-center">Pupils</th>
                      <th className="px-6 py-4 text-center">Scores</th>
                      <th className="px-6 py-4 text-center">Status</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {resultPublishRequests.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-20 text-center text-slate-400 font-bold uppercase text-xs tracking-widest">
                          No result publication requests submitted yet. Staff can request permission in the Grading Portal.
                        </td>
                      </tr>
                    ) : (
                      resultPublishRequests.map(req => {
                        const classStudents = students.filter(s => s.grade === req.grade);
                        const classScores = results.filter(r => r.grade === req.grade && r.term.toLowerCase() === req.term.toLowerCase());

                        return (
                          <tr key={req.id} className="hover:bg-blue-50/30 transition-colors">
                            <td className="px-6 py-4 text-slate-500 font-mono text-[11px]">
                              {new Date(req.timestamp).toLocaleDateString()}<br/>
                              <span className="text-[10px] text-slate-400">{new Date(req.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </td>
                            <td className="px-6 py-4">
                              <p className="font-black text-blue-950 break-words whitespace-normal">{req.teacherName}</p>
                              <span className="text-[10px] text-slate-400 font-mono">REQ: {req.id.slice(-6)}</span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="px-3 py-1 bg-yellow-100 text-blue-900 rounded-lg font-black text-xs">
                                {req.grade}
                              </span>
                            </td>
                            <td className="px-6 py-4 font-bold text-slate-700">
                              {req.term}
                            </td>
                            <td className="px-6 py-4 text-center font-mono font-bold text-blue-950 tabular-nums">
                              {classStudents.length}
                            </td>
                            <td className="px-6 py-4 text-center font-mono font-bold text-indigo-900 tabular-nums">
                              {classScores.length}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                req.status === 'approved' 
                                  ? 'bg-emerald-100 text-emerald-800' 
                                  : req.status === 'pending'
                                    ? 'bg-amber-100 text-amber-900 animate-pulse'
                                    : 'bg-rose-100 text-rose-800'
                              }`}>
                                {req.status === 'approved' ? '✓ Authorized' : req.status === 'pending' ? '⏳ Awaiting Review' : '✕ Rejected'}
                              </span>
                              {req.status === 'rejected' && req.adminFeedback && (
                                <p className="text-[10px] text-rose-600 mt-1 italic break-words whitespace-normal">"{req.adminFeedback}"</p>
                              )}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                {req.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onApprovePublishRequest && onApprovePublishRequest(req.id)}
                                      className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-[11px] uppercase tracking-wider transition-all shadow-xs flex items-center gap-1"
                                      title="Authorize staff to send results to all pupils"
                                    >
                                      <span>✓</span>
                                      <span>Authorize</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectModalRequestId(req.id);
                                        setRejectFeedbackText('');
                                      }}
                                      className="min-h-[44px] px-3.5 py-2 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded-xl font-black text-[11px] uppercase tracking-wider transition-all"
                                      title="Decline and request revision"
                                    >
                                      Decline
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() => onBroadcastResultsToClass && onBroadcastResultsToClass(req.grade, req.term)}
                                  className="min-h-[44px] px-3.5 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-300 rounded-xl font-black text-[11px] uppercase tracking-wider transition-all shadow-xs flex items-center gap-1"
                                  title="Deliver results to all pupils and parents right now"
                                >
                                  <span>📢</span>
                                  <span>Broadcast Now</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Direct Admin Fast-Publish Widget */}
            <div className="bg-slate-50 border-2 border-slate-200 rounded-3xl p-4 sm:p-8 space-y-4">
              <h4 className="font-serif font-black text-blue-950 text-base flex items-center gap-2 break-words whitespace-normal">
                <span>⚡</span>
                <span>Immediate Administrator Broadcast (All Classes)</span>
              </h4>
              <p className="text-xs text-slate-500 break-words whitespace-normal">
                As the School Administrator, you can bypass requests and immediately publish results for any class with a single click.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Broadcast official results for ${lvl} to all pupils now?`)) {
                        if (onBroadcastResultsToClass) {
                          onBroadcastResultsToClass(lvl as GradeLevel, 'First Term');
                        }
                      }
                    }}
                    className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-yellow-400 hover:text-blue-950 text-blue-900 border border-slate-200 rounded-xl text-xs font-black transition-all shadow-2xs"
                  >
                    Send {lvl} Results
                  </button>
                ))}
              </div>
            </div>

            {/* Rejection / Revision Note Modal */}
            {rejectModalRequestId && (
              <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-blue-950/80 backdrop-blur-sm">
                <div className="bg-white rounded-3xl p-5 sm:p-8 max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl border-4 border-yellow-400 space-y-4">
                  <h4 className="font-serif font-black text-blue-950 text-lg break-words whitespace-normal">
                    Return Request with Feedback
                  </h4>
                  <p className="text-xs text-slate-500 break-words whitespace-normal">
                    Specify what the staff member should review or adjust before the results can be sent to pupils.
                  </p>
                  <textarea
                    rows={3}
                    value={rejectFeedbackText}
                    onChange={(e) => setRejectFeedbackText(e.target.value)}
                    placeholder="e.g. Please verify Mathematics test scores for the 3 pupils with zero scores before release."
                    className="w-full p-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs font-bold outline-none focus:border-blue-900"
                  />
                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setRejectModalRequestId(null)}
                      className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-black text-slate-500 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onRejectPublishRequest && rejectModalRequestId) {
                          onRejectPublishRequest(rejectModalRequestId, rejectFeedbackText || 'Please review scores and resubmit.');
                        }
                        setRejectModalRequestId(null);
                      }}
                      className="min-h-[44px] px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md"
                    >
                      Confirm & Send Feedback
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'fees' && (
          <div className="space-y-8">
            {/* Header & Primary Action Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-slate-100 pb-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">First Term Fee Structure & Tuition Setup</h3>
                  <span className="px-3 py-1 bg-yellow-400 text-blue-950 font-black text-[10px] uppercase rounded-full tracking-wider shadow-xs">
                    Current Active Schedule: First Term
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-bold mt-1.5 break-words whitespace-normal">
                  The tuition amounts shown below currently represent approved First Term fees payable by students from Crèche to Senior Secondary (SS3).
                </p>
              </div>

              {/* Primary Action Button Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleApplyMandatedPreset}
                  className="min-h-[44px] px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-xs"
                  title="Load official school fee schedule into editor"
                >
                  <span>⚡</span>
                  <span>Load School Schedule</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetFees}
                  className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase tracking-wider transition-all"
                  title="Discard changes and reload saved values"
                >
                  Reset
                </button>

                <button
                  type="button"
                  onClick={handleSaveAllFees}
                  disabled={isSavingFees}
                  className="min-h-[44px] px-5 py-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-2xl text-xs sm:text-sm font-black uppercase tracking-widest shadow-xl transition-all flex items-center gap-2 border-2 border-yellow-400"
                >
                  <span>{isSavingFees ? '⏳' : '💾'}</span>
                  <span>{isSavingFees ? 'Saving Changes...' : 'Update Fee Configuration'}</span>
                </button>
              </div>
            </div>

            {/* Confirmation & Status Banner */}
            {feesSaveMsg && (
              <div className="p-4 bg-emerald-50 border-2 border-emerald-300 text-emerald-900 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-between gap-3 shadow-md animate-in fade-in">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg shrink-0">✅</span>
                  <span className="break-words whitespace-normal">{feesSaveMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeesSaveMsg('')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-emerald-700 hover:text-emerald-950 text-sm font-black shrink-0"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Per-Class Result Checking Price Quick Controls (Paystack Result Checker Only) */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-50 to-teal-50 border-2 border-emerald-200 rounded-3xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-emerald-700 text-white font-black text-[10px] uppercase rounded-full tracking-wider">
                    Paystack Result Checker Pricing
                  </span>
                  <span className="text-xs font-black text-emerald-950 uppercase">Per-Class Result Checking Fee</span>
                </div>
                <p className="text-xs text-emerald-900 font-medium break-words whitespace-normal">
                  Set how much students/parents pay via Paystack to check and download results for each class below. School tuition fees remain direct bank transfer only.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {[500, 1000, 1500, 2000].map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleApplyAllClassesResultFee(preset)}
                    className="min-h-[44px] px-3 py-2 bg-white hover:bg-emerald-700 hover:text-white text-emerald-900 border border-emerald-300 rounded-xl text-xs font-black transition-all shadow-xs"
                  >
                    All ₦{preset.toLocaleString()}
                  </button>
                ))}
                <div className="flex items-center gap-1.5 bg-white border border-emerald-300 rounded-xl px-2.5 min-h-[44px]">
                  <span className="text-xs font-black text-emerald-900">₦</span>
                  <input
                    type="number"
                    min="100"
                    step="100"
                    value={bulkResultFeeInput}
                    onChange={(e) => setBulkResultFeeInput(e.target.value)}
                    className="w-20 bg-transparent text-xs font-mono font-black text-emerald-950 outline-none"
                    aria-label="Bulk result checking fee amount"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyAllClassesResultFee(parseInt(bulkResultFeeInput, 10) || 1000)}
                    className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-black uppercase"
                  >
                    Apply All
                  </button>
                </div>
              </div>
            </div>

            {/* Fee Input Grid Grouped by Academic Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
              {GRADE_GROUPS.map(group => (
                <div key={group.name} className="bg-slate-50/50 rounded-3xl p-4 sm:p-7 border-2 border-blue-100 shadow-sm flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-3 border-b border-blue-100">
                      <h4 className="font-black text-blue-900 text-base font-serif break-words whitespace-normal">{group.name}</h4>
                      <span className="text-[10px] font-black uppercase bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full shrink-0">
                        {group.levels.length} Classes
                      </span>
                    </div>

                    <div className="space-y-4">
                      {group.levels.map(level => {
                        const currentAmount = localFees[level] !== undefined ? localFees[level] : (fees[level] || 0);
                        const defaultResultFee = bankAccountConfig?.resultCheckerFee && bankAccountConfig.resultCheckerFee > 0 ? bankAccountConfig.resultCheckerFee : 1000;
                        const currentResultAmount = localResultFees[level] !== undefined
                          ? localResultFees[level]
                          : (resultCheckerFeesByGrade?.[level] || defaultResultFee);
                        return (
                          <div key={level} className="flex flex-col space-y-2.5 p-3.5 rounded-2xl bg-white border border-slate-200 focus-within:border-blue-900 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="text-xs font-black text-blue-950 uppercase tracking-wider break-words whitespace-normal">{level}</label>
                              <span className="text-[11px] font-bold text-slate-500 font-mono break-all">
                                Tuition: ₦{Number(currentAmount || 0).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 px-3 bg-slate-50/50 border border-slate-200 rounded-xl focus-within:bg-white focus-within:border-blue-900 min-h-[44px]">
                              <span className="text-blue-900 font-black text-sm shrink-0">₦</span>
                              <input 
                                type="number" 
                                value={currentAmount === 0 ? '' : currentAmount}
                                onChange={(e) => handleUpdateFeeChange(level, parseInt(e.target.value) || 0)}
                                placeholder="0"
                                className="py-2 w-full bg-transparent text-base font-black text-blue-950 outline-none font-mono"
                              />
                            </div>

                            {/* Result Checking Fee for this class */}
                            <div className="pt-1.5 border-t border-slate-100 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-[10px] font-black text-emerald-800 uppercase tracking-wider break-words">
                                  Result Checking Fee (Paystack)
                                </label>
                                <span className="text-[10px] font-black text-emerald-700 font-mono">
                                  ₦{Number(currentResultAmount || 0).toLocaleString()}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 px-3 bg-emerald-50/60 border border-emerald-200 rounded-xl focus-within:bg-white focus-within:border-emerald-700 min-h-[40px]">
                                <span className="text-emerald-800 font-black text-xs shrink-0">₦</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="50"
                                  value={currentResultAmount === 0 ? '' : currentResultAmount}
                                  onChange={(e) => handleUpdateResultFeeChange(level, parseInt(e.target.value) || 0)}
                                  placeholder="1000"
                                  className="py-1.5 w-full bg-transparent text-sm font-black text-emerald-950 outline-none font-mono"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Floating Save Button Bar */}
            <div className="p-4 sm:p-6 bg-blue-950 rounded-3xl border-4 border-yellow-400 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xl">
              <div className="min-w-0">
                <p className="text-white font-black text-sm uppercase tracking-wider flex items-center gap-2 break-words whitespace-normal">
                  <span>⚡</span>
                  <span>Ready to publish new fee changes?</span>
                </p>
                <p className="text-xs text-yellow-300 font-medium mt-1 break-words whitespace-normal">
                  Clicking update synchronizes these tuition rates across student fee checkers, admission portals, and parent dashboards.
                </p>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleSaveAllFees}
                  disabled={isSavingFees}
                  className="w-full sm:w-auto min-h-[44px] px-6 sm:px-8 py-3.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-widest shadow-xl transition-all flex items-center justify-center gap-2"
                >
                  <span>{isSavingFees ? '⏳' : '💾'}</span>
                  <span>{isSavingFees ? 'Saving Changes...' : 'Update Fee Configuration'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'bankAccount' && (
          <div className="space-y-8">
            <AdminBankAccountManager
              currentConfig={bankAccountConfig}
              onUpdateConfig={onUpdateBankAccountConfig || (() => {})}
            />
          </div>
        )}

        {activeTab === 'applications' && (
          <div className="space-y-8">
            <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">Admission Forms</h3>
            {/* Mobile Stacked Cards (<768px) */}
            <div className="md:hidden space-y-3">
              {applications.length === 0 ? (
                <div className="bg-white rounded-3xl border-2 border-slate-100 py-14 px-6 text-center text-slate-400 font-bold uppercase tracking-widest text-xs shadow-sm">
                  No entries found
                </div>
              ) : (
                applications.map(app => (
                  <div key={app.id} className="bg-white rounded-2xl border-2 border-slate-100 p-4 shadow-sm space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-black text-blue-900 text-sm break-words whitespace-normal">{app.name}</p>
                        <p className="text-xs text-slate-400 break-all">{app.email}</p>
                      </div>
                      <span className="px-2.5 py-1 bg-yellow-100 text-blue-700 rounded-lg text-[10px] font-black uppercase shrink-0">{app.grade}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <span className="text-slate-500 font-medium break-words whitespace-normal">{new Date(app.timestamp).toLocaleString()}</span>
                      <span className="text-green-600 font-black uppercase tracking-widest shrink-0">✓ Verified</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Tablet & Desktop Table View (>=768px) */}
            <div className="hidden md:block bg-white rounded-3xl sm:rounded-[2rem] border-2 border-slate-100 overflow-x-auto w-full shadow-sm">
              <table className="w-full text-left min-w-[600px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 text-xs font-black uppercase tracking-widest">
                    <th className="px-8 py-6">Timestamp</th>
                    <th className="px-8 py-6">Applicant</th>
                    <th className="px-8 py-6">Grade</th>
                    <th className="px-8 py-6">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-50">
                  {applications.length === 0 ? (
                    <tr><td colSpan={4} className="py-24 text-center text-slate-300 font-bold uppercase tracking-widest text-xs">No entries found</td></tr>
                  ) : (
                    applications.map(app => (
                      <tr key={app.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="px-8 py-6 text-sm text-slate-500 font-medium">{new Date(app.timestamp).toLocaleString()}</td>
                        <td className="px-8 py-6">
                          <p className="font-black text-blue-900 break-words whitespace-normal">{app.name}</p>
                          <p className="text-xs text-slate-400 break-all">{app.email}</p>
                        </td>
                        <td className="px-8 py-6">
                          <span className="px-3 py-1 bg-yellow-100 text-blue-700 rounded-lg text-[10px] font-black uppercase">{app.grade}</span>
                        </td>
                        <td className="px-8 py-6">
                          <div className="text-green-600 font-black text-xs uppercase tracking-widest">Verified</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'teachers' && (
          <div className="space-y-8">
            {/* Top Bar for Staff Management with Realtime SQL Action */}
            <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 p-4 sm:p-6 rounded-3xl text-white shadow-lg flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xl shrink-0">👔</span>
                  <h3 className="text-xl sm:text-2xl font-black font-serif text-yellow-400 break-words whitespace-normal">Faculty & Staff Assignment Management</h3>
                </div>
                <p className="text-xs text-blue-200 mt-1 max-w-2xl break-words whitespace-normal">
                  Assign faculty as <strong>Class Teachers</strong> (attendance, broadsheets, conduct & pupil enrolment), <strong>Subject Teachers</strong> (specialist subject curricula across levels), or <strong>Both</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setSqlModalTab('staffAssignments');
                    setShowSqlModal(true);
                  }}
                  className="min-h-[44px] px-4 py-2.5 bg-yellow-400 text-blue-950 hover:bg-yellow-300 font-black text-xs uppercase tracking-wider rounded-xl shadow transition-all flex items-center gap-2"
                >
                  <span>⚡</span>
                  <span>View Staff Assignment SQL</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyStaffAssignmentSql}
                  className="min-h-[44px] px-4 py-2.5 bg-blue-800/80 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider rounded-xl border border-blue-600 transition-all flex items-center gap-2"
                >
                  <span>{staffSqlCopied ? '✓' : '📋'}</span>
                  <span>{staffSqlCopied ? 'SQL Copied!' : 'Copy SQL Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowInlineStaffSql(prev => !prev)}
                  className="min-h-[44px] px-3.5 py-2.5 bg-blue-900/60 hover:bg-blue-800 text-blue-200 hover:text-white text-xs font-bold rounded-xl border border-blue-700/60"
                  title="Toggle Quick SQL Snippet"
                >
                  {showInlineStaffSql ? 'Hide SQL Code ▲' : 'Show SQL Code ▼'}
                </button>
              </div>
            </div>

            {/* Inline SQL Code Viewer dropdown */}
            {showInlineStaffSql && (
              <div className="p-4 sm:p-5 bg-slate-900 rounded-3xl text-slate-100 border-2 border-yellow-400/30 shadow-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-yellow-400 font-mono text-xs font-bold break-words whitespace-normal">SQL SCRIPT • Staff Role & Subject Assignments</span>
                    <span className="text-[10px] bg-blue-800 text-blue-200 px-2 py-0.5 rounded-full font-bold">Supabase / PostgreSQL</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopyStaffAssignmentSql}
                      className="min-h-[44px] px-3.5 py-2 bg-yellow-400 text-blue-950 font-black text-xs rounded-lg hover:bg-yellow-300 transition-all"
                    >
                      {staffSqlCopied ? '✓ Copied' : 'Copy Script'}
                    </button>
                    <button
                      type="button"
                      onClick={downloadStaffAssignmentSql}
                      className="min-h-[44px] px-3.5 py-2 bg-slate-800 text-slate-300 border border-slate-700 font-bold text-xs rounded-lg hover:bg-slate-700 transition-all"
                    >
                      Download .sql
                    </button>
                  </div>
                </div>
                <pre className="font-mono text-xs bg-black/60 p-4 rounded-2xl overflow-x-auto text-green-400 max-h-56 leading-relaxed select-all">
                  {SUPABASE_STAFF_ASSIGNMENT_SQL}
                </pre>
                <p className="text-[11px] text-slate-400 break-words whitespace-normal">
                  Run this SQL in your Supabase SQL Editor. It adds <code className="text-yellow-400 font-mono">assignment_role</code> and <code className="text-yellow-400 font-mono">assigned_subjects</code> columns with zero downtime.
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
              {/* Staff Registration & Initial Permissions */}
              <div className="lg:col-span-5 space-y-6 sm:space-y-8 min-w-0">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">Staff Registration & Assignment</h3>
                  <p className="text-xs text-slate-500 font-bold mt-1 break-words whitespace-normal">Register new academic staff as Class Teachers, Subject Teachers, or Both</p>
                </div>

                <form onSubmit={handleTeacherSubmit} className="space-y-6 bg-slate-50 p-4 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border-2 border-slate-200">
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-black text-slate-500 uppercase tracking-widest">Staff Username</label>
                      <input 
                        type="text" 
                        required 
                        value={teacherUser} 
                        onChange={(e) => setTeacherUser(e.target.value)} 
                        placeholder="e.g. Mr. Benson"
                        className="w-full min-h-[44px] px-4 py-3 bg-white border-2 border-slate-200 rounded-2xl font-bold text-blue-900 outline-none focus:border-blue-900 shadow-sm" 
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-black text-slate-500 uppercase tracking-widest">Pass-key</label>
                      <input 
                        type="password" 
                        required 
                        value={teacherPass} 
                        onChange={(e) => setTeacherPass(e.target.value)} 
                        placeholder="••••••••"
                        className="w-full min-h-[44px] px-4 py-3 bg-white border-2 border-slate-200 rounded-2xl font-bold text-blue-900 outline-none focus:border-blue-900 shadow-sm" 
                      />
                    </div>
                  </div>

                  {/* 1. Choose Assignment Role: Class Teacher, Subject Teacher, or Both */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <label className="text-xs font-black text-blue-900 uppercase tracking-widest block">
                      Choose Assignment Role
                    </label>
                    <p className="text-[11px] text-slate-500 font-medium break-words whitespace-normal">Select whether to assign this teacher to a Class, a Subject, or Both:</p>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setStaffAssignmentRole('class_teacher')}
                        className={`min-h-[44px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                          staffAssignmentRole === 'class_teacher'
                            ? 'bg-blue-900 text-yellow-400 border-blue-900 shadow-md'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-100/50'
                        }`}
                      >
                        <span className="text-lg">🏫</span>
                        <span className="text-xs font-black uppercase tracking-tight break-words whitespace-normal">Class Teacher</span>
                        <span className={`text-[10px] font-bold ${staffAssignmentRole === 'class_teacher' ? 'text-yellow-200' : 'text-slate-400'}`}>Assign Class</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStaffAssignmentRole('subject_teacher')}
                        className={`min-h-[44px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                          staffAssignmentRole === 'subject_teacher'
                            ? 'bg-indigo-900 text-yellow-400 border-indigo-900 shadow-md'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-100/50'
                        }`}
                      >
                        <span className="text-lg">📚</span>
                        <span className="text-xs font-black uppercase tracking-tight break-words whitespace-normal">Subject Teacher</span>
                        <span className={`text-[10px] font-bold ${staffAssignmentRole === 'subject_teacher' ? 'text-yellow-200' : 'text-slate-400'}`}>Assign Subject</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStaffAssignmentRole('both')}
                        className={`min-h-[44px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                          staffAssignmentRole === 'both'
                            ? 'bg-purple-900 text-yellow-400 border-purple-900 shadow-md'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-100/50'
                        }`}
                      >
                        <span className="text-lg">🌟</span>
                        <span className="text-xs font-black uppercase tracking-tight break-words whitespace-normal">Both (Class & Subj)</span>
                        <span className={`text-[10px] font-bold ${staffAssignmentRole === 'both' ? 'text-yellow-200' : 'text-slate-400'}`}>Dual Role</span>
                      </button>
                    </div>
                  </div>

                  {/* Designated Class Teacher Dropdown */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <label className="text-xs font-black text-blue-950 uppercase tracking-wider block break-words whitespace-normal">
                      Designated Class Teacher (e.g. JSS 1)
                    </label>
                    <p className="text-[11px] text-slate-500 font-medium break-words whitespace-normal">Designate the specific class where this staff is the primary Class Teacher / Form Tutor:</p>
                    <select
                      value={classTeacherGrade}
                      onChange={(e) => setClassTeacherGrade(e.target.value as GradeLevel | '')}
                      className="w-full min-h-[44px] px-4 py-2.5 bg-white border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:border-blue-900"
                    >
                      <option value="">-- None / Subject Teacher Only --</option>
                      {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                        <option key={`ct-${lvl}`} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                  </div>

                  {/* 2. All Classes Taught */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <label className="text-xs font-black text-slate-600 uppercase tracking-widest block break-words whitespace-normal">
                        Classes Taught ({assignedGrades.length} selected)
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAssignedGrades(GRADE_GROUPS.flatMap(g => g.levels) as GradeLevel[])}
                          className="min-h-[44px] px-2 text-[11px] font-black text-blue-900 hover:underline uppercase"
                        >
                          All Classes
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setAssignedGrades([])}
                          className="min-h-[44px] px-2 text-[11px] font-black text-red-600 hover:underline uppercase"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-2.5 bg-white rounded-2xl border border-slate-200">
                      {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => {
                        const isSelected = assignedGrades.includes(lvl as GradeLevel);
                        return (
                          <button
                            type="button"
                            key={lvl}
                            onClick={() => toggleGrade(lvl as GradeLevel)}
                            className={`min-h-[44px] px-3 py-2 rounded-xl text-[11px] font-black uppercase transition-all ${
                              isSelected 
                                ? 'bg-blue-900 text-yellow-400 border border-blue-900' 
                                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {isSelected ? '✓ ' : ''}{lvl}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Assigned Subjects */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <label className="text-xs font-black text-indigo-950 uppercase tracking-widest block break-words whitespace-normal">
                        Assigned Subjects ({assignedSubjects.length} selected)
                      </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAssignedSubjects([...STANDARD_SUBJECTS])}
                            className="min-h-[44px] px-2 text-[11px] font-black text-indigo-900 hover:underline uppercase"
                          >
                            All Standard
                          </button>
                          <span className="text-slate-300">|</span>
                          <button
                            type="button"
                            onClick={() => setAssignedSubjects([])}
                            className="min-h-[44px] px-2 text-[11px] font-black text-red-600 hover:underline uppercase"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                      
                      {/* Standard Subject Pills */}
                      <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2.5 bg-white rounded-2xl border border-slate-200">
                        {STANDARD_SUBJECTS.map(subj => {
                          const isSelected = assignedSubjects.includes(subj);
                          return (
                            <button
                              type="button"
                              key={subj}
                              onClick={() => toggleSubject(subj)}
                              className={`min-h-[44px] px-3 py-2 rounded-xl text-[11px] font-black uppercase transition-all ${
                                isSelected
                                  ? 'bg-indigo-900 text-yellow-400 border border-indigo-900 shadow-sm'
                                  : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {isSelected ? '✓ ' : ''}{subj}
                            </button>
                          );
                        })}
                        {/* Custom subjects added */}
                        {assignedSubjects.filter(s => !STANDARD_SUBJECTS.includes(s)).map(customSubj => (
                          <button
                            type="button"
                            key={customSubj}
                            onClick={() => toggleSubject(customSubj)}
                            className="min-h-[44px] px-3 py-2 rounded-xl text-[11px] font-black uppercase bg-purple-900 text-yellow-300 border border-purple-900 shadow-sm"
                          >
                            ✓ {customSubj} ✕
                          </button>
                        ))}
                      </div>

                      {/* Add Custom Subject field */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={customSubjectInput}
                          onChange={(e) => setCustomSubjectInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomSubject(); } }}
                          placeholder="Add custom subject (e.g. French, Phonics)..."
                          className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-medium outline-none focus:border-indigo-900"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustomSubject}
                          className="min-h-[44px] px-4 py-2 bg-indigo-900 text-yellow-400 text-xs font-black rounded-xl hover:bg-indigo-800 shrink-0"
                        >
                          + Add Subject
                        </button>
                      </div>
                    </div>

                    {/* Page Access Control Section */}
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <label className="text-xs font-black text-blue-900 uppercase tracking-widest block">
                          Page & Module Access Control
                        </label>
                        <p className="text-[11px] text-slate-500 font-medium">Select pages this staff can access</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedNewPermissions(ALL_STAFF_PAGES.map(p => p.id))}
                          className="min-h-[44px] px-2 text-[11px] font-black text-blue-900 hover:text-blue-700 uppercase underline"
                        >
                          All
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setSelectedNewPermissions([])}
                          className="min-h-[44px] px-2 text-[11px] font-black text-red-600 hover:text-red-700 uppercase underline"
                        >
                          None
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ALL_STAFF_PAGES.map(page => {
                        const isChecked = selectedNewPermissions.includes(page.id);
                        return (
                          <button
                            type="button"
                            key={page.id}
                            onClick={() => toggleNewPermission(page.id)}
                            className={`min-h-[44px] p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                              isChecked 
                                ? 'bg-blue-900 text-white border-blue-900 shadow-sm' 
                                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <span className="text-base shrink-0">{page.icon}</span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-black leading-tight break-words whitespace-normal">{page.label}</p>
                              <span className={`text-[10px] font-bold ${isChecked ? 'text-yellow-400' : 'text-slate-400'}`}>
                                {isChecked ? '✓ Granted' : '✗ Denied'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Class Teacher Student Registration Permission Toggle */}
                  <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 space-y-2">
                    <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={canCreateStudents}
                        onChange={(e) => setCanCreateStudents(e.target.checked)}
                        className="mt-0.5 w-5 h-5 shrink-0 rounded text-blue-900 border-slate-300 focus:ring-blue-900"
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-black text-blue-950 uppercase tracking-wider block break-words whitespace-normal">
                          Allow Class Teacher to Open Student Accounts
                        </span>
                        <p className="text-[11px] text-amber-900 leading-snug mt-0.5 break-words whitespace-normal">
                          Permits this staff member to register pupils strictly for their assigned class(es). Unassigned classes remain blocked.
                        </p>
                      </div>
                    </label>
                  </div>

                  <button 
                    type="submit" 
                    className="w-full min-h-[44px] py-4 px-4 bg-blue-900 text-yellow-400 font-black text-xs sm:text-sm uppercase tracking-widest rounded-2xl shadow-xl hover:bg-blue-800 transition-all break-words whitespace-normal"
                  >
                    Register Staff as {staffAssignmentRole === 'both' ? 'Class & Subject Teacher' : staffAssignmentRole === 'subject_teacher' ? 'Subject Teacher' : 'Class Teacher'} →
                  </button>
                </form>
              </div>

              {/* Staff Directory & Interactive Page Access Controller */}
              <div className="lg:col-span-7 space-y-6 min-w-0">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div className="min-w-0">
                    <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">Staff Directory & Page Permissions</h3>
                    <p className="text-xs text-slate-500 font-bold break-words whitespace-normal">Assign classes or subjects, edit assignments, and grant/revoke access in real time</p>
                  </div>
                  <span className="px-3 py-1 bg-blue-100 text-blue-900 rounded-full text-xs font-black uppercase tracking-widest shrink-0">
                    {teachers.length} Staff Member(s)
                  </span>
                </div>

                {teachers.length === 0 ? (
                  <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                    <span className="text-4xl block mb-3">👔</span>
                    <p className="font-black text-blue-900">No staff members registered yet</p>
                    <p className="text-xs text-slate-400 mt-1 font-medium">Use the form on the left to create staff accounts and assign classes or subjects.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {teachers.map(teacher => {
                      const currentPermissions = teacher.allowedPages !== undefined 
                        ? teacher.allowedPages 
                        : ALL_STAFF_PAGES.map(p => p.id); // Default to all if not explicitly restricted
                      const isAllGranted = currentPermissions.length === ALL_STAFF_PAGES.length;
                      const isBlocked = currentPermissions.length === 0;
                      const role: TeacherAssignmentRole = teacher.assignmentRole || 
                        (teacher.assignedSubjects && teacher.assignedSubjects.length > 0 && teacher.assignedGrades && teacher.assignedGrades.length > 0 ? 'both' :
                         teacher.assignedSubjects && teacher.assignedSubjects.length > 0 ? 'subject_teacher' : 'class_teacher');

                      const togglePageForTeacher = (pageId: StaffPagePermission) => {
                        const updated = currentPermissions.includes(pageId)
                          ? currentPermissions.filter(p => p !== pageId)
                          : [...currentPermissions, pageId];
                        onUpdateTeacherPermissions?.(teacher.id, updated);
                      };

                      const grantAllForTeacher = () => {
                        onUpdateTeacherPermissions?.(teacher.id, ALL_STAFF_PAGES.map(p => p.id));
                      };

                      const revokeAllForTeacher = () => {
                        onUpdateTeacherPermissions?.(teacher.id, []);
                      };

                      return (
                        <div key={teacher.id} className="p-4 sm:p-6 bg-white rounded-3xl border-2 border-slate-100 shadow-sm hover:border-blue-200 transition-colors">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                            <div className="flex items-start sm:items-center gap-3 min-w-0">
                              <div className="w-11 h-11 sm:w-12 sm:h-12 bg-blue-900 text-yellow-400 rounded-2xl flex items-center justify-center font-black text-lg shadow-md uppercase shrink-0">
                                {teacher.username.charAt(0)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center flex-wrap gap-2">
                                  <h4 className="font-black text-blue-900 text-base break-words whitespace-normal">{teacher.username}</h4>
                                  {role === 'subject_teacher' ? (
                                    <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-full text-[10px] font-black uppercase tracking-wider">
                                      📚 Subject Teacher
                                    </span>
                                  ) : role === 'both' ? (
                                    <span className="px-2.5 py-0.5 bg-purple-100 text-purple-900 border border-purple-200 rounded-full text-[10px] font-black uppercase tracking-wider">
                                      🌟 Class & Subject Teacher
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-0.5 bg-blue-100 text-blue-900 border border-blue-200 rounded-full text-[10px] font-black uppercase tracking-wider">
                                      🏫 Class Teacher
                                    </span>
                                  )}

                                  {isAllGranted ? (
                                    <span className="px-2 py-0.5 bg-green-100 text-green-800 rounded-full text-[9px] font-black uppercase">
                                      Full Access
                                    </span>
                                  ) : isBlocked ? (
                                    <span className="px-2 py-0.5 bg-red-100 text-red-800 rounded-full text-[9px] font-black uppercase">
                                      Blocked (0 Pages)
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded-full text-[9px] font-black uppercase">
                                      {currentPermissions.length} of {ALL_STAFF_PAGES.length} Pages
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 font-bold mt-1.5 space-y-1">
                                  {teacher.classTeacherGrade && (
                                    <div className="flex items-center gap-1.5 pb-0.5">
                                      <span className="px-2.5 py-0.5 bg-yellow-400 text-blue-950 font-black rounded-lg text-[10px] uppercase shadow-xs border border-yellow-500 inline-flex items-center gap-1">
                                        <span>🏫</span>
                                        <span>Class Teacher: {teacher.classTeacherGrade}</span>
                                      </span>
                                    </div>
                                  )}
                                  <p className="flex items-center gap-2 flex-wrap break-words whitespace-normal">
                                    <span>Classes Taught: <strong className="text-blue-900">{teacher.assignedGrades && teacher.assignedGrades.length > 0 ? teacher.assignedGrades.join(', ') : (role === 'subject_teacher' ? 'All Classes (Subject Specialist)' : 'None')}</strong></span>
                                    {teacher.canCreateStudents && (
                                      <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-full text-[9px] font-black uppercase">
                                        ✓ Pupil Creator
                                      </span>
                                    )}
                                  </p>
                                  {teacher.assignedSubjects && teacher.assignedSubjects.length > 0 && (
                                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                      <span className="text-indigo-900">Assigned Subjects:</span>
                                      {teacher.assignedSubjects.map(subj => (
                                        <span key={subj} className="px-2 py-0.5 bg-indigo-50 text-indigo-800 rounded-md text-[10px] font-bold border border-indigo-200 break-words whitespace-normal">
                                          {subj}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center flex-wrap gap-2 self-start sm:self-auto">
                              {/* Edit Assignment Button */}
                              <button
                                type="button"
                                onClick={() => openEditTeacherAssignmentModal(teacher)}
                                title="Change role or reassign classes and subjects"
                                className="min-h-[44px] px-3.5 py-2 bg-blue-900 text-yellow-400 hover:bg-blue-800 rounded-xl text-[11px] font-black uppercase shadow-sm transition-all flex items-center gap-1"
                              >
                                <span>✏️</span>
                                <span>Assign Class / Subject</span>
                              </button>

                              <button
                                type="button"
                                onClick={grantAllForTeacher}
                                title="Grant access to all staff pages"
                                className="min-h-[44px] px-3 py-2 bg-green-50 text-green-700 hover:bg-green-100 rounded-lg text-[11px] font-black uppercase border border-green-200 transition-colors"
                              >
                                Grant All
                              </button>
                              <button
                                type="button"
                                onClick={revokeAllForTeacher}
                                title="Revoke access to all staff pages"
                                className="min-h-[44px] px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg text-[11px] font-black uppercase border border-red-200 transition-colors"
                              >
                                Revoke All
                              </button>
                              {onDeleteTeacher && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (confirm(`Remove staff account ${teacher.username}?`)) {
                                      onDeleteTeacher(teacher.id);
                                    }
                                  }}
                                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors font-black"
                                  title="Delete staff account"
                                >
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Interactive Page Permission Pills for this Teacher */}
                          <div className="mt-4">
                            <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-2">
                              Toggle Accessible Pages (Click to Grant / Revoke):
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                              {ALL_STAFF_PAGES.map(page => {
                                const hasAccess = currentPermissions.includes(page.id);
                                return (
                                  <button
                                    key={page.id}
                                    type="button"
                                    onClick={() => togglePageForTeacher(page.id)}
                                    className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition-all border flex items-center justify-between gap-2 group ${
                                      hasAccess 
                                        ? 'bg-blue-50 border-blue-200 text-blue-900 hover:bg-red-50 hover:border-red-200' 
                                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-green-50 hover:border-green-200'
                                    }`}
                                    title={hasAccess ? `Revoke access to ${page.label}` : `Grant access to ${page.label}`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                    <span className="text-xs shrink-0">{page.icon}</span>
                                    <span className="text-[11px] font-black break-words whitespace-normal leading-tight">{page.label}</span>
                                  </div>
                                  <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase shrink-0 ${
                                    hasAccess 
                                      ? 'bg-blue-900 text-yellow-400 group-hover:bg-red-600 group-hover:text-white' 
                                      : 'bg-slate-200 text-slate-600 group-hover:bg-green-600 group-hover:text-white'
                                  }`}>
                                    {hasAccess ? 'ON' : 'OFF'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

        {activeTab === 'courses' && (
          <div className="space-y-12">
            {/* Mandated Feature: Recommended Courses Catalog for Admin to Pick & Assign to Classes */}
            <RecommendedCoursesLibrary
              existingCourses={courses}
              onAddCourse={(c) => onAddCourse(c.name, c.grade, c.description)}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
              <div className="min-w-0">
                <h3 className="text-xl sm:text-2xl font-black text-blue-900 mb-6 font-serif break-words whitespace-normal">Custom Subject / Class Manual Entry</h3>
                <form onSubmit={handleCourseSubmit} className="space-y-6 bg-slate-50 p-4 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border-2 border-slate-100 shadow-sm">
                  <div>
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Subject Name</label>
                    <input type="text" required value={courseName} onChange={(e) => setCourseName(e.target.value)} className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold outline-none focus:border-blue-900" placeholder="e.g. Mathematics, Basic Science" />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Target Class</label>
                    <select value={courseGrade} onChange={(e) => setCourseGrade(e.target.value as GradeLevel)} className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold outline-none focus:border-blue-900">
                      {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => <option key={lvl} value={lvl}>{lvl}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Description / Objective</label>
                    <textarea value={courseDesc} onChange={(e) => setCourseDesc(e.target.value)} rows={3} className="w-full px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold outline-none focus:border-blue-900" placeholder="Subject description..." />
                  </div>
                  <button type="submit" className="w-full min-h-[44px] py-4 px-4 bg-blue-900 text-yellow-400 font-black text-base sm:text-lg rounded-2xl shadow-xl hover:bg-blue-800 transition-all">Add Subject</button>
                </form>
              </div>

              <div className="space-y-6 min-w-0">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">Existing Courses ({courses.length})</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black text-slate-500 uppercase">Filter:</span>
                    <select 
                      value={courseFilterGrade} 
                      onChange={(e) => setCourseFilterGrade(e.target.value)}
                      className="min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none"
                    >
                      <option value="ALL">All Classes</option>
                      {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-4 max-h-[550px] overflow-y-auto pr-1 custom-scrollbar">
                  {courses.filter(c => courseFilterGrade === 'ALL' || c.grade === courseFilterGrade).length === 0 ? (
                    <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold uppercase text-xs">No courses found for selected class filter.</div>
                  ) : (
                    courses.filter(c => courseFilterGrade === 'ALL' || c.grade === courseFilterGrade).map(course => (
                      <div key={course.id} className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-2xl shadow-sm hover:border-blue-200 transition-colors">
                        <div className="flex flex-col sm:flex-row justify-between items-start gap-3 mb-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-black text-blue-900 text-base sm:text-lg break-words whitespace-normal">{course.name}</h4>
                              <span className="text-[10px] font-black uppercase bg-yellow-400 text-blue-900 px-3 py-0.5 rounded-full shadow-sm shrink-0">{course.grade}</span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1 leading-relaxed break-words whitespace-normal">{course.description || 'No description provided.'}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (duplicateCourseId === course.id) {
                                setDuplicateCourseId(null);
                              } else {
                                setDuplicateCourseId(course.id);
                                setTargetDuplicateGrades([course.grade]);
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 bg-blue-50 text-blue-900 hover:bg-blue-100 font-black text-[11px] uppercase rounded-xl transition-all border border-blue-200 flex items-center gap-1 shrink-0"
                          >
                            <span>📋</span> Duplicate Course
                          </button>
                        </div>

                        {duplicateCourseId === course.id && (
                          <div className="mt-4 p-4 sm:p-5 bg-blue-50 rounded-2xl border-2 border-blue-200 animate-in fade-in duration-200">
                            <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                              <p className="text-xs font-black text-blue-900 uppercase break-words whitespace-normal">Duplicate "{course.name}" to other classes:</p>
                              <div className="flex gap-3 text-xs">
                                <button 
                                  type="button" 
                                  onClick={() => setTargetDuplicateGrades([...GRADE_ORDER])}
                                  className="min-h-[44px] px-2 text-blue-700 underline font-black"
                                >
                                  Select All
                                </button>
                                <button 
                                  type="button" 
                                  onClick={() => setTargetDuplicateGrades([])}
                                  className="min-h-[44px] px-2 text-slate-500 underline font-black"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto mb-4 bg-white p-3 rounded-xl border border-blue-100">
                              {GRADE_ORDER.map(g => (
                                <label key={g} className="flex items-center space-x-2 text-xs font-bold text-slate-700 cursor-pointer min-h-[36px]">
                                  <input 
                                    type="checkbox"
                                    checked={targetDuplicateGrades.includes(g)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setTargetDuplicateGrades(prev => [...prev, g]);
                                      } else {
                                        setTargetDuplicateGrades(prev => prev.filter(item => item !== g));
                                      }
                                    }}
                                    className="w-5 h-5 shrink-0 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                                  />
                                  <span className="break-words whitespace-normal">{g}</span>
                                </label>
                              ))}
                            </div>

                            <div className="flex flex-wrap gap-3 justify-end">
                              <button
                                type="button"
                                onClick={() => setDuplicateCourseId(null)}
                                className="min-h-[44px] px-4 py-2 bg-slate-200 text-slate-700 font-black text-xs uppercase rounded-xl"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (targetDuplicateGrades.length === 0) {
                                    alert("Please select at least one target class.");
                                    return;
                                  }
                                  onDuplicateCourse(course.id, targetDuplicateGrades);
                                  alert(`Course "${course.name}" duplicated to ${targetDuplicateGrades.length} classes!`);
                                  setDuplicateCourseId(null);
                                }}
                                className="min-h-[44px] px-5 py-2 bg-blue-900 text-yellow-400 font-black text-xs uppercase rounded-xl shadow-md hover:bg-blue-800"
                              >
                                Confirm Duplication ({targetDuplicateGrades.length})
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'assignments' && (
          <AdminAssignmentsManager
            assignments={assignments}
            onAddAssignment={onAddAssignment || (() => {})}
            onUpdateAssignment={onUpdateAssignment || (() => {})}
            onDeleteAssignment={onDeleteAssignment || (() => {})}
            activeTerm={activeTerm}
            adminName="School Administrator"
          />
        )}

        {activeTab === 'calendar' && (
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b-2 border-slate-100 pb-4">
              <div>
                <h3 className="text-xl sm:text-3xl font-black text-blue-900 font-serif break-words whitespace-normal">Academic Calendar Manager</h3>
                <p className="text-slate-500 text-xs sm:text-sm font-medium mt-1 break-words whitespace-normal">
                  Configure and publish the official school term schedule, resumption dates, mid-term breaks, examinations, and vacation dates.
                </p>
              </div>
              {calendarSaveMsg && (
                <div className="px-4 py-2 bg-green-100 text-green-800 text-xs font-black uppercase rounded-xl border border-green-200 animate-in fade-in">
                  ✓ {calendarSaveMsg}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Left Column: Editor & Templates */}
              <div className="space-y-6 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black text-slate-500 uppercase tracking-widest">
                    Calendar Content (Text / Markdown formatting)
                  </label>
                  <span className="text-[10px] font-bold text-blue-900 bg-yellow-400 px-3 py-1 rounded-full uppercase">
                    Live on School Homepage
                  </span>
                </div>

                <textarea 
                  value={tempCalendar} 
                  onChange={(e) => {
                    setTempCalendar(e.target.value);
                    setCalendarSaveMsg('');
                  }} 
                  rows={12} 
                  className="w-full px-4 sm:px-6 py-4 bg-white border-2 border-slate-200 rounded-3xl font-bold text-blue-900 text-sm outline-none focus:border-blue-900 focus:ring-4 focus:ring-blue-100 transition-all font-mono leading-relaxed" 
                  placeholder="Enter term schedules, resumption dates, and examination periods..."
                />

                {/* Quick Templates */}
                <div className="bg-slate-50 border-2 border-slate-100 p-4 sm:p-5 rounded-2xl space-y-3">
                  <p className="text-xs font-black text-blue-900 uppercase tracking-wider flex items-center gap-1.5 break-words whitespace-normal">
                    <span>⚡</span>
                    <span>Quick Load Calendar Templates:</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const template = `1. First Term Resumption: Sept 15th\n2. Continuous Assessments: Oct 20th - 24th\n3. Mid-Term Break: Oct 29th - 31st\n4. Examination Period: Dec 1st - 11th\n5. Vacation & Carol Service: Dec 17th`;
                        setTempCalendar(template);
                        setCalendarSaveMsg('');
                      }}
                      className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-blue-900 hover:text-white text-blue-900 text-[11px] font-black uppercase rounded-xl border border-slate-200 transition-all shadow-sm"
                    >
                      📅 First Term Session
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const template = `1. Second Term Resumption: Jan 12th\n2. Inter-House Sports Meet: Feb 18th\n3. Mid-Term Break: Feb 25th - 27th\n4. Mock / Unified Exams: March 16th - 27th\n5. Vacation Closing: April 3rd`;
                        setTempCalendar(template);
                        setCalendarSaveMsg('');
                      }}
                      className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-blue-900 hover:text-white text-blue-900 text-[11px] font-black uppercase rounded-xl border border-slate-200 transition-all shadow-sm"
                    >
                      🏃 Second Term Session
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const template = `1. Third Term Resumption: April 27th\n2. WAEC / NECO / BECE Windows: May - June\n3. Mid-Term Break: June 10th - 12th\n4. Annual Promotion Examinations: July 6th - 17th\n5. Valedictory Service & Graduation: July 24th`;
                        setTempCalendar(template);
                        setCalendarSaveMsg('');
                      }}
                      className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-blue-900 hover:text-white text-blue-900 text-[11px] font-black uppercase rounded-xl border border-slate-200 transition-all shadow-sm"
                    >
                      🎓 Third Term & WAEC
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button 
                    type="button"
                    onClick={() => { 
                      onUpdateCalendar(tempCalendar); 
                      setCalendarSaveMsg(`Published successfully at ${new Date().toLocaleTimeString()}!`);
                    }} 
                    className="flex-1 min-h-[44px] py-4 px-5 bg-blue-900 text-yellow-400 font-black text-sm sm:text-base uppercase tracking-wider rounded-2xl shadow-xl hover:bg-blue-800 transition-all flex items-center justify-center gap-2"
                  >
                    <span>💾</span>
                    <span>Save & Publish Calendar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTempCalendar(calendar);
                      setCalendarSaveMsg('');
                    }}
                    className="min-h-[44px] px-6 py-4 bg-slate-100 text-slate-600 hover:bg-slate-200 font-black text-xs uppercase tracking-wider rounded-2xl transition-all"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Right Column: Live Homepage Preview */}
              <div className="space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black text-slate-500 uppercase tracking-widest">
                    Live Public Website Preview
                  </p>
                  <span className="text-[11px] text-slate-400 font-bold">
                    Appears directly on School Homepage
                  </span>
                </div>

                <div className="p-4 sm:p-8 bg-white border-2 border-slate-200 rounded-3xl shadow-sm space-y-4">
                  <div className="flex items-center gap-3 border-b-2 border-slate-100 pb-4">
                    <div className="w-10 h-10 rounded-full bg-blue-900 text-yellow-400 flex items-center justify-center font-bold text-sm shrink-0">
                      GHS
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-extrabold text-blue-900 text-sm font-serif break-words whitespace-normal">God's Hand International Model School</h4>
                      <p className="text-[10px] text-yellow-600 font-black uppercase tracking-wider">Have Faith In God</p>
                    </div>
                  </div>

                  <div className="p-4 sm:p-6 bg-slate-50 border-4 border-blue-900 rounded-2xl">
                    <h4 className="text-blue-900 font-black text-xs uppercase tracking-widest mb-3 border-b-2 border-blue-900 pb-1 flex flex-wrap items-center justify-between gap-2">
                      <span>Academic Calendar</span>
                      <span className="text-[10px] text-green-700 font-bold">● Active</span>
                    </h4>
                    <div className="text-xs text-blue-800 font-bold whitespace-pre-wrap break-words leading-relaxed italic">
                      {tempCalendar || <span className="text-slate-400 font-normal">No calendar details entered yet. Type in the editor to the left.</span>}
                    </div>
                  </div>

                  <p className="text-slate-400 text-[11px] italic text-center break-words whitespace-normal">
                    All prospective parents, returning students, and staff see this exact schedule when visiting the main website.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'announcements' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12">
            <div className="lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">
                  {editingAnnId ? '✏️ Edit Bulletin Words' : '📢 Post New Bulletin'}
                </h3>
                {editingAnnId && (
                  <button
                    type="button"
                    onClick={handleCancelEditAnn}
                    className="px-3 py-2 min-h-[44px] bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-all"
                  >
                    ✕ Cancel Edit
                  </button>
                )}
              </div>

              {annSaveMsg && (
                <div className="mb-4 p-4 bg-green-100 border border-green-300 text-green-800 rounded-2xl text-xs font-black animate-in fade-in break-words whitespace-normal">
                  {annSaveMsg}
                </div>
              )}

              <form onSubmit={handleAnnSubmit} className={`space-y-6 p-4 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border-2 transition-all shadow-md ${editingAnnId ? 'bg-amber-50/70 border-amber-300 ring-4 ring-amber-100' : 'bg-blue-50 border-blue-100'}`}>
                {editingAnnId && (
                  <div className="p-3 bg-amber-100/70 border border-amber-300 rounded-2xl text-[11px] font-bold text-amber-900 flex items-center justify-between break-words whitespace-normal">
                    <span>Editing active bulletin. Words will update live across all student, parent, and visitor views.</span>
                  </div>
                )}
                
                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Bulletin Title / Headline</label>
                  <input 
                    type="text" 
                    value={annTitle} 
                    required 
                    onChange={(e) => setAnnTitle(e.target.value)} 
                    className="w-full min-h-[44px] px-4 sm:px-6 py-3 bg-white border-2 border-slate-200 focus:border-blue-900 rounded-2xl font-bold text-slate-900 outline-none transition-all" 
                    placeholder="e.g., Mid-Term Examination Dates Announced" 
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-500 uppercase tracking-wider mb-2">Bulletin Message / Details (Words)</label>
                  <textarea 
                    rows={7} 
                    value={annContent} 
                    required 
                    onChange={(e) => setAnnContent(e.target.value)} 
                    className="w-full px-4 sm:px-6 py-3.5 bg-white border-2 border-slate-200 focus:border-blue-900 rounded-2xl font-bold text-slate-900 outline-none transition-all leading-relaxed" 
                    placeholder="Type the full announcement details here. All edits appear in real-time." 
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button 
                    type="submit" 
                    className={`flex-1 min-h-[48px] py-3.5 px-4 font-black text-sm sm:text-base rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 ${
                      editingAnnId 
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/30' 
                        : 'bg-blue-900 hover:bg-blue-800 text-yellow-400'
                    }`}
                  >
                    <span>{editingAnnId ? '💾' : '🚀'}</span>
                    <span className="break-words whitespace-normal">{editingAnnId ? 'Save & Update Bulletin Words' : 'Publish Bulletin'}</span>
                  </button>
                  {editingAnnId && (
                    <button
                      type="button"
                      onClick={handleCancelEditAnn}
                      className="min-h-[48px] px-6 py-3.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-xs uppercase rounded-2xl transition-all"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 italic text-center break-words whitespace-normal">
                  ⚡ Updates are transmitted to Supabase and synced to all open accounts in real time.
                </p>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">Published Bulletins ({announcements.length})</h3>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Live School Notices</span>
              </div>

              {announcements.length === 0 ? (
                <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold">
                  No bulletins published yet. Create one using the form.
                </div>
              ) : (
                <div className="space-y-4">
                  {announcements.map(ann => (
                    <div 
                      key={ann.id} 
                      className={`p-4 sm:p-7 bg-white border-2 rounded-3xl shadow-sm transition-all hover:shadow-md ${
                        editingAnnId === ann.id ? 'border-amber-400 ring-4 ring-amber-100 bg-amber-50/30' : 'border-slate-100'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-3 mb-3">
                        <h4 className="font-black text-blue-900 text-lg sm:text-xl font-serif break-words whitespace-normal">{ann.title}</h4>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleStartEditAnn(ann)}
                            className="min-h-[44px] px-3.5 py-2 bg-blue-50 hover:bg-blue-900 text-blue-900 hover:text-white rounded-xl text-xs font-black transition-all flex items-center gap-1"
                            title="Edit bulletin words"
                          >
                            <span>✏️</span>
                            <span>Edit Words</span>
                          </button>
                          {onDeleteAnnouncement && (
                            <button
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to delete the bulletin: "${ann.title}"?`)) {
                                  onDeleteAnnouncement(ann.id);
                                }
                              }}
                              className="min-w-[44px] min-h-[44px] px-3 py-2 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-xl text-xs font-black transition-all flex items-center justify-center"
                              title="Delete bulletin"
                            >
                              🗑️
                            </button>
                          )}
                        </div>
                      </div>
                      
                      <p className="text-slate-700 text-sm whitespace-pre-wrap break-words leading-relaxed mb-4">{ann.content}</p>
                      
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-bold text-slate-400">
                        <span className="uppercase">Posted: {ann.date}</span>
                        <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-full font-black text-[10px] uppercase">
                          ● Broadcast Active
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'access' && (
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b-2 border-slate-100 pb-6">
              <div>
                <h3 className="text-2xl sm:text-3xl font-black text-blue-900 font-serif break-words whitespace-normal">Students & Pupils Official Registry</h3>
                <p className="text-slate-500 text-sm font-medium mt-1 break-words whitespace-normal">
                  School registry & clearance permissions. Self-creation is restricted; only Admin and authorized Class Teachers can enroll pupils.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminAddStudentModal(true)}
                className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 shrink-0"
              >
                <span>➕</span>
                <span>Provision Pupil Account</span>
              </button>
            </div>

            {/* Modal: Admin Provision Pupil */}
            {showAdminAddStudentModal && (
              <div className="fixed inset-0 z-50 bg-blue-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                <div className="max-w-xl w-full max-h-[92vh] flex flex-col bg-white rounded-3xl shadow-2xl border-2 sm:border-4 border-blue-900">
                  <div className="bg-blue-900 text-white p-4 sm:p-6 rounded-t-[1.35rem] flex justify-between items-start gap-3 shrink-0">
                    <div>
                      <h3 className="font-serif font-black text-lg sm:text-xl break-words whitespace-normal">Admin Pupil Account Provisioning</h3>
                      <p className="text-xs text-blue-200 font-medium break-words whitespace-normal">Create an authoritative pupil record with real-time database sync</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAdminAddStudentModal(false)}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white hover:text-yellow-400 font-black text-xl flex items-center justify-center shrink-0"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleAdminCreateStudent} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
                    {adminStudentFormError && (
                      <div className="p-3 bg-rose-50 border-2 border-rose-300 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2">
                        <span>⚠️</span>
                        <span>{adminStudentFormError}</span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                        Pupil Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={adminPupilName}
                        onChange={(e) => { setAdminPupilName(e.target.value); setAdminStudentFormError(''); }}
                        placeholder="e.g. Samuel Olawale"
                        className="w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-sm text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Assigned Class / Grade *
                        </label>
                        <select
                          value={adminPupilBaseClass}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAdminPupilBaseClass(val);
                            setAdminStudentFormError('');
                            if ((SSS_BASE_CLASSES as readonly string[]).includes(val)) {
                              setAdminPupilSssStream('');
                            } else {
                              setAdminPupilSssStream('');
                              setAdminPupilGrade(val as GradeLevel);
                            }
                          }}
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        >
                          {GRADE_GROUPS.filter(g => g.name !== 'Senior Secondary').flatMap(g => g.levels).map(lvl => (
                            <option key={lvl} value={lvl}>{lvl}</option>
                          ))}
                          <optgroup label="Senior Secondary (Select to choose Science / Art / Commercial)">
                            <option value="SS 1">SS 1 (Senior Secondary 1)</option>
                            <option value="SS 2">SS 2 (Senior Secondary 2)</option>
                            <option value="SS 3">SS 3 (Senior Secondary 3)</option>
                          </optgroup>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Gender
                        </label>
                        <select
                          value={adminPupilGender}
                          onChange={(e) => setAdminPupilGender(e.target.value as any)}
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>

                    {isAdminSssSelected && (
                      <div className="p-4 bg-purple-50 border-2 border-purple-300 rounded-2xl space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-black text-purple-950 uppercase tracking-wider">
                            Which {adminPupilBaseClass} Department is this student in? *
                          </label>
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-purple-200 text-purple-900">
                            Required for SSS
                          </span>
                        </div>
                        <p className="text-[11px] font-medium text-purple-800">
                          Please choose whether this Senior Secondary student belongs to <strong>Science</strong>, <strong>Art</strong>, or <strong>Commercial</strong>:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {SSS_STREAMS.map(stream => {
                            const selected = adminPupilSssStream === stream;
                            const icon = stream === 'Science' ? '🔬' : stream === 'Art' ? '🎨' : '💼';
                            return (
                              <button
                                key={stream}
                                type="button"
                                onClick={() => {
                                  setAdminPupilSssStream(stream);
                                  setAdminPupilGrade(`${adminPupilBaseClass} (${stream})` as GradeLevel);
                                  setAdminStudentFormError('');
                                }}
                                className={`min-h-[44px] px-3 py-2.5 rounded-xl border-2 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                                  selected
                                    ? 'bg-blue-900 text-yellow-400 border-blue-950 shadow-md scale-[1.01]'
                                    : 'bg-white text-blue-950 border-purple-200 hover:border-blue-500 hover:bg-blue-50'
                                }`}
                              >
                                <span>{icon}</span>
                                <span>{stream}</span>
                              </button>
                            );
                          })}
                        </div>
                        {adminPupilSssStream && (
                          <p className="text-[11px] font-black text-emerald-800">
                            ✓ Selected Class: {adminPupilBaseClass} ({adminPupilSssStream})
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Admission Year
                        </label>
                        <input
                          type="number"
                          value={adminPupilAdmissionYear}
                          onChange={(e) => setAdminPupilAdmissionYear(Number(e.target.value))}
                          className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Parent Contact Phone
                        </label>
                        <input
                          type="tel"
                          value={adminPupilParentPhone}
                          onChange={(e) => setAdminPupilParentPhone(e.target.value)}
                          placeholder="08012345678"
                          className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                        Parent Email Address (Optional)
                      </label>
                      <input
                        type="email"
                        value={adminPupilParentEmail}
                        onChange={(e) => setAdminPupilParentEmail(e.target.value)}
                        placeholder="parent@example.com"
                        className="w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs text-blue-950 outline-none"
                      />
                    </div>

                    {/* Alphanumeric Password Input with Toggle */}
                    <div className="space-y-2 p-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block break-words whitespace-normal">
                          Pupil Login Password (Accepts Letters & Numbers) *
                        </label>
                        <button
                          type="button"
                          onClick={() => setAdminPupilPassword(generateSecureTempPassword())}
                          className="min-h-[36px] px-2 py-1 text-[10px] font-black text-blue-900 hover:text-blue-700 uppercase underline"
                        >
                          ⚡ Suggest Alphanumeric Password
                        </button>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <input
                          type={showAdminPupilPassword ? "text" : "password"}
                          value={adminPupilPassword}
                          onChange={(e) => setAdminPupilPassword(e.target.value)}
                          placeholder="e.g. Samuel2025 (Letters & Numbers accepted)"
                          className="flex-1 min-w-0 min-h-[44px] px-4 py-2.5 bg-white border-2 border-slate-300 rounded-xl font-bold text-xs text-blue-950 outline-none focus:border-blue-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPupilPassword(!showAdminPupilPassword)}
                          className="min-w-[64px] min-h-[44px] px-3 py-2 text-[10px] font-black uppercase text-slate-600 hover:text-blue-900 bg-slate-100 hover:bg-slate-200 rounded-xl border border-slate-300 shrink-0"
                        >
                          {showAdminPupilPassword ? "Hide" : "Show"}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        Input any password containing numbers and letters. If left blank, a secure alphanumeric password will be generated automatically.
                      </p>
                    </div>

                    <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-3">
                      <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={adminPupilCreateParent}
                          onChange={(e) => setAdminPupilCreateParent(e.target.checked)}
                          className="w-5 h-5 rounded text-blue-900 focus:ring-blue-900 shrink-0"
                        />
                        <span className="text-xs font-black text-blue-950 uppercase tracking-wider break-words whitespace-normal">
                          Also Provision Parent Account in Real Time
                        </span>
                      </label>
                      {adminPupilCreateParent && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                              Parent Full Name
                            </label>
                            <input
                              type="text"
                              value={adminPupilParentName}
                              onChange={(e) => setAdminPupilParentName(e.target.value)}
                              placeholder="e.g. Chief Adeleke"
                              className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                              Relationship
                            </label>
                            <select
                              value={adminPupilParentRel}
                              onChange={(e) => setAdminPupilParentRel(e.target.value as any)}
                              className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none"
                            >
                              <option value="Father">Father</option>
                              <option value="Mother">Mother</option>
                              <option value="Guardian">Guardian</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 break-words whitespace-normal">
                      ⚡ Accounts generated with secure temporary credentials. Users can update their passwords upon login.
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAdminAddStudentModal(false)}
                        className="min-h-[44px] px-4 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-xl border border-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[44px] px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all"
                      >
                        ✓ Create & Synchronize Pupil
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Mobile Stacked Card Ledger (<768px) */}
            <div className="md:hidden space-y-4">
              {students.length === 0 ? (
                <div className="bg-white rounded-3xl border-2 border-slate-100 py-14 px-6 text-center text-slate-400 font-bold uppercase tracking-widest text-xs shadow-sm">
                  No students or pupils registered
                </div>
              ) : (
                students.map(student => {
                  const studentPayments = payments.filter(p => p.studentName === student.name);
                  const totalPaid = studentPayments.reduce((acc, p) => acc + p.amount, 0);
                  const targetFee = fees[student.grade] || 0;
                  const hasCustomBalance = student.balance !== undefined && student.balance !== null;
                  const effectiveBalance = hasCustomBalance ? student.balance! : Math.max(0, targetFee - totalPaid);
                  const isPaid = effectiveBalance <= 0;
                  const isEditingThisStudent = editingBalanceStudentId === student.id;

                  return (
                    <div key={student.id} className="bg-white rounded-2xl border-2 border-slate-100 p-4 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-blue-900 text-base break-words whitespace-normal">{student.name}</p>
                          <p className="text-[11px] text-slate-400 font-bold break-all">ID: {student.id} • {student.email}</p>
                        </div>
                        {onUpdateStudent ? (
                          <select
                            aria-label={`Class for ${student.name}`}
                            value={student.grade}
                            onChange={(e) => onUpdateStudent(student.id, { grade: e.target.value as GradeLevel })}
                            className="px-2.5 py-1.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-[10px] font-black uppercase shrink-0 outline-none focus:border-blue-700"
                          >
                            {!GRADE_ORDER.includes(student.grade as GradeLevel) && (
                              <option value={student.grade}>{student.grade}</option>
                            )}
                            {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                              <option key={lvl} value={lvl}>{lvl}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-[10px] font-black uppercase shrink-0">
                            {student.grade}
                          </span>
                        )}
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Fee Clearance</span>
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-black text-[10px] uppercase tracking-wider tabular-nums">
                              ✓ Cleared (₦0)
                            </span>
                          ) : (
                            <span className="text-red-600 font-black text-xs uppercase tracking-wide tabular-nums">
                              ₦{effectiveBalance.toLocaleString()} Outstanding
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-bold text-slate-500 break-words whitespace-normal">
                          {hasCustomBalance
                            ? (isPaid ? 'Admin Bursar Waiver Set' : '⭐ Admin Override Active')
                            : `Standard (Paid ₦${totalPaid.toLocaleString()})`}
                        </p>

                        {isEditingThisStudent ? (
                          <div className="p-3 bg-blue-50 border-2 border-blue-300 rounded-2xl space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-blue-950">₦</span>
                              <input
                                type="number"
                                min="0"
                                step="500"
                                value={inputBalanceValue}
                                onChange={(e) => setInputBalanceValue(e.target.value)}
                                placeholder="Enter balance"
                                className="flex-1 min-h-[44px] px-3 py-2 text-sm font-mono font-bold bg-white border border-blue-300 rounded-xl focus:ring-2 focus:ring-blue-900 focus:outline-hidden text-blue-950"
                                autoFocus
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setInputBalanceValue('0')}
                                className="flex-1 min-h-[44px] px-3 py-2 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-xl text-xs font-black uppercase"
                              >
                                ₦0 (Clear)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const num = parseFloat(inputBalanceValue);
                                  if (isNaN(num) || num < 0) {
                                    alert('Please enter a valid non-negative balance amount.');
                                    return;
                                  }
                                  if (onUpdateStudentBalance) {
                                    onUpdateStudentBalance(student.id, num);
                                  }
                                  setBalanceSaveSuccessId(student.id);
                                  setEditingBalanceStudentId(null);
                                  setTimeout(() => setBalanceSaveSuccessId(null), 3000);
                                }}
                                className="flex-1 min-h-[44px] px-4 py-2 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl text-xs font-black uppercase shadow-xs"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingBalanceStudentId(null)}
                                aria-label="Cancel Balance Edit"
                                className="min-w-[44px] min-h-[44px] px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-black"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            {balanceSaveSuccessId === student.id ? (
                              <span className="px-3 py-1.5 bg-emerald-500 text-white rounded-xl text-[10px] font-black uppercase tracking-wider">
                                ✓ Saved & Synced!
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBalanceStudentId(student.id);
                                  setInputBalanceValue(effectiveBalance.toString());
                                }}
                                className="w-full min-h-[44px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm flex items-center justify-center gap-1.5 border border-yellow-500"
                              >
                                <span>✍️</span>
                                <span>Write / Edit Balance (₦{effectiveBalance.toLocaleString()})</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentForIDCard(student)}
                          className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-black uppercase transition-all shadow-sm bg-blue-50 text-blue-900 border border-blue-200 hover:bg-blue-900 hover:text-yellow-400 flex items-center justify-center gap-1.5"
                        >
                          <span>🪪</span>
                          <span>ID Card</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleStudentEntry(student.id, !student.entryAllowed)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-black uppercase transition-all shadow-sm ${student.entryAllowed ? 'bg-red-100 text-red-600 hover:bg-red-200' : 'bg-green-100 text-green-600 hover:bg-green-200'}`}
                        >
                          {student.entryAllowed ? 'Revoke Access' : 'Allow Entry'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tablet & Desktop Table Ledger (>=768px) */}
            <div className="hidden md:block bg-white rounded-[2rem] border-2 border-slate-100 overflow-x-auto w-full shadow-sm">
              <table className="w-full text-left min-w-[850px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-widest">
                    <th className="px-6 py-5">Student / Pupil Name</th>
                    <th className="px-5 py-5">Grade</th>
                    <th className="px-6 py-5">Fee Balance & Clearance</th>
                    <th className="px-6 py-5 text-center">Admin Direct Balance (Write/Edit)</th>
                    <th className="px-6 py-5 text-right">Entry Permission</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-50">
                  {students.length === 0 ? (
                    <tr><td colSpan={5} className="py-24 text-center text-slate-300 font-bold uppercase tracking-widest text-xs">No students or pupils registered</td></tr>
                  ) : (
                    students.map(student => {
                      const studentPayments = payments.filter(p => p.studentName === student.name);
                      const totalPaid = studentPayments.reduce((acc, p) => acc + p.amount, 0);
                      const targetFee = fees[student.grade] || 0;
                      const hasCustomBalance = student.balance !== undefined && student.balance !== null;
                      const effectiveBalance = hasCustomBalance ? student.balance! : Math.max(0, targetFee - totalPaid);
                      const isPaid = effectiveBalance <= 0;
                      const isEditingThisStudent = editingBalanceStudentId === student.id;

                      return (
                        <tr key={student.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="px-6 py-5">
                            <p className="font-black text-blue-900 break-words whitespace-normal">{student.name}</p>
                            <p className="text-[10px] text-slate-400 font-bold break-all">ID: {student.id} • {student.email}</p>
                          </td>
                          <td className="px-5 py-5">
                            {onUpdateStudent ? (
                              <select
                                aria-label={`Class for ${student.name}`}
                                value={student.grade}
                                onChange={(e) => onUpdateStudent(student.id, { grade: e.target.value as GradeLevel })}
                                className="min-h-[38px] px-2.5 py-1 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-[10px] font-black uppercase outline-none focus:border-blue-700"
                              >
                                {!GRADE_ORDER.includes(student.grade as GradeLevel) && (
                                  <option value={student.grade}>{student.grade}</option>
                                )}
                                {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                                  <option key={lvl} value={lvl}>{lvl}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-[10px] font-black uppercase">{student.grade}</span>
                            )}
                          </td>
                          <td className="px-6 py-5">
                            {isPaid ? (
                              <div className="flex flex-col items-start gap-1">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-black text-[10px] uppercase tracking-wider tabular-nums">
                                  ✓ Cleared (₦0)
                                </span>
                                {hasCustomBalance && (
                                  <span className="text-[9px] font-bold text-emerald-600">Admin Bursar Waiver Set</span>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col items-start gap-0.5">
                                <span className="text-red-600 font-black text-xs uppercase tracking-wide tabular-nums">
                                  ₦{effectiveBalance.toLocaleString()} Outstanding
                                </span>
                                <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md tabular-nums ${
                                  hasCustomBalance ? 'bg-amber-100 text-amber-800' : 'text-slate-400'
                                }`}>
                                  {hasCustomBalance ? '⭐ Admin Override' : `Standard (Paid ₦${totalPaid.toLocaleString()})`}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-5 text-center">
                            {isEditingThisStudent ? (
                              <div className="inline-flex flex-col items-center gap-2 p-3 bg-blue-50 border-2 border-blue-300 rounded-2xl shadow-lg animate-in zoom-in-95 duration-150">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-black text-xs text-blue-950">₦</span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="500"
                                    value={inputBalanceValue}
                                    onChange={(e) => setInputBalanceValue(e.target.value)}
                                    placeholder="Enter balance"
                                    className="w-32 min-h-[44px] px-3 py-1.5 text-xs font-mono font-bold bg-white border border-blue-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-hidden text-blue-950"
                                    autoFocus
                                  />
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setInputBalanceValue('0')}
                                    className="min-h-[44px] px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-lg text-[10px] font-black uppercase"
                                    title="Set balance to ₦0 (Cleared/Scholarship)"
                                  >
                                    ₦0 (Clear)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const num = parseFloat(inputBalanceValue);
                                      if (isNaN(num) || num < 0) {
                                        alert('Please enter a valid non-negative balance amount.');
                                        return;
                                      }
                                      if (onUpdateStudentBalance) {
                                        onUpdateStudentBalance(student.id, num);
                                      }
                                      setBalanceSaveSuccessId(student.id);
                                      setEditingBalanceStudentId(null);
                                      setTimeout(() => setBalanceSaveSuccessId(null), 3000);
                                    }}
                                    className="min-h-[44px] px-4 py-1.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-lg text-[10px] font-black uppercase shadow-xs"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingBalanceStudentId(null)}
                                    className="min-w-[44px] min-h-[44px] px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-center gap-1">
                                {balanceSaveSuccessId === student.id ? (
                                  <span className="px-3 py-1 bg-emerald-500 text-white rounded-lg text-[10px] font-black uppercase tracking-wider animate-bounce">
                                    ✓ Saved & Synced!
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBalanceStudentId(student.id);
                                      setInputBalanceValue(effectiveBalance.toString());
                                    }}
                                    className="min-h-[44px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all shadow-sm flex items-center gap-1 border border-yellow-500"
                                    title="Directly write or override pupil balance in real-time"
                                  >
                                    <span>✍️</span> Write / Edit Balance
                                  </button>
                                )}
                                <span className="text-[9px] text-slate-400 font-mono tabular-nums">
                                  Current: ₦{effectiveBalance.toLocaleString()}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-5 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button 
                                type="button"
                                onClick={() => setSelectedStudentForIDCard(student)}
                                className="min-h-[44px] px-3.5 py-2 rounded-xl text-[10px] font-black uppercase transition-all shadow-sm bg-blue-50 text-blue-900 border border-blue-200 hover:bg-blue-900 hover:text-yellow-400 flex items-center gap-1 shrink-0"
                                title="Generate and Download Official Student ID Card PDF"
                              >
                                <span>🪪</span>
                                <span>ID Card</span>
                              </button>
                              <button 
                                type="button"
                                onClick={() => onToggleStudentEntry(student.id, !student.entryAllowed)}
                                className={`min-h-[44px] px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all shadow-md shrink-0 ${student.entryAllowed ? 'bg-red-100 text-red-600 hover:bg-red-200' : 'bg-green-100 text-green-600 hover:bg-green-200'}`}
                              >
                                {student.entryAllowed ? 'Revoke Access' : 'Allow Entry'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'parents' && (
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b-2 border-slate-100 pb-6">
              <div>
                <h3 className="text-2xl sm:text-3xl font-black text-blue-900 font-serif break-words whitespace-normal">Parent Accounts & Family Links</h3>
                <p className="text-slate-500 text-sm font-medium mt-1 break-words whitespace-normal">
                  Authoritative registry of registered parents and guardians. Public self-registration is closed; accounts are provisioned exclusively by Admin & Class Teachers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => setShowAdminAddParentModal(true)}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 shrink-0"
                >
                  <span>➕</span>
                  <span>Provision Parent Account</span>
                </button>
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-[11px] text-blue-900 max-w-sm break-words whitespace-normal">
                  🔒 <strong>Delinking Authority Notice:</strong> For student safety, parents cannot self-unlink children. Only the School Administrator can authorize a family link removal.
                </div>
              </div>
            </div>

            {/* Modal: Admin Provision Parent */}
            {showAdminAddParentModal && (
              <div className="fixed inset-0 z-50 bg-blue-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
                <div className="max-w-xl w-full max-h-[92vh] flex flex-col bg-white rounded-3xl shadow-2xl border-2 sm:border-4 border-blue-900">
                  <div className="bg-blue-900 text-white p-4 sm:p-6 rounded-t-[1.35rem] flex justify-between items-start gap-3 shrink-0">
                    <div>
                      <h3 className="font-serif font-black text-lg sm:text-xl break-words whitespace-normal">Admin Parent Account Provisioning</h3>
                      <p className="text-xs text-blue-200 font-medium break-words whitespace-normal">Create and link a parent or guardian portal account</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAdminAddParentModal(false)}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white hover:text-yellow-400 font-black text-xl flex items-center justify-center shrink-0"
                    >
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleAdminCreateParent} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
                    <div className="space-y-1">
                      <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                        Parent / Guardian Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={adminParentName}
                        onChange={(e) => setAdminParentName(e.target.value)}
                        placeholder="e.g. Mrs. Funke Adeyemi"
                        className="w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-sm text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={adminParentEmail}
                          onChange={(e) => setAdminParentEmail(e.target.value)}
                          placeholder="parent@example.com"
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={adminParentPhone}
                          onChange={(e) => setAdminParentPhone(e.target.value)}
                          placeholder="08034567890"
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Relationship
                        </label>
                        <select
                          value={adminParentRel}
                          onChange={(e) => setAdminParentRel(e.target.value as any)}
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        >
                          <option value="Father">Father</option>
                          <option value="Mother">Mother</option>
                          <option value="Guardian">Guardian</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-500 uppercase tracking-wider block">
                          Residential Address
                        </label>
                        <input
                          type="text"
                          value={adminParentAddress}
                          onChange={(e) => setAdminParentAddress(e.target.value)}
                          placeholder="e.g. 15 Ikoyi Crescent, Lagos"
                          className="w-full min-h-[44px] px-3 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-medium text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                        />
                      </div>
                    </div>

                    {/* Linked Pupils Selection */}
                    <div className="space-y-2 border border-slate-200 rounded-2xl p-4 bg-slate-50/50">
                      <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                        Attach Enrolled Pupil(s) to this Parent
                      </label>
                      <p className="text-[11px] text-slate-500">Select any pupils who belong to this family:</p>
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 bg-white rounded-xl border border-slate-200 p-2">
                        {students.length === 0 ? (
                          <p className="text-xs text-slate-400 p-2 text-center">No enrolled pupils in registry yet.</p>
                        ) : (
                          students.map(s => {
                            const isChecked = adminParentSelectedPupils.includes(s.id);
                            return (
                              <label key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 min-h-[44px] hover:bg-blue-50/50 rounded-lg cursor-pointer">
                                <div className="flex items-center gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setAdminParentSelectedPupils([...adminParentSelectedPupils, s.id]);
                                      } else {
                                        setAdminParentSelectedPupils(adminParentSelectedPupils.filter(id => id !== s.id));
                                      }
                                    }}
                                    className="w-5 h-5 rounded text-blue-900 focus:ring-blue-900 shrink-0"
                                  />
                                  <span className="text-xs font-bold text-blue-950 break-words whitespace-normal">{s.name}</span>
                                </div>
                                <span className="text-[10px] font-mono text-slate-500 font-bold break-all">{s.id} ({s.grade})</span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 break-words whitespace-normal">
                      ⚡ Parent account provisioned with secure temporary credentials. The parent can sign in using their email or phone number.
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAdminAddParentModal(false)}
                        className="min-h-[44px] px-4 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-xl border border-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[44px] px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all"
                      >
                        ✓ Create & Link Parent
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {parents.length === 0 ? (
              <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                <p className="text-slate-400 font-bold text-sm">No parent accounts registered in the portal yet.</p>
              </div>
            ) : (
              <div className="grid gap-6">
                {parents.map((p) => {
                  const linkedStudentObjs = (students || []).filter(s => 
                    (p.childrenStudentIds || []).includes(s.id) || s.parentId === p.id || (s.parentEmail && p.email && s.parentEmail.toLowerCase() === p.email.toLowerCase())
                  );

                  return (
                    <div key={p.id} className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-blue-200 transition-all space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-start sm:items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-blue-900 flex items-center justify-center font-black text-xl shadow-md shrink-0">
                            👨‍👩‍👧
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-serif font-black text-blue-900 text-lg break-words whitespace-normal">{p.fullName}</h4>
                              <span className="px-2.5 py-0.5 bg-blue-50 text-blue-900 font-black text-[10px] uppercase rounded-full">
                                {p.relationship || 'Guardian'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 font-medium break-all">
                              ID: <span className="font-bold text-slate-700">{p.id}</span> • Email: <span className="font-bold text-slate-700">{p.email}</span> • Phone: <span className="font-bold text-slate-700">{p.phone}</span>
                            </p>
                            {p.address && <p className="text-[11px] text-slate-400 font-medium break-words whitespace-normal">📍 {p.address}</p>}
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0">
                          <span className="inline-block text-xs font-black text-blue-900 bg-yellow-100 px-3 py-1.5 rounded-full uppercase tracking-wider">
                            {linkedStudentObjs.length} Linked {linkedStudentObjs.length === 1 ? 'Pupil' : 'Pupils'}
                          </span>
                        </div>
                      </div>

                      {/* Linked Children List */}
                      <div className="space-y-4">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                          Currently Linked Children & Pupils (Admin Controlled):
                        </p>
                        {linkedStudentObjs.length === 0 ? (
                          <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl">No children linked to this parent account yet.</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {linkedStudentObjs.map(student => (
                              <div key={student.id} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="font-black text-blue-900 text-xs break-words whitespace-normal">{student.name}</p>
                                  <p className="text-[10px] text-slate-500 font-bold uppercase break-all">{student.grade} • ID: {student.id}</p>
                                </div>
                                {onAdminUnlinkChild && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirm(`Are you sure you want to delink ${student.name} (${student.id}) from parent ${p.fullName}? This will revoke their parent access until re-linked.`)) {
                                        onAdminUnlinkChild(p.id, student.id);
                                      }
                                    }}
                                    className="min-h-[44px] px-3 py-2 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border border-red-200 shrink-0"
                                    title="Authorized administrator delinking"
                                  >
                                    Delink Child
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {onAdminLinkChild && (() => {
                          const linkedIdsSet = new Set(linkedStudentObjs.map(ls => ls.id));
                          const unlinkedStudents = (students || []).filter(s => !linkedIdsSet.has(s.id));
                          const selectedStudentId = linkTargetStudentByParent[p.id] || '';
                          return (
                            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                              <select
                                value={selectedStudentId}
                                onChange={(e) => setLinkTargetStudentByParent(prev => ({ ...prev, [p.id]: e.target.value }))}
                                className="flex-1 min-h-[44px] px-3.5 py-2 bg-slate-50 border-2 border-slate-200 rounded-xl text-xs font-bold text-blue-950 focus:bg-white focus:border-blue-900 outline-none"
                              >
                                <option value="">
                                  {unlinkedStudents.length === 0
                                    ? 'All enrolled pupils are already linked to this parent'
                                    : '— Select an enrolled pupil to link (Admin Only) —'}
                                </option>
                                {unlinkedStudents.map(st => (
                                  <option key={st.id} value={st.id}>
                                    {st.name} ({st.grade}) • ID: {st.id}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!selectedStudentId}
                                onClick={() => {
                                  if (!selectedStudentId) return;
                                  onAdminLinkChild(p.id, selectedStudentId);
                                  setLinkTargetStudentByParent(prev => ({ ...prev, [p.id]: '' }));
                                }}
                                className="min-h-[44px] px-4 py-2 bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-yellow-400 font-black text-[11px] uppercase tracking-wider rounded-xl shadow-sm transition-all shrink-0"
                              >
                                + Link Pupil to Parent
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-10">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b-2 border-slate-100 pb-6">
              <div>
                <h3 className="text-2xl sm:text-3xl font-black text-blue-900 font-serif break-words whitespace-normal">Data Export & Backup Hub</h3>
                <p className="text-slate-500 text-sm font-medium mt-1 break-words whitespace-normal">
                  Proprietor's central data extraction system. Download all school records, pupil rosters, fee ledgers, results, and staff registries in PDF and Excel formats.
                </p>
              </div>

              {/* Master Download Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <button
                  onClick={() => {
                    const statePayload: AppState = {
                      fees,
                      applications,
                      announcements,
                      teachers,
                      results,
                      courses,
                      attendance,
                      studentAccounts: students,
                      academicCalendar: calendar,
                      payments
                    };
                    exportCompleteSchoolDataBoth(statePayload);
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-yellow-400 text-blue-900 font-black text-xs uppercase tracking-wider rounded-2xl shadow-xl hover:bg-yellow-300 transition-all flex items-center justify-center gap-2 border-2 border-yellow-300"
                  title="Download all school records in both Excel and PDF formats simultaneously"
                >
                  <span className="text-base">⚡</span>
                  <span>Download All (PDF & Excel)</span>
                </button>

                <button
                  onClick={() => {
                    const statePayload: AppState = {
                      fees,
                      applications,
                      announcements,
                      teachers,
                      results,
                      courses,
                      attendance,
                      studentAccounts: students,
                      academicCalendar: calendar,
                      payments
                    };
                    exportCompleteSchoolDataExcel(statePayload);
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg hover:bg-emerald-600 transition-all flex items-center justify-center gap-2"
                  title="Download all school records as a multi-sheet Microsoft Excel (.XLSX) workbook"
                >
                  <span className="text-base">📊</span>
                  <span>Download Excel (.XLSX)</span>
                </button>

                <button
                  onClick={() => {
                    const statePayload: AppState = {
                      fees,
                      applications,
                      announcements,
                      teachers,
                      results,
                      courses,
                      attendance,
                      studentAccounts: students,
                      academicCalendar: calendar,
                      payments
                    };
                    exportCompleteSchoolDataPDF(statePayload);
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg hover:bg-rose-600 transition-all flex items-center justify-center gap-2"
                  title="Download official multi-page comprehensive institutional ledger as PDF"
                >
                  <span className="text-base">📑</span>
                  <span>Download PDF Report</span>
                </button>
              </div>
            </div>

            {/* Live Database Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="p-5 bg-blue-50 border-2 border-blue-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Students & Pupils</p>
                <p className="text-2xl font-black text-blue-900">{students.length}</p>
              </div>
              <div className="p-5 bg-green-50 border-2 border-green-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Fee Payments</p>
                <p className="text-2xl font-black text-green-700">{payments.length}</p>
              </div>
              <div className="p-5 bg-purple-50 border-2 border-purple-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Results</p>
                <p className="text-2xl font-black text-purple-700">{results.length}</p>
              </div>
              <div className="p-5 bg-amber-50 border-2 border-amber-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Staff Accounts</p>
                <p className="text-2xl font-black text-amber-700">{teachers.length}</p>
              </div>
              <div className="p-5 bg-indigo-50 border-2 border-indigo-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Admissions</p>
                <p className="text-2xl font-black text-indigo-700">{applications.length}</p>
              </div>
              <div className="p-5 bg-rose-50 border-2 border-rose-100 rounded-2xl text-center">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Attendance</p>
                <p className="text-2xl font-black text-rose-700">{attendance.length}</p>
              </div>
            </div>

            {/* Master Export Formats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* 1. Master Excel Card */}
              <div className="p-4 sm:p-7 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white rounded-3xl shadow-xl flex flex-col justify-between gap-4 border-2 border-emerald-700/50">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 bg-emerald-400 text-emerald-950 rounded-full text-[10px] font-black uppercase tracking-widest">
                      Spreadsheet (.XLSX)
                    </span>
                    <span className="text-2xl">📊</span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-black font-serif text-emerald-300 mb-2 break-words whitespace-normal">Complete School Database (Excel)</h4>
                  <p className="text-emerald-100 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                    Authoritative multi-sheet workbook containing 7 formatted worksheets: Executive Summary, Students & Pupils Roster, Fee Payments Ledger, Academic Results, Attendance Log, Staff Faculty, and Admissions.
                  </p>
                  <ul className="text-[11px] text-emerald-200/90 space-y-1 mb-6 list-disc list-inside break-words whitespace-normal">
                    <li>Multi-tab Microsoft Excel (.xlsx) file</li>
                    <li>Compatible with Excel, Google Sheets & Numbers</li>
                    <li>Formatted numeric figures & fee balances</li>
                  </ul>
                </div>
                <button
                  onClick={() => {
                    const statePayload: AppState = {
                      fees,
                      applications,
                      announcements,
                      teachers,
                      results,
                      courses,
                      attendance,
                      studentAccounts: students,
                      academicCalendar: calendar,
                      payments
                    };
                    exportCompleteSchoolDataExcel(statePayload);
                  }}
                  className="w-full min-h-[44px] py-3 px-4 bg-emerald-400 text-emerald-950 hover:bg-emerald-300 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <span>📊</span>
                  <span>Download Excel (.XLSX)</span>
                </button>
              </div>

              {/* 2. Master PDF Card */}
              <div className="p-4 sm:p-7 bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-950 text-white rounded-3xl shadow-xl flex flex-col justify-between gap-4 border-2 border-blue-700/50">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 bg-yellow-400 text-blue-950 rounded-full text-[10px] font-black uppercase tracking-widest">
                      Official Document (.PDF)
                    </span>
                    <span className="text-2xl">📑</span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-black font-serif text-yellow-400 mb-2 break-words whitespace-normal">Master Institutional Ledger (PDF)</h4>
                  <p className="text-blue-100 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                    Official multi-page institutional report featuring God's Hand International Model School crest, tuition tables, pupil rosters, payment settlement ledger, examination results, staff roster, and tri-signature endorsement blocks.
                  </p>
                  <ul className="text-[11px] text-blue-200/90 space-y-1 mb-6 list-disc list-inside break-words whitespace-normal">
                    <li>Official school letterhead & header banner</li>
                    <li>Tri-signatory block (Proprietor, Principal, Registrar)</li>
                    <li>Formatted tables, statistics & page numbers</li>
                  </ul>
                </div>
                <button
                  onClick={() => {
                    const statePayload: AppState = {
                      fees,
                      applications,
                      announcements,
                      teachers,
                      results,
                      courses,
                      attendance,
                      studentAccounts: students,
                      academicCalendar: calendar,
                      payments
                    };
                    exportCompleteSchoolDataPDF(statePayload);
                  }}
                  className="w-full min-h-[44px] py-3 px-4 bg-yellow-400 text-blue-950 hover:bg-yellow-300 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                >
                  <span>📑</span>
                  <span>Download PDF Report</span>
                </button>
              </div>

              {/* 3. Combined & JSON Card */}
              <div className="p-4 sm:p-7 bg-gradient-to-br from-slate-900 via-slate-800 to-zinc-900 text-white rounded-3xl shadow-xl flex flex-col justify-between gap-4 border-2 border-slate-700/60">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span className="px-3 py-1 bg-purple-400 text-purple-950 rounded-full text-[10px] font-black uppercase tracking-widest">
                      Complete Archive
                    </span>
                    <span className="text-2xl">⚡</span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-black font-serif text-purple-300 mb-2 break-words whitespace-normal">Combined Backup & Raw Snapshot</h4>
                  <p className="text-slate-200 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                    Download both the Excel spreadsheet and the signed PDF document simultaneously in one click, or export the raw technical JSON database snapshot.
                  </p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mb-6 list-disc list-inside break-words whitespace-normal">
                    <li>One-click simultaneous PDF + Excel download</li>
                    <li>Includes raw JSON schema backup for developer import</li>
                    <li>Complete institutional preservation</li>
                  </ul>
                </div>
                <div className="space-y-2.5">
                  <button
                    onClick={() => {
                      const statePayload: AppState = {
                        fees,
                        applications,
                        announcements,
                        teachers,
                        results,
                        courses,
                        attendance,
                        studentAccounts: students,
                        academicCalendar: calendar,
                        payments
                      };
                      exportCompleteSchoolDataBoth(statePayload);
                    }}
                    className="w-full min-h-[44px] py-3 px-4 bg-purple-500 hover:bg-purple-400 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                  >
                    <span>⚡</span>
                    <span>Download Both (PDF & Excel)</span>
                  </button>
                  <button
                    onClick={() => {
                      const statePayload: AppState = {
                        fees,
                        applications,
                        announcements,
                        teachers,
                        results,
                        courses,
                        attendance,
                        studentAccounts: students,
                        academicCalendar: calendar,
                        payments
                      };
                      exportCompleteSchoolDatabaseJSON(statePayload);
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-slate-700/80 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-[11px] uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2"
                  >
                    <span>💾</span>
                    <span>Download Raw JSON Backup</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Individual Specific Tables */}
            <div className="space-y-4">
              <h4 className="text-xl font-black text-blue-900 font-serif break-words whitespace-normal">Export Specific Tables (Excel & CSV Formats)</h4>
              <p className="text-slate-500 text-xs font-medium break-words whitespace-normal">Download individual school data tables formatted directly for Microsoft Excel, Google Sheets, or database imports.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
                {/* 1. Students & Pupils */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-blue-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-blue-100 text-blue-900 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      👨‍🎓
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Students & Pupils Roster</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Names, grades, entry permissions, fee requirements, total paid, balances, and registration timestamps ({students.length} records).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportStudentsAndPupilsExcel(students, payments, fees)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportStudentsAndPupilsCSV(students, payments, fees)}
                      className="min-h-[44px] py-2.5 px-2 bg-blue-50 text-blue-900 hover:bg-blue-900 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* 2. Fee Payments */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-green-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-green-100 text-green-800 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      💳
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Fee Payments Ledger</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Receipt numbers, payer names, student IDs, payment types, amounts, and settlement dates ({payments.length} transactions).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportFeePaymentsExcel(payments)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportFeePaymentsCSV(payments)}
                      className="min-h-[44px] py-2.5 px-2 bg-green-50 text-green-800 hover:bg-green-700 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* 3. Academic Results */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-purple-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-purple-100 text-purple-900 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      📝
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Academic Results</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Student names, classes, subject scores, WAEC/standard grading remarks, assessment terms, and teachers ({results.length} scores).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportAcademicResultsExcel(results)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportAcademicResultsCSV(results)}
                      className="min-h-[44px] py-2.5 px-2 bg-purple-50 text-purple-900 hover:bg-purple-900 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* 4. Attendance Registry */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-rose-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-rose-100 text-rose-900 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      📅
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Attendance Registry</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Daily and term attendance logs, scanned student IDs, names, dates, active terms, and verifying staff ({attendance.length} logs).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportAttendanceExcel(attendance, students)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportAttendanceCSV(attendance, students)}
                      className="min-h-[44px] py-2.5 px-2 bg-rose-50 text-rose-900 hover:bg-rose-900 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* 5. Admissions Applications */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-indigo-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-indigo-100 text-indigo-900 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      📋
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Admissions Applications</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Incoming student and pupil applications, parent emails, target grades, deposit status, and dates ({applications.length} applications).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportAdmissionsExcel(applications)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportAdmissionsCSV(applications)}
                      className="min-h-[44px] py-2.5 px-2 bg-indigo-50 text-indigo-900 hover:bg-indigo-900 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                {/* 6. Staff Roster */}
                <div className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-amber-200 transition-all flex flex-col justify-between gap-4">
                  <div>
                    <div className="w-12 h-12 bg-amber-100 text-amber-900 rounded-2xl flex items-center justify-center text-xl mb-4 font-black">
                      👨‍🏫
                    </div>
                    <h5 className="font-black text-blue-900 text-lg mb-1 break-words whitespace-normal">Staff & Teachers Roster</h5>
                    <p className="text-slate-500 text-xs leading-relaxed mb-4 break-words whitespace-normal">
                      Staff accounts, assigned classes, curriculum assignments, configured module permissions, and join dates ({teachers.length} staff).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      onClick={() => exportStaffRosterExcel(teachers)}
                      className="min-h-[44px] py-2.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📊</span>
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button
                      onClick={() => exportStaffRosterCSV(teachers)}
                      className="min-h-[44px] py-2.5 px-2 bg-amber-50 text-amber-900 hover:bg-amber-900 hover:text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1"
                    >
                      <span>📄</span>
                      <span>CSV</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Supabase Database SQL Synchronization Card */}
            <div className="p-4 sm:p-8 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white rounded-3xl shadow-2xl border border-blue-800/40">
              <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-blue-800/40 pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-black uppercase tracking-widest">
                        ⚡ Supabase PostgreSQL Schema
                      </span>
                      <span className="px-3 py-1 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-full text-[10px] font-black uppercase tracking-widest">
                        16 Tables & Realtime
                      </span>
                    </div>
                    <h4 className="text-xl sm:text-2xl font-black font-serif text-white tracking-wide break-words whitespace-normal">
                      Sync Database with Supabase SQL Editor
                    </h4>
                    <p className="text-blue-200/80 text-xs sm:text-sm mt-1 max-w-2xl break-words whitespace-normal">
                      Instantly copy or download the master idempotent PostgreSQL script. Paste it into your Supabase SQL Editor to create or update all tables, realtime listeners, Row Level Security policies, and fee structures.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    <button
                      onClick={handleCopySupabaseSql}
                      className={`min-h-[44px] px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg ${
                        sqlCopied
                          ? 'bg-emerald-500 text-white shadow-emerald-500/30'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-900/40'
                      }`}
                    >
                      <span>{sqlCopied ? '✓' : '📋'}</span>
                      <span>{sqlCopied ? 'SQL Copied to Clipboard!' : 'Copy Supabase SQL'}</span>
                    </button>

                    <button
                      onClick={downloadSupabaseSchemaSql}
                      className="min-h-[44px] px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40"
                    >
                      <span>💾</span>
                      <span>Download .SQL File</span>
                    </button>

                    <button
                      onClick={() => setShowSqlPreview(!showSqlPreview)}
                      className="min-h-[44px] px-4 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                    >
                      <span>{showSqlPreview ? '▲' : '👁️'}</span>
                      <span>{showSqlPreview ? 'Hide SQL' : 'View SQL'}</span>
                    </button>
                  </div>
                </div>

                {/* 3-Step Setup Quick Guide */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                    <div className="flex items-center gap-2 font-bold text-yellow-400 mb-1">
                      <span className="w-5 h-5 rounded-full bg-yellow-400 text-slate-900 flex items-center justify-center text-[10px] font-black shrink-0">1</span>
                      <span>Open SQL Editor</span>
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed break-words whitespace-normal">
                      Log in to your <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="text-yellow-400 underline hover:text-yellow-300 font-semibold">Supabase Dashboard</a>, pick your project, and click <strong>SQL Editor</strong> on the left.
                    </p>
                  </div>

                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                    <div className="flex items-center gap-2 font-bold text-yellow-400 mb-1">
                      <span className="w-5 h-5 rounded-full bg-yellow-400 text-slate-900 flex items-center justify-center text-[10px] font-black shrink-0">2</span>
                      <span>Paste Master SQL</span>
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed break-words whitespace-normal">
                      Click <strong>+ New query</strong>, paste the script using the Copy button above (or from <code className="text-yellow-300 font-mono text-[10px]">supabase_schema.sql</code>).
                    </p>
                  </div>

                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                    <div className="flex items-center gap-2 font-bold text-yellow-400 mb-1">
                      <span className="w-5 h-5 rounded-full bg-yellow-400 text-slate-900 flex items-center justify-center text-[10px] font-black shrink-0">3</span>
                      <span>Click Run</span>
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed break-words whitespace-normal">
                      Click the green <strong>Run</strong> button. All 16 tables, performance indexes, RLS security policies, and live channels will be activated.
                    </p>
                  </div>
                </div>

                {/* Optional SQL Viewer */}
                {showSqlPreview && (
                  <div className="mt-4 pt-4 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-mono text-slate-400">supabase_schema.sql preview (ready to copy)</span>
                      <button
                        onClick={handleCopySupabaseSql}
                        className="min-h-[44px] px-3 text-xs text-yellow-400 hover:text-yellow-300 font-bold flex items-center gap-1"
                      >
                        <span>📋</span>
                        <span>{sqlCopied ? 'Copied!' : 'Copy Code'}</span>
                      </button>
                    </div>
                    <pre className="max-h-80 overflow-y-auto overflow-x-auto bg-slate-950/80 border border-white/10 rounded-2xl p-4 text-[11px] font-mono text-emerald-300 select-all leading-relaxed whitespace-pre-wrap break-all">
                      {SUPABASE_MASTER_SQL_SCHEMA}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* Database & Backend Connectivity Reference Card */}
            <div className="p-4 sm:p-8 bg-slate-50 border-2 border-slate-200 rounded-3xl">
              <h5 className="font-black text-blue-900 uppercase text-xs tracking-widest mb-2 flex items-center gap-2">
                <span>🔌</span>
                <span>Backend Database Transition Notice</span>
              </h5>
              <p className="text-slate-600 text-xs leading-relaxed break-words whitespace-normal">
                All downloaded files match the SQL schema defined in <code className="px-2 py-0.5 bg-white border border-slate-200 rounded font-mono text-blue-900 break-all">services/backendConnector.ts</code>. You can import these CSVs or JSON directly into PostgreSQL, MySQL, Supabase, or SQLite once the server backend is connected.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'delegations' && (
          <AdminStaffDelegationManager
            teachers={teachers}
            delegations={timedStaffDelegations}
            onGrantDelegation={onGrantStaffDelegation || (() => {})}
            onRevokeDelegation={onRevokeStaffDelegation || (() => {})}
            currentUser={activeStaffName || 'School Admin'}
          />
        )}

        {activeTab === 'pageAccess' && (
          <UserPageAccessManager
            accessState={userPagesAccess || {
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
            }}
            onUpdateAccessState={onUpdateUserPagesAccess || (() => {})}
          />
        )}

        {activeTab === 'gradingCriteria' && (
          <AdminGradingCriteriaManager
            criteria={gradingCriteria || []}
            onSaveCriteria={onSaveGradingCriteria || (() => {})}
          />
        )}

        {activeTab === 'directGrading' && (
          <AdminDirectGradeEntry
            students={students}
            results={results}
            courses={courses}
            activeTerm={activeTerm}
            gradingCriteria={gradingCriteria}
            onSaveResult={onSaveResult}
            onDeleteResult={onDeleteResult}
            onBatchSaveResults={onBatchSaveResults}
          />
        )}

        {activeTab === 'examTimetable' && (
          <AdminExamTimetableSpreadsheet
            examTimetables={examTimetables}
            courses={courses}
            activeTerm={activeTerm}
            adminName={activeStaffName || 'School Administrator'}
            onSaveExamTimetable={(tt) => onSaveExamTimetable?.(tt)}
            onDeleteExamTimetable={onDeleteExamTimetable}
          />
        )}

        {activeTab === 'cbt' && (
          <AdminCbtManager
            exams={cbtExams}
            attempts={cbtAttempts}
            adminName={activeStaffName || 'School Administrator'}
            onSaveExam={async (exam): Promise<{ ok: boolean; error?: string }> => {
              if (onSaveCbtExam) {
                const res = await onSaveCbtExam(exam);
                if (res && typeof res === 'object' && 'ok' in res) {
                  return res;
                }
              }
              return { ok: true };
            }}
            onDeleteExam={(examId) => onDeleteCbtExam?.(examId)}
            onLaunchExam={(examId) => onLaunchCbtExam?.(examId)}
          />
        )}
        </div>
      </div>

      {/* Edit Staff Role & Subject/Class Assignment Modal */}
      {editingTeacherForAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl sm:rounded-[2.5rem] max-w-2xl w-full p-4 sm:p-8 shadow-2xl border-2 border-blue-900/20 max-h-[92vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xl">✏️</span>
                  <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words whitespace-normal">
                    Modify Staff Assignment
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-bold mt-1 break-words whitespace-normal">
                  Editing assignment for <strong className="text-blue-900">{editingTeacherForAssignment.username}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeacherForAssignment(null)}
                className="min-w-[44px] min-h-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center font-black transition-all shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTeacherAssignment} className="space-y-6">
              {/* Assignment Role Choice */}
              <div className="space-y-2">
                <label className="text-xs font-black text-blue-900 uppercase tracking-widest block">
                  Select Assignment Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditAssignmentRole('class_teacher')}
                    className={`min-h-[56px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                      editAssignmentRole === 'class_teacher'
                        ? 'bg-blue-900 text-yellow-400 border-blue-900 shadow-md'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-lg">🏫</span>
                    <span className="text-xs font-black uppercase break-words whitespace-normal">Class Teacher</span>
                    <span className={`text-[10px] font-bold ${editAssignmentRole === 'class_teacher' ? 'text-yellow-200' : 'text-slate-400'}`}>Assign Class</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditAssignmentRole('subject_teacher')}
                    className={`min-h-[56px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                      editAssignmentRole === 'subject_teacher'
                        ? 'bg-indigo-900 text-yellow-400 border-indigo-900 shadow-md'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-lg">📚</span>
                    <span className="text-xs font-black uppercase break-words whitespace-normal">Subject Teacher</span>
                    <span className={`text-[10px] font-bold ${editAssignmentRole === 'subject_teacher' ? 'text-yellow-200' : 'text-slate-400'}`}>Assign Subject</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEditAssignmentRole('both')}
                    className={`min-h-[56px] p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1 ${
                      editAssignmentRole === 'both'
                        ? 'bg-purple-900 text-yellow-400 border-purple-900 shadow-md'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-lg">🌟</span>
                    <span className="text-xs font-black uppercase break-words whitespace-normal">Both (Dual)</span>
                    <span className={`text-[10px] font-bold ${editAssignmentRole === 'both' ? 'text-yellow-200' : 'text-slate-400'}`}>Class & Subj</span>
                  </button>
                </div>
              </div>

              {/* Designated Class Teacher Dropdown */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="text-xs font-black text-blue-950 uppercase tracking-wider block">
                  Designated Class Teacher (e.g. JSS 1)
                </label>
                <p className="text-[11px] text-slate-500 font-medium break-words whitespace-normal">Designate the specific class where this staff is the primary Class Teacher / Form Tutor:</p>
                <select
                  value={editClassTeacherGrade}
                  onChange={(e) => setEditClassTeacherGrade(e.target.value as GradeLevel | '')}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border-2 border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:border-blue-900"
                >
                  <option value="">-- None / Subject Specialist Only --</option>
                  {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => (
                    <option key={`edit-ct-${lvl}`} value={lvl}>{lvl}</option>
                  ))}
                </select>
              </div>

              {/* All Classes Taught */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <label className="text-xs font-black text-slate-600 uppercase tracking-widest block break-words whitespace-normal">
                    Classes Taught (e.g. JSS 1, JSS 2, JSS 3, SS 1, SS 2) ({editAssignedGrades.length} selected)
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditAssignedGrades(GRADE_GROUPS.flatMap(g => g.levels) as GradeLevel[])}
                      className="min-h-[36px] px-2 text-[10px] font-black text-blue-900 hover:underline uppercase"
                    >
                      All Classes
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setEditAssignedGrades([])}
                      className="min-h-[36px] px-2 text-[10px] font-black text-red-600 hover:underline uppercase"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  {GRADE_GROUPS.flatMap(g => g.levels).map(lvl => {
                    const isSelected = editAssignedGrades.includes(lvl as GradeLevel);
                    return (
                      <button
                        type="button"
                        key={lvl}
                        onClick={() => toggleEditGrade(lvl as GradeLevel)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                          isSelected 
                            ? 'bg-blue-900 text-yellow-400 border border-blue-900 shadow-sm' 
                            : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {isSelected ? '✓ ' : ''}{lvl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assigned Subjects */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <label className="text-xs font-black text-indigo-950 uppercase tracking-widest block break-words whitespace-normal">
                    Assigned Subjects (e.g. CRS, Yoruba) ({editAssignedSubjects.length} selected)
                  </label>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditAssignedSubjects([...STANDARD_SUBJECTS])}
                        className="min-h-[36px] px-2 text-[10px] font-black text-indigo-900 hover:underline uppercase"
                      >
                        All Standard
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setEditAssignedSubjects([])}
                        className="min-h-[36px] px-2 text-[10px] font-black text-red-600 hover:underline uppercase"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-3 bg-slate-50 rounded-2xl border border-slate-200">
                    {STANDARD_SUBJECTS.map(subj => {
                      const isSelected = editAssignedSubjects.includes(subj);
                      return (
                        <button
                          type="button"
                          key={subj}
                          onClick={() => toggleEditSubject(subj)}
                          className={`min-h-[44px] px-3 py-2 rounded-xl text-[10px] font-black uppercase transition-all ${
                            isSelected
                              ? 'bg-indigo-900 text-yellow-400 border border-indigo-900 shadow-sm'
                              : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {isSelected ? '✓ ' : ''}{subj}
                        </button>
                      );
                    })}
                    {editAssignedSubjects.filter(s => !STANDARD_SUBJECTS.includes(s)).map(customSubj => (
                      <button
                        type="button"
                        key={customSubj}
                        onClick={() => toggleEditSubject(customSubj)}
                        className="min-h-[44px] px-3 py-2 rounded-xl text-[10px] font-black uppercase bg-purple-900 text-yellow-300 border border-purple-900 shadow-sm"
                      >
                        ✓ {customSubj} ✕
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={editCustomSubject}
                      onChange={(e) => setEditCustomSubject(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddEditCustomSubject(); } }}
                      placeholder="Add custom subject (e.g. French, Phonics)..."
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-medium outline-none focus:border-indigo-900"
                    />
                    <button
                      type="button"
                      onClick={handleAddEditCustomSubject}
                      className="min-h-[44px] px-4 py-2 bg-indigo-900 text-yellow-400 text-xs font-black rounded-xl hover:bg-indigo-800 shrink-0"
                    >
                      + Add Subject
                    </button>
                  </div>
                </div>

              {/* Student Creation Permission */}
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200">
                <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editCanCreateStudents}
                    onChange={(e) => setEditCanCreateStudents(e.target.checked)}
                    className="mt-1 w-5 h-5 rounded text-blue-900 border-slate-300 focus:ring-blue-900 shrink-0"
                  />
                  <div>
                    <span className="text-xs font-black text-blue-950 uppercase tracking-wider block">
                      Allow Teacher to Open Pupil Accounts
                    </span>
                    <p className="text-[11px] text-amber-900 leading-snug mt-0.5 break-words whitespace-normal">
                      Teacher will be permitted to register new pupils strictly for their assigned class(es).
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingTeacherForAssignment(null)}
                  className="min-h-[44px] px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs uppercase tracking-wider rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-6 py-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all"
                >
                  Save Assignment Changes →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supabase Master SQL & Realtime Configuration Viewer Modal */}
      <RealtimeSqlViewerModal
        isOpen={showSqlModal}
        onClose={() => setShowSqlModal(false)}
        initialTab={sqlModalTab}
      />

      {/* Proph External App Database Audit Modal (Admin Unique ID: pro01) */}
      <ProphDatabaseAuditorModal
        isOpen={showProphModal}
        onClose={() => setShowProphModal(false)}
        appState={{
          fees,
          applications,
          announcements,
          teachers,
          results,
          courses,
          attendance,
          studentAccounts: students,
          parents,
          payments,
          academicCalendar: calendar,
          resultPublishRequests,
          timedStaffDelegations,
          userPagesAccess
        }}
      />

      {/* Dedicated Proprietor Admin App Download Modal */}
      <DedicatedAppInstallModal
        isOpen={showAdminAppDownloadModal}
        onClose={() => setShowAdminAppDownloadModal(false)}
        role="admin"
      />

      {/* Student ID Card Generation & NIN/Photo Modal */}
      {selectedStudentForIDCard && (
        <StudentIDCardModal
          student={selectedStudentForIDCard}
          isOpen={!!selectedStudentForIDCard}
          onClose={() => setSelectedStudentForIDCard(null)}
          onUpdateStudent={onUpdateStudent}
          isAdmin={true}
        />
      )}
    </div>
  );
};
