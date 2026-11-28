
import React, { useState, useEffect } from 'react';
import { Course, StudentResult, GradeLevel, StudentAccount, AttendanceRecord, StaffPagePermission, ALL_STAFF_PAGES, Announcement, ResultPublishRequest, TimedStaffDelegation, AdminSectionKey, ALL_ADMIN_SECTIONS, ClassTimetable, ExamTimetable, ParentStaffMessage, ParentAccount, TeacherAssignmentRole, GradingCriterion } from '../types';
import { GRADE_GROUPS, getNextGradeLevel, expandLegacySssGradesList, SSS_STREAMS, SssStream } from '../constants';
import { AttendanceCameraScanner } from './AttendanceCameraScanner';
import { StandardReportCard } from './StandardReportCard';
import { computeClassRankings, computeSubjectRankings, formatOrdinal } from '../utils/ranking';
import { ClassTimetableManager } from './ClassTimetableManager';
import { AcademicTrendsWidget } from './AcademicTrendsWidget';
import { DedicatedAppInstallModal } from './DedicatedAppInstallModal';
import { generateSecureTempPassword } from '../utils/authSecurity';
import { StaffBatchMarksheet } from './StaffBatchMarksheet';
import { StaffMasterBroadsheet } from './StaffMasterBroadsheet';
import { getTimetableSubjectsForGrade, getTimetableSubjectsForGrades, normalizeCourseName } from '../utils/courseUtils';

interface TeacherDashboardProps {
  username: string;
  assignedGrades: GradeLevel[];
  assignmentRole?: TeacherAssignmentRole;
  assignedSubjects?: string[];
  allStudents: StudentAccount[];
  courses: Course[];
  results: StudentResult[];
  attendance: AttendanceRecord[];
  currentTerm?: string;
  calendar?: string;
  announcements?: Announcement[];
  allowedPages?: StaffPagePermission[];
  resultPublishRequests?: ResultPublishRequest[];
  timedStaffDelegations?: TimedStaffDelegation[];
  timetables?: ClassTimetable[];
  examTimetables?: ExamTimetable[];
  parentMessages?: ParentStaffMessage[];
  parents?: ParentAccount[];
  onOpenAdminDelegation?: (sectionKey?: AdminSectionKey) => void;
  onAddCourse: (name: string, grade: GradeLevel, description: string) => void;
  onDuplicateCourse?: (courseId: string, targetGrades: GradeLevel[]) => void;
  onAddResult: (result: Omit<StudentResult, 'id' | 'date' | 'teacherName'>) => void;
  onBatchSaveResults?: (results: StudentResult[]) => void;
  onMarkAttendance: (studentId: string, term?: string) => boolean;
  onBatchMarkAttendance?: (records: { studentId: string; date: string; term: string; markedBy: string }[]) => void;
  onShiftStudent: (studentId: string) => void;
  onBatchShiftStudents?: (studentIds: string[]) => void;
  onSaveTimetable?: (timetable: ClassTimetable) => void;
  onRequestPublishResults?: (grade: GradeLevel, term: string, subject?: string) => void;
  onSendResultsToPupils?: (grade: GradeLevel, term: string) => void;
  onSendParentMessage?: (msg: Omit<ParentStaffMessage, 'id' | 'timestamp'>) => void;
  onOpenParentMessaging?: () => void;
  canCreateStudents?: boolean;
  onAddStudent?: (student: StudentAccount) => void;
  onAddParentAccount?: (parent: ParentAccount) => void;
  onUpdateStudent?: (studentId: string, updates: Partial<StudentAccount>) => void;
  gradingCriteria?: GradingCriterion[];
  initialTab?: string;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  username,
  assignedGrades = [],
  assignmentRole = 'class_teacher',
  assignedSubjects = [],
  allStudents,
  courses,
  results,
  attendance,
  currentTerm = 'First Term',
  calendar,
  announcements = [],
  allowedPages,
  resultPublishRequests = [],
  timedStaffDelegations = [],
  timetables = [],
  examTimetables = [],
  parentMessages = [],
  parents = [],
  canCreateStudents = false,
  onAddStudent,
  onAddParentAccount,
  onUpdateStudent,
  onOpenAdminDelegation,
  onAddCourse,
  onDuplicateCourse,
  onAddResult,
  onBatchSaveResults,
  onMarkAttendance,
  onBatchMarkAttendance,
  onShiftStudent,
  onBatchShiftStudents,
  onSaveTimetable,
  onRequestPublishResults,
  onSendResultsToPupils,
  onSendParentMessage,
  onOpenParentMessaging,
  gradingCriteria,
  initialTab
}) => {
  const [delegationNow, setDelegationNow] = useState<Date>(new Date());
  const [parentReplyText, setParentReplyText] = useState<{ [msgId: string]: string }>({});

  useEffect(() => {
    const timer = setInterval(() => {
      setDelegationNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const activeDelegation = (timedStaffDelegations || []).find(
    d => d.teacherUsername === username && d.status === 'active' && new Date(d.expiresAt).getTime() > delegationNow.getTime()
  );

  // Determine available tabs based on admin-configured page permissions
  const availableTabs = ALL_STAFF_PAGES.filter(p => !allowedPages || allowedPages.includes(p.id));
  const defaultTab = (initialTab as any) || availableTabs[0]?.id || 'overview';
  const [activeTab, setActiveTab] = useState<'overview' | 'courses' | 'students' | 'grading' | 'attendance' | 'attendanceScanning' | 'termStats' | 'timetable' | 'parentMessages'>(defaultTab as any);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id as any);
    }
  }, [allowedPages, availableTabs.length]);

  // Staff assignment & role calculation (always standalone SSS streams — never combined Commerce & Arts)
  const standaloneAssignedGrades: GradeLevel[] = expandLegacySssGradesList(assignedGrades || []);
  const isPureSubjectTeacher = assignmentRole === 'subject_teacher';
  const hasAssignedGrades = Boolean(standaloneAssignedGrades && standaloneAssignedGrades.length > 0);
  
  // Pure Subject teachers without explicit class limit can grade across all classes
  const authorizedGrades: GradeLevel[] = hasAssignedGrades 
    ? standaloneAssignedGrades 
    : (isPureSubjectTeacher ? (GRADE_GROUPS.flatMap(g => g.levels) as GradeLevel[]) : []);
  
  // Only students belonging to the staff's authorized classes
  const staffStudents = (hasAssignedGrades || isPureSubjectTeacher)
    ? (hasAssignedGrades ? allStudents.filter(s => standaloneAssignedGrades.includes(s.grade)) : allStudents)
    : [];
  
  // Course form state
  const [courseName, setCourseName] = useState('');
  const [courseGrade, setCourseGrade] = useState<GradeLevel>(authorizedGrades[0] || ('Primary 1' as GradeLevel));
  const [courseDesc, setCourseDesc] = useState('');

  // Course duplication state for teachers
  const [duplicateCourseId, setDuplicateCourseId] = useState<string | null>(null);
  const [targetDuplicateGrades, setTargetDuplicateGrades] = useState<GradeLevel[]>([]);

  // Grading Layout Mode: 'batch_sheet' (Single Subject Sheet), 'broadsheet' (Multi-Subject Master Spreadsheet), 'single_entry' (Single Pupil)
  const [gradingLayoutMode, setGradingLayoutMode] = useState<'batch_sheet' | 'broadsheet' | 'single_entry'>('batch_sheet');

  // Grading form state with CA (40%), Exam (60%), and Total (100%)
  const [gradeClassFilter, setGradeClassFilter] = useState<string>(authorizedGrades[0] || 'all');
  const [staffGradingMode, setStaffGradingMode] = useState<'both' | 'test_only' | 'exam_only'>('both');
  const [selectedStudent, setSelectedStudent] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [caScore, setCaScore] = useState<number>(0);
  const [examScore, setExamScore] = useState<number>(0);
  const [totalScore, setTotalScore] = useState<number>(0);
  const [term, setTerm] = useState<string>(currentTerm || 'First Term');
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  // Scanner status & Term state
  const [scannerTerm, setScannerTerm] = useState<string>('First Term');
  const [previewStudentReport, setPreviewStudentReport] = useState<StudentAccount | null>(null);

  // Attendance Sub-Mode: 'checklist' (Roll Call by Names) vs 'scanner' (QR Camera)
  const [attendanceMode, setAttendanceMode] = useState<'checklist' | 'scanner'>('checklist');
  const [checklistClass, setChecklistClass] = useState<GradeLevel>(authorizedGrades[0] || ('Basic 1' as GradeLevel));

  // Sync state if assigned classes change
  useEffect(() => {
    if (authorizedGrades.length > 0) {
      if (!authorizedGrades.includes(checklistClass)) {
        setChecklistClass(authorizedGrades[0]);
      }
      if (gradeClassFilter !== 'all' && !authorizedGrades.includes(gradeClassFilter as GradeLevel)) {
        setGradeClassFilter(authorizedGrades[0]);
      }
    }
  }, [assignedGrades]);
  const [checklistDate, setChecklistDate] = useState<string>(() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [checklistTerm, setChecklistTerm] = useState<string>('First Term');
  const [checkedStudentIds, setCheckedStudentIds] = useState<string[]>([]);
  const [attendanceSubmitSuccess, setAttendanceSubmitSuccess] = useState<string | null>(null);
  const [isSubmittingAttendance, setIsSubmittingAttendance] = useState(false);

  // Class Teacher Student Registration State (Admin delegated permission)
  const [showAddStudentForm, setShowAddStudentForm] = useState(false);
  const [newPupilName, setNewPupilName] = useState('');
  const teacherBaseClassOptions = React.useMemo(() => {
    const opts: string[] = [];
    authorizedGrades.forEach(g => {
      const m = (g || '').trim().match(/^sss?\s*([1-3])\s*(?:\(.+\))?$/i);
      const base = m ? `SS ${m[1]}` : g;
      if (!opts.includes(base)) opts.push(base);
    });
    return opts;
  }, [authorizedGrades]);
  const initialTeacherBase = teacherBaseClassOptions[0] || 'Primary 1';
  const [newPupilBaseClass, setNewPupilBaseClass] = useState<string>(initialTeacherBase);
  const [newPupilSssStream, setNewPupilSssStream] = useState<SssStream | ''>('');
  const isTeacherSssBaseSelected = /^SS\s+[1-3]$/i.test(newPupilBaseClass);
  const newPupilGrade: GradeLevel = (
    isTeacherSssBaseSelected
      ? (newPupilSssStream ? `${newPupilBaseClass} (${newPupilSssStream})` : newPupilBaseClass)
      : newPupilBaseClass
  ) as GradeLevel;
  const [newPupilFormError, setNewPupilFormError] = useState('');
  const [newPupilParentEmail, setNewPupilParentEmail] = useState('');
  const [newPupilParentPhone, setNewPupilParentPhone] = useState('');
  const [newPupilParentName, setNewPupilParentName] = useState('');
  const [newPupilParentRelationship, setNewPupilParentRelationship] = useState<'Father' | 'Mother' | 'Guardian' | 'Other'>('Mother');
  const [newPupilGender, setNewPupilGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [newPupilAdmissionYear, setNewPupilAdmissionYear] = useState<number>(new Date().getFullYear());
  const [newPupilPassword, setNewPupilPassword] = useState('');
  const [showNewPupilPassword, setShowNewPupilPassword] = useState(false);
  const [createParentWithPupil, setCreateParentWithPupil] = useState(true);
  const [showStaffAppDownloadModal, setShowStaffAppDownloadModal] = useState(false);
  const [lastEnrollmentSuccess, setLastEnrollmentSuccess] = useState<{
    student: StudentAccount;
    parent?: ParentAccount;
    tempStudentPass?: string;
    tempParentPass?: string;
  } | null>(null);

  useEffect(() => {
    if (teacherBaseClassOptions.length > 0 && !teacherBaseClassOptions.includes(newPupilBaseClass)) {
      setNewPupilBaseClass(teacherBaseClassOptions[0]);
      setNewPupilSssStream('');
    }
  }, [teacherBaseClassOptions]);

  const handleTeacherCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setNewPupilFormError('');
    if (!newPupilName.trim()) {
      setNewPupilFormError("Please enter the pupil's full name.");
      return;
    }
    if (isTeacherSssBaseSelected && !newPupilSssStream) {
      setNewPupilFormError(`Please select whether this ${newPupilBaseClass} student is in Science, Art, or Commercial.`);
      return;
    }
    if (!authorizedGrades.includes(newPupilGrade)) {
      setNewPupilFormError(`Access Restricted: You are only authorized to register students for your assigned class (${authorizedGrades.join(', ')}).`);
      return;
    }

    const cleanName = newPupilName.trim();
    const initials = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const studentId = `GHS-${newPupilGrade.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const studentEmail = `${initials}.${Math.floor(100 + Math.random() * 900)}@godshand.edu.ng`;
    // Explicit alphanumeric password entered by teacher or securely generated if blank
    const studentPassword = newPupilPassword.trim() || generateSecureTempPassword();

    let tempParentPass: string | undefined = undefined;
    let parentAccount: ParentAccount | undefined = undefined;
    if (createParentWithPupil && (newPupilParentName.trim() || newPupilParentPhone.trim() || newPupilParentEmail.trim())) {
      const parentId = `PAR-${Math.floor(1000 + Math.random() * 9000)}`;
      const pEmail = newPupilParentEmail.trim() || `${initials}.parent@godshand.edu.ng`;
      tempParentPass = generateSecureTempPassword();
      parentAccount = {
        id: parentId,
        fullName: newPupilParentName.trim() || `${cleanName}'s Parent`,
        email: pEmail,
        phone: newPupilParentPhone.trim() || '08000000000',
        password: tempParentPass,
        relationship: newPupilParentRelationship,
        childrenStudentIds: [studentId],
        createdAt: new Date().toISOString()
      };
      onAddParentAccount?.(parentAccount);
    }

    const newStudent: StudentAccount = {
      id: studentId,
      name: cleanName,
      grade: newPupilGrade,
      email: studentEmail,
      password: studentPassword,
      entryAllowed: true,
      activeTerm: currentTerm,
      qrCodeVersion: 1,
      admissionYear: newPupilAdmissionYear,
      createdAt: new Date().toISOString(),
      parentEmail: parentAccount ? parentAccount.email : (newPupilParentEmail.trim() || undefined),
      parentId: parentAccount ? parentAccount.id : undefined,
      gender: newPupilGender
    };

    onAddStudent?.(newStudent);
    setLastEnrollmentSuccess({ student: newStudent, parent: parentAccount, tempStudentPass: studentPassword, tempParentPass });
    setNewPupilName('');
    setNewPupilParentEmail('');
    setNewPupilParentPhone('');
    setNewPupilParentName('');
    setNewPupilPassword('');
    setNewPupilSssStream('');
    setNewPupilFormError('');
    setShowAddStudentForm(false);
  };

  // Students in selected checklist class
  const [checklistSearch, setChecklistSearch] = useState<string>('');
  const checklistClassStudents = allStudents.filter(s => s.grade === checklistClass);
  const displayedChecklistStudents = checklistClassStudents.filter(s => 
    s.name.toLowerCase().includes(checklistSearch.toLowerCase()) || 
    s.id.toLowerCase().includes(checklistSearch.toLowerCase())
  );

  // Synchronize checkedStudentIds with attendance state when class, date, or term changes
  useEffect(() => {
    if (!checklistDate) return;
    const [y, m, d] = checklistDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const localeDate = dateObj.toLocaleDateString();

    const alreadyPresentSet = new Set(
      attendance
        .filter(a => (a.date === localeDate || a.date === checklistDate) && (a.term === checklistTerm || (!a.term && checklistTerm === 'First Term')))
        .map(a => a.studentId)
    );

    const classStudentIds = checklistClassStudents.map(s => s.id);
    const presentInClass = classStudentIds.filter(id => alreadyPresentSet.has(id));
    setCheckedStudentIds(presentInClass);
  }, [checklistClass, checklistDate, checklistTerm, attendance, checklistClassStudents.length]);

  const toggleStudentCheck = (studentId: string) => {
    setCheckedStudentIds(prev => 
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
    setAttendanceSubmitSuccess(null);
  };

  const handleSelectAllPresent = () => {
    setCheckedStudentIds(checklistClassStudents.map(s => s.id));
    setAttendanceSubmitSuccess(null);
  };

  const handleDeselectAll = () => {
    setCheckedStudentIds([]);
    setAttendanceSubmitSuccess(null);
  };

  const handleSubmitChecklistAttendance = () => {
    if (checklistClassStudents.length === 0) return;
    if (!hasAssignedGrades || !standaloneAssignedGrades.includes(checklistClass)) {
      alert(`Access Restricted: Staff members can only mark attendance for their assigned class (${standaloneAssignedGrades.join(', ') || 'No assigned class'}).`);
      return;
    }
    setIsSubmittingAttendance(true);

    const [y, m, d] = checklistDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const localeDate = dateObj.toLocaleDateString();

    const recordsToSubmit = checkedStudentIds.map(studentId => ({
      studentId,
      date: localeDate,
      term: checklistTerm,
      markedBy: `${username} (Roll Call Checklist)`
    }));

    if (onBatchMarkAttendance) {
      onBatchMarkAttendance(recordsToSubmit);
    } else {
      recordsToSubmit.forEach(rec => {
        onMarkAttendance(rec.studentId, rec.term);
      });
    }

    setTimeout(() => {
      setIsSubmittingAttendance(false);
      setAttendanceSubmitSuccess(
        `✓ Daily attendance successfully submitted! ${checkedStudentIds.length} of ${checklistClassStudents.length} pupils in ${checklistClass} marked Present for ${localeDate} (${checklistTerm}).`
      );
    }, 250);
  };

  // Filter students strictly according to staff assigned classes
  const filteredStudents = gradeClassFilter === 'all' 
    ? staffStudents 
    : staffStudents.filter(s => s.grade === gradeClassFilter);
  const myResults = results.filter(r => r.teacherName === username);
  const today = new Date().toLocaleDateString();
  const presentToday = attendance.filter(a => a.date === today && filteredStudents.some(s => s.id === a.studentId));

  // Subjects strictly sourced from the class/exam timetable for this staff member's assigned class(es)
  const timetableCoursesList = getTimetableSubjectsForGrades(
    authorizedGrades,
    examTimetables,
    timetables,
    currentTerm
  );

  const courseGradeTimetableSubjects = getTimetableSubjectsForGrade(
    courseGrade,
    examTimetables,
    timetables,
    currentTerm
  );

  // Keep courseName synced to subjects present in the timetable for courseGrade
  useEffect(() => {
    if (courseGradeTimetableSubjects.length === 0) {
      if (courseName !== '') setCourseName('');
      return;
    }
    const isValid = courseGradeTimetableSubjects.some(
      s => s.toLowerCase() === courseName.trim().toLowerCase()
    );
    if (!isValid) {
      setCourseName(courseGradeTimetableSubjects[0]);
    }
  }, [courseGrade, examTimetables, timetables, currentTerm]);

  // Single Pupil Form: strictly subjects in the timetable for the selected pupil's class (or selected class filter)
  const selectedPupilForGrading = allStudents.find(s => s.id === selectedStudent);
  const singleEntryTargetGrade =
    selectedPupilForGrading?.grade || (gradeClassFilter !== 'all' ? gradeClassFilter : '');
  const singleEntryTimetableSubjects: string[] = singleEntryTargetGrade
    ? getTimetableSubjectsForGrade(singleEntryTargetGrade, examTimetables, timetables, term)
    : getTimetableSubjectsForGrades(authorizedGrades, examTimetables, timetables, term).map(s => s.name);

  useEffect(() => {
    if (singleEntryTimetableSubjects.length === 0) {
      if (selectedSubject !== '') setSelectedSubject('');
      return;
    }
    if (selectedSubject && !singleEntryTimetableSubjects.some(s => s.toLowerCase() === selectedSubject.trim().toLowerCase())) {
      setSelectedSubject(singleEntryTimetableSubjects[0]);
    }
  }, [singleEntryTargetGrade, term, examTimetables, timetables]);

  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseName) return;
    const cleanName = normalizeCourseName(courseName);
    if (!courseGradeTimetableSubjects.some(s => s.toLowerCase() === cleanName.toLowerCase())) {
      alert(`"${cleanName}" is not in the timetable for ${courseGrade}. Only timetable subjects for each class can be added.`);
      return;
    }
    const alreadyExists = courses.some(
      c => c.grade === courseGrade && normalizeCourseName(c.name).toLowerCase() === cleanName.toLowerCase()
    );
    if (alreadyExists) {
      alert(`Subject "${cleanName}" is already registered for ${courseGrade}. Redundant duplicates are prevented.`);
      return;
    }
    onAddCourse(cleanName, courseGrade, courseDesc);
    setCourseDesc('');
    alert(`✓ Syllabus note for "${cleanName}" saved for ${courseGrade}!`);
  };

  const handleCaChange = (val: number) => {
    const num = isNaN(val) ? 0 : Math.max(0, Math.min(40, val));
    setCaScore(num);
    if (staffGradingMode === 'test_only') {
      setTotalScore(num);
    } else {
      setTotalScore(Math.min(100, Math.round((num + examScore) * 10) / 10));
    }
  };

  const handleExamChange = (val: number) => {
    const num = isNaN(val) ? 0 : Math.max(0, Math.min(60, val));
    setExamScore(num);
    if (staffGradingMode === 'exam_only') {
      setTotalScore(num);
    } else {
      setTotalScore(Math.min(100, Math.round((caScore + num) * 10) / 10));
    }
  };

  const handleTotalChange = (val: number) => {
    const num = isNaN(val) ? 0 : Math.max(0, Math.min(100, val));
    setTotalScore(num);
  };

  const handleAddGrade = (e: React.FormEvent) => {
    e.preventDefault();
    const student = allStudents.find(s => s.id === selectedStudent);
    const finalSubject = selectedSubject.trim();

    if (!student) {
      alert("Please select a student or pupil.");
      return;
    }

    // Strict class restriction check: Staff can ONLY grade the class assigned to them!
    if (!hasAssignedGrades || !standaloneAssignedGrades.includes(student.grade)) {
      alert(`Access Denied: As a staff member, you are only authorized to grade students in your assigned class(es): ${standaloneAssignedGrades.join(', ') || 'No assigned class'}.`);
      return;
    }

    if (!finalSubject) {
      alert("Please select a subject from the class timetable.");
      return;
    }

    const allowedForClass = getTimetableSubjectsForGrade(student.grade, examTimetables, timetables, term);
    if (
      allowedForClass.length > 0 &&
      !allowedForClass.some(s => s.toLowerCase() === normalizeCourseName(finalSubject).toLowerCase())
    ) {
      alert(`"${finalSubject}" is not listed in the timetable for ${student.grade}. Only timetable subjects for this class can be graded.`);
      return;
    }

    let effectiveCa = caScore;
    let effectiveExam = examScore;
    let calculatedTotal = parseFloat(totalScore.toString()) || 0;

    if (staffGradingMode === 'test_only') {
      effectiveExam = 0;
      calculatedTotal = effectiveCa;
    } else if (staffGradingMode === 'exam_only') {
      effectiveCa = 0;
      calculatedTotal = effectiveExam;
    } else {
      calculatedTotal = Math.round((effectiveCa + effectiveExam) * 10) / 10;
    }

    if (calculatedTotal < 0 || calculatedTotal > 100) {
      alert("Total score must be between 0 and 100.");
      return;
    }

    onAddResult({
      studentId: student.id,
      studentName: student.name,
      grade: student.grade,
      subject: finalSubject,
      caScore: effectiveCa,
      examScore: effectiveExam,
      score: calculatedTotal,
      term: term,
      session: '2025/2026 Academic Session',
      published: false
    });

    setCaScore(0);
    setExamScore(0);
    setTotalScore(0);
    
    if (staffGradingMode === 'test_only') {
      alert(`✓ Test / Continuous Assessment recorded for ${student.name} (${finalSubject})!\nTest Score: ${effectiveCa}/40 (Exam deferred/pending)`);
    } else if (staffGradingMode === 'exam_only') {
      alert(`✓ Examination mark recorded for ${student.name} (${finalSubject})!\nExam Score: ${effectiveExam}/60`);
    } else {
      alert(`✓ Full Assessment recorded for ${student.name} (${finalSubject})!\nTest (CA): ${effectiveCa}/40 • Exam: ${effectiveExam}/60 • Total: ${calculatedTotal}%`);
    }
  };

  // Active class for rankings and publication requests
  const activeClassForPublish: GradeLevel = (gradeClassFilter !== 'all' ? gradeClassFilter : (authorizedGrades[0] || 'Primary 1')) as GradeLevel;

  // Compute rankings for active class and term (positions 1st to last)
  const classRankingsMap = computeClassRankings(results, allStudents, activeClassForPublish, term);
  const classRankingsList = Array.from(classRankingsMap.values()).sort((a, b) => a.position - b.position);

  // Find latest publish request for active class and term
  const latestRequest = resultPublishRequests.find(
    req => req.grade === activeClassForPublish && req.term.toLowerCase() === term.toLowerCase()
  );

  const studentsInCurrentGrade = allStudents.filter(s => s.grade === activeClassForPublish);
  const resultsInCurrentGrade = results.filter(r => r.grade === activeClassForPublish && r.term.toLowerCase() === term.toLowerCase());

  const handleRequestPublish = (grade: GradeLevel, publishTerm: string) => {
    if (onRequestPublishResults) {
      onRequestPublishResults(grade, publishTerm);
      setPublishFeedback(`✓ Request dispatched to Administrator to allow publishing ${publishTerm} results to all pupils of ${grade}!`);
      setTimeout(() => setPublishFeedback(null), 6000);
    } else {
      alert(`Request dispatched to administrator for ${grade} (${publishTerm})!`);
    }
  };

  const handleSendToAllPupils = (grade: GradeLevel, publishTerm: string) => {
    if (onSendResultsToPupils) {
      onSendResultsToPupils(grade, publishTerm);
    }
    setPublishFeedback(`✓ Official ${publishTerm} results sent to all ${studentsInCurrentGrade.length} pupils of ${grade}!`);
    setTimeout(() => setPublishFeedback(null), 8000);
  };

  return (
    <div className="w-full max-w-full bg-white rounded-2xl sm:rounded-[2.5rem] shadow-2xl border-4 border-yellow-400">
      <div className="bg-blue-900 rounded-t-xl sm:rounded-t-[2.25rem] px-4 sm:px-8 md:px-10 py-6 sm:py-10 text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black font-serif break-words">Welcome, {username}</h2>
              {assignmentRole === 'subject_teacher' ? (
                <span className="px-3.5 py-1 bg-indigo-500 text-yellow-300 border border-indigo-400 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm">
                  📚 Subject Teacher
                </span>
              ) : assignmentRole === 'both' ? (
                <span className="px-3.5 py-1 bg-purple-600 text-yellow-300 border border-purple-400 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm">
                  🌟 Class & Subject Teacher
                </span>
              ) : (
                <span className="px-3.5 py-1 bg-blue-700 text-yellow-300 border border-blue-500 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm">
                  🏫 Class Teacher
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mt-3 items-center">
              {standaloneAssignedGrades.length > 0 && standaloneAssignedGrades.map(g => (
                <span key={g} className="px-3 py-1 bg-yellow-400 text-blue-900 rounded-lg text-[10px] font-black uppercase tracking-tighter shadow-md">
                  Class: {g}
                </span>
              ))}
              {assignedSubjects && assignedSubjects.length > 0 && assignedSubjects
                .filter(subj =>
                  timetableCoursesList.some(
                    tc => tc.name.toLowerCase() === normalizeCourseName(subj).toLowerCase()
                  )
                )
                .map(subj => (
                <span key={subj} className="px-3 py-1 bg-indigo-800 text-yellow-300 border border-indigo-600 rounded-lg text-[10px] font-black uppercase tracking-tighter shadow-md">
                  ★ Subject: {subj}
                </span>
              ))}
            </div>
            <p className="text-blue-200 font-bold uppercase text-xs tracking-wider sm:tracking-[0.2em] mt-3 break-words">Academic Staff Portal • God's Hand International Model School</p>
          </div>

          <button
            type="button"
            onClick={() => setShowStaffAppDownloadModal(true)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-xl active:scale-95 cursor-pointer border-2 border-yellow-500 self-start md:self-center shrink-0"
            title="Download Staff App to launch straight to Staff Desk next time"
          >
            <span>📲</span>
            <span>Download Staff App</span>
          </button>
        </div>
      </div>

      {/* Active Admin Delegation Banner */}
      {activeDelegation && (
        <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 p-4 sm:p-7 text-blue-950 border-b-4 border-yellow-600 shadow-inner">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl min-w-0">
              <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-blue-950 text-yellow-400 text-xs font-black uppercase tracking-wider shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                <span>Temporary Admin Access Granted</span>
                <span>•</span>
                <span>By: {activeDelegation.grantedBy}</span>
              </div>
              <h3 className="text-lg sm:text-2xl font-serif font-black tracking-tight break-words">
                Admin-Delegated Authority Active
              </h3>
              <p className="text-xs sm:text-sm font-bold text-blue-900/90 leading-snug break-words">
                You have been granted temporary administrative privileges to {activeDelegation.grantedSections.length} admin panel module{activeDelegation.grantedSections.length === 1 ? '' : 's'}. 
                {activeDelegation.purpose && ` Purpose: "${activeDelegation.purpose}".`}
              </p>

              {/* Granted Modules Chips */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeDelegation.grantedSections.map(secKey => {
                  const config = ALL_ADMIN_SECTIONS.find(s => s.id === secKey);
                  return (
                    <span
                      key={secKey}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 text-blue-950 text-xs font-black shadow-xs"
                    >
                      <span>{config?.icon || '⚙️'}</span>
                      <span>{config?.label || secKey}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 bg-white/95 p-4 rounded-2xl border-2 border-yellow-500/40 shadow-sm shrink-0">
              <div className="text-left sm:text-right pr-2">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">Time Remaining</span>
                <span className="font-mono text-xl sm:text-2xl font-black text-blue-950">
                  {(() => {
                    const diff = new Date(activeDelegation.expiresAt).getTime() - delegationNow.getTime();
                    if (diff <= 0) return '00m 00s';
                    const totalSec = Math.floor(diff / 1000);
                    const m = Math.floor(totalSec / 60);
                    const s = totalSec % 60;
                    const h = Math.floor(m / 60);
                    if (h > 0) return `${h}h ${m % 60}m ${s}s`;
                    return `${m}m ${s}s`;
                  })()}
                </span>
              </div>

              {onOpenAdminDelegation && (
                <button
                  type="button"
                  onClick={() => onOpenAdminDelegation()}
                  className="min-h-[44px] px-5 py-3 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg transition-all transform active:scale-95 flex items-center gap-2 border border-yellow-400"
                >
                  <span>🚀</span>
                  <span>Open Admin Panel</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {availableTabs.length > 0 ? (
        <div className="flex flex-col md:flex-row w-full max-w-full">
          {/* Mobile Top Module Header & Hamburger Drawer Trigger (<768px) */}
          <div className="md:hidden border-b-2 border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                Staff Academic Desk ({availableTabs.length})
              </span>
              <p className="text-xs sm:text-sm font-black text-blue-950 break-words whitespace-normal flex items-center gap-1.5">
                <span>{availableTabs.find(t => t.id === activeTab)?.icon}</span>
                <span>{availableTabs.find(t => t.id === activeTab)?.label || 'Staff Module'}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open Staff Modules Menu"
              className="min-h-[44px] px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-wider shadow-sm flex items-center gap-2 shrink-0"
            >
              <span className="text-base leading-none">☰</span>
              <span>Modules</span>
            </button>
          </div>

          {/* Mobile Hamburger Slide-Over Drawer (<768px) */}
          {mobileSidebarOpen && (
            <div className="fixed inset-0 z-50 md:hidden flex">
              <div
                className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
                onClick={() => setMobileSidebarOpen(false)}
              />
              <aside
                aria-label="Staff Modules Drawer"
                className="relative z-10 w-full max-w-xs bg-white h-full overflow-y-auto shadow-2xl border-r-2 border-blue-900/20 flex flex-col"
              >
                <div className="p-4 bg-blue-950 text-white flex items-center justify-between gap-3 sticky top-0 z-10">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-yellow-400">Staff Navigation</p>
                    <h4 className="font-serif font-black text-sm text-white break-words whitespace-normal">
                      {availableTabs.length} Assigned Modules
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSidebarOpen(false)}
                    aria-label="Close Staff Drawer"
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white font-black flex items-center justify-center shrink-0"
                  >
                    ✕
                  </button>
                </div>
                <nav className="p-3 flex flex-col gap-1.5 flex-1">
                  {availableTabs.map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id as any);
                        setMobileSidebarOpen(false);
                      }}
                      className={`min-h-[44px] w-full px-3.5 py-2.5 font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 rounded-xl break-words whitespace-normal text-left ${
                        activeTab === tab.id
                          ? 'text-blue-950 bg-yellow-400 border-2 border-blue-900 shadow-sm'
                          : 'text-slate-700 bg-slate-50 hover:text-blue-900 hover:bg-blue-50 border border-slate-200'
                      }`}
                    >
                      <span className="shrink-0">{tab.icon}</span>
                      <span className="break-words whitespace-normal">{tab.label}</span>
                    </button>
                  ))}
                </nav>
              </aside>
            </div>
          )}

          {/* Fixed / Sticky Side Navigation (Tablet & Desktop >=768px) */}
          <aside
            aria-label="Staff Sidebar Navigation"
            className="hidden md:flex md:flex-col md:w-64 lg:w-72 shrink-0 border-r-2 border-slate-200 bg-slate-50/90 md:sticky md:top-20 md:self-start md:max-h-[calc(100vh-5.5rem)] overflow-y-auto p-3 lg:p-4 gap-1.5"
          >
            <div className="px-2 py-2 mb-1 border-b border-slate-200">
              <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                Staff Academic Desk
              </span>
              <span className="text-xs font-black text-blue-950">
                {availableTabs.length} Assigned Modules
              </span>
            </div>
            {availableTabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`min-h-[44px] w-full px-3.5 py-2.5 font-black text-[11px] lg:text-xs uppercase tracking-wider transition-all flex items-center gap-2 rounded-xl break-words whitespace-normal text-left ${
                  activeTab === tab.id
                    ? 'text-blue-950 bg-yellow-400 border-2 border-blue-900 shadow-sm'
                    : 'text-slate-600 bg-white hover:text-blue-900 hover:bg-blue-50 border border-slate-200'
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="break-words whitespace-normal">{tab.label}</span>
              </button>
            ))}
          </aside>

          <div className="flex-1 min-w-0 p-3 sm:p-6 md:p-8 lg:p-10 overflow-x-hidden">
        {availableTabs.length === 0 && (
          <div className="py-16 text-center text-slate-400">
            <p className="text-sm font-bold">No active permissions assigned. Access will appear once granted by Admin.</p>
          </div>
        )}

        {availableTabs.some(t => t.id === 'overview') && activeTab === 'overview' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <div className="p-5 sm:p-8 bg-blue-50 rounded-3xl border-2 border-blue-100">
               <p className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-2">Students & Pupils</p>
               <p className="text-4xl sm:text-5xl font-black text-blue-900">{filteredStudents.length}</p>
            </div>
            <div className="p-5 sm:p-8 bg-green-50 rounded-3xl border-2 border-green-100">
               <p className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-2">Present Today</p>
               <p className="text-4xl sm:text-5xl font-black text-green-700">{presentToday.length}</p>
            </div>
            <div className="p-5 sm:p-8 bg-yellow-50 rounded-3xl border-2 border-yellow-100">
               <p className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-2 break-words whitespace-normal">
                 Timetable Subjects {authorizedGrades.length > 0 ? `(${authorizedGrades.join(', ')})` : ''}
               </p>
               <p className="text-4xl sm:text-5xl font-black text-blue-900">{timetableCoursesList.length}</p>
            </div>
            <div className="p-5 sm:p-8 bg-indigo-50 rounded-3xl border-2 border-indigo-100">
               <p className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-2">Results Uploaded</p>
               <p className="text-4xl sm:text-5xl font-black text-blue-900">{myResults.length}</p>
            </div>

            {/* Quick Pupil Promotion & Class Advancement Widget */}
            <div className="sm:col-span-2 lg:col-span-4 bg-gradient-to-r from-emerald-900 to-teal-950 text-white p-5 sm:p-8 rounded-3xl border-2 border-emerald-500/20 shadow-md">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-emerald-800/80 pb-4 mb-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-2xl shrink-0">🎓</span>
                    <h4 className="font-serif font-black text-yellow-400 text-lg sm:text-xl break-words">
                      Pupil Advancement & Next Class Promotion
                    </h4>
                  </div>
                  <p className="text-xs text-emerald-200 mt-0.5 break-words">
                    Move individual pupils or entire classes to the next academic grade level with 1-click.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('students')}
                  className="min-h-[44px] px-4 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-xs"
                >
                  View Full Registers & Promotion
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {authorizedGrades.map(g => {
                  const pupils = filteredStudents.filter(s => s.grade === g);
                  const nextG = getNextGradeLevel(g);
                  return (
                    <div key={g} className="bg-emerald-950/70 p-4 rounded-2xl border border-emerald-700/50 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-black text-white block uppercase tracking-wider">{g}</span>
                        <span className="text-[11px] text-emerald-300 font-bold">{pupils.length} Pupils enrolled</span>
                      </div>
                      {pupils.length > 0 && nextG ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Advance all ${pupils.length} pupils in ${g} to ${nextG}?`)) {
                              if (onBatchShiftStudents) {
                                onBatchShiftStudents(pupils.map(p => p.id));
                              } else {
                                pupils.forEach(p => onShiftStudent(p.id));
                              }
                              alert(`Successfully promoted ${pupils.length} pupils from ${g} to ${nextG}!`);
                            }
                          }}
                          className="min-h-[44px] px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase rounded-lg shadow-xs transition-all active:scale-95"
                          title={`Promote all ${g} pupils to ${nextG}`}
                        >
                          ➔ Next ({nextG})
                        </button>
                      ) : pupils.length > 0 ? (
                        <span className="text-[10px] text-emerald-300 font-bold">Graduating Class</span>
                      ) : (
                        <span className="text-[10px] text-emerald-400/60 italic">No pupils</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Academic Trends Recharts Visualization */}
            <div className="sm:col-span-2 lg:col-span-4">
              <AcademicTrendsWidget
                results={results}
                assignedGrades={assignedGrades}
                currentTerm={currentTerm}
                isStaffView={true}
              />
            </div>

            {/* Live Academic Calendar & Notices */}
            <div className="sm:col-span-2 lg:col-span-4 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 mt-2">
              <div className="lg:col-span-7 bg-white p-5 sm:p-8 rounded-3xl border-2 border-blue-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2.5 bg-yellow-400 text-blue-900 rounded-2xl text-xl shrink-0">📅</span>
                    <div className="min-w-0">
                      <h4 className="font-serif font-black text-blue-900 text-base sm:text-lg break-words">School Academic Calendar</h4>
                      <p className="text-xs text-slate-400 font-bold">Term Resumption, Breaks, and Exams</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-black uppercase shrink-0">
                    ● Realtime Live
                  </span>
                </div>
                {calendar ? (
                  <div className="p-4 sm:p-5 bg-slate-50 rounded-2xl font-mono text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed border border-slate-200">
                    {calendar}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 font-bold italic">No calendar posted yet.</p>
                )}
              </div>

              <div className="lg:col-span-5 bg-white p-5 sm:p-8 rounded-3xl border-2 border-blue-100 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2.5 bg-blue-900 text-yellow-400 rounded-2xl text-xl shrink-0">📢</span>
                    <div className="min-w-0">
                      <h4 className="font-serif font-black text-blue-900 text-base sm:text-lg break-words">Staff & School Bulletins</h4>
                      <p className="text-xs text-slate-400 font-bold">{announcements.length} Published</p>
                    </div>
                  </div>
                </div>
                {announcements.length === 0 ? (
                  <p className="text-xs text-slate-400 font-bold italic">No bulletins published.</p>
                ) : (
                  <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                    {announcements.map(ann => (
                      <div key={ann.id} className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-1">
                        <div className="flex flex-wrap justify-between items-start gap-2">
                          <h5 className="font-serif font-black text-blue-950 text-xs break-words">{ann.title}</h5>
                          <span className="text-[10px] text-slate-400 uppercase font-bold shrink-0">{ann.date}</span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap break-words">{ann.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="space-y-8">
            {/* Top Mode Switcher Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-100 pb-4">
              <div className="min-w-0">
                <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words">Staff Daily Attendance Portal</h3>
                <p className="text-xs text-slate-500 font-bold mt-1 break-words">
                  Mark daily student attendance either by roll call checklist or via student QR pass camera scanning.
                </p>
              </div>

              {/* Mode Toggle Tabs */}
              <div className="flex flex-wrap p-1.5 bg-slate-100 rounded-2xl border border-slate-200 gap-1">
                <button
                  type="button"
                  onClick={() => setAttendanceMode('checklist')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                    attendanceMode === 'checklist'
                      ? 'bg-blue-900 text-yellow-400 shadow-md'
                      : 'text-slate-600 hover:text-blue-950'
                  }`}
                >
                  <span>📋</span>
                  <span>Checklist Roll Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAttendanceMode('scanner')}
                  className={`min-h-[44px] px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                    attendanceMode === 'scanner'
                      ? 'bg-blue-900 text-yellow-400 shadow-md'
                      : 'text-slate-600 hover:text-blue-950'
                  }`}
                >
                  <span>📷</span>
                  <span>QR Camera Scanner</span>
                </button>
              </div>
            </div>

            {/* Attendance class assignment alert if unassigned */}
            {!hasAssignedGrades && (
              <div className="p-5 bg-amber-50 border-2 border-amber-300 rounded-3xl text-amber-950 flex items-center gap-3.5 shadow-sm">
                <span className="text-3xl">🔒</span>
                <div>
                  <h4 className="font-serif font-black text-sm uppercase">Assigned Class Required for Daily Attendance</h4>
                  <p className="text-xs text-amber-800 mt-0.5">
                    Staff members can only mark daily attendance for pupils in their assigned class. You currently have no class assigned to your staff account. Please contact the School Administrator to assign your class.
                  </p>
                </div>
              </div>
            )}

            {/* CHECKLIST ROLL CALL MODE */}
            {attendanceMode === 'checklist' && (
              <div className="space-y-6">
                {/* Roll Call Controls Bar */}
                <div className="bg-slate-50 border-2 border-slate-200 rounded-3xl p-6 shadow-xs space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                    {/* Select Class */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-blue-950 uppercase tracking-wider block">
                        Select Class / Grade
                      </label>
                      <select
                        value={checklistClass}
                        onChange={(e) => {
                          setChecklistClass(e.target.value as GradeLevel);
                          setAttendanceSubmitSuccess(null);
                        }}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-white border-2 border-slate-200 rounded-2xl font-black text-xs text-blue-950 outline-none focus:border-blue-900 transition-all"
                      >
                        {authorizedGrades.map(lvl => (
                          <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                      </select>
                    </div>

                    {/* Select Date */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <label className="text-xs font-black text-blue-950 uppercase tracking-wider block">
                          Attendance Date
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            const year = d.getFullYear();
                            const month = String(d.getMonth() + 1).padStart(2, '0');
                            const day = String(d.getDate()).padStart(2, '0');
                            setChecklistDate(`${year}-${month}-${day}`);
                          }}
                          className="min-h-[32px] px-2 text-[10px] font-black text-blue-700 hover:text-blue-900 uppercase underline"
                        >
                          Today
                        </button>
                      </div>
                      <input
                        type="date"
                        value={checklistDate}
                        onChange={(e) => {
                          setChecklistDate(e.target.value);
                          setAttendanceSubmitSuccess(null);
                        }}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-white border-2 border-slate-200 rounded-2xl font-black text-xs text-blue-950 outline-none focus:border-blue-900 transition-all"
                      />
                    </div>

                    {/* Academic Term */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-black text-blue-950 uppercase tracking-wider block">
                        Academic Term
                      </label>
                      <select
                        value={checklistTerm}
                        onChange={(e) => {
                          setChecklistTerm(e.target.value);
                          setAttendanceSubmitSuccess(null);
                        }}
                        className="w-full min-h-[44px] px-4 py-2.5 bg-white border-2 border-slate-200 rounded-2xl font-black text-xs text-blue-950 outline-none focus:border-blue-900 transition-all"
                      >
                        <option value="First Term">First Term</option>
                        <option value="Second Term">Second Term</option>
                        <option value="Third Term">Third Term</option>
                      </select>
                    </div>

                    {/* Quick Selection Helpers */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllPresent}
                        disabled={checklistClassStudents.length === 0}
                        className="min-h-[44px] flex-1 py-2.5 px-3 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-xs active:scale-95 disabled:opacity-40"
                      >
                        ✓ Mark All Present
                      </button>
                      <button
                        type="button"
                        onClick={handleDeselectAll}
                        disabled={checklistClassStudents.length === 0}
                        className="min-h-[44px] py-2.5 px-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-xs active:scale-95 disabled:opacity-40"
                        title="Clear checklist / Mark all absent"
                      >
                        ✕ Clear
                      </button>
                    </div>
                  </div>

                  {/* Summary Metric Counters */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200">
                    <div className="p-3 bg-white rounded-2xl border border-slate-200">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Class Roster</p>
                      <p className="text-xl font-black text-blue-950 mt-0.5">{checklistClassStudents.length} <span className="text-xs text-slate-400 font-bold">Enrolled</span></p>
                    </div>

                    <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200">
                      <p className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">Checked Present</p>
                      <p className="text-xl font-black text-emerald-700 mt-0.5">{checkedStudentIds.length} <span className="text-xs text-emerald-600 font-bold">Pupils</span></p>
                    </div>

                    <div className="p-3 bg-slate-100 rounded-2xl border border-slate-200">
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Marked Absent</p>
                      <p className="text-xl font-black text-slate-700 mt-0.5">{Math.max(0, checklistClassStudents.length - checkedStudentIds.length)} <span className="text-xs text-slate-400 font-bold">Pupils</span></p>
                    </div>

                    <div className="p-3 bg-blue-900 text-white rounded-2xl">
                      <p className="text-[10px] font-black text-yellow-400 uppercase tracking-wider">Attendance Rate</p>
                      <p className="text-xl font-black text-yellow-300 mt-0.5">
                        {checklistClassStudents.length > 0 
                          ? Math.round((checkedStudentIds.length / checklistClassStudents.length) * 100) 
                          : 0}%
                      </p>
                    </div>
                  </div>
                </div>

                {/* Success Banner */}
                {attendanceSubmitSuccess && (
                  <div className="p-4 sm:p-5 bg-emerald-50 border-2 border-emerald-300 text-emerald-950 rounded-3xl text-xs sm:text-sm font-black flex items-center justify-between gap-3 shadow-md animate-in fade-in">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-2xl shrink-0">🎉</span>
                      <span className="break-words">{attendanceSubmitSuccess}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttendanceSubmitSuccess(null)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-700 hover:text-emerald-950 font-black text-xs rounded-xl shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Interactive Checklist of Students */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 w-full sm:w-80 min-h-[44px] px-3.5 bg-white border-2 border-slate-200 rounded-2xl focus-within:border-blue-900 shadow-xs">
                      <span className="text-slate-400 text-xs shrink-0">🔍</span>
                      <input
                        type="text"
                        value={checklistSearch}
                        onChange={(e) => setChecklistSearch(e.target.value)}
                        placeholder="Search pupil by name or ID..."
                        className="w-full py-2 bg-transparent text-xs font-bold text-blue-950 outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                      <p className="text-xs font-black text-slate-500 uppercase tracking-wider hidden sm:block">
                        Click row, checkbox or button to mark Present
                      </p>
                      <span className="text-xs font-bold text-blue-900 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-100">
                        {checkedStudentIds.length} of {checklistClassStudents.length} Marked Present
                      </span>
                    </div>
                  </div>

                  {checklistClassStudents.length === 0 ? (
                    <div className="p-8 sm:p-16 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200">
                      <span className="text-4xl block mb-2">🧑‍🎓</span>
                      <p className="font-black text-blue-950 text-base">No students enrolled in {checklistClass} yet</p>
                      <p className="text-xs text-slate-400 mt-1 font-medium break-words">
                        Students added to this class will appear here automatically for morning attendance check-listing.
                      </p>
                    </div>
                  ) : displayedChecklistStudents.length === 0 ? (
                    <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border border-slate-200">
                      <p className="font-bold text-slate-500 text-sm break-words">No pupils match "{checklistSearch}" in {checklistClass}</p>
                      <button
                        type="button"
                        onClick={() => setChecklistSearch('')}
                        className="min-h-[44px] mt-2 px-4 text-xs font-black text-blue-900 underline uppercase"
                      >
                        Clear Search Filter
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {displayedChecklistStudents.map((student) => {
                        const isChecked = checkedStudentIds.includes(student.id);
                        return (
                          <div
                            key={student.id}
                            onClick={() => toggleStudentCheck(student.id)}
                            className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-wrap items-center justify-between gap-3 select-none ${
                              isChecked
                                ? 'bg-emerald-50/70 border-emerald-400 shadow-xs'
                                : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {/* Checkbox input */}
                              <div className="shrink-0 min-h-[44px] min-w-[32px] flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleStudentCheck(student.id)}
                                  className="w-5 h-5 rounded-md text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                                />
                              </div>

                              {/* Student Avatar */}
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm uppercase shrink-0 ${
                                isChecked ? 'bg-emerald-600 text-white' : 'bg-blue-900 text-yellow-300'
                              }`}>
                                {student.name.charAt(0)}
                              </div>

                              {/* Student Information */}
                              <div className="min-w-0 flex-1">
                                <p className="font-black text-blue-950 text-sm leading-snug break-words whitespace-normal">
                                  {student.name}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono font-bold break-all">
                                  ID: {student.id}
                                </p>
                              </div>
                            </div>

                            {/* Status & Quick Toggle Button */}
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleStudentCheck(student.id);
                                }}
                                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shadow-xs active:scale-95 flex items-center gap-1 ${
                                  isChecked
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'bg-slate-100 hover:bg-yellow-400 text-slate-700 hover:text-blue-950 border border-slate-200'
                                }`}
                              >
                                <span>{isChecked ? '✓ Present' : '+ Mark Present'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Prominent Submit Attendance Button */}
                <div className="p-5 sm:p-6 bg-blue-950 rounded-3xl border-4 border-yellow-400 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
                  <div className="min-w-0">
                    <h4 className="text-white font-black text-base font-serif flex items-center gap-2 break-words">
                      <span>📝</span>
                      <span>Ready to Submit Daily Attendance?</span>
                    </h4>
                    <p className="text-xs text-yellow-300 font-medium mt-0.5 break-words">
                      Submitting records daily presence for <strong className="text-white">{checkedStudentIds.length} pupils</strong> in <strong className="text-white">{checklistClass}</strong> on {checklistDate} ({checklistTerm}).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitChecklistAttendance}
                    disabled={isSubmittingAttendance || checklistClassStudents.length === 0}
                    className="min-h-[44px] w-full sm:w-auto px-6 sm:px-8 py-3.5 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl transition-all active:scale-[0.97] flex items-center justify-center gap-2 shrink-0 disabled:opacity-40"
                  >
                    <span>{isSubmittingAttendance ? '⏳' : '✓'}</span>
                    <span>{isSubmittingAttendance ? 'Submitting...' : `Submit Attendance (${checkedStudentIds.length} Present)`}</span>
                  </button>
                </div>
              </div>
            )}

            {/* QR CAMERA SCANNER MODE */}
            {attendanceMode === 'scanner' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
                  <button
                    type="button"
                    onClick={() => setAttendanceMode('checklist')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                  >
                    <span>←</span>
                    <span>Switch to Roll Call Checklist</span>
                  </button>
                </div>
                <AttendanceCameraScanner
                  students={staffStudents}
                  attendance={attendance}
                  activeTerm={currentTerm || scannerTerm}
                  onMarkAttendance={onMarkAttendance}
                  parents={parents}
                  scannerRole="staff"
                  currentUserName={username}
                  onClose={() => setAttendanceMode('checklist')}
                />
              </div>
            )}
          </div>
        )}

        {/* ATTENDANCE SCANNING DEDICATED TAB */}
        {activeTab === 'attendanceScanning' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-2">
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-blue-950 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
              >
                <span>←</span>
                <span>Back to Attendance Desk</span>
              </button>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-xs font-mono font-black text-slate-500">Staff Device Camera Active</span>
              </div>
            </div>

            <AttendanceCameraScanner
              students={staffStudents}
              attendance={attendance}
              activeTerm={currentTerm || scannerTerm}
              onMarkAttendance={onMarkAttendance}
              parents={parents}
              scannerRole="staff"
              currentUserName={username}
              onClose={() => setActiveTab('attendance')}
            />
          </div>
        )}

        {activeTab === 'students' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl font-black text-blue-900 font-serif">Class Registers</h3>
                <p className="text-xs text-slate-500 font-bold mt-0.5">
                  View pupils enrolled strictly in your assigned classes ({authorizedGrades.join(', ') || 'None'}).
                </p>
              </div>

              {canCreateStudents && authorizedGrades.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAddStudentForm(!showAddStudentForm)}
                  className="min-h-[44px] px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-2xl shadow-md transition-all flex items-center gap-2 self-start sm:self-auto active:scale-95"
                >
                  <span>{showAddStudentForm ? '✕ Close Form' : '➕ Register Pupil for My Class'}</span>
                </button>
              )}
            </div>

            {/* Class Teacher Student Registration Form */}
            {canCreateStudents && showAddStudentForm && authorizedGrades.length > 0 && (
              <div className="p-4 sm:p-8 bg-amber-50/70 border-2 border-amber-200 rounded-3xl shadow-sm space-y-4 animate-in fade-in duration-200">
                <div className="flex flex-wrap items-center gap-3 border-b border-amber-200/60 pb-3">
                  <span className="p-2 bg-amber-500 text-white rounded-xl text-lg shrink-0">📝</span>
                  <div className="min-w-0">
                    <h4 className="font-serif font-black text-blue-950 text-base break-words">Class Teacher Pupil Enrollment Portal</h4>
                    <p className="text-[11px] text-amber-900 font-medium break-words">
                      Admin has authorized you to register pupils for: <strong className="text-blue-900">{authorizedGrades.join(', ')}</strong>. Unassigned classes cannot be registered.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleTeacherCreateStudent} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {newPupilFormError && (
                    <div className="sm:col-span-2 lg:col-span-4 p-3 bg-rose-50 border-2 border-rose-300 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2">
                      <span>⚠️</span>
                      <span>{newPupilFormError}</span>
                    </div>
                  )}

                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                      Pupil Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newPupilName}
                      onChange={(e) => { setNewPupilName(e.target.value); setNewPupilFormError(''); }}
                      placeholder="e.g. Oluwaseun Adeleke"
                      className="w-full min-h-[44px] px-4 py-2.5 bg-white border border-amber-200 rounded-xl font-bold text-sm text-blue-950 outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                      Class / Grade *
                    </label>
                    <select
                      value={newPupilBaseClass}
                      onChange={(e) => {
                        setNewPupilBaseClass(e.target.value);
                        setNewPupilSssStream('');
                        setNewPupilFormError('');
                      }}
                      className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-amber-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:ring-2 focus:ring-blue-900"
                    >
                      {teacherBaseClassOptions.map(base => (
                        <option key={base} value={base}>{base}</option>
                      ))}
                    </select>
                  </div>

                  {isTeacherSssBaseSelected && (
                    <div className="sm:col-span-2 lg:col-span-4 p-4 bg-purple-50 border-2 border-purple-300 rounded-2xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-black text-purple-950 uppercase tracking-wider">
                          Which {newPupilBaseClass} Department is this student in? *
                        </label>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-purple-200 text-purple-900">
                          Standalone SSS Department
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-purple-800">
                        Please select whether this Senior Secondary student is registering for <strong>Science</strong>, <strong>Art</strong>, or <strong>Commercial</strong>:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {SSS_STREAMS.map(stream => {
                          const targetGrade = `${newPupilBaseClass} (${stream})` as GradeLevel;
                          const isAllowed = authorizedGrades.includes(targetGrade);
                          const selected = newPupilSssStream === stream;
                          const icon = stream === 'Science' ? '🔬' : stream === 'Art' ? '🎨' : '💼';
                          return (
                            <button
                              key={stream}
                              type="button"
                              disabled={!isAllowed}
                              onClick={() => {
                                setNewPupilSssStream(stream);
                                setNewPupilFormError('');
                              }}
                              className={`min-h-[44px] px-3 py-2.5 rounded-xl border-2 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                                !isAllowed
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                  : selected
                                  ? 'bg-blue-900 text-yellow-400 border-blue-950 shadow-md'
                                  : 'bg-white text-blue-950 border-purple-200 hover:border-blue-500 hover:bg-blue-50'
                              }`}
                            >
                              <span>{icon}</span>
                              <span>{stream}</span>
                              {!isAllowed && <span className="text-[9px] font-bold">(Unassigned)</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                      Gender
                    </label>
                    <select
                      value={newPupilGender}
                      onChange={(e) => setNewPupilGender(e.target.value as any)}
                      className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-amber-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:ring-2 focus:ring-blue-900"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                      Admission Year
                    </label>
                    <input
                      type="number"
                      value={newPupilAdmissionYear}
                      onChange={(e) => setNewPupilAdmissionYear(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-amber-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:ring-2 focus:ring-blue-900"
                    />
                  </div>

                  {/* Pupil Password Input with Reveal Toggle */}
                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <label className="text-[11px] font-black text-blue-950 uppercase tracking-wider block">
                        Pupil Login Password (Letters & Numbers) *
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewPupilPassword(generateSecureTempPassword())}
                        className="min-h-[32px] text-[10px] font-black text-blue-900 hover:text-blue-700 uppercase underline"
                      >
                        ⚡ Suggest Password
                      </button>
                    </div>
                    <div className="flex items-stretch gap-2">
                      <input
                        type={showNewPupilPassword ? "text" : "password"}
                        value={newPupilPassword}
                        onChange={(e) => setNewPupilPassword(e.target.value)}
                        placeholder="e.g. Pupil2025Pass (Letters & Numbers accepted)"
                        className="flex-1 min-w-0 min-h-[44px] px-4 py-2.5 bg-white border border-amber-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:ring-2 focus:ring-blue-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPupilPassword(!showNewPupilPassword)}
                        className="min-h-[44px] px-3.5 py-2 text-[10px] font-black uppercase text-slate-600 hover:text-blue-900 bg-white hover:bg-slate-100 rounded-xl border border-amber-200 shrink-0"
                      >
                        {showNewPupilPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    <p className="text-[10px] text-amber-900 break-words">Accepts numbers and letters. If left empty, an alphanumeric password will be generated automatically.</p>
                  </div>

                  {/* Parent Provisioning Section */}
                  <div className="sm:col-span-2 lg:col-span-4 p-4 bg-white/80 border border-amber-200 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          checked={createParentWithPupil}
                          onChange={(e) => setCreateParentWithPupil(e.target.checked)}
                          className="w-5 h-5 rounded text-blue-900 focus:ring-blue-900 shrink-0"
                        />
                        <span className="text-xs font-black text-blue-950 uppercase tracking-wider break-words">
                          Also Provision Parent Portal Account for this Pupil
                        </span>
                      </label>
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                        Auto-linked to pupil
                      </span>
                    </div>

                    {createParentWithPupil && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                            Parent Full Name
                          </label>
                          <input
                            type="text"
                            value={newPupilParentName}
                            onChange={(e) => setNewPupilParentName(e.target.value)}
                            placeholder="e.g. Mr. Babatunde Adeleke"
                            className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                            Parent Phone Number
                          </label>
                          <input
                            type="tel"
                            value={newPupilParentPhone}
                            onChange={(e) => setNewPupilParentPhone(e.target.value)}
                            placeholder="08034567890"
                            className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                            Relationship & Email
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <select
                              value={newPupilParentRelationship}
                              onChange={(e) => setNewPupilParentRelationship(e.target.value as any)}
                              className="min-h-[44px] px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs text-blue-950 outline-none"
                            >
                              <option value="Father">Father</option>
                              <option value="Mother">Mother</option>
                              <option value="Guardian">Guardian</option>
                              <option value="Other">Other</option>
                            </select>
                            <input
                              type="email"
                              value={newPupilParentEmail}
                              onChange={(e) => setNewPupilParentEmail(e.target.value)}
                              placeholder="parent@email.com"
                              className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-xs text-blue-950 outline-none focus:bg-white focus:border-blue-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                    <p className="text-[11px] text-amber-900 font-medium break-words">
                      ⚡ Accounts will be created with secure temporary credentials. Users can update their passwords on login.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddStudentForm(false)}
                        className="min-h-[44px] px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-xs uppercase rounded-xl transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[44px] px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95"
                      >
                        ✓ Provision Account in {newPupilGrade}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {/* Enrollment Receipt Modal for Class Teacher */}
            {lastEnrollmentSuccess && (
              <div className="fixed inset-0 z-50 bg-blue-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
                <div className="max-w-lg w-full max-h-[92vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border-4 border-yellow-400 space-y-4">
                  <div className="bg-blue-900 text-white p-5 sm:p-6 flex justify-between items-start gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="p-2 bg-yellow-400 text-blue-900 rounded-xl text-xl font-black shrink-0">✓</span>
                      <div className="min-w-0">
                        <h3 className="font-serif font-black text-base sm:text-lg break-words">Pupil Enrolled Successfully</h3>
                        <p className="text-xs text-yellow-300 font-bold">Synchronized to Supabase in Real Time</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLastEnrollmentSuccess(null)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-white hover:text-yellow-400 font-black text-xl rounded-xl hover:bg-white/10 shrink-0"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="p-5 sm:p-6 space-y-5">
                    {/* Pupil Slip */}
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/60 pb-2">
                        <span className="text-[10px] font-black uppercase text-blue-900 tracking-wider">🎓 Pupil Credentials</span>
                        <span className="px-2 py-0.5 bg-blue-900 text-yellow-400 text-[10px] font-black rounded-md">{lastEnrollmentSuccess.student.grade}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Pupil Full Name</span>
                          <span className="font-black text-blue-950 break-words">{lastEnrollmentSuccess.student.name}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Assigned Student ID</span>
                          <span className="font-mono font-black text-blue-900 break-all">{lastEnrollmentSuccess.student.id}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Portal Email</span>
                          <span className="font-bold text-slate-700 break-all">{lastEnrollmentSuccess.student.email}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Temporary Password</span>
                          <span className="font-mono font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded break-all inline-block">{lastEnrollmentSuccess.tempStudentPass || 'Generated & Secured'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Parent Slip if created */}
                    {lastEnrollmentSuccess.parent && (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-2">
                          <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider">👨‍👩‍👧 Linked Parent Account</span>
                          <span className="px-2 py-0.5 bg-amber-800 text-white text-[10px] font-black rounded-md">{lastEnrollmentSuccess.parent.relationship || 'Guardian'}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Parent Name</span>
                            <span className="font-black text-amber-950 break-words">{lastEnrollmentSuccess.parent.fullName}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Parent ID</span>
                            <span className="font-mono font-black text-amber-900 break-all">{lastEnrollmentSuccess.parent.id}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Login Phone / Email</span>
                            <span className="font-bold text-slate-700 break-all">{lastEnrollmentSuccess.parent.phone} / {lastEnrollmentSuccess.parent.email}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 text-[10px] uppercase font-bold block">Temporary Password</span>
                            <span className="font-mono font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded break-all inline-block">{lastEnrollmentSuccess.tempParentPass || 'Generated & Secured'}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 font-medium flex items-center gap-2">
                      <span className="shrink-0">⚡</span>
                      <span className="break-words">This pupil is now saved to Supabase and immediately visible across the Admin Panel and Roll Call checklists.</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLastEnrollmentSuccess(null)}
                      className="w-full min-h-[44px] py-3.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg transition-all"
                    >
                      Done & Return to Class List
                    </button>
                  </div>
                </div>
              </div>
            )}
            {assignedGrades.length === 0 ? (
              <div className="p-8 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold uppercase text-xs tracking-widest">No classes assigned to you yet.</div>
            ) : (
              <div className="grid gap-8">
                {assignedGrades.map(grade => {
                  const studentsInGrade = filteredStudents.filter(s => s.grade === grade);
                  return (
                    <div key={grade} className="bg-white rounded-3xl border-2 border-slate-100 shadow-sm">
                      <div className="bg-slate-50 rounded-t-[1.35rem] px-4 sm:px-8 py-4 border-b-2 border-slate-100 flex flex-wrap justify-between items-center gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <h4 className="font-black text-blue-900 uppercase tracking-widest">{grade}</h4>
                          <span className="px-3 py-1 bg-blue-900 text-yellow-400 text-[10px] font-black rounded-full">{studentsInGrade.length} Students & Pupils</span>
                        </div>
                        {studentsInGrade.length > 0 && (() => {
                          const nextTarget = getNextGradeLevel(grade);
                          return nextTarget ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`⚡ ADVANCE ENTIRE CLASS: Are you sure you want to promote ALL ${studentsInGrade.length} pupils in ${grade} to ${nextTarget}? Each pupil's class grade and entry QR code will be upgraded automatically.`)) {
                                  if (onBatchShiftStudents) {
                                    onBatchShiftStudents(studentsInGrade.map(s => s.id));
                                  } else {
                                    studentsInGrade.forEach(s => onShiftStudent(s.id));
                                  }
                                  alert(`Success! All ${studentsInGrade.length} pupils in ${grade} have been promoted to ${nextTarget}!`);
                                }
                              }}
                              className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider rounded-xl transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                              title={`Promote all pupils to ${nextTarget}`}
                            >
                              <span>⚡ Promote All to {nextTarget}</span>
                            </button>
                          ) : (
                            <span className="px-3 py-1 bg-purple-100 text-purple-900 text-[10px] font-black uppercase rounded-lg border border-purple-200">
                              🎓 Final Class
                            </span>
                          );
                        })()}
                      </div>
                      <div className="divide-y divide-slate-50">
                        {studentsInGrade.length === 0 ? (
                          <p className="p-8 text-center text-slate-400 text-xs font-bold uppercase tracking-widest italic">No students or pupils registered in this grade yet.</p>
                        ) : (
                          studentsInGrade.map(student => {
                            const nextGrade = getNextGradeLevel(student.grade);
                            return (
                              <div key={student.id} className="p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
                                <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
                                  {/* Pupil Photo Frame */}
                                  <div className="w-14 h-14 rounded-2xl bg-yellow-100 text-blue-900 flex items-center justify-center font-black border-2 border-yellow-300 overflow-hidden shadow-xs shrink-0">
                                    {student.photo ? (
                                      <img src={student.photo} alt={student.name} className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-xl font-black">{student.name.charAt(0)}</span>
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <p className="font-black text-blue-900 text-base sm:text-lg break-words whitespace-normal">{student.name}</p>
                                    <p className="text-xs text-slate-500 font-medium break-all">{student.email} • ID: <span className="font-mono font-bold text-slate-700">{student.id}</span></p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                      <span className="px-2 py-0.5 bg-slate-200 text-slate-700 text-[10px] font-bold rounded-md uppercase">
                                        Class: {student.grade}
                                      </span>
                                      {student.gender && (
                                        <span className="px-2 py-0.5 bg-blue-50 text-blue-800 text-[10px] font-bold rounded-md">
                                          {student.gender}
                                        </span>
                                      )}
                                      {student.bloodGroup && (
                                        <span className="px-2 py-0.5 bg-rose-50 text-rose-800 text-[10px] font-bold rounded-md">
                                          🩸 {student.bloodGroup}
                                        </span>
                                      )}
                                      {student.nin && (
                                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 text-[10px] font-mono font-bold rounded-md">
                                          NIN: {student.nin}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2 sm:gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                                  {/* Teacher Photo Upload Button */}
                                  <label
                                    className="min-h-[44px] px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all shadow-2xs border border-blue-200 flex items-center gap-1.5 cursor-pointer active:scale-95"
                                    title="Upload photo for this student"
                                  >
                                    <span>📷</span>
                                    <span>{student.photo ? 'Change Photo' : 'Add Photo'}</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          const reader = new FileReader();
                                          reader.onload = () => {
                                            if (typeof reader.result === 'string') {
                                              onUpdateStudent?.(student.id, { photo: reader.result });
                                              alert(`✓ Photo successfully updated for ${student.name}!`);
                                            }
                                          };
                                          reader.readAsDataURL(file);
                                        }
                                      }}
                                    />
                                  </label>

                                  {/* Today Attendance Quick Checkmark */}
                                  <div className="flex items-center">
                                    {(() => {
                                      const todayStr = new Date().toLocaleDateString();
                                      const isPresentToday = attendance.some(a => a.studentId === student.id && a.date === todayStr);
                                      return isPresentToday ? (
                                        <span className="min-h-[44px] px-3 py-2 bg-emerald-100 text-emerald-800 rounded-xl text-[11px] font-black uppercase flex items-center gap-1 shadow-xs border border-emerald-200">
                                          <span>✓</span>
                                          <span>Present Today</span>
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const ok = onMarkAttendance(student.id, currentTerm);
                                            if (ok) {
                                              alert(`✓ Success: ${student.name} marked Present for today (${todayStr})!`);
                                            } else {
                                              alert(`${student.name} is already marked present for today.`);
                                            }
                                          }}
                                          className="min-h-[44px] px-3 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shadow-xs flex items-center gap-1 active:scale-95"
                                          title="Check mark student present for today"
                                        >
                                          <span>✓</span>
                                          <span>Mark Present</span>
                                        </button>
                                      );
                                    })()}
                                  </div>

                                  <div className="text-left lg:text-right hidden sm:block">
                                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mb-0.5">Enrolled</p>
                                    <p className="text-xs font-bold text-blue-900">{new Date(student.createdAt).toLocaleDateString()}</p>
                                  </div>

                                  {nextGrade ? (
                                    <button 
                                      type="button"
                                      onClick={() => {
                                        if (window.confirm(`Are you sure you want to promote/move ${student.name} from ${student.grade} to ${nextGrade}? Their entry QR pass will be renewed immediately.`)) {
                                          onShiftStudent(student.id);
                                          alert(`Success! Pupil ${student.name} has been moved to ${nextGrade}.`);
                                        }
                                      }}
                                      className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1"
                                      title={`Move pupil to ${nextGrade}`}
                                    >
                                      <span>Move to {nextGrade}</span>
                                      <span className="text-yellow-300 font-black">➔</span>
                                    </button>
                                  ) : (
                                    <span className="min-h-[44px] px-3 py-2 bg-purple-100 text-purple-900 text-[10px] font-black uppercase rounded-xl border border-purple-200 inline-flex items-center">
                                      🎓 Graduating
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'timetable' && (
          <ClassTimetableManager
            assignedGrades={authorizedGrades}
            courses={courses}
            timetables={timetables}
            currentUsername={username}
            onSaveTimetable={(tt) => {
              if (onSaveTimetable) {
                onSaveTimetable(tt);
              }
            }}
          />
        )}

        {activeTab === 'termStats' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b-2 border-slate-100 pb-6">
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words">Students & Pupils Term Attendance Register</h3>
                <p className="text-slate-500 text-xs sm:text-sm font-medium break-words">Tracking total school days attended by students and pupils across 1st, 2nd, and 3rd terms.</p>
              </div>
              <div className="bg-yellow-400 text-blue-900 px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-wider shrink-0">
                Staff Term Records
              </div>
            </div>

            {/* Mobile Stacked Cards (<768px) */}
            <div className="md:hidden space-y-3">
              {filteredStudents.length === 0 ? (
                <div className="bg-white rounded-3xl border-2 border-slate-100 py-14 px-6 text-center text-slate-400 font-bold uppercase text-xs shadow-sm">
                  No students or pupils enrolled in your assigned classes.
                </div>
              ) : (
                filteredStudents.map(student => {
                  const studentAtt = attendance.filter(a => a.studentId === student.id);
                  const term1Count = studentAtt.filter(a => a.term === 'First Term' || (!a.term)).length;
                  const term2Count = studentAtt.filter(a => a.term === 'Second Term').length;
                  const term3Count = studentAtt.filter(a => a.term === 'Third Term').length;
                  const totalDays = term1Count + term2Count + term3Count;

                  return (
                    <div key={student.id} className="bg-white rounded-2xl border-2 border-slate-100 p-4 shadow-sm space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-black shrink-0 border border-blue-200">
                            {student.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-black text-blue-900 text-sm break-words whitespace-normal">{student.name}</p>
                            <span className="inline-block mt-1 px-2.5 py-0.5 bg-yellow-100 text-blue-900 text-[10px] font-black rounded-lg uppercase break-words whitespace-normal">
                              {student.grade}
                            </span>
                          </div>
                        </div>
                        <span className="bg-blue-900 text-yellow-400 px-3 py-1 rounded-xl text-xs font-black shrink-0 tabular-nums">
                          {totalDays} Days
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                        <div className="bg-slate-50 rounded-xl p-2">
                          <span className="block text-[10px] font-black uppercase text-slate-400">1st Term</span>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-lg font-black text-xs tabular-nums ${term1Count > 0 ? 'bg-green-100 text-green-800' : 'text-slate-400'}`}>
                            {term1Count} Days
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2">
                          <span className="block text-[10px] font-black uppercase text-slate-400">2nd Term</span>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-lg font-black text-xs tabular-nums ${term2Count > 0 ? 'bg-green-100 text-green-800' : 'text-slate-400'}`}>
                            {term2Count} Days
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2">
                          <span className="block text-[10px] font-black uppercase text-slate-400">3rd Term</span>
                          <span className={`inline-block mt-1 px-2 py-0.5 rounded-lg font-black text-xs tabular-nums ${term3Count > 0 ? 'bg-green-100 text-green-800' : 'text-slate-400'}`}>
                            {term3Count} Days
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Tablet & Desktop Table View (>=768px) */}
            <div className="hidden md:block bg-white rounded-[2rem] border-2 border-slate-100 overflow-x-auto w-full shadow-sm">
              <table className="w-full text-left min-w-[680px]">
                <thead>
                  <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-widest border-b border-slate-100">
                    <th className="px-6 py-5">Student / Pupil Name</th>
                    <th className="px-4 py-5">Class Grade</th>
                    <th className="px-4 py-5 text-center">1st Term</th>
                    <th className="px-4 py-5 text-center">2nd Term</th>
                    <th className="px-4 py-5 text-center">3rd Term</th>
                    <th className="px-6 py-5 text-right">Total Present</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-slate-50">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-20 text-center text-slate-400 font-bold uppercase text-xs">
                        No students or pupils enrolled in your assigned classes.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map(student => {
                      const studentAtt = attendance.filter(a => a.studentId === student.id);
                      const term1Count = studentAtt.filter(a => a.term === 'First Term' || (!a.term)).length;
                      const term2Count = studentAtt.filter(a => a.term === 'Second Term').length;
                      const term3Count = studentAtt.filter(a => a.term === 'Third Term').length;
                      const totalDays = term1Count + term2Count + term3Count;

                      return (
                        <tr key={student.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="px-6 py-5 font-black text-blue-900">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-black shrink-0 border border-blue-200">
                                {student.name.charAt(0)}
                              </div>
                              <span className="break-words whitespace-normal">{student.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-5">
                            <span className="inline-block px-3 py-1 bg-yellow-100 text-blue-900 text-[10px] font-black rounded-lg uppercase break-words whitespace-normal">{student.grade}</span>
                          </td>
                          <td className="px-6 py-5 text-center">
                            <span className={`px-3 py-1.5 rounded-xl font-black text-xs tabular-nums ${term1Count > 0 ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-400'}`}>
                              {term1Count} Days
                            </span>
                          </td>
                          <td className="px-6 py-5 text-center">
                            <span className={`px-3 py-1.5 rounded-xl font-black text-xs tabular-nums ${term2Count > 0 ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-400'}`}>
                              {term2Count} Days
                            </span>
                          </td>
                          <td className="px-6 py-5 text-center">
                            <span className={`px-3 py-1.5 rounded-xl font-black text-xs tabular-nums ${term3Count > 0 ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-400'}`}>
                              {term3Count} Days
                            </span>
                          </td>
                          <td className="px-8 py-5 text-right font-black text-blue-900 text-base">
                            <span className="bg-blue-900 text-yellow-400 px-4 py-1.5 rounded-2xl shadow-sm tabular-nums">
                              {totalDays} Days
                            </span>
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

        {activeTab === 'grading' && (
           <div className="space-y-12">
              {/* Staff Assigned Class Restriction Alert */}
              {!hasAssignedGrades && (
                <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 flex items-center gap-3.5 shadow-sm text-amber-950">
                  <span className="text-3xl">🔒</span>
                  <div>
                    <h4 className="font-serif font-black text-sm uppercase">
                      Assigned Class Required for Grading
                    </h4>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Staff members can only record assessment marks for pupils in their assigned class. You currently have no class assigned to your staff account. Please contact the School Administrator to assign your class.
                    </p>
                  </div>
                </div>
              )}

              {hasAssignedGrades && (
                <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🔒</span>
                    <div>
                      <h4 className="font-serif font-black text-blue-900 text-sm">
                        Staff Grading Authority: Assigned Classes Only
                      </h4>
                      <p className="text-xs text-blue-700">
                        You are assigned to grade: <strong className="font-black text-blue-950">{standaloneAssignedGrades.join(', ')}</strong>. You can only record and publish marks for pupils in your assigned classes.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase text-blue-950 bg-yellow-400 px-3 py-1 rounded-full shadow-xs">
                    {standaloneAssignedGrades.length} Assigned Class{standaloneAssignedGrades.length > 1 ? 'es' : ''}
                  </span>
                </div>
              )}

              {/* Publish Results to All Pupils Workflow Banner */}
              <div className="bg-gradient-to-br from-indigo-900 via-blue-900 to-slate-900 text-white rounded-3xl p-4 sm:p-8 border-2 border-yellow-400 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-indigo-700/60 pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-blue-950 flex items-center justify-center font-black text-2xl shadow-md shrink-0">
                      📤
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-serif font-black text-lg sm:text-xl text-yellow-300 break-words">
                        Send Results to All Pupils
                      </h4>
                      <p className="text-xs text-blue-200 break-words">
                        Request administrative sign-off to distribute termly results to all pupils simultaneously
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-black uppercase text-yellow-300 bg-blue-950 px-3.5 py-1 rounded-full border border-yellow-400/40">
                      Class: {activeClassForPublish}
                    </span>
                    <span className="text-[11px] font-black uppercase text-blue-200 bg-indigo-800 px-3 py-1 rounded-full">
                      {term}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                  <div className="p-3 bg-white/10 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-blue-300">Enrolled Pupils</span>
                    <span className="font-serif font-black text-2xl text-white">{studentsInCurrentGrade.length}</span>
                  </div>
                  <div className="p-3 bg-white/10 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-blue-300">Recorded Scores</span>
                    <span className="font-serif font-black text-2xl text-yellow-400">{resultsInCurrentGrade.length}</span>
                  </div>
                  <div className="p-3 bg-white/10 rounded-2xl border border-white/10">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-blue-300">Admin Clearance</span>
                    <span className={`font-black text-xs px-2.5 py-1 rounded-full inline-block mt-1 ${
                      latestRequest?.status === 'approved' 
                        ? 'bg-emerald-500 text-white' 
                        : latestRequest?.status === 'pending' 
                          ? 'bg-amber-400 text-blue-950 animate-pulse' 
                          : latestRequest?.status === 'rejected'
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/20 text-slate-200'
                    }`}>
                      {latestRequest?.status === 'approved' ? '✓ Authorized' : latestRequest?.status === 'pending' ? '⏳ Pending Approval' : latestRequest?.status === 'rejected' ? '✕ Revision Needed' : 'Not Requested'}
                    </span>
                  </div>
                </div>

                {/* Request Actions */}
                <div className="pt-2">
                  {latestRequest?.status === 'approved' ? (
                    <div className="space-y-3 bg-emerald-900/40 border border-emerald-400/60 p-5 rounded-2xl">
                      <div className="flex items-center gap-2 text-emerald-300 text-xs font-black">
                        <span>✅</span>
                        <span>Administrator clearance confirmed! You can now send results to all {studentsInCurrentGrade.length} pupils of {activeClassForPublish}.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSendToAllPupils(activeClassForPublish, term)}
                        className="w-full py-3.5 min-h-[44px] bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 text-center whitespace-normal break-words px-4"
                      >
                        <span>📢</span>
                        <span>Send / Broadcast Results to All Pupils at Once</span>
                      </button>
                    </div>
                  ) : latestRequest?.status === 'pending' ? (
                    <div className="p-4 sm:p-5 bg-amber-500/20 border border-amber-400/40 rounded-2xl text-xs text-amber-200 space-y-2">
                      <div className="flex items-center gap-2 font-black">
                        <span className="text-base">⏳</span>
                        <span>Request Awaiting Administrator Approval</span>
                      </div>
                      <p className="text-[11px] text-amber-100/90 leading-relaxed break-words">
                        Your request to release {resultsInCurrentGrade.length} recorded assessment grades for {activeClassForPublish} ({term}) is currently awaiting sign-off from the School Administrator. Once approved, you can send out results to all pupils with a single click.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {latestRequest?.status === 'rejected' && (
                        <p className="text-xs text-rose-200 font-bold bg-rose-900/50 p-3 rounded-xl border border-rose-500/40 break-words">
                          Admin Feedback: {latestRequest.adminFeedback || 'Please review scores before resubmitting.'}
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={resultsInCurrentGrade.length === 0}
                        onClick={() => handleRequestPublish(activeClassForPublish, term)}
                        className={`w-full py-3.5 px-4 min-h-[44px] rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider transition-all shadow-lg flex items-center justify-center gap-2 text-center whitespace-normal break-words ${
                          resultsInCurrentGrade.length > 0 
                            ? 'bg-yellow-400 hover:bg-yellow-300 text-blue-950 active:scale-95 cursor-pointer' 
                            : 'bg-white/20 text-white/50 cursor-not-allowed'
                        }`}
                      >
                        <span>📨</span>
                        <span>
                          {latestRequest?.status === 'rejected' 
                            ? 'Re-Submit Request to Admin to Allow Sending Results' 
                            : 'Request Admin Permission to Send Results to All Pupils at Once'}
                        </span>
                      </button>
                      {resultsInCurrentGrade.length === 0 && (
                        <p className="text-[10px] text-center text-blue-300 break-words">
                          Please record at least one grade for this class below before submitting publication request.
                        </p>
                      )}
                    </div>
                  )}
                  
                  {publishFeedback && (
                    <p className="mt-3 text-xs font-black text-emerald-300 text-center animate-fade-in bg-emerald-950/60 p-2 rounded-xl border border-emerald-500/30 break-words">
                      {publishFeedback}
                    </p>
                  )}
                </div>
              </div>

              {/* Grading Entry Mode Selector: Subject Sheet vs Master Broadsheet vs Single Entry */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-3 rounded-2xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setGradingLayoutMode('batch_sheet')}
                    className={`px-4 py-2.5 min-h-[44px] rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 ${
                      gradingLayoutMode === 'batch_sheet'
                        ? 'bg-blue-900 text-yellow-400 shadow-md'
                        : 'text-slate-700 hover:text-blue-950 hover:bg-white'
                    }`}
                  >
                    <span>📋</span>
                    <span>Subject Sheet Format</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGradingLayoutMode('broadsheet')}
                    className={`px-4 py-2.5 min-h-[44px] rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 ${
                      gradingLayoutMode === 'broadsheet'
                        ? 'bg-emerald-700 text-yellow-300 shadow-md'
                        : 'text-slate-700 hover:text-emerald-900 hover:bg-white'
                    }`}
                  >
                    <span>📊</span>
                    <span>Master Broadsheet (All Subjects Sheet)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGradingLayoutMode('single_entry')}
                    className={`px-4 py-2.5 min-h-[44px] rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 ${
                      gradingLayoutMode === 'single_entry'
                        ? 'bg-blue-900 text-yellow-400 shadow-md'
                        : 'text-slate-700 hover:text-blue-950 hover:bg-white'
                    }`}
                  >
                    <span>👤</span>
                    <span>Single Pupil Form</span>
                  </button>
                </div>

                <span className="text-[11px] font-bold text-slate-500 px-2">
                  {gradingLayoutMode === 'batch_sheet'
                    ? '⚡ Spreadsheet marksheet for 1 subject'
                    : gradingLayoutMode === 'broadsheet'
                    ? '⚡ Grade all subjects & students on one master sheet'
                    : 'Individual score entry'}
                </span>
              </div>

              {gradingLayoutMode === 'batch_sheet' ? (
                <StaffBatchMarksheet
                  teacherUsername={username}
                  assignedGrades={authorizedGrades}
                  assignedSubjects={assignedSubjects}
                  allStudents={staffStudents}
                  courses={courses}
                  results={results}
                  timetables={timetables}
                  examTimetables={examTimetables}
                  activeTerm={currentTerm}
                  gradingCriteria={gradingCriteria}
                  onBatchSaveResults={onBatchSaveResults}
                  onAddResult={onAddResult}
                />
              ) : gradingLayoutMode === 'broadsheet' ? (
                <StaffMasterBroadsheet
                  teacherUsername={username}
                  assignedGrades={authorizedGrades}
                  assignedSubjects={assignedSubjects}
                  allStudents={staffStudents}
                  courses={courses}
                  results={results}
                  timetables={timetables}
                  examTimetables={examTimetables}
                  activeTerm={currentTerm}
                  gradingCriteria={gradingCriteria}
                  onBatchSaveResults={onBatchSaveResults}
                  onAddResult={onAddResult}
                />
              ) : (
                /* Assessment Form & Position Standings */
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-blue-900 mb-6 font-serif">Record Assessment Marks</h3>
                    <form onSubmit={handleAddGrade} className="space-y-6 bg-blue-50/70 p-4 sm:p-8 rounded-[2rem] border-2 border-blue-100 shadow-sm">
                    {/* Class Filter - Restricted strictly to staff's assigned classes */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <label className="text-xs font-black text-blue-900 uppercase tracking-widest">
                          Assigned Class
                        </label>
                        <span className="text-[10px] font-bold text-slate-500">
                          {filteredStudents.length} pupil(s) eligible
                        </span>
                      </div>
                      <select
                        value={gradeClassFilter}
                        onChange={(e) => {
                          setGradeClassFilter(e.target.value);
                          setSelectedStudent('');
                        }}
                        className="w-full min-h-[44px] px-4 py-3 bg-white border-2 border-blue-100 rounded-2xl font-bold outline-none text-xs text-blue-950"
                      >
                        {hasAssignedGrades && authorizedGrades.length > 1 && (
                          <option value="all">-- All My Assigned Classes ({authorizedGrades.join(', ')}) --</option>
                        )}
                        {authorizedGrades.map(lvl => (
                          <option key={lvl} value={lvl}>{lvl} (My Assigned Class)</option>
                        ))}
                      </select>
                    </div>

                    {/* Pupil Selection */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-blue-900 uppercase tracking-widest">Select Student / Pupil</label>
                      <select 
                        required
                        value={selectedStudent}
                        onChange={(e) => setSelectedStudent(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-blue-100 rounded-2xl font-bold outline-none text-xs text-blue-950"
                      >
                        <option value="">-- Choose Pupil from {gradeClassFilter === 'all' ? 'Assigned Classes' : gradeClassFilter} --</option>
                        {filteredStudents.map(s => (
                          <option key={s.id} value={s.id}>{s.name} ({s.grade}) • Started: {s.admissionYear || 2024} • ID: {s.id}</option>
                        ))}
                      </select>
                    </div>
                    
                    {/* Subject Selection (Strictly from Timetable for the selected pupil's class) */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap justify-between items-center gap-2">
                        <label className="text-xs font-black text-blue-900 uppercase tracking-widest">
                          Timetable Subject {singleEntryTargetGrade ? `(${singleEntryTargetGrade})` : ''}
                        </label>
                        <span className="text-[10px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                          🗓️ {singleEntryTimetableSubjects.length} In Timetable
                        </span>
                      </div>

                      {/* Quick chips strictly from class timetable */}
                      {singleEntryTimetableSubjects.length > 0 && (
                        <div className="flex flex-wrap gap-2 p-2.5 bg-indigo-50/60 rounded-xl border border-indigo-100">
                          {singleEntryTimetableSubjects.map(subj => (
                            <button
                              type="button"
                              key={subj}
                              onClick={() => setSelectedSubject(subj)}
                              className={`px-3 py-2 min-h-[44px] rounded-lg text-[10px] font-black uppercase transition-all ${
                                selectedSubject === subj
                                  ? 'bg-indigo-900 text-yellow-300 shadow-sm'
                                  : 'bg-white text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                              }`}
                            >
                              {subj}
                            </button>
                          ))}
                        </div>
                      )}

                      <select 
                        required
                        value={selectedSubject}
                        onChange={(e) => setSelectedSubject(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-blue-100 rounded-2xl font-bold outline-none text-xs text-blue-950"
                      >
                        {singleEntryTimetableSubjects.length === 0 ? (
                          <option value="">
                            -- No timetable subjects found for {singleEntryTargetGrade || 'assigned classes'} --
                          </option>
                        ) : (
                          <>
                            <option value="">-- Choose Timetable Subject --</option>
                            {singleEntryTimetableSubjects.map(subj => (
                              <option key={subj} value={subj}>{subj}</option>
                            ))}
                          </>
                        )}
                      </select>
                    </div>

                    {/* Academic Term */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-blue-900 uppercase tracking-widest">Academic Term</label>
                      <select 
                        value={term}
                        onChange={(e) => setTerm(e.target.value)}
                        className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-blue-100 rounded-2xl font-bold outline-none text-xs text-blue-950"
                      >
                        <option value="First Term">First Term</option>
                        <option value="Second Term">Second Term</option>
                        <option value="Third Term">Third Term</option>
                      </select>
                    </div>

                    {/* Grading Input Mode Selector: Test Only or Both */}
                    <div className="space-y-2">
                      <label className="text-xs font-black text-blue-900 uppercase tracking-widest block">
                        Mark Entry Scope
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStaffGradingMode('test_only');
                            setExamScore(0);
                            setTotalScore(caScore);
                          }}
                          className={`min-h-[44px] py-2.5 px-3 rounded-xl font-black text-[11px] uppercase tracking-wider transition-all flex flex-col items-center justify-center gap-1 border-2 ${
                            staffGradingMode === 'test_only'
                              ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-sm">🧪</span>
                          <span>Test Only (CA)</span>
                          <span className="text-[9px] font-normal opacity-80">Max 40</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStaffGradingMode('both');
                            setTotalScore(Math.min(100, Math.round((caScore + examScore) * 10) / 10));
                          }}
                          className={`min-h-[44px] py-2.5 px-3 rounded-xl font-black text-[11px] uppercase tracking-wider transition-all flex flex-col items-center justify-center gap-1 border-2 ${
                            staffGradingMode === 'both'
                              ? 'bg-blue-900 text-yellow-400 border-blue-950 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-sm">📊</span>
                          <span>Both (Full)</span>
                          <span className="text-[9px] font-normal opacity-80">CA 40 + Exam 60</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setStaffGradingMode('exam_only');
                            setCaScore(0);
                            setTotalScore(examScore);
                          }}
                          className={`min-h-[44px] py-2.5 px-3 rounded-xl font-black text-[11px] uppercase tracking-wider transition-all flex flex-col items-center justify-center gap-1 border-2 ${
                            staffGradingMode === 'exam_only'
                              ? 'bg-indigo-700 text-white border-indigo-800 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="text-sm">📝</span>
                          <span>Exam Only</span>
                          <span className="text-[9px] font-normal opacity-80">Max 60</span>
                        </button>
                      </div>
                    </div>

                    {/* CA Test, Examination, and Total Mark Inputs */}
                    <div className="p-4 sm:p-5 bg-white rounded-2xl border-2 border-blue-100 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <span className="text-xs font-black text-blue-900 uppercase tracking-wider break-words">
                          {staffGradingMode === 'test_only' ? '🧪 Continuous Assessment (Test) Input' : staffGradingMode === 'exam_only' ? '📝 Examination Mark Input' : 'Mark Allocation (CA: 40% | Exam: 60%)'}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">
                          {staffGradingMode === 'test_only' ? 'Exam deferred' : staffGradingMode === 'exam_only' ? 'Test deferred' : 'Full terminal marks'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Continuous Assessment (CA) */}
                        <div className={`space-y-1.5 ${staffGradingMode === 'exam_only' ? 'opacity-40 pointer-events-none' : ''}`}>
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                            CA Test (0-40)
                          </label>
                          <input 
                            type="number" 
                            min="0" 
                            max="40" 
                            step="any" 
                            required={staffGradingMode !== 'exam_only'}
                            disabled={staffGradingMode === 'exam_only'}
                            value={caScore}
                            onChange={(e) => handleCaChange(parseFloat(e.target.value) || 0)}
                            className="w-full min-h-[44px] px-3 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-mono font-black text-center text-blue-950 outline-none focus:bg-white focus:border-blue-900 transition-all text-sm disabled:bg-slate-100"
                          />
                          <span className="text-[9px] text-slate-400 block text-center font-medium">Max 40</span>
                        </div>

                        {/* Examination */}
                        <div className={`space-y-1.5 ${staffGradingMode === 'test_only' ? 'opacity-40 pointer-events-none' : ''}`}>
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                            Exam (0-60)
                          </label>
                          <input 
                            type="number" 
                            min="0" 
                            max="60" 
                            step="any" 
                            required={staffGradingMode !== 'test_only'}
                            disabled={staffGradingMode === 'test_only'}
                            value={examScore}
                            onChange={(e) => handleExamChange(parseFloat(e.target.value) || 0)}
                            className="w-full min-h-[44px] px-3 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl font-mono font-black text-center text-blue-950 outline-none focus:bg-white focus:border-blue-900 transition-all text-sm disabled:bg-slate-100"
                          />
                          <span className="text-[9px] text-slate-400 block text-center font-medium">Max 60</span>
                        </div>

                        {/* Total Score */}
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-black text-blue-900 uppercase tracking-wider block">
                            {staffGradingMode === 'test_only' ? 'Test Mark' : staffGradingMode === 'exam_only' ? 'Exam Mark' : 'Total (0-100)'}
                          </label>
                          <input 
                            type="number" 
                            min="0" 
                            max="100" 
                            step="any" 
                            required
                            value={totalScore}
                            onChange={(e) => handleTotalChange(parseFloat(e.target.value) || 0)}
                            className="w-full min-h-[44px] px-3 py-3 bg-yellow-50 border-2 border-yellow-400 rounded-xl font-mono font-black text-center text-blue-950 outline-none text-base"
                          />
                          <span className="text-[9px] font-black text-blue-900 block text-center">
                            {staffGradingMode === 'test_only' 
                              ? `${totalScore}/40 CA`
                              : totalScore >= 75 ? 'A (Distinction)' : totalScore >= 65 ? 'B (Very Good)' : totalScore >= 50 ? 'C (Credit)' : totalScore >= 40 ? 'D (Pass)' : 'F (Fail)'
                            }
                          </span>
                        </div>
                      </div>
                    </div>

                    <button type="submit" className="w-full min-h-[44px] py-4 bg-blue-900 text-yellow-400 font-black text-sm sm:text-base rounded-2xl shadow-xl hover:bg-blue-800 transition-all active:scale-95">
                      Upload & Save Assessment
                    </button>
                  </form>
                </div>

                {/* Class Standings & Automatic Positions from First to Last */}
                <div className="space-y-6">
                  <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif">
                        Class Standings & Positions
                      </h3>
                      <p className="text-xs text-slate-500 font-medium break-words">
                        System ranking from First to Last based on aggregate assessment scores
                      </p>
                    </div>
                    <span className="text-[11px] font-black bg-blue-100 text-blue-900 px-3 py-1 rounded-full uppercase shrink-0">
                      {activeClassForPublish}
                    </span>
                  </div>

                  <div className="bg-white border-2 border-blue-100 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-2 px-2">
                      <span>Pos • Student / Pupil</span>
                      <span>Avg • Total • Subjects</span>
                    </div>

                    {classRankingsList.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 font-bold uppercase text-xs tracking-wider">
                        No pupils or assessment grades recorded for {activeClassForPublish} ({term}) yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1 custom-scrollbar">
                        {classRankingsList.map((rank) => {
                          const isTop3 = rank.position <= 3;
                          const medal = rank.position === 1 ? '🥇' : rank.position === 2 ? '🥈' : rank.position === 3 ? '🥉' : `${rank.position}th`;

                          return (
                            <div 
                              key={rank.studentId}
                              className={`p-3.5 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-3 ${
                                rank.position === 1 
                                  ? 'bg-amber-50/80 border-amber-300 shadow-xs' 
                                  : isTop3 
                                    ? 'bg-blue-50/60 border-blue-200' 
                                    : 'bg-white border-slate-200 hover:border-blue-200'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs sm:text-sm shrink-0 ${
                                  rank.position === 1 
                                    ? 'bg-yellow-400 text-blue-950 shadow-xs font-serif text-lg' 
                                    : rank.position === 2 
                                      ? 'bg-slate-200 text-slate-800' 
                                      : rank.position === 3 
                                        ? 'bg-amber-200 text-amber-900' 
                                        : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {isTop3 ? medal : rank.positionOrdinal}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-black text-blue-950 text-xs sm:text-sm break-words">
                                    {rank.studentName}
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-bold break-words">
                                    ID: {rank.studentId} • Position: <strong className="text-blue-900">{rank.positionOrdinal}</strong> of {rank.totalStudentsInClass}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0 ml-auto">
                                <span className="font-mono font-black text-sm text-blue-950 block">
                                  {rank.averageScore}%
                                </span>
                                <span className="text-[10px] text-slate-400 font-medium">
                                  {rank.totalScore} pts • {rank.subjectCount} subj
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Recently Uploaded by This Staff */}
                  <div className="pt-4 border-t border-slate-100">
                    <h4 className="font-serif font-black text-blue-900 text-base mb-3">Recently Uploaded Marks</h4>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                      {myResults.length === 0 ? (
                        <div className="p-6 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 font-bold uppercase text-[11px]">
                          No assessment marks uploaded by you yet.
                        </div>
                      ) : (
                        myResults.slice(0, 10).map(res => {
                          const st = allStudents.find(s => s.name.toLowerCase() === res.studentName.toLowerCase());
                          const ca = res.caScore !== undefined ? res.caScore : Math.round(res.score * 0.4);
                          const ex = res.examScore !== undefined ? res.examScore : (res.score - ca);

                          return (
                            <div key={res.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs flex flex-wrap justify-between items-center gap-3">
                              <div className="min-w-0">
                                <p className="font-black text-blue-950 text-xs break-words">{res.studentName} ({res.grade})</p>
                                <p className="text-[10px] text-slate-400 font-bold break-words">
                                  {res.subject} • {res.term}
                                </p>
                                <p className="text-[10px] text-slate-600 font-mono mt-0.5">
                                  CA: {ca}/40 • Exam: {ex}/60
                                </p>
                              </div>
                              <div className="text-right flex flex-col items-end gap-1.5 ml-auto">
                                <span className={`text-base font-black font-mono ${res.score >= 50 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                  {res.score}%
                                </span>
                                {st && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewStudentReport(st)}
                                    className="text-[10px] font-black text-blue-900 bg-yellow-400 hover:bg-yellow-300 px-3 py-2 min-h-[44px] rounded-xl uppercase tracking-wider transition-all"
                                  >
                                    Report PDF
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
           </div>
        )}

        {activeTab === 'courses' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
             <div>
               <h3 className="text-xl sm:text-2xl font-black text-blue-900 mb-2 font-serif">Class Timetable Syllabus</h3>
               <p className="text-xs text-slate-500 font-medium mb-6 break-words">
                 Subjects are strictly synchronized from the Admin &amp; Class Timetable for each class. Select a class and timetable subject below to attach a syllabus objective.
               </p>
               <form onSubmit={handleAddCourse} className="space-y-6 bg-slate-50 p-4 sm:p-8 rounded-3xl border-2 border-slate-100">
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Class / Grade</label>
                    <select 
                      value={courseGrade}
                      onChange={(e) => setCourseGrade(e.target.value as GradeLevel)}
                      className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold focus:ring-4 focus:ring-blue-100 outline-none"
                    >
                      {authorizedGrades.map(lvl => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center justify-between gap-2">
                      <span>Timetable Subject ({courseGrade})</span>
                      <span className="text-[10px] font-bold text-indigo-700">
                        {courseGradeTimetableSubjects.length} In Timetable
                      </span>
                    </label>
                    <select
                      required
                      value={courseName}
                      onChange={(e) => setCourseName(e.target.value)}
                      className="w-full min-h-[44px] px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold focus:ring-4 focus:ring-blue-100 outline-none"
                    >
                      {courseGradeTimetableSubjects.length === 0 ? (
                        <option value="">-- No subjects in timetable for {courseGrade} --</option>
                      ) : (
                        courseGradeTimetableSubjects.map(subj => (
                          <option key={subj} value={subj}>{subj}</option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Course Objective</label>
                    <textarea 
                      value={courseDesc}
                      onChange={(e) => setCourseDesc(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-3.5 bg-white border-2 border-slate-200 rounded-2xl font-bold focus:ring-4 focus:ring-blue-100 outline-none"
                      placeholder="What will students and pupils learn?"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={courseGradeTimetableSubjects.length === 0 || !courseName}
                    className="w-full min-h-[44px] py-4 bg-blue-900 text-yellow-400 font-black text-base sm:text-lg rounded-2xl shadow-xl hover:bg-blue-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Save Timetable Subject Objective
                  </button>
               </form>
             </div>

              <div className="space-y-6">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words">
                    Class Timetable Subjects ({timetableCoursesList.length})
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-1 break-words">
                    Showing strictly the subjects scheduled in the timetable for your assigned class(es): {authorizedGrades.join(', ') || 'No class assigned'}.
                  </p>
                </div>

                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                  {timetableCoursesList.length === 0 ? (
                    <div className="p-10 sm:p-12 text-center bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 text-slate-400 font-bold text-xs uppercase break-words">
                      No subjects found in the timetable for your class ({authorizedGrades.join(', ') || 'No class assigned'}).
                    </div>
                  ) : (
                    timetableCoursesList.map(item => {
                      const matchingCourse = courses.find(
                        c =>
                          normalizeCourseName(c.name).toLowerCase() === item.name.toLowerCase() &&
                          item.grades.includes(c.grade)
                      );
                      return (
                        <div key={item.name} className="p-4 sm:p-6 bg-white border-2 border-slate-100 rounded-2xl group hover:border-blue-200 transition-colors">
                          <div className="flex flex-wrap justify-between items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-black text-blue-900 text-base sm:text-lg break-words">{item.name}</p>
                                {item.grades.map(g => (
                                  <span key={g} className="text-[10px] font-black uppercase bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">
                                    {g}
                                  </span>
                                ))}
                              </div>
                              <p className="text-xs text-slate-500 mt-1 break-words">
                                {matchingCourse?.description || 'Scheduled in class timetable.'}
                              </p>
                            </div>
                            {onDuplicateCourse && matchingCourse && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (duplicateCourseId === matchingCourse.id) {
                                    setDuplicateCourseId(null);
                                  } else {
                                    setDuplicateCourseId(matchingCourse.id);
                                    setTargetDuplicateGrades([...assignedGrades]);
                                  }
                                }}
                                className="px-3.5 py-2 min-h-[44px] bg-yellow-400 text-blue-900 hover:bg-yellow-500 font-black text-[10px] uppercase rounded-xl transition-all shadow-sm shrink-0"
                              >
                                📋 Duplicate
                              </button>
                            )}
                          </div>

                        {matchingCourse && duplicateCourseId === matchingCourse.id && onDuplicateCourse && (
                          <div className="mt-4 p-4 bg-yellow-50/80 rounded-2xl border-2 border-yellow-200">
                            <p className="text-xs font-black text-blue-900 uppercase mb-2 break-words">Duplicate "{item.name}" objective to target classes:</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 bg-white p-2.5 rounded-xl border border-yellow-200 text-xs">
                              {assignedGrades.map(g => (
                                <label key={g} className="flex items-center space-x-2 font-bold text-slate-700 cursor-pointer min-h-[44px] px-2">
                                  <input 
                                    type="checkbox"
                                    checked={targetDuplicateGrades.includes(g)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setTargetDuplicateGrades(prev => [...prev, g]);
                                      } else {
                                        setTargetDuplicateGrades(prev => prev.filter(itemGrade => itemGrade !== g));
                                      }
                                    }}
                                    className="w-5 h-5 rounded text-blue-900"
                                  />
                                  <span>{g}</span>
                                </label>
                              ))}
                            </div>
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setDuplicateCourseId(null)}
                                className="px-4 py-2 min-h-[44px] bg-slate-200 text-slate-600 font-black text-[10px] uppercase rounded-lg"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (targetDuplicateGrades.length === 0) {
                                    alert("Please select at least one class.");
                                    return;
                                  }
                                  onDuplicateCourse(matchingCourse.id, targetDuplicateGrades);
                                  alert(`Course "${item.name}" duplicated to ${targetDuplicateGrades.length} classes!`);
                                  setDuplicateCourseId(null);
                                }}
                                className="px-4 py-2 min-h-[44px] bg-blue-900 text-yellow-400 font-black text-[10px] uppercase rounded-lg shadow-md"
                              >
                                Confirm
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      );
                    })
                  )}
                </div>
               </div>
          </div>
        )}

        {/* TAB 8: PARENT MESSAGES DESK */}
        {activeTab === 'parentMessages' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 p-6 rounded-3xl border border-slate-200">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xl">💬</span>
                  <h3 className="font-serif font-black text-blue-950 text-xl">
                    Parent Messages & Direct Inquiries
                  </h3>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Direct inquiries from parents regarding pupils in your assigned class(es): <span className="font-bold text-blue-900">{assignedGrades.join(', ') || 'All Grades'}</span>.
                </p>
              </div>

              {onOpenParentMessaging && (
                <button
                  type="button"
                  onClick={onOpenParentMessaging}
                  className="px-5 py-2.5 min-h-[44px] bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 active:scale-95 shrink-0"
                >
                  <span>Open Full Messaging Desk ➔</span>
                </button>
              )}
            </div>

            {/* Filtered Messages for this teacher */}
            {(() => {
              const myParentMessages = parentMessages.filter(m => 
                m.staffId === username || 
                m.staffId === 'staff' ||
                (m.studentGrade && assignedGrades.includes(m.studentGrade))
              );

              if (myParentMessages.length === 0) {
                return (
                  <div className="p-10 sm:p-12 text-center bg-white rounded-3xl border-2 border-dashed border-slate-200 space-y-2">
                    <span className="text-4xl block mb-2">📬</span>
                    <h4 className="font-serif font-black text-blue-950 text-base">No Parent Inquiries Yet</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto break-words">
                      When parents message you about homework, attendance, or student progress, their inquiries will appear here in real-time.
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {myParentMessages.map(msg => (
                    <div
                      key={msg.id}
                      className="bg-white rounded-3xl p-4 sm:p-6 border-2 border-slate-100 shadow-md hover:border-blue-200 transition-all space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-black text-base shrink-0">
                            👨‍👩‍👧‍👦
                          </div>
                          <div className="min-w-0">
                            <p className="font-serif font-black text-sm text-blue-950 leading-tight break-words">
                              {msg.parentName}
                            </p>
                            <p className="text-[10px] text-slate-400 font-bold break-words">
                              Regarding: <span className="text-blue-900 font-black">{msg.studentName || 'Pupil'}</span> ({msg.studentGrade || 'Class'})
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            msg.priority === 'urgent' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {msg.priority || 'Inquiry'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">
                            {new Date(msg.timestamp).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div>
                        {msg.subject && (
                          <h5 className="font-serif font-black text-xs text-blue-900 mb-1 break-words">
                            {msg.subject}
                          </h5>
                        )}
                        <p className="text-xs sm:text-sm text-slate-700 font-medium whitespace-pre-wrap break-words leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                          {msg.message}
                        </p>
                      </div>

                      {/* Quick Reply Form */}
                      {onSendParentMessage && (
                        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={parentReplyText[msg.id] || ''}
                            onChange={e => setParentReplyText(prev => ({ ...prev, [msg.id]: e.target.value }))}
                            placeholder={`Reply directly to ${msg.parentName}...`}
                            className="flex-1 w-full min-h-[44px] px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900"
                            onKeyDown={e => {
                              if (e.key === 'Enter' && (parentReplyText[msg.id] || '').trim()) {
                                onSendParentMessage({
                                  parentId: msg.parentId,
                                  parentName: msg.parentName,
                                  parentEmail: msg.parentEmail,
                                  staffId: username,
                                  staffName: username,
                                  studentId: msg.studentId,
                                  studentName: msg.studentName,
                                  studentGrade: msg.studentGrade,
                                  subject: `Re: ${msg.subject || 'Inquiry'}`,
                                  message: (parentReplyText[msg.id] || '').trim(),
                                  senderRole: 'teacher',
                                  priority: 'normal',
                                  read: false,
                                  replyToId: msg.id
                                });
                                setParentReplyText(prev => ({ ...prev, [msg.id]: '' }));
                                alert(`Reply sent to ${msg.parentName}!`);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const text = (parentReplyText[msg.id] || '').trim();
                              if (!text) return;
                              onSendParentMessage({
                                parentId: msg.parentId,
                                parentName: msg.parentName,
                                parentEmail: msg.parentEmail,
                                staffId: username,
                                staffName: username,
                                studentId: msg.studentId,
                                studentName: msg.studentName,
                                studentGrade: msg.studentGrade,
                                subject: `Re: ${msg.subject || 'Inquiry'}`,
                                message: text,
                                senderRole: 'teacher',
                                priority: 'normal',
                                read: false,
                                replyToId: msg.id
                              });
                              setParentReplyText(prev => ({ ...prev, [msg.id]: '' }));
                              alert(`Reply sent to ${msg.parentName}!`);
                            }}
                            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-wider shadow-xs transition-all active:scale-95 shrink-0"
                          >
                            Send Reply
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}
          </div>
        </div>
      ) : (
        <div className="p-8 sm:p-12 text-center bg-amber-50 border-t-2 border-amber-200">
          <span className="text-4xl block mb-2">🔒</span>
          <h3 className="text-lg font-black text-amber-900 font-serif">Staff Module Access Restricted</h3>
          <p className="text-xs text-amber-700 font-medium max-w-md mx-auto mt-1 break-words whitespace-normal">
            The School Administrator has not granted this account access to academic modules yet. Please contact the Proprietor or Admin to enable your module permissions.
          </p>
          <p className="text-xs font-bold text-slate-500 mt-3">No active permissions assigned. Access will appear once granted by Admin.</p>
        </div>
      )}

      {/* Official Standard Report Card Modal for Teachers to Preview / Print */}
      {previewStudentReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:p-0 print:bg-white print:static">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl relative my-auto print:max-h-none print:overflow-visible print:shadow-none print:border-none print:p-0">
            <StandardReportCard 
              student={previewStudentReport}
              results={results.filter(r => r.studentName.toLowerCase().trim() === previewStudentReport.name.toLowerCase().trim())}
              term="First Term"
              session="2025/2026 Academic Session"
              onClose={() => setPreviewStudentReport(null)}
              showControls={true}
            />
          </div>
        </div>
      )}
      {/* Dedicated Staff App Download Modal */}
      <DedicatedAppInstallModal
        isOpen={showStaffAppDownloadModal}
        onClose={() => setShowStaffAppDownloadModal(false)}
        role="staff"
      />
    </div>
  );
};
