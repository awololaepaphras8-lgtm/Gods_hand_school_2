
import React, { useState, useEffect } from 'react';
import { 
  UserRole, 
  AppState, 
  StudentApplication, 
  Announcement, 
  TeacherAccount, 
  StudentResult, 
  Course, 
  GradeLevel, 
  StudentAccount, 
  FeePayment, 
  AttendanceRecord, 
  StaffPagePermission, 
  ParentAccount, 
  PaymentStatus, 
  ResultPublishRequest, 
  TimedStaffDelegation, 
  AdminSectionKey, 
  UserPagesAccessState, 
  UserPageKey, 
  ALL_USER_PAGES, 
  ClassTimetable,
  ExamTimetable,
  ParentStaffMessage,
  ChatChannelMessage,
  MeetingSession,
  CallSession,
  AdminRealtimeEvent,
  SchoolBankAccountConfig,
  CallRecording,
  Assignment,
  AssignmentSubmission,
  GradingCriterion,
  CbtExam,
  CbtAttempt
} from './types';
import { stateService } from './services/stateService';
import { setupRealtimeSync, fetchSupabaseState, realtimeService, isSupabaseConfigured } from './services/supabaseService';
import { offlineAcademicService } from './services/offlineAcademicService';
import { GRADE_ORDER, getNextGradeLevel } from './constants';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { AdminPanel } from './components/AdminPanel';
import { StudentPortal } from './components/StudentPortal';
import { StudentAuth } from './components/StudentAuth';
import { StudentFeeChecker } from './components/StudentFeeChecker';
import { StudentResultChecker } from './components/StudentResultChecker';
import { StudentReceiptsDownload } from './components/StudentReceiptsDownload';
import { AdminLoginGateway } from './components/AdminLoginGateway';
import { TeacherLoginGateway } from './components/TeacherLoginGateway';
import { ParentAuth } from './components/ParentAuth';
import { ParentDashboard } from './components/ParentDashboard';
import { Footer } from './components/Footer';
import { TeacherDashboard } from './components/TeacherDashboard';
import { AboutUs } from './components/AboutUs';
import { WhatsAppChatWidget } from './components/WhatsAppChatWidget';
import { PWADownloadPrompt } from './components/PWADownloadPrompt';
import { StudentTimetableCard } from './components/StudentTimetableCard';
import { StudentAssignmentsViewer } from './components/StudentAssignmentsViewer';
import { ParentStaffMessaging } from './components/ParentStaffMessaging';
import { SchoolCommunityHub } from './components/SchoolCommunityHub';
import { HomeClassTimetableSection } from './components/HomeClassTimetableSection';
import { StudentCbtPortal } from './components/StudentCbtPortal';
import { RealtimeSqlViewerModal } from './components/RealtimeSqlViewerModal';
import { SplashScreen } from './components/SplashScreen';
import { StudentIDCardModal } from './components/StudentIDCardModal';
import { OfflineModeBanner } from './components/OfflineModeBanner';
import { LocalSmartSearchModal } from './components/LocalSmartSearchModal';
import { verifyAdminSecurityKey, setAdminSecurityKeyHash } from './utils/adminSecurity';
import { QRCodeSVG } from 'qrcode.react';
import { generateStudentId } from './utils/studentIdGenerator';
import { downloadQrCodeImage } from './utils/exportService';
import { getInitialTheme, applyThemeToDocument } from './utils/themeManager';
import { verifyCredential, generateSecureTempPassword } from './utils/authSecurity';
import {
  isTermResultFeePaid,
  getBroadcastStatusForDossier,
  normalizeGradeKey,
  normalizeTermKey,
  doesResultBelongToStudent
} from './utils/resultFeeService';

// Secret URL route checker and cleaner
const checkSecretPath = (keyword: string): boolean => {
  if (typeof window === 'undefined') return false;
  const full = (
    window.location.pathname + 
    window.location.hash + 
    window.location.search
  ).toLowerCase();
  return full.includes(keyword.toLowerCase());
};

// Immediately masks the URL so /jumoke and /toloruniose are NEVER visible in the address bar
const maskAndCleanSecretUrl = () => {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    window.history.replaceState(null, '', '/');
  } catch (e) {
    // ignore
  }
};

// Checks if the user launched via a dedicated installed Admin or Staff App
const getDedicatedAppMode = (): 'admin' | 'staff' | null => {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('ghs_dedicated_app_role');
  if (stored === 'admin' || stored === 'staff') return stored;
  const search = window.location.search.toLowerCase();
  if (search.includes('app_entry=admin')) return 'admin';
  if (search.includes('app_entry=staff')) return 'staff';
  return null;
};

const App: React.FC = () => {
  const [showSplashScreen, setShowSplashScreen] = useState<boolean>(true);
  // Session persistence across browser refresh ("after refresh make users stay logged in")
  const savedSession = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem('ghs_auth_session');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  })();

  const [role, setRole] = useState<UserRole>(() => savedSession?.role || UserRole.GUEST);
  const [currentUser, setCurrentUser] = useState<string | null>(() => savedSession?.currentUser || null);
  const [currentParentId, setCurrentParentId] = useState<string | null>(() => savedSession?.currentParentId || null);
  const [state, setState] = useState<AppState>(stateService.getState());
  const [searchInitialQuery, setSearchInitialQuery] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('search') || '';
  });
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !!new URLSearchParams(window.location.search).get('search');
  });

  useEffect(() => {
    const handleGlobalSearchKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalSearchKey);
    return () => window.removeEventListener('keydown', handleGlobalSearchKey);
  }, []);

  const activeTeacherDelegation = (role === UserRole.TEACHER && currentUser)
    ? (state.timedStaffDelegations || []).find(
        d => d.teacherUsername === currentUser && d.status === 'active' && new Date(d.expiresAt) > new Date()
      )
    : null;

  const [isSecretAdminUnlocked, setIsSecretAdminUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (checkSecretPath('toloruniose')) return true;
    if (getDedicatedAppMode() === 'admin') return true;
    return sessionStorage.getItem('ghs_secret_admin_unlocked') === 'true';
  });

  const [isSecretStaffUnlocked, setIsSecretStaffUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (checkSecretPath('jumoke')) return true;
    if (getDedicatedAppMode() === 'staff') return true;
    return sessionStorage.getItem('ghs_secret_staff_unlocked') === 'true';
  });

  const [selectedCbtExamId, setSelectedCbtExamId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('cbt');
  });
  const [selectedCbtGrade, setSelectedCbtGrade] = useState<string | null>(null);

  const [view, setView] = useState<'home' | 'portal' | 'apply' | 'admin' | 'teacherLogin' | 'teacher' | 'studentAuth' | 'feeChecker' | 'resultChecker' | 'about' | 'parentAuth' | 'parentPortal' | 'studentReceipts' | 'parentStaffChat' | 'communityHub' | 'attendanceScanning' | 'cbtExam'>(
    () => {
      // 1. Secret URLs take highest priority
      if (checkSecretPath('toloruniose')) {
        return 'admin';
      }
      if (checkSecretPath('jumoke')) {
        return 'teacherLogin';
      }
      // 2. Explicit ?cbt= or ?view= deep-link parameter from share links / QR codes
      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('cbt')) {
          return 'cbtExam';
        }
        const requestedView = sp.get('view');
        const allowedParamViews = ['home', 'portal', 'apply', 'studentAuth', 'feeChecker', 'resultChecker', 'about', 'parentAuth', 'parentPortal', 'studentReceipts', 'parentStaffChat', 'communityHub', 'attendanceScanning', 'cbtExam'];
        if (requestedView && allowedParamViews.includes(requestedView)) {
          return requestedView as any;
        }
      }
      // 3. Dedicated installed app mode (goes straight to login/portal)
      const dedicatedMode = getDedicatedAppMode();
      if (dedicatedMode === 'admin') {
        return savedSession?.role === UserRole.ADMIN ? (savedSession?.view || 'admin') : 'admin';
      }
      if (dedicatedMode === 'staff') {
        return savedSession?.role === UserRole.TEACHER ? (savedSession?.view || 'teacher') : 'teacherLogin';
      }
      // 4. Saved browser session
      if (savedSession?.view === 'admin' && savedSession?.role !== UserRole.ADMIN) {
        return 'home';
      }
      if (savedSession?.view === 'portal' && savedSession?.role !== UserRole.STUDENT) {
        return 'home';
      }
      if (savedSession?.view === 'teacher' && savedSession?.role !== UserRole.TEACHER) {
        return 'home';
      }
      if (savedSession?.view === 'parentPortal' && savedSession?.role !== UserRole.PARENT) {
        return 'home';
      }
      return savedSession?.view || 'home';
    }
  );

  const saveAuthSession = (r: UserRole, user: string | null, parentId: string | null, v: string) => {
    if (typeof window === 'undefined') return;
    if (r === UserRole.GUEST) {
      localStorage.removeItem('ghs_auth_session');
    } else {
      localStorage.setItem('ghs_auth_session', JSON.stringify({
        role: r,
        currentUser: user,
        currentParentId: parentId,
        view: v
      }));
    }
  };

  const clearAuthSession = () => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('ghs_auth_session');
  };

  const handleLogout = () => {
    setRole(UserRole.GUEST);
    setCurrentUser(null);
    setCurrentParentId(null);
    maskAndCleanSecretUrl();
    setView('home');
    clearAuthSession();
  };
  const [loginError, setLoginError] = useState('');
  const [showQRModal, setShowQRModal] = useState(false);
  const [showStudentIDCardModal, setShowStudentIDCardModal] = useState(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('pwa_install') === 'true';
  });
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      localStorage.getItem('ghs_app_installed') === 'true'
    );
  });

  useEffect(() => {
    const checkInstalled = () => {
      const installed = 
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://') ||
        localStorage.getItem('ghs_app_installed') === 'true';
      setIsAppInstalled(installed);
    };

    window.addEventListener('appinstalled', checkInstalled);
    window.addEventListener('ghs_app_installed_event', checkInstalled);
    return () => {
      window.removeEventListener('appinstalled', checkInstalled);
      window.removeEventListener('ghs_app_installed_event', checkInstalled);
    };
  }, []);

  const [selectedTermForQR, setSelectedTermForQR] = useState<string>('First Term');

  // Local storage persistence
  useEffect(() => {
    stateService.saveState(state);
  }, [state]);

  // Initial Theme Setup (Light / Dark mode persistence)
  useEffect(() => {
    const initialTheme = getInitialTheme();
    applyThemeToDocument(initialTheme);
  }, []);

  // Secret URL route watcher & immediate URL masking
  // Strips secret keywords immediately so /toloruniose and /jumoke are NEVER visible
  useEffect(() => {
    const checkAndMaskSecretRoutes = () => {
      let shouldMask = false;

      if (checkSecretPath('toloruniose')) {
        setIsSecretAdminUnlocked(true);
        sessionStorage.setItem('ghs_secret_admin_unlocked', 'true');
        setView('admin');
        shouldMask = true;
      }

      if (checkSecretPath('jumoke')) {
        setIsSecretStaffUnlocked(true);
        sessionStorage.setItem('ghs_secret_staff_unlocked', 'true');
        setView('teacherLogin');
        shouldMask = true;
      }

      const dedicated = getDedicatedAppMode();
      if (dedicated === 'admin') {
        setIsSecretAdminUnlocked(true);
        if (window.location.search.toLowerCase().includes('app_entry')) shouldMask = true;
      } else if (dedicated === 'staff') {
        setIsSecretStaffUnlocked(true);
        if (window.location.search.toLowerCase().includes('app_entry')) shouldMask = true;
      }

      // Hide /toloruniose, /jumoke and query parameters from URL bar immediately
      if (shouldMask) {
        maskAndCleanSecretUrl();
      }
    };

    checkAndMaskSecretRoutes();
    window.addEventListener('popstate', checkAndMaskSecretRoutes);
    window.addEventListener('hashchange', checkAndMaskSecretRoutes);

    return () => {
      window.removeEventListener('popstate', checkAndMaskSecretRoutes);
      window.removeEventListener('hashchange', checkAndMaskSecretRoutes);
    };
  }, []);

  // Real-time synchronization & initial Supabase database hydration
  useEffect(() => {
    // 1. Listen for real-time changes across PostgreSQL tables and broadcast tabs
    const cleanupRealtime = setupRealtimeSync((updater) => {
      setState(updater);
    });

    // 2. Hydrate from Supabase database if configured
    if (isSupabaseConfigured()) {
      fetchSupabaseState().then(dbState => {
        if (dbState) {
          setState(prev => ({
            ...prev,
            studentAccounts: (dbState.studentAccounts && dbState.studentAccounts.length > 0) ? dbState.studentAccounts : prev.studentAccounts,
            parents: (dbState.parents && dbState.parents.length > 0) ? dbState.parents : prev.parents,
            payments: (dbState.payments && dbState.payments.length > 0) ? dbState.payments : prev.payments,
            attendance: (dbState.attendance && dbState.attendance.length > 0) ? dbState.attendance : prev.attendance,
            teachers: (dbState.teachers && dbState.teachers.length > 0) ? dbState.teachers : prev.teachers,
            courses: (dbState.courses && dbState.courses.length > 0) ? dbState.courses : prev.courses,
            results: (dbState.results && dbState.results.length > 0) ? dbState.results : prev.results,
            announcements: (dbState.announcements && dbState.announcements.length > 0) ? dbState.announcements : prev.announcements,
            applications: (dbState.applications && dbState.applications.length > 0) ? dbState.applications : prev.applications,
            fees: (dbState.fees && Object.keys(dbState.fees).length > 0) ? dbState.fees : prev.fees,
            resultCheckerFeesByGrade: (dbState.resultCheckerFeesByGrade && Object.keys(dbState.resultCheckerFeesByGrade).length > 0)
              ? dbState.resultCheckerFeesByGrade
              : prev.resultCheckerFeesByGrade,
            academicCalendar: dbState.academicCalendar || prev.academicCalendar,
            timetables: (dbState.timetables && dbState.timetables.length > 0) ? dbState.timetables : prev.timetables,
            examTimetables: (dbState.examTimetables && dbState.examTimetables.length > 0) ? dbState.examTimetables : prev.examTimetables,
            userPagesAccess: dbState.userPagesAccess || prev.userPagesAccess,
            parentStaffMessages: (dbState.parentStaffMessages && dbState.parentStaffMessages.length > 0) ? dbState.parentStaffMessages : prev.parentStaffMessages,
            chatMessages: (dbState.chatMessages && dbState.chatMessages.length > 0) ? dbState.chatMessages : prev.chatMessages,
            meetings: (dbState.meetings && dbState.meetings.length > 0) ? dbState.meetings : prev.meetings,
            callSessions: (dbState.callSessions && dbState.callSessions.length > 0) ? dbState.callSessions : prev.callSessions,
            adminEvents: (dbState.adminEvents && dbState.adminEvents.length > 0) ? dbState.adminEvents : prev.adminEvents,
            assignments: (dbState.assignments && dbState.assignments.length > 0) ? dbState.assignments : prev.assignments,
            assignmentSubmissions: (dbState.assignmentSubmissions && dbState.assignmentSubmissions.length > 0) ? dbState.assignmentSubmissions : prev.assignmentSubmissions,
            activeTerm: dbState.activeTerm || prev.activeTerm,
            resultPublishRequests: (dbState.resultPublishRequests && dbState.resultPublishRequests.length > 0) ? dbState.resultPublishRequests : prev.resultPublishRequests,
            timedStaffDelegations: (dbState.timedStaffDelegations && dbState.timedStaffDelegations.length > 0) ? dbState.timedStaffDelegations : prev.timedStaffDelegations,
            bankAccountConfig: dbState.bankAccountConfig || prev.bankAccountConfig,
            resultCheckerFees: (dbState.resultCheckerFees && dbState.resultCheckerFees.length > 0) ? dbState.resultCheckerFees : prev.resultCheckerFees,
            callRecordings: (dbState.callRecordings && dbState.callRecordings.length > 0) ? dbState.callRecordings : prev.callRecordings,
            gradingCriteria: (dbState.gradingCriteria && dbState.gradingCriteria.length > 0) ? dbState.gradingCriteria : prev.gradingCriteria,
            cbtExams: dbState.cbtExams ? dbState.cbtExams : prev.cbtExams,
            cbtAttempts: dbState.cbtAttempts ? dbState.cbtAttempts : prev.cbtAttempts
          }));
        }
      });
    }

    return () => {
      cleanupRealtime();
    };
  }, []);

  const updateFees = (grade: string, amount: number) => {
    setState(prev => {
      const updatedFees = { ...prev.fees, [grade]: amount };
      const updated = { ...prev, fees: updatedFees };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.updateFee(grade, amount);
  };

  const updateAllFees = (newFees: { [key: string]: number }, newResultFees?: { [key: string]: number }) => {
    setState(prev => {
      // Complete replacement: old database values are deleted and strictly new configuration is stored
      const updated = {
        ...prev,
        fees: newFees,
        resultCheckerFeesByGrade: newResultFees ?? prev.resultCheckerFeesByGrade
      };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.replaceFeeConfiguration(newFees, newResultFees);
  };

  const handleUpdateUserPagesAccess = (newAccessState: UserPagesAccessState) => {
    setState(prev => {
      const updated = { ...prev, userPagesAccess: newAccessState };
      stateService.saveState(updated);
      return updated;
    });
    stateService.updateUserPagesAccess(newAccessState);
    realtimeService.updateUserPagesAccess(newAccessState);
  };

  const handleAdvanceTerm = (nextTerm: 'First Term' | 'Second Term' | 'Third Term') => {
    setState(prev => {
      const updatedStudents = (prev.studentAccounts || []).map(s => ({
        ...s,
        activeTerm: nextTerm
      }));
      const updated = {
        ...prev,
        activeTerm: nextTerm,
        studentAccounts: updatedStudents
      };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.advanceAcademicTerm(nextTerm);
    alert(`Academic term successfully advanced to ${nextTerm}! All student portals, fee records, and class registers have transitioned to ${nextTerm}.`);
  };

  const handleUpdateBankAccountConfig = (config: SchoolBankAccountConfig) => {
    setState(prev => {
      const updated = { ...prev, bankAccountConfig: config };
      stateService.saveState(updated);
      return updated;
    });
    stateService.updateBankAccountConfig(config);
    realtimeService.updateBankAccountConfig(config);
    if (config.resultCheckerFee && config.resultCheckerFee > 0) {
      const currentTerm = state.activeTerm || 'First Term';
      const termKey = currentTerm.toLowerCase().replace(/\s+/g, '_');
      realtimeService.updateResultCheckerFee({
        id: `RCF-${termKey}-2025-2026`,
        term: currentTerm,
        session: '2025/2026 Academic Session',
        feeAmount: config.resultCheckerFee,
        feeKobo: config.resultCheckerFee * 100,
        description: `Result checker clearance fee for ${currentTerm}`,
        isActive: true,
        updatedAt: new Date().toISOString(),
        updatedBy: config.updatedBy || currentUser || 'School Administrator'
      });
    }
  };

  const handleUpdateStudentBalance = (studentId: string, balance: number) => {
    setState(prev => {
      const updatedStudents = prev.studentAccounts.map(s =>
        s.id === studentId ? { ...s, balance } : s
      );
      const updated = { ...prev, studentAccounts: updatedStudents };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.updateStudentBalance(studentId, balance);
  };

  const handleAddCallRecording = (recording: CallRecording) => {
    setState(prev => {
      const existing = prev.callRecordings || [];
      const updated = { ...prev, callRecordings: [recording, ...existing] };
      stateService.saveState(updated);
      return updated;
    });
    stateService.addCallRecording(recording);
  };

  const handleDeleteCallRecording = (id: string) => {
    setState(prev => {
      const existing = prev.callRecordings || [];
      const updated = { ...prev, callRecordings: existing.filter(r => r.id !== id) };
      stateService.saveState(updated);
      return updated;
    });
    stateService.deleteCallRecording(id);
  };

  const handleBatchMarkAttendance = (records: { studentId: string; date: string; term: string; markedBy: string }[]) => {
    const existingKeys = new Set(
      state.attendance.map(a => `${a.studentId}_${a.date}_${a.term || 'First Term'}`)
    );
    const newRecordsToAdd: AttendanceRecord[] = [];

    records.forEach(rec => {
      const key = `${rec.studentId}_${rec.date}_${rec.term}`;
      if (!existingKeys.has(key)) {
        newRecordsToAdd.push({
          studentId: rec.studentId,
          date: rec.date,
          markedBy: rec.markedBy,
          term: rec.term
        });
        existingKeys.add(key);
      }
    });

    if (newRecordsToAdd.length > 0) {
      setState(prev => {
        const updatedAttendance = [...prev.attendance, ...newRecordsToAdd];
        const updated = { ...prev, attendance: updatedAttendance };
        stateService.saveState(updated);
        return updated;
      });
      newRecordsToAdd.forEach(r => realtimeService.recordAttendance(r));
    }
  };

  const updateCalendar = (content: string) => {
    setState(prev => ({
        ...prev,
        academicCalendar: content
    }));
    realtimeService.updateCalendar(content);
  };

  const addAnnouncement = (title: string, content: string) => {
    const newAnn: Announcement = {
      id: Date.now().toString(),
      title,
      content,
      date: new Date().toLocaleDateString()
    };
    setState(prev => ({
      ...prev,
      announcements: [newAnn, ...prev.announcements]
    }));
    realtimeService.addAnnouncement(newAnn);
  };

  const updateAnnouncement = (announcement: Announcement) => {
    setState(prev => ({
      ...prev,
      announcements: prev.announcements.map(a => a.id === announcement.id ? announcement : a)
    }));
    realtimeService.updateAnnouncement(announcement);
  };

  const deleteAnnouncement = (id: string) => {
    setState(prev => ({
      ...prev,
      announcements: prev.announcements.filter(a => a.id !== id)
    }));
    realtimeService.deleteAnnouncement(id);
  };

  const addCourse = (name: string, grade: GradeLevel, description: string) => {
    const newCourse: Course = {
      id: 'CRS-' + Date.now(),
      name,
      grade,
      description
    };
    setState(prev => ({
      ...prev,
      courses: [...prev.courses, newCourse]
    }));
    realtimeService.addCourse(newCourse);
  };

  const duplicateCourse = (courseId: string, targetGrades: GradeLevel[]) => {
    const original = state.courses.find(c => c.id === courseId);
    if (!original || targetGrades.length === 0) return;

    const newCourses: Course[] = targetGrades.map(g => ({
      id: 'CRS-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
      name: original.name,
      grade: g,
      description: original.description
    }));

    setState(prev => ({
      ...prev,
      courses: [...prev.courses, ...newCourses]
    }));
    newCourses.forEach(c => realtimeService.addCourse(c));
  };

  const addResult = (resultData: Omit<StudentResult, 'id' | 'date' | 'teacherName'>) => {
    const matchedStudent = !resultData.studentId
      ? state.studentAccounts.find(s => s.name.trim().toLowerCase() === resultData.studentName.trim().toLowerCase())
      : undefined;
    const newResult: StudentResult = {
      ...resultData,
      studentId: resultData.studentId || matchedStudent?.id,
      session: resultData.session || '2025/2026 Academic Session',
      id: 'RES-' + Date.now(),
      date: new Date().toLocaleDateString(),
      teacherName: currentUser || 'Unknown Teacher'
    };
    setState(prev => ({
      ...prev,
      results: [newResult, ...prev.results]
    }));
    realtimeService.addResult(newResult);
  };

  const handleSaveAdminResult = (result: StudentResult) => {
    setState(prev => {
      const exists = prev.results.some(r => r.id === result.id);
      const updatedResults = exists
        ? prev.results.map(r => r.id === result.id ? result : r)
        : [result, ...prev.results];
      return { ...prev, results: updatedResults };
    });
    realtimeService.addResult(result);
  };

  const handleDeleteResult = (resultId: string) => {
    setState(prev => ({
      ...prev,
      results: prev.results.filter(r => r.id !== resultId)
    }));
    realtimeService.deleteResult(resultId);
  };

  const handleBatchSaveResults = (resultsToSave: StudentResult[]) => {
    setState(prev => {
      const saveIds = new Set(resultsToSave.map(r => r.id));
      const untouched = prev.results.filter(r => !saveIds.has(r.id));
      return { ...prev, results: [...resultsToSave, ...untouched] };
    });
    resultsToSave.forEach(r => realtimeService.addResult(r));
  };

  const handleRequestPublishResults = (grade: GradeLevel, term: string, subject?: string) => {
    const studentCount = state.studentAccounts.filter(s => s.grade === grade).length;
    const scoreCount = state.results.filter(r => r.grade === grade && r.term.toLowerCase() === term.toLowerCase()).length;
    
    const newReq: ResultPublishRequest = {
      id: `PUB-REQ-${Date.now()}`,
      teacherName: currentUser || 'Staff',
      grade,
      term,
      subject,
      studentCount,
      scoreCount,
      status: 'pending',
      timestamp: new Date().toISOString()
    };

    setState(prev => {
      const existing = (prev.resultPublishRequests || []).filter(r => !(r.grade === grade && r.term.toLowerCase() === term.toLowerCase()));
      return {
        ...prev,
        resultPublishRequests: [newReq, ...existing]
      };
    });
    realtimeService.submitResultPublishRequest(newReq);
  };

  const handleApprovePublishRequest = (requestId: string) => {
    const now = new Date().toISOString();
    const reviewer = currentUser || 'School Administrator';

    const req = (state.resultPublishRequests || []).find(r => r.id === requestId);
    if (!req) return;

    const updatedReq: ResultPublishRequest = {
      ...req,
      status: 'approved',
      reviewedAt: now,
      reviewedBy: reviewer
    };

    const updatedResults = state.results.map(res => {
      if (
        normalizeGradeKey(res.grade) === normalizeGradeKey(req.grade) &&
        normalizeTermKey(res.term) === normalizeTermKey(req.term)
      ) {
        return { ...res, published: true };
      }
      return res;
    });

    const publishAnnouncement: Announcement = {
      id: `ANN-${Date.now()}`,
      title: `Official Report Cards Released: ${req.grade} (${req.term})`,
      content: `Academic assessment and terminal report cards for ${req.grade} (${req.term}) have been officially approved and published. Students and parents can now check positions and download standard PDF result sheets.`,
      date: new Date().toLocaleDateString()
    };

    setState(prev => {
      const updatedRequests = (prev.resultPublishRequests || []).map(r => 
        r.id === requestId ? updatedReq : r
      );

      return {
        ...prev,
        resultPublishRequests: updatedRequests,
        results: updatedResults,
        announcements: [publishAnnouncement, ...prev.announcements]
      };
    });

    realtimeService.submitResultPublishRequest(updatedReq);
    updatedResults
      .filter(res => res.grade === req.grade && res.term.toLowerCase() === req.term.toLowerCase())
      .forEach(res => realtimeService.updateResult(res));
    realtimeService.addAnnouncement(publishAnnouncement);
  };

  const handleRejectPublishRequest = (requestId: string, feedback: string) => {
    const now = new Date().toISOString();
    const reviewer = currentUser || 'School Administrator';

    const req = (state.resultPublishRequests || []).find(r => r.id === requestId);
    if (!req) return;

    const updatedReq: ResultPublishRequest = {
      ...req,
      status: 'rejected',
      reviewedAt: now,
      reviewedBy: reviewer,
      adminFeedback: feedback
    };

    setState(prev => ({
      ...prev,
      resultPublishRequests: (prev.resultPublishRequests || []).map(r => 
        r.id === requestId ? updatedReq : r
      )
    }));

    realtimeService.submitResultPublishRequest(updatedReq);
  };

  const handleSendResultsToPupils = (grade: GradeLevel, term: string) => {
    const updatedResults = state.results.map(r => {
      if (
        normalizeGradeKey(r.grade) === normalizeGradeKey(grade) &&
        normalizeTermKey(r.term) === normalizeTermKey(term)
      ) {
        return { ...r, published: true };
      }
      return r;
    });

    const publishAnnouncement: Announcement = {
      id: `ANN-${Date.now()}`,
      title: `Official Terminal Results: ${grade} (${term})`,
      content: `All terminal scores and report cards for ${grade} (${term}) have been delivered to parents and pupils. Parents can log in to the Result Checker to pay the ₦1,000 term clearance fee and view/download the official report card.`,
      date: new Date().toLocaleDateString()
    };

    setState(prev => {
      const updatedRequests = (prev.resultPublishRequests || []).map(r => {
        if (
          normalizeGradeKey(r.grade) === normalizeGradeKey(grade) &&
          normalizeTermKey(r.term) === normalizeTermKey(term)
        ) {
          return { ...r, status: 'approved' as const };
        }
        return r;
      });

      return {
        ...prev,
        results: updatedResults,
        resultPublishRequests: updatedRequests,
        announcements: [publishAnnouncement, ...prev.announcements]
      };
    });

    updatedResults
      .filter(r => r.grade === grade && r.term.toLowerCase() === term.toLowerCase())
      .forEach(r => realtimeService.updateResult(r));
    realtimeService.addAnnouncement(publishAnnouncement);
  };

  const handleGrantStaffDelegation = (delegationData: {
    teacherUsername: string;
    teacherName: string;
    grantedSections: AdminSectionKey[];
    durationMinutes: number;
    purpose?: string;
  }) => {
    const grantedAt = new Date();
    const expiresAt = new Date(grantedAt.getTime() + delegationData.durationMinutes * 60000);

    const newDelegation: TimedStaffDelegation = {
      id: `DEL-${Date.now()}`,
      teacherUsername: delegationData.teacherUsername,
      teacherName: delegationData.teacherName,
      grantedSections: delegationData.grantedSections,
      grantedAt: grantedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      durationMinutes: delegationData.durationMinutes,
      grantedBy: currentUser || 'Proprietor / Admin',
      purpose: delegationData.purpose,
      status: 'active'
    };

    setState(prev => {
      const existing = (prev.timedStaffDelegations || []).map(d =>
        d.teacherUsername === delegationData.teacherUsername && d.status === 'active'
          ? { ...d, status: 'revoked' as const }
          : d
      );
      return {
        ...prev,
        timedStaffDelegations: [newDelegation, ...existing]
      };
    });

    realtimeService.addTimedStaffDelegation(newDelegation);
  };

  const handleRevokeStaffDelegation = (delegationId: string) => {
    const target = (state.timedStaffDelegations || []).find(d => d.id === delegationId);
    if (!target) return;

    const revoked: TimedStaffDelegation = {
      ...target,
      status: 'revoked'
    };

    setState(prev => ({
      ...prev,
      timedStaffDelegations: (prev.timedStaffDelegations || []).map(d =>
        d.id === delegationId ? revoked : d
      )
    }));

    realtimeService.updateTimedStaffDelegation(revoked);
  };

  const addPayment = (paymentData: Omit<FeePayment, 'id' | 'date'>) => {
    const newPayment: FeePayment = {
      ...paymentData,
      id: 'PAY-' + Math.random().toString(36).substr(2, 6).toUpperCase(),
      date: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      payments: [newPayment, ...prev.payments]
    }));
    realtimeService.recordPayment(newPayment);
    return newPayment;
  };

  const markAttendance = (studentId: string, term: string = 'First Term') => {
    const today = new Date().toLocaleDateString();
    const alreadyMarked = state.attendance.some(a => a.studentId === studentId && a.date === today && (a.term === term || (!a.term && term === 'First Term')));
    
    if (alreadyMarked) return false;

    const newRecord: AttendanceRecord = {
      studentId,
      date: today,
      markedBy: currentUser || 'Staff',
      term: term
    };

    setState(prev => ({
      ...prev,
      attendance: [...prev.attendance, newRecord]
    }));
    realtimeService.recordAttendance(newRecord);
    return true;
  };

  const generateTermQrCode = (studentId: string, term: string) => {
    const student = state.studentAccounts.find(s => s.id === studentId);
    if (!student) return { success: false, message: 'Student account not found' };

    const currentInfo = student.qrGenerations?.[term] || { count: 0, qrCodeValue: '', generatedAt: '' };

    if (currentInfo.count >= 2) {
      alert(`Limit reached: You can only generate a QR code twice per term (${term}).`);
      return { success: false, message: 'Limit reached (2 generations max per term)' };
    }

    const newCount = currentInfo.count + 1;
    const newQrValue = `GHS-ATT|${studentId}|${term}|${Date.now()}`;

    const updatedGenerations = {
      ...(student.qrGenerations || {}),
      [term]: {
        count: newCount,
        qrCodeValue: newQrValue,
        generatedAt: new Date().toISOString()
      }
    };

    setState(prev => ({
      ...prev,
      studentAccounts: prev.studentAccounts.map(s => 
        s.id === studentId 
          ? { ...s, qrGenerations: updatedGenerations, activeTerm: term } 
          : s
      )
    }));

    realtimeService.addStudent({
      ...student,
      qrGenerations: updatedGenerations,
      activeTerm: term
    });

    return { success: true, qrCodeValue: newQrValue };
  };

  const createStudentAccount = (account: Omit<StudentAccount, 'id' | 'createdAt'>) => {
    if (state.studentAccounts.some(s => s.email.toLowerCase() === account.email.toLowerCase())) {
      setLoginError("An account with this email already exists.");
      return;
    }
    const studentId = generateStudentId(account.grade, account.admissionYear, state.studentAccounts);
    const newAccount: StudentAccount = {
      ...account,
      id: studentId,
      createdAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      studentAccounts: [...prev.studentAccounts, newAccount]
    }));
    realtimeService.addStudent(newAccount);
    setRole(UserRole.STUDENT);
    setCurrentUser(newAccount.name);
    setView('portal');
    saveAuthSession(UserRole.STUDENT, newAccount.name, null, 'portal');
    setLoginError('');
  };

  const createTeacherAccount = (teacher: Omit<TeacherAccount, 'id' | 'createdAt'>) => {
    const newTeacher: TeacherAccount = {
      ...teacher,
      id: 'TCH-' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      teachers: [...prev.teachers, newTeacher]
    }));
    realtimeService.addTeacher(newTeacher);
  };

  const updateTeacherPermissions = (teacherId: string, allowedPages: StaffPagePermission[]) => {
    setState(prev => ({
      ...prev,
      teachers: prev.teachers.map(t => t.id === teacherId ? { ...t, allowedPages } : t)
    }));
    const teacher = state.teachers.find(t => t.id === teacherId);
    if (teacher) {
      realtimeService.addTeacher({ ...teacher, allowedPages });
    }
  };

  const handleUpdateTeacher = (teacherId: string, updates: Partial<TeacherAccount>) => {
    setState(prev => ({
      ...prev,
      teachers: prev.teachers.map(t => t.id === teacherId ? { ...t, ...updates } : t)
    }));
    const teacher = state.teachers.find(t => t.id === teacherId);
    if (teacher) {
      realtimeService.addTeacher({ ...teacher, ...updates });
    }
  };

  const deleteTeacherAccount = (teacherId: string) => {
    setState(prev => ({
      ...prev,
      teachers: prev.teachers.filter(t => t.id !== teacherId)
    }));
    realtimeService.deleteTeacher(teacherId);
  };

  const shiftStudentToNextClass = (studentId: string) => {
    setState(prev => {
      const student = prev.studentAccounts.find(s => s.id === studentId);
      if (!student) return prev;

      const nextGrade = getNextGradeLevel(student.grade);
      if (!nextGrade) {
        return prev;
      }

      const updatedStudent: StudentAccount = {
        ...student,
        grade: nextGrade as GradeLevel,
        qrCodeVersion: (student.qrCodeVersion || 0) + 1
      };

      const updatedAccounts = prev.studentAccounts.map(s => 
        s.id === studentId ? updatedStudent : s
      );

      realtimeService.addStudent(updatedStudent);

      return { ...prev, studentAccounts: updatedAccounts };
    });
  };

  const shiftMultipleStudentsToNextClass = (studentIds: string[]) => {
    setState(prev => {
      let accounts = [...prev.studentAccounts];
      studentIds.forEach(id => {
        const student = accounts.find(s => s.id === id);
        if (student) {
          const nextGrade = getNextGradeLevel(student.grade);
          if (nextGrade) {
            const updatedStudent: StudentAccount = {
              ...student,
              grade: nextGrade as GradeLevel,
              qrCodeVersion: (student.qrCodeVersion || 0) + 1
            };
            accounts = accounts.map(s => s.id === id ? updatedStudent : s);
            realtimeService.addStudent(updatedStudent);
          }
        }
      });
      return { ...prev, studentAccounts: accounts };
    });
  };

  const handleSaveClassTimetable = (timetable: ClassTimetable) => {
    setState(prev => {
      const list = prev.timetables || [];
      const exists = list.some(t => t.id === timetable.id || (t.grade === timetable.grade && (t.term || 'First Term') === (timetable.term || 'First Term')));
      const updated = exists
        ? list.map(t => (t.id === timetable.id || (t.grade === timetable.grade && (t.term || 'First Term') === (timetable.term || 'First Term'))) ? timetable : t)
        : [...list, timetable];
      const next = { ...prev, timetables: updated };
      stateService.saveState(next);
      return next;
    });
    realtimeService.saveClassTimetable(timetable);
  };

  const handleSaveExamTimetable = (examTimetable: ExamTimetable) => {
    setState(prev => {
      const list = prev.examTimetables || [];
      const exists = list.some(e => e.id === examTimetable.id);
      const updated = exists
        ? list.map(e => e.id === examTimetable.id ? examTimetable : e)
        : [examTimetable, ...list];
      const next = { ...prev, examTimetables: updated };
      stateService.saveState(next);
      return next;
    });
    realtimeService.saveExamTimetable(examTimetable);
  };

  const handleDeleteExamTimetable = (examId: string) => {
    setState(prev => {
      const updated = (prev.examTimetables || []).filter(e => e.id !== examId);
      const next = { ...prev, examTimetables: updated };
      stateService.saveState(next);
      return next;
    });
    realtimeService.deleteExamTimetable(examId);
  };

  const handleSaveCbtExam = async (exam: CbtExam): Promise<{ ok: boolean; error?: string }> => {
    setState(prev => {
      const existing = prev.cbtExams || [];
      const exists = existing.some(e => e.id === exam.id);
      const updated = exists
        ? existing.map(e => e.id === exam.id ? exam : e)
        : [exam, ...existing];
      const next = { ...prev, cbtExams: updated };
      stateService.saveState(next);
      return next;
    });
    return await realtimeService.saveCbtExamWithQuestions(exam);
  };

  const handleDeleteCbtExam = (examId: string) => {
    setState(prev => {
      const updatedExams = (prev.cbtExams || []).filter(e => e.id !== examId);
      const updatedAttempts = (prev.cbtAttempts || []).filter(a => a.examId !== examId);
      const next = { ...prev, cbtExams: updatedExams, cbtAttempts: updatedAttempts };
      stateService.saveState(next);
      return next;
    });
    realtimeService.deleteCbtExam(examId);
  };

  const handleSubmitCbtAttempt = async (attempt: CbtAttempt): Promise<{ ok: boolean; error?: string }> => {
    setState(prev => {
      const existing = prev.cbtAttempts || [];
      const exists = existing.some(a => a.id === attempt.id);
      const updated = exists
        ? existing.map(a => a.id === attempt.id ? attempt : a)
        : [attempt, ...existing];
      const next = { ...prev, cbtAttempts: updated };
      stateService.saveState(next);
      return next;
    });
    return await realtimeService.submitCbtAttempt(attempt);
  };

  const toggleStudentEntry = (studentId: string, allowed: boolean) => {
    setState(prev => ({
      ...prev,
      studentAccounts: prev.studentAccounts.map(s => 
        s.id === studentId ? { ...s, entryAllowed: allowed } : s
      )
    }));
    realtimeService.toggleStudentEntry(studentId, allowed);
  };

  const handleAddStudentAccount = (newStudent: StudentAccount) => {
    setState(prev => ({
      ...prev,
      studentAccounts: [...prev.studentAccounts, newStudent]
    }));
    realtimeService.addStudent(newStudent);
  };

  const handleUpdateStudent = (studentId: string, updates: Partial<StudentAccount>) => {
    setState(prev => {
      const updated = prev.studentAccounts.map(s =>
        s.id === studentId ? { ...s, ...updates } : s
      );
      const next = { ...prev, studentAccounts: updated };
      stateService.saveState(next);
      return next;
    });

    const current = state.studentAccounts.find(s => s.id === studentId);
    if (current) {
      realtimeService.addStudent({ ...current, ...updates });
    }
    realtimeService.updateStudent({ id: studentId, ...updates });
  };

  const handleAddParentAccount = (newParent: ParentAccount) => {
    setState(prev => {
      const existing = (prev.parents || []).some(p => p.id === newParent.id || p.email.toLowerCase() === newParent.email.toLowerCase());
      if (existing) {
        return {
          ...prev,
          parents: (prev.parents || []).map(p => (p.id === newParent.id || p.email.toLowerCase() === newParent.email.toLowerCase()) ? { ...p, ...newParent } : p)
        };
      }
      return {
        ...prev,
        parents: [...(prev.parents || []), newParent]
      };
    });
    realtimeService.registerParent(newParent);
    (newParent.childrenStudentIds || []).forEach(sid => {
      realtimeService.linkChild(newParent.id, sid, newParent.email);
    });
  };

  const handleAddAssignment = (newAssignment: Assignment) => {
    setState(prev => {
      const next = {
        ...prev,
        assignments: [newAssignment, ...(prev.assignments || [])]
      };
      stateService.saveState(next);
      return next;
    });
    realtimeService.createAssignment(newAssignment);
  };

  const handleUpdateAssignment = (updated: Assignment) => {
    setState(prev => {
      const next = {
        ...prev,
        assignments: (prev.assignments || []).map(a => a.id === updated.id ? updated : a)
      };
      stateService.saveState(next);
      return next;
    });
    realtimeService.updateAssignment(updated);
  };

  const handleDeleteAssignment = (id: string) => {
    setState(prev => {
      const next = {
        ...prev,
        assignments: (prev.assignments || []).filter(a => a.id !== id)
      };
      stateService.saveState(next);
      return next;
    });
    realtimeService.deleteAssignment(id);
  };

  const handleSubmitAssignment = (submission: AssignmentSubmission) => {
    setState(prev => {
      const existing = prev.assignmentSubmissions || [];
      const updated = [
        submission,
        ...existing.filter(s => s.id !== submission.id && !(s.assignmentId === submission.assignmentId && s.studentId === submission.studentId))
      ];
      const next = {
        ...prev,
        assignmentSubmissions: updated
      };
      stateService.saveState(next);
      return next;
    });
    realtimeService.submitAssignment(submission);
  };

  const handleStudentLogin = (emailOrId: string, pass: string): boolean => {
    const query = emailOrId.trim().toLowerCase();
    const student = state.studentAccounts.find(s => 
      (s.email.toLowerCase() === query || s.id.toLowerCase() === query) && verifyCredential(pass, s.password)
    );
    if (student) {
      setRole(UserRole.STUDENT);
      setCurrentUser(student.name);
      setLoginError('');
      setView('portal');
      saveAuthSession(UserRole.STUDENT, student.name, null, 'portal');
      return true;
    } else {
      setLoginError("Invalid student credentials.");
      return false;
    }
  };

  const handleAdminLoginAttempt = (emailOrId: string, password: string) => {
    const cleanId = emailOrId.trim().toLowerCase();
    const isProphAdmin = cleanId === 'pro01' || cleanId === 'admin' || cleanId === 'godshandschool70@gmail.com';
    const isStandardAdmin = emailOrId.trim().length > 0;

    if ((isProphAdmin || isStandardAdmin) && verifyAdminSecurityKey(password)) {
      const adminName = isProphAdmin ? 'School Proprietor (pro01)' : emailOrId;
      setRole(UserRole.ADMIN);
      setCurrentUser(adminName);
      setLoginError('');
      setView('admin');
      saveAuthSession(UserRole.ADMIN, adminName, null, 'admin');
      return;
    } 
    setLoginError('Invalid admin email/ID or security key. (Admin Unique ID format is "pro01")');
  };

  const handleResetAdminKey = (newKey: string) => {
    const newHash = setAdminSecurityKeyHash(newKey);
    realtimeService.updateAdminSecurityHash(newHash);
  };

  const handleResetTeacherPassword = (username: string, newPass: string): boolean => {
    const cleanUser = username.trim().toLowerCase();
    const teacher = state.teachers.find(t => t.username.toLowerCase() === cleanUser);
    if (!teacher) return false;
    const updated = { ...teacher, password: newPass };
    setState(prev => ({
      ...prev,
      teachers: prev.teachers.map(t => t.username.toLowerCase() === cleanUser ? updated : t)
    }));
    realtimeService.addTeacher(updated);
    return true;
  };

  const handleResetStudentPassword = (emailOrId: string, newPass: string): boolean => {
    const query = emailOrId.trim().toLowerCase();
    const student = state.studentAccounts.find(s => 
      s.email.toLowerCase() === query || s.id.toLowerCase() === query
    );
    if (!student) return false;
    const updated = { ...student, password: newPass };
    setState(prev => ({
      ...prev,
      studentAccounts: prev.studentAccounts.map(s => s.id === student.id ? updated : s)
    }));
    realtimeService.addStudent(updated);
    return true;
  };

  const handleResetParentPassword = (email: string, newPass: string): boolean => {
    const cleanEmail = email.trim().toLowerCase();
    const parent = (state.parents || []).find(p => p.email.toLowerCase() === cleanEmail);
    if (!parent) return false;
    const updated = { ...parent, password: newPass };
    setState(prev => ({
      ...prev,
      parents: (prev.parents || []).map(p => p.id === parent.id ? updated : p)
    }));
    realtimeService.registerParent(updated);
    return true;
  };

  const handleTeacherLoginAttempt = (username: string, password: string) => {
    const cleanUser = username.trim().toLowerCase();
    const teacher = state.teachers.find(t => 
      t.username.toLowerCase() === cleanUser && verifyCredential(password, t.password)
    );
    if (teacher) {
      setRole(UserRole.TEACHER);
      setCurrentUser(teacher.username);
      setView('teacher');
      saveAuthSession(UserRole.TEACHER, teacher.username, null, 'teacher');
      setLoginError('');
      return;
    }
    setLoginError('Incorrect teacher username or password.');
  };

  const handleParentLogin = (
    emailOrPhone: string,
    pass: string,
    redirectView: 'parentPortal' | 'resultChecker' | null = 'parentPortal'
  ): boolean => {
    const query = emailOrPhone.trim().toLowerCase();
    const parent = (state.parents || []).find(p => 
      (p.email.toLowerCase() === query || p.phone.trim() === emailOrPhone.trim() || p.id.toLowerCase() === query) && verifyCredential(pass, p.password)
    );
    if (parent) {
      setRole(UserRole.PARENT);
      setCurrentUser(parent.fullName);
      setCurrentParentId(parent.id);
      setLoginError('');
      const targetView = redirectView === null ? view : redirectView;
      if (redirectView !== null) {
        setView(redirectView);
      }
      saveAuthSession(UserRole.PARENT, parent.fullName, parent.id, targetView);
      return true;
    } else {
      setLoginError('Invalid parent email, phone number, or password.');
      return false;
    }
  };

  const handleParentRegister = (data: Omit<ParentAccount, 'id' | 'createdAt'>): boolean => {
    const existing = (state.parents || []).find(p => p.email.toLowerCase() === data.email.toLowerCase());
    if (existing) {
      setLoginError('An account with this email address already exists.');
      return false;
    }
    const newParent: ParentAccount = {
      ...data,
      id: `PAR-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toISOString(),
      childrenStudentIds: data.childrenStudentIds || []
    };

    setState(prev => ({
      ...prev,
      parents: [...(prev.parents || []), newParent]
    }));

    realtimeService.registerParent(newParent);

    setRole(UserRole.PARENT);
    setCurrentUser(newParent.fullName);
    setCurrentParentId(newParent.id);
    setLoginError('');
    setView('parentPortal');
    saveAuthSession(UserRole.PARENT, newParent.fullName, newParent.id, 'parentPortal');
    return true;
  };

  const isAuthorizedAdminForParentLinks = (): boolean => {
    return role === UserRole.ADMIN || Boolean(role === UserRole.TEACHER && activeTeacherDelegation);
  };

  // STRICTLY ADMIN-ONLY: Link a pupil to a Parent account
  const handleAdminLinkChild = (parentId: string, studentId: string): boolean => {
    if (!isAuthorizedAdminForParentLinks()) {
      return false;
    }
    const cleanStudentId = studentId.trim();
    if (!parentId || !cleanStudentId) return false;

    const parentToUpdate = (state.parents || []).find(p => p.id === parentId);
    const student = state.studentAccounts.find(
      s => s.id.trim().toUpperCase() === cleanStudentId.toUpperCase()
    );
    if (!parentToUpdate || !student) return false;

    const currentLinks = parentToUpdate.childrenStudentIds || [];
    if (currentLinks.some(id => id.trim().toUpperCase() === student.id.toUpperCase())) {
      return false;
    }

    setState(prev => ({
      ...prev,
      parents: (prev.parents || []).map(p =>
        p.id === parentToUpdate.id
          ? { ...p, childrenStudentIds: [...(p.childrenStudentIds || []), student.id] }
          : p
      ),
      studentAccounts: prev.studentAccounts.map(s =>
        s.id === student.id ? { ...s, parentId: parentToUpdate.id, parentEmail: parentToUpdate.email } : s
      )
    }));

    realtimeService.linkChild(parentToUpdate.id, student.id, parentToUpdate.email);
    return true;
  };

  // STRICTLY ADMIN-ONLY: Delink a pupil from a Parent account
  const handleAdminUnlinkChild = (parentId: string, studentId: string) => {
    if (!isAuthorizedAdminForParentLinks()) {
      return;
    }
    setState(prev => ({
      ...prev,
      parents: (prev.parents || []).map(p => 
        p.id === parentId 
          ? { ...p, childrenStudentIds: (p.childrenStudentIds || []).filter(id => id !== studentId) }
          : p
      ),
      studentAccounts: prev.studentAccounts.map(s => 
        (s.id === studentId && s.parentId === parentId)
          ? { ...s, parentId: undefined, parentEmail: undefined }
          : s
      )
    }));

    realtimeService.delinkChild(parentId, studentId);
  };

  const handleSubmitParentPayment = (paymentData: Omit<FeePayment, 'id' | 'date'>): FeePayment => {
    const newPayment: FeePayment = {
      ...paymentData,
      id: `PAY-${Date.now().toString().slice(-6)}`,
      date: new Date().toISOString(),
      status: paymentData.status || 'pending'
    };

    setState(prev => ({
      ...prev,
      payments: [newPayment, ...prev.payments]
    }));

    realtimeService.recordPayment(newPayment);
    return newPayment;
  };

  const handleConfirmPayment = (paymentId: string, adminNote?: string, amountPaid?: number, amountRemaining?: number) => {
    const now = new Date().toISOString();
    const reviewer = currentUser || 'School Administrator';
    let targetStudentId: string | undefined;
    let targetRemaining: number | undefined;

    setState(prev => {
      const updatedPayments = prev.payments.map(p => {
        if (p.id === paymentId) {
          const finalPaid = amountPaid !== undefined ? amountPaid : (p.amountPaid ?? p.amount);
          const finalRemaining = amountRemaining !== undefined ? amountRemaining : (p.amountRemaining ?? 0);
          targetStudentId = p.studentId;
          targetRemaining = finalRemaining;
          return {
            ...p,
            status: 'confirmed' as PaymentStatus,
            amount: finalPaid,
            amountPaid: finalPaid,
            amountRemaining: finalRemaining,
            adminNote: adminNote || p.adminNote,
            reviewedBy: reviewer,
            reviewedAt: now
          };
        }
        return p;
      });

      let updatedStudents = prev.studentAccounts;
      if (targetStudentId && targetRemaining !== undefined) {
        updatedStudents = prev.studentAccounts.map(s =>
          s.id === targetStudentId ? { ...s, balance: targetRemaining } : s
        );
      }

      const next = { ...prev, payments: updatedPayments, studentAccounts: updatedStudents };
      stateService.saveState(next);
      return next;
    });

    const target = state.payments.find(p => p.id === paymentId);
    if (target) {
      const finalPaid = amountPaid !== undefined ? amountPaid : (target.amountPaid ?? target.amount);
      const finalRemaining = amountRemaining !== undefined ? amountRemaining : (target.amountRemaining ?? 0);
      realtimeService.recordPayment({
        ...target,
        status: 'confirmed',
        amount: finalPaid,
        amountPaid: finalPaid,
        amountRemaining: finalRemaining,
        adminNote: adminNote || target.adminNote,
        reviewedBy: reviewer,
        reviewedAt: now
      });
      if (target.studentId && finalRemaining !== undefined) {
        realtimeService.updateStudentBalance(target.studentId, finalRemaining);
      }
    }
  };

  const handleRecordDirectPayment = (payment: FeePayment) => {
    setState(prev => {
      const exists = prev.payments.some(p => p.id === payment.id);
      const updatedPayments = exists
        ? prev.payments.map(p => p.id === payment.id ? payment : p)
        : [payment, ...prev.payments];

      let updatedStudents = prev.studentAccounts;
      if (payment.studentId && payment.amountRemaining !== undefined) {
        updatedStudents = prev.studentAccounts.map(s =>
          s.id === payment.studentId ? { ...s, balance: payment.amountRemaining } : s
        );
      }

      const next = { ...prev, payments: updatedPayments, studentAccounts: updatedStudents };
      stateService.saveState(next);
      return next;
    });

    realtimeService.recordPayment(payment);
    if (payment.studentId && payment.amountRemaining !== undefined) {
      realtimeService.updateStudentBalance(payment.studentId, payment.amountRemaining);
    }
  };

  const handleSaveGradingCriteria = (newCriteria: GradingCriterion[]) => {
    setState(prev => {
      const next = { ...prev, gradingCriteria: newCriteria };
      stateService.saveState(next);
      return next;
    });
    realtimeService.saveGradingCriteria(newCriteria);
  };

  const handleDeclinePayment = (paymentId: string, reason: string) => {
    const now = new Date().toISOString();
    const reviewer = currentUser || 'School Administrator';
    setState(prev => ({
      ...prev,
      payments: prev.payments.map(p => p.id === paymentId ? {
        ...p,
        status: 'declined' as PaymentStatus,
        adminNote: reason,
        reviewedBy: reviewer,
        reviewedAt: now
      } : p)
    }));

    const target = state.payments.find(p => p.id === paymentId);
    if (target) {
      realtimeService.recordPayment({
        ...target,
        status: 'declined',
        adminNote: reason,
        reviewedBy: reviewer,
        reviewedAt: now
      });
    }
  };

  const handleConfirmAllPending = () => {
    const now = new Date().toISOString();
    const reviewer = currentUser || 'School Administrator';
    setState(prev => ({
      ...prev,
      payments: prev.payments.map(p => p.status === 'pending' ? {
        ...p,
        status: 'confirmed' as PaymentStatus,
        reviewedBy: reviewer,
        reviewedAt: now
      } : p)
    }));
    state.payments.filter(p => p.status === 'pending').forEach(p => {
      realtimeService.recordPayment({
        ...p,
        status: 'confirmed',
        reviewedBy: reviewer,
        reviewedAt: now
      });
    });
  };

  const handleAddPaymentChatMessage = (paymentId: string, message: string, sender: 'admin' | 'student') => {
    const newMsg = {
      id: 'MSG-' + Date.now(),
      sender,
      senderName: currentUser || (sender === 'admin' ? 'School Administrator' : 'Parent/Student'),
      message,
      timestamp: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      payments: prev.payments.map(p => {
        if (p.id === paymentId) {
          const msgs = p.messages || [];
          return { ...p, messages: [...msgs, newMsg] };
        }
        return p;
      })
    }));

    const target = state.payments.find(p => p.id === paymentId);
    if (target) {
      realtimeService.recordPayment({
        ...target,
        messages: [...(target.messages || []), newMsg]
      });
    }
  };

  const handleSimulateGateScan = (studentId: string) => {
    const today = new Date().toLocaleDateString();
    const existingToday = state.attendance.find(a => a.studentId === studentId && a.date === today);

    if (existingToday) {
      const updatedRecord: AttendanceRecord = {
        ...existingToday,
        markedBy: 'Campus Gate Scanner (Live Re-Scan)'
      };
      setState(prev => ({
        ...prev,
        attendance: prev.attendance.map(a => 
          (a.studentId === studentId && a.date === today) 
            ? updatedRecord 
            : a
        )
      }));
      realtimeService.recordAttendance(updatedRecord);
    } else {
      const newRecord: AttendanceRecord = {
        studentId,
        date: today,
        markedBy: 'Campus Gate Security Scanner',
        term: 'First Term'
      };
      setState(prev => ({
        ...prev,
        attendance: [newRecord, ...prev.attendance]
      }));
      realtimeService.recordAttendance(newRecord);
    }
  };

  const handleSendParentMessage = (msgData: Omit<ParentStaffMessage, 'id' | 'timestamp'>) => {
    const newMsg: ParentStaffMessage = {
      ...msgData,
      id: 'PSM-' + Date.now(),
      timestamp: new Date().toISOString(),
      status: 'delivered',
      deliveredAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      parentStaffMessages: [...(prev.parentStaffMessages || []), newMsg]
    }));
    realtimeService.sendParentStaffMessage(newMsg);
  };

  const handleEditParentMessage = (messageId: string, newMessage: string) => {
    const editedAt = new Date().toISOString();
    setState(prev => ({
      ...prev,
      parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
        m.id === messageId ? { ...m, message: newMessage, isEdited: true, editedAt } : m
      )
    }));
    realtimeService.editParentStaffMessage(messageId, newMessage);
  };

  const handleDeleteParentMessage = (messageId: string) => {
    setState(prev => ({
      ...prev,
      parentStaffMessages: (prev.parentStaffMessages || []).filter(m => m.id !== messageId)
    }));
    realtimeService.deleteParentStaffMessage(messageId);
  };

  const handleDeleteMultipleParentMessages = (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    setState(prev => ({
      ...prev,
      parentStaffMessages: (prev.parentStaffMessages || []).filter(m => !messageIds.includes(m.id))
    }));
    realtimeService.deleteParentStaffMessages(messageIds);
  };

  const handleReactParentMessage = (messageId: string, emoji: string) => {
    const userId = currentUser || (role === UserRole.PARENT ? (currentParentObj?.id || 'Parent') : 'User');
    const msg = (state.parentStaffMessages || []).find(m => m.id === messageId);
    const existingReactions = msg?.reactions || {};
    const updated = { ...existingReactions };
    const users = updated[emoji] || [];
    if (users.includes(userId)) {
      updated[emoji] = users.filter(u => u !== userId);
      if (updated[emoji].length === 0) delete updated[emoji];
    } else {
      updated[emoji] = [...users, userId];
    }

    setState(prev => ({
      ...prev,
      parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
        m.id === messageId ? { ...m, reactions: updated } : m
      )
    }));
    realtimeService.reactParentStaffMessage(messageId, emoji, userId, existingReactions);
  };

  const handleMarkParentMessagesRead = (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    const now = new Date().toISOString();
    setState(prev => ({
      ...prev,
      parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
        messageIds.includes(m.id) ? { ...m, read: true, status: 'read', readAt: now, seenAt: now } : m
      )
    }));
    realtimeService.markParentStaffMessagesRead(messageIds);
  };

  const handleSendChatMessage = (msgData: Omit<ChatChannelMessage, 'id' | 'timestamp'>) => {
    const newMsg: ChatChannelMessage = {
      ...msgData,
      id: 'CHAT-' + Date.now(),
      timestamp: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      chatMessages: [...(prev.chatMessages || []), newMsg]
    }));
    realtimeService.sendChatMessage(newMsg);
  };

  const handleEditChatMessage = (messageId: string, newMessage: string) => {
    setState(prev => {
      const updatedMessages = (prev.chatMessages || []).map(m => 
        m.id === messageId ? { ...m, message: newMessage } : m
      );
      const updated = { ...prev, chatMessages: updatedMessages };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.editChatMessage(messageId, newMessage);
  };

  const handleDeleteChatMessage = (messageId: string) => {
    setState(prev => {
      const updatedMessages = (prev.chatMessages || []).filter(m => m.id !== messageId);
      const updated = { ...prev, chatMessages: updatedMessages };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.deleteChatMessage(messageId);
  };

  const handleDeleteMultipleChatMessages = (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    setState(prev => {
      const updatedMessages = (prev.chatMessages || []).filter(m => !messageIds.includes(m.id));
      const updated = { ...prev, chatMessages: updatedMessages };
      stateService.saveState(updated);
      return updated;
    });
    realtimeService.deleteChatMessages(messageIds);
  };

  const handleCreateMeeting = (meetingData: Omit<MeetingSession, 'id' | 'createdAt'>) => {
    const meeting: MeetingSession = {
      ...meetingData,
      id: 'MTG-' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      meetings: [meeting, ...(prev.meetings || [])]
    }));
    realtimeService.createMeeting(meeting);
  };

  const handleInitiateCall = (receiverId: string, receiverName: string, receiverRole: UserRole, type: 'voice' | 'video'): CallSession => {
    const callerName = currentUser || (role === UserRole.PARENT ? (currentParentObj?.fullName || 'Parent') : 'Caller');
    const session: CallSession = {
      id: 'CALL-' + Date.now(),
      callerId: currentUser || (currentParentObj?.id) || 'usr-' + Date.now(),
      callerName,
      callerRole: role,
      receiverId,
      receiverName,
      receiverRole,
      type,
      status: 'ringing',
      startedAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      callSessions: [session, ...(prev.callSessions || [])]
    }));
    realtimeService.initiateCall(session);
    return session;
  };

  const handleUpdateCallStatus = (callId: string, status: CallSession['status']) => {
    setState(prev => ({
      ...prev,
      callSessions: (prev.callSessions || []).map(c => c.id === callId ? { ...c, status } : c)
    }));
    realtimeService.updateCallStatus(callId, status);
  };

  const handleNav = (v: any) => {
    if (v === 'admin' && role !== UserRole.ADMIN && !activeTeacherDelegation) {
      if (!isSecretAdminUnlocked && getDedicatedAppMode() !== 'admin') {
        setView('home');
        return;
      }
    }
    if (v === 'teacherLogin' && role !== UserRole.TEACHER) {
      if (!isSecretStaffUnlocked && getDedicatedAppMode() !== 'staff') {
        setView('home');
        return;
      }
    }
    if ((v === 'apply' || v === 'portal') && role === UserRole.GUEST) {
        setLoginError("You must log in to access admission forms and school fees.");
        setView('studentAuth');
        return;
    }
    if ((v === 'communityHub' || v === 'parentStaffChat') && role === UserRole.GUEST) {
        setLoginError("Please log in to access the School Live Hub, Chat, and Direct Messaging.");
        setView('studentAuth');
        return;
    }
    if (v === 'parentPortal' && role !== UserRole.PARENT) {
      setView('parentAuth');
      return;
    }
    setLoginError('');
    setView(v);
    if (role !== UserRole.GUEST) {
      saveAuthSession(role, currentUser, currentParentId, v);
    }
  };

  const currentStudentObj = (role === UserRole.STUDENT && currentUser)
    ? (state.studentAccounts.find(s => 
        (s.name && s.name.trim().toLowerCase() === currentUser.trim().toLowerCase()) || 
        (s.id && s.id.trim().toLowerCase() === currentUser.trim().toLowerCase()) || 
        (s.email && s.email.trim().toLowerCase() === currentUser.trim().toLowerCase())
      ) || null)
    : null;
  const currentTeacherObj = role === UserRole.TEACHER ? state.teachers.find(t => t.username.toLowerCase() === currentUser?.toLowerCase()) : null;
  const currentParentObj = (role === UserRole.PARENT && (currentParentId || currentUser))
    ? (state.parents || []).find(p => p.id === currentParentId || (p.fullName && p.fullName.trim().toLowerCase() === currentUser?.trim().toLowerCase()) || (p.email && p.email.trim().toLowerCase() === currentUser?.trim().toLowerCase()))
    : null;

  const studentPayments = (currentStudentObj || currentUser)
    ? state.payments.filter(p => 
        (currentStudentObj && p.studentId === currentStudentObj.id) ||
        (currentStudentObj && p.studentName && p.studentName.trim().toLowerCase() === currentStudentObj.name.trim().toLowerCase()) ||
        (currentUser && p.studentName && p.studentName.trim().toLowerCase() === currentUser.trim().toLowerCase())
      )
    : [];
  const totalPaid = studentPayments.reduce((acc, p) => acc + p.amount, 0);
  const targetFee = (currentStudentObj && currentStudentObj.grade && state.fees[currentStudentObj.grade]) ? state.fees[currentStudentObj.grade] : 0;
  const paymentProgress = targetFee > 0 ? Math.min(100, Math.round((totalPaid / targetFee) * 100)) : 0;

  // Offline service worker academic cache strategy: Automatically keep student records offline-ready
  useEffect(() => {
    if (currentStudentObj) {
      offlineAcademicService.cacheForOffline(
        currentStudentObj,
        state.results,
        state.timetables || [],
        state.courses,
        state.announcements
      );
    }
  }, [currentStudentObj, state.results, state.timetables, state.courses, state.announcements]);

  const getPageClosedStatus = (pageView: string): { isClosed: boolean; pageName: string; notice: string } => {
    if (role === UserRole.ADMIN) {
      return { isClosed: false, pageName: '', notice: '' };
    }

    const access = state.userPagesAccess;
    if (!access) {
      return { isClosed: false, pageName: '', notice: '' };
    }

    let pageKey: UserPageKey | null = null;
    if (pageView === 'apply') pageKey = 'apply';
    else if (pageView === 'feeChecker') pageKey = 'feeChecker';
    else if (pageView === 'resultChecker') pageKey = 'resultChecker';
    else if (pageView === 'studentReceipts') pageKey = 'studentReceipts';
    else if (pageView === 'parentPortal' || pageView === 'parentAuth') pageKey = 'parentPortal';
    else if (pageView === 'portal' || pageView === 'studentAuth') pageKey = 'studentPortal';
    else if (pageView === 'parentStaffChat') pageKey = 'parentStaffChat';
    else if (pageView === 'communityHub') pageKey = 'communityHub';
    else if (pageView === 'about') pageKey = 'about';

    if (!pageKey) {
      return { isClosed: false, pageName: '', notice: '' };
    }

    const pageMeta = ALL_USER_PAGES.find(p => p.id === pageKey);
    const pageTitle = pageMeta?.label || 'This Portal Section';

    if (access.allPagesClosed) {
      return {
        isClosed: true,
        pageName: pageTitle,
        notice: access.globalClosedMessage || 'All user pages are temporarily undergoing scheduled administrative maintenance by the School Proprietor. Please check back shortly.'
      };
    }

    const pageItem = access.pages?.[pageKey];
    if (pageItem && pageItem.isOpen === false) {
      return {
        isClosed: true,
        pageName: pageTitle,
        notice: pageItem.closedReason || `${pageTitle} is temporarily closed by administrative directive.`
      };
    }

    return { isClosed: false, pageName: '', notice: '' };
  };

  const closedStatus = getPageClosedStatus(view);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col font-sans bg-slate-50">
      <Header 
        role={role} 
        setRole={setRole} 
        setView={handleNav} 
        activeView={view} 
        onOpenDownloadModal={() => setIsDownloadModalOpen(true)}
        isAppInstalled={isAppInstalled}
        hasActiveDelegation={!!activeTeacherDelegation}
        userPagesAccess={state.userPagesAccess}
        onLogout={handleLogout}
        currentStudent={currentStudentObj}
        currentParent={currentParentObj}
        allStudents={state.studentAccounts}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      {/* Offline Service Worker Network Status & Cached Academic Records Bar */}
      <OfflineModeBanner currentStudentId={currentStudentObj?.id} />

      <main className="flex-grow w-full max-w-full overflow-x-clip pb-24 md:pb-0">
        {closedStatus.isClosed ? (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-12 sm:py-16">
            <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-[2.5rem] border-4 border-amber-300 p-8 sm:p-12 shadow-2xl text-center space-y-6">
              <div className="w-20 h-20 bg-amber-100 text-amber-900 rounded-3xl flex items-center justify-center text-4xl mx-auto border-2 border-amber-200 shadow-inner">
                🔒
              </div>

              <div>
                <span className="inline-block px-4 py-1.5 bg-amber-100 text-amber-900 text-xs font-black uppercase tracking-widest rounded-full mb-3">
                  Administrative Access Restriction
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-blue-950 font-serif">
                  {closedStatus.pageName} is Temporarily Closed
                </h2>
                <p className="text-sm text-slate-500 font-medium mt-2">
                  Access to this portal section is presently closed by the School Administration.
                </p>
              </div>

              <div className="p-6 bg-slate-50 border-2 border-slate-200 rounded-3xl text-left">
                <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  Official Proprietor / Administrative Note:
                </p>
                <p className="text-sm font-bold text-blue-900 leading-relaxed">
                  "{closedStatus.notice}"
                </p>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setView('home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[44px] w-full sm:w-auto px-8 py-4 bg-blue-950 hover:bg-blue-900 text-yellow-400 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl transition-all hover:scale-105 active:scale-95"
                >
                  Return to Homepage
                </button>

                <a
                  href="https://wa.me/2347085596586?text=Hello%20God's%20Hand%20International%20Model%20School,%20I%20need%20inquiry%20regarding%20a%20portal%20page"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] w-full sm:w-auto px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition-all hover:scale-105 active:scale-95 flex items-center justify-center gap-2"
                >
                  <span>💬</span>
                  <span>Contact School Admin</span>
                </a>
              </div>
            </div>
            </div>
          </div>
        ) : (
          <>
            {view === 'home' && (
          <>
            <Hero 
              announcements={state.announcements} 
              calendar={state.academicCalendar}
              onApply={() => handleNav('apply')}
              onAbout={() => handleNav('about')}
              onCheckFees={() => handleNav('feeChecker')}
              onParentPortal={() => handleNav(role === UserRole.PARENT ? 'parentPortal' : 'parentAuth')}
              onOpenDownloadModal={() => setIsDownloadModalOpen(true)}
              onOpenSearch={() => setIsSearchOpen(true)}
              isAppInstalled={isAppInstalled}
            />
            <HomeClassTimetableSection
              timetables={state.timetables || []}
              examTimetables={state.examTimetables || []}
              activeTerm={state.activeTerm || 'First Term'}
              onOpenCbtPortal={(grade) => {
                setSelectedCbtExamId(null);
                setSelectedCbtGrade(grade || null);
                setView('cbtExam');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </>
        )}

        {view === 'parentAuth' && (
          <ParentAuth 
            onLogin={handleParentLogin}
            onRegister={handleParentRegister}
            onBack={() => setView('home')}
            error={loginError}
            onResetPassword={handleResetParentPassword}
          />
        )}

        {view === 'parentPortal' && (
          role === UserRole.PARENT && currentParentObj ? (
            <ParentDashboard 
              parent={currentParentObj}
              allStudents={state.studentAccounts}
              fees={state.fees}
              payments={state.payments}
              attendance={state.attendance}
              results={state.results}
              resultPublishRequests={state.resultPublishRequests || []}
              calendar={state.academicCalendar}
              announcements={state.announcements}
              onSubmitFeePayment={handleSubmitParentPayment}
              onSimulateGateScan={handleSimulateGateScan}
              onGoToReceipts={() => {
                setView('studentReceipts');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenResultChecker={() => {
                setView('resultChecker');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onMessageTeacher={() => {
                setView('parentStaffChat');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onGoToCommunity={() => {
                setView('communityHub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onLogout={handleLogout}
              bankAccountConfig={state.bankAccountConfig}
              resultCheckerFees={state.resultCheckerFees}
              resultCheckerFeesByGrade={state.resultCheckerFeesByGrade}
              examTimetables={state.examTimetables || []}
            />
          ) : (
            <ParentAuth 
              onLogin={handleParentLogin}
              onRegister={handleParentRegister}
              onBack={() => setView('home')}
              error={loginError || 'Please log in to access your parent portal.'}
              onResetPassword={handleResetParentPassword}
            />
          )
        )}

        {view === 'about' && (
          <AboutUs 
            onApply={() => handleNav('apply')}
            onCheckFees={() => handleNav('feeChecker')}
            onBack={() => handleNav('home')}
          />
        )}

        {view === 'apply' && (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
            <div className="max-w-4xl mx-auto">
              <StudentPortal 
                fees={state.fees} 
                existingPayments={studentPayments}
                currentStudentId={currentStudentObj?.id || null}
                currentStudentName={currentStudentObj?.name || null}
                currentStudentGrade={currentStudentObj?.grade || null}
                onSubmit={addPayment} 
                onBack={() => setView(role === UserRole.STUDENT ? 'portal' : 'home')} 
                bankAccountConfig={state.bankAccountConfig}
              />
            </div>
          </div>
        )}

        {view === 'studentAuth' && (
          <StudentAuth 
            onLogin={handleStudentLogin}
            onRegister={createStudentAccount}
            onBack={() => setView('home')}
            error={loginError}
            onResetPassword={handleResetStudentPassword}
          />
        )}

        {view === 'portal' && (
          (role === UserRole.STUDENT && currentStudentObj) ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12 text-center">
              <div className="max-w-4xl mx-auto">
                <div className="bg-white p-4 sm:p-8 md:p-10 rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl border-2 border-slate-100 border-t-8 border-t-yellow-400">
                  
                  <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-8 sm:mb-10 text-left gap-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0">
                      {/* Student Photo Avatar */}
                      <div className="shrink-0">
                        <div className="w-20 h-20 rounded-2xl bg-slate-100 border-2 border-yellow-400 overflow-hidden flex items-center justify-center shadow-md">
                          {currentStudentObj.photo ? (
                            <img src={currentStudentObj.photo} alt={currentStudentObj.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-3xl font-black text-blue-900">
                              {currentStudentObj.name ? currentStudentObj.name.charAt(0).toUpperCase() : '👨‍🎓'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-blue-900 mb-1 font-serif break-words whitespace-normal">Welcome, {currentStudentObj.name || currentUser}</h2>
                        <p className="text-[11px] font-black text-slate-400 uppercase tracking-wider break-words whitespace-normal">
                          Grade: {currentStudentObj.grade || 'N/A'} • Student ID: {currentStudentObj.id || 'N/A'}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-1 break-words ${
                            currentStudentObj.nin 
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}>
                            <span>{currentStudentObj.nin ? '✓' : '⚠️'}</span>
                            <span>{currentStudentObj.nin ? `NIN: ${currentStudentObj.nin}` : 'NIN Pending'}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowStudentIDCardModal(true)}
                            className="min-h-[44px] px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-[11px] font-black uppercase tracking-wider transition-colors"
                          >
                            {currentStudentObj.nin ? 'Edit NIN' : '+ Add NIN'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowStudentIDCardModal(true)}
                            className="min-h-[44px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-[11px] font-black uppercase tracking-wider shadow-xs transition-colors flex items-center gap-1.5"
                            title="Update passport picture or NIN"
                          >
                            <span>📷</span>
                            <span>Update Photo</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 md:mt-0 bg-blue-50 p-4 rounded-2xl border border-blue-100 w-full md:w-auto md:min-w-[220px]">
                      <div className="flex justify-between text-[10px] font-black text-blue-900 uppercase tracking-widest mb-2">
                        <span>Payment Status</span>
                        <span>{paymentProgress}%</span>
                      </div>
                      <div className="w-full h-3 bg-white rounded-full border border-blue-100 mb-2 p-0.5">
                        <div className="h-full bg-blue-900 rounded-full transition-all duration-1000" style={{ width: `${paymentProgress}%` }}></div>
                      </div>
                      <button 
                        onClick={() => {
                          setView('feeChecker');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="min-h-[44px] px-2 py-1 text-[11px] font-black text-blue-800 hover:text-blue-950 uppercase tracking-wider underline flex items-center gap-1"
                      >
                        💳 Check Fee Statement →
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Official Student ID Card PDF Trigger */}
                    <button 
                      onClick={() => setShowStudentIDCardModal(true)}
                      className="min-h-[44px] p-4 sm:p-5 bg-gradient-to-br from-blue-950 via-blue-900 to-indigo-950 text-white rounded-2xl sm:rounded-[2rem] hover:from-blue-900 hover:to-indigo-900 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1 border-2 border-yellow-400"
                      title="Download Official Student Identity Card as a high-resolution PDF"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 group-hover:scale-110 transition-transform">🪪</span>
                      <span className="font-black uppercase text-[11px] tracking-wider text-yellow-300 break-words whitespace-normal">ID Card (PDF)</span>
                    </button>

                    <button 
                      onClick={() => setShowQRModal(true)}
                      className="min-h-[44px] p-4 sm:p-5 bg-yellow-400 text-blue-900 rounded-2xl sm:rounded-[2rem] hover:bg-yellow-500 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 group-hover:scale-110 transition-transform">🆔</span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">Attendance QR</span>
                    </button>

                    <button 
                      onClick={() => {
                        const el = document.getElementById('student-timetable-section');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] p-4 sm:p-5 bg-blue-900 text-white rounded-2xl sm:rounded-[2rem] hover:bg-blue-800 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1 border-2 border-yellow-400/40"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 text-yellow-400 group-hover:scale-110 transition-transform">🗓️</span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">Timetable</span>
                    </button>

                    <button 
                      onClick={() => {
                        const el = document.getElementById('student-assignments-section');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] p-4 sm:p-5 bg-amber-500 text-blue-950 rounded-2xl sm:rounded-[2rem] hover:bg-amber-400 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1 border-2 border-amber-600/30"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 group-hover:scale-110 transition-transform">📝</span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">Assignments</span>
                    </button>

                    <button 
                      onClick={() => {
                        const el = document.getElementById('student-timetable-section');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="min-h-[44px] p-4 sm:p-5 bg-slate-800 text-white rounded-2xl sm:rounded-[2rem] hover:bg-slate-700 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 text-yellow-400 group-hover:scale-110 transition-transform">📚</span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">Subjects</span>
                    </button>

                    <button 
                      onClick={() => {
                        setSelectedCbtExamId(null);
                        setSelectedCbtGrade(currentStudentObj.grade);
                        setView('cbtExam');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="min-h-[44px] p-4 sm:p-5 bg-emerald-600 text-white rounded-2xl sm:rounded-[2rem] hover:bg-emerald-700 transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1 border-2 border-yellow-400/50"
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 group-hover:scale-110 transition-transform">💻</span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">Timed CBT Exam</span>
                    </button>

                    <button 
                      onClick={() => setView('apply')}
                      className={`min-h-[44px] p-4 sm:p-5 rounded-2xl sm:rounded-[2rem] transition-all flex flex-col items-center justify-center group shadow-xl hover:-translate-y-1 ${paymentProgress < 100 ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-green-50 text-green-700 border-2 border-green-200 cursor-default'}`}
                    >
                      <span className="block text-2xl sm:text-3xl mb-1.5 group-hover:scale-110 transition-transform">
                        {paymentProgress < 100 ? '₦' : '✅'}
                      </span>
                      <span className="font-black uppercase text-[11px] tracking-wider break-words whitespace-normal">
                        {paymentProgress < 100 ? 'Pay Fees' : 'Fees Settled'}
                      </span>
                    </button>
                  </div>

                {showQRModal && currentStudentObj && (() => {
                  const termInfo = currentStudentObj.qrGenerations?.[selectedTermForQR] || { count: 0, qrCodeValue: '', generatedAt: '' };
                  const activeQrValue = termInfo.qrCodeValue || `GHS-ATT|${currentStudentObj.id}|${selectedTermForQR}|default`;

                  return (
                  <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-blue-900/80 backdrop-blur-sm">
                    <div className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto text-center shadow-2xl animate-in zoom-in duration-300 space-y-4">
                      <div className="flex items-start justify-between gap-3 text-left">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-xl sm:text-2xl font-black text-blue-900 font-serif break-words">Term QR Code Pass</h3>
                          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider break-words">Generate & Scan for Daily Attendance</p>
                        </div>
                        <button 
                          type="button"
                          onClick={() => setShowQRModal(false)}
                          className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 font-black text-lg flex items-center justify-center shrink-0"
                          aria-label="Close QR Modal"
                        >
                          ✕
                        </button>
                      </div>

                      {(paymentProgress === 100 || currentStudentObj.entryAllowed) ? (
                        <>
                          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-xs font-black text-blue-900 uppercase tracking-widest pl-1 text-left">Select Term:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {['First Term', 'Second Term', 'Third Term'].map(t => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setSelectedTermForQR(t)}
                                  className={`min-h-[44px] px-3 py-2 rounded-xl text-[11px] font-black uppercase transition-all ${selectedTermForQR === t ? 'bg-blue-900 text-yellow-400 shadow-md' : 'bg-white text-slate-500 hover:bg-slate-200 border border-slate-200'}`}
                                >
                                  {t.replace(' Term', '')}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-left min-w-0">
                              <p className="text-[10px] font-black text-blue-900 uppercase">Term Allowance</p>
                              <p className="text-xs font-bold text-slate-600 break-words">{termInfo.count}/2 Generations Used</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => generateTermQrCode(currentStudentObj.id, selectedTermForQR)}
                              disabled={termInfo.count >= 2}
                              className={`min-h-[44px] px-4 py-2 rounded-xl text-[11px] font-black uppercase transition-all shadow-md ${termInfo.count >= 2 ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-yellow-400 text-blue-900 hover:bg-yellow-500'}`}
                            >
                              {termInfo.count === 0 ? 'Generate QR Code' : termInfo.count === 1 ? 'Generate 2nd QR Code' : 'Max Limit (2/2)'}
                            </button>
                          </div>

                          {termInfo.count === 0 && !termInfo.qrCodeValue ? (
                            <div className="bg-amber-50 border-2 border-dashed border-amber-200 p-6 sm:p-8 rounded-3xl text-amber-800">
                              <span className="text-4xl block mb-2">⚡</span>
                              <p className="font-black text-xs uppercase mb-1">No QR Code Generated Yet</p>
                              <p className="text-[11px] font-medium text-amber-700">Click the "Generate QR Code" button above to create your attendance pass for {selectedTermForQR}. (Max 2 times per term)</p>
                            </div>
                          ) : (
                            <>
                              <div className="bg-slate-50 p-6 rounded-3xl inline-block border-4 border-slate-100 shadow-inner my-4">
                                <QRCodeSVG 
                                  id={`student-qr-svg-${currentStudentObj.id}`}
                                  value={activeQrValue} 
                                  size={180}
                                  level="H"
                                  includeMargin={true}
                                />
                              </div>

                              <div className="text-left space-y-1 bg-blue-50 p-4 rounded-2xl border border-blue-100 text-xs">
                                <p className="font-black text-blue-900 uppercase">Term: <span className="text-slate-600 font-bold ml-1">{selectedTermForQR}</span></p>
                                <p className="font-black text-blue-900 uppercase">Student: <span className="text-slate-600 font-bold ml-1">{currentStudentObj.name} ({currentStudentObj.grade})</span></p>
                                {termInfo.generatedAt && (
                                  <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">Generated on: {new Date(termInfo.generatedAt).toLocaleString()}</p>
                                )}
                              </div>

                              {/* Active Status Badge */}
                              <div className="mt-3 py-2 px-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-emerald-800 uppercase tracking-wide">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                  <span>Active Pass — Valid Until New Pass Generated</span>
                                </span>
                                <p className="text-[10px] text-emerald-700 font-medium mt-0.5">
                                  This QR code remains fully active for daily school gate entry and classroom attendance until you generate a new QR pass.
                                </p>
                              </div>

                              {/* Download Attendance QR Code as Image Buttons (Active until new QR code is generated) */}
                              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                                <div className="flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-wider px-1">
                                  <span>Download For Printing / Storage:</span>
                                  <span className="text-emerald-700 font-bold">✓ Ready</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      downloadQrCodeImage(
                                        `student-qr-svg-${currentStudentObj.id}`,
                                        `GodsHand_${currentStudentObj.name}_${selectedTermForQR}_QR`,
                                        {
                                          format: 'png',
                                          studentName: currentStudentObj.name,
                                          grade: currentStudentObj.grade,
                                          term: selectedTermForQR,
                                          studentId: currentStudentObj.id
                                        }
                                      );
                                    }}
                                    className="min-h-[44px] py-3 px-3 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-1.5"
                                    title="Download your active QR code pass as a high-resolution PNG image file"
                                  >
                                    <span>📥</span>
                                    <span>Download PNG</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      downloadQrCodeImage(
                                        `student-qr-svg-${currentStudentObj.id}`,
                                        `GodsHand_${currentStudentObj.name}_${selectedTermForQR}_QR`,
                                        {
                                          format: 'jpeg',
                                          studentName: currentStudentObj.name,
                                          grade: currentStudentObj.grade,
                                          term: selectedTermForQR,
                                          studentId: currentStudentObj.id
                                        }
                                      );
                                    }}
                                    className="min-h-[44px] py-3 px-3 bg-slate-800 hover:bg-slate-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-1.5"
                                    title="Download your active QR code pass as a JPEG image file"
                                  >
                                    <span>🖼️</span>
                                    <span>Download JPEG</span>
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => window.print()}
                                  className="min-h-[44px] w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5"
                                  title="Print attendance gate pass card"
                                >
                                  <span>🖨️</span>
                                  <span>Print Pass Card</span>
                                </button>
                              </div>
                            </>
                          )}
                        </>
                      ) : (
                        <div className="py-12 px-4">
                          <div className="text-6xl mb-6">🔒</div>
                          <p className="text-red-500 font-black uppercase text-sm tracking-widest mb-4">Access Restricted</p>
                          <p className="text-slate-500 text-xs font-bold leading-relaxed">
                            Your QR code is locked. Please settle your school fees or contact the administrator for entry clearance.
                          </p>
                          <button 
                            type="button"
                            onClick={() => { setShowQRModal(false); setView('apply'); }}
                            className="min-h-[44px] mt-8 w-full py-4 bg-blue-900 text-yellow-400 rounded-xl font-black uppercase text-xs tracking-widest shadow-lg"
                          >
                            Pay Fees Now
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  );
                })()}

                {/* Class Timetable for Student & Pupils */}
                {currentStudentObj && currentStudentObj.grade && (
                  <div id="student-timetable-section" className="mt-12 text-left">
                    <StudentTimetableCard
                      grade={currentStudentObj.grade}
                      activeTerm={currentStudentObj.activeTerm || 'First Term'}
                      timetables={state.timetables || []}
                      examTimetables={state.examTimetables || []}
                    />
                  </div>
                )}

                {/* Class Homework & Assignments (Basic 5 to SS 3) */}
                {currentStudentObj && (
                  <div id="student-assignments-section" className="mt-8 text-left">
                    <StudentAssignmentsViewer
                      student={currentStudentObj}
                      assignments={state.assignments || []}
                      submissions={state.assignmentSubmissions || []}
                      onSubmitAnswer={handleSubmitAssignment}
                    />
                  </div>
                )}

                <div className="mt-12 sm:mt-16 grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10 text-left">
                   <div>
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-6 border-b-2 border-slate-50 pb-2">
                      <h3 className="text-xl font-black text-blue-900 font-serif">Academic Record</h3>
                      <button
                        onClick={() => {
                          setView('resultChecker');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="min-h-[44px] px-3.5 py-2 bg-yellow-400 hover:bg-yellow-300 text-blue-950 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all shadow-xs"
                      >
                        📄 Download Result PDF →
                      </button>
                    </div>

                    {(() => {
                      const activeTermForStudent = currentStudentObj?.activeTerm || state.activeTerm || 'First Term';
                      const broadcastStatus = currentStudentObj
                        ? getBroadcastStatusForDossier(state.results, state.resultPublishRequests || [], currentStudentObj.grade, activeTermForStudent)
                        : { status: 'unreleased' as const };
                      const isBroadcastReady = broadcastStatus.status === 'approved';
                      const hasTermPaid = currentStudentObj 
                        ? isTermResultFeePaid(state.payments, currentStudentObj.id, currentStudentObj.name, activeTermForStudent, '2025/2026 Academic Session', currentStudentObj.grade)
                        : false;
                      const studentPayments = currentStudentObj 
                        ? state.payments.filter(p => p.studentId === currentStudentObj.id || p.studentName.toLowerCase() === currentStudentObj.name.toLowerCase())
                        : [];
                      const pendingResultPayment = studentPayments.find(p => p.type === 'result_fee' && p.status === 'pending');

                      if (!isBroadcastReady) {
                        return (
                          <div className="p-5 sm:p-6 bg-slate-50 rounded-2xl border-2 border-slate-200 text-center space-y-3">
                            <div className="text-3xl">⏳</div>
                            <h4 className="font-serif font-black text-blue-900 text-sm break-words">
                              {currentStudentObj?.grade} • {activeTermForStudent} Awaiting Admin Broadcast
                            </h4>
                            <p className="text-xs text-slate-600 leading-relaxed font-medium break-words">
                              Results will appear after the School Administrator accepts staff broadcast permission and your Parent unlocks the term on the Result Checker.
                            </p>
                          </div>
                        );
                      }

                      if (!hasTermPaid) {
                        return (
                          <div className="p-5 sm:p-6 bg-amber-50 rounded-2xl border-2 border-amber-200 text-center space-y-3">
                            <div className="text-3xl">🔒</div>
                            <h4 className="font-serif font-black text-blue-900 text-sm break-words">
                              {activeTermForStudent} Report Card Locked
                            </h4>
                            <p className="text-xs text-amber-900 leading-relaxed font-medium break-words">
                              {pendingResultPayment 
                                ? "Your parent's proof of payment (₦1,000) has been uploaded and is currently awaiting confirmation from the administrator."
                                : "Broadcast is approved! Ask your Parent or Guardian to sign in on the Result Checker page and pay the ₦1,000 term clearance fee to unlock your official report card."
                              }
                            </p>
                            <button
                              onClick={() => {
                                setView('resultChecker');
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="min-h-[44px] px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md inline-flex items-center justify-center cursor-pointer"
                            >
                              {pendingResultPayment ? "Check Payment Status" : "Open Parent Result Checker →"}
                            </button>
                          </div>
                        );
                      }

                      const currentClassTermResults = currentStudentObj
                        ? state.results.filter(
                            r =>
                              doesResultBelongToStudent(r, currentStudentObj) &&
                              normalizeGradeKey(r.grade) === normalizeGradeKey(currentStudentObj.grade) &&
                              normalizeTermKey(r.term) === normalizeTermKey(activeTermForStudent)
                          )
                        : [];

                      return (
                        <div className="space-y-3">
                          <button
                            onClick={() => {
                              setView('resultChecker');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="min-h-[44px] w-full py-2.5 px-4 bg-blue-900 hover:bg-blue-800 text-yellow-300 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex flex-wrap items-center justify-between gap-2 shadow-sm"
                          >
                            <span className="flex items-center gap-2 text-left break-words whitespace-normal">
                              <span>📥</span>
                              <span>Download Standard Result Sheet (PDF)</span>
                            </span>
                            <span className="text-[10px] bg-yellow-400 text-blue-950 px-2 py-0.5 rounded font-black shrink-0">Official Crest</span>
                          </button>

                          {currentClassTermResults.length === 0 ? (
                            <p className="p-8 text-center text-slate-300 font-black uppercase text-[10px] bg-slate-50 rounded-2xl border-2 border-dashed">No scores uploaded yet</p>
                          ) : (
                            currentClassTermResults.map(result => (
                              <div key={result.id} className="p-4 sm:p-5 border border-slate-100 rounded-2xl flex flex-wrap justify-between items-center gap-2 bg-slate-50 hover:bg-white hover:shadow-md transition-all">
                                <div className="min-w-0">
                                  <p className="font-black text-blue-900 break-words whitespace-normal">{result.subject}</p>
                                  <p className="text-[10px] text-slate-400 font-black uppercase break-words">{result.grade} • {result.term}</p>
                                </div>
                                <div className={`text-xl font-black shrink-0 ${result.score >= 50 ? 'text-green-600' : 'text-red-500'}`}>
                                  {result.score}%
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-blue-900 mb-6 font-serif border-b-2 border-slate-50 pb-2">Attendance History</h3>
                    <div className="space-y-3">
                      {state.attendance.filter(a => a.studentId === currentStudentObj?.id).length === 0 ? (
                        <p className="p-8 text-center text-slate-300 font-black uppercase text-[10px] bg-slate-50 rounded-2xl border-2 border-dashed">No attendance records yet</p>
                      ) : (
                        state.attendance.filter(a => a.studentId === currentStudentObj?.id).map((record, i) => (
                          <div key={i} className="p-4 sm:p-5 border border-slate-100 rounded-2xl flex flex-wrap justify-between items-center gap-2 bg-green-50 border-green-100">
                             <div className="min-w-0">
                               <p className="font-black text-green-700">Present</p>
                               <p className="text-[10px] text-green-600/80 font-black uppercase break-words">Verified by {record.markedBy}</p>
                             </div>
                             <p className="text-xs font-bold text-green-700 shrink-0">{record.date}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Live Academic Calendar & Bulletins in Student Portal */}
                <div className="mt-12 pt-8 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 text-left">
                  <div className="p-4 sm:p-6 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">📅</span>
                        <h4 className="font-serif font-black text-blue-900 text-base">Academic Calendar</h4>
                      </div>
                      <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[10px] font-black uppercase shrink-0">
                        ● Live Sync
                      </span>
                    </div>
                    {state.academicCalendar ? (
                      <div className="p-4 bg-white rounded-xl font-mono text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed border border-slate-200">
                        {state.academicCalendar}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No calendar posted yet.</p>
                    )}
                  </div>

                  <div className="p-4 sm:p-6 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">📢</span>
                        <h4 className="font-serif font-black text-blue-900 text-base">School Bulletins</h4>
                      </div>
                      <span className="text-[10px] font-black uppercase text-blue-900 bg-blue-100 px-2 py-0.5 rounded-full shrink-0">
                        {state.announcements.length} Live
                      </span>
                    </div>
                    {state.announcements.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No bulletins posted at this time.</p>
                    ) : (
                      <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                        {state.announcements.map(ann => (
                          <div key={ann.id} className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-1">
                            <div className="flex flex-wrap justify-between items-start gap-2">
                              <h5 className="font-serif font-black text-blue-950 text-xs break-words">{ann.title}</h5>
                              <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">{ann.date}</span>
                            </div>
                            <p className="text-xs text-slate-600 whitespace-pre-wrap break-words leading-relaxed">{ann.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Official Student Identity Card (PDF) & NIN Editor Modal */}
                {showStudentIDCardModal && currentStudentObj && (
                  <StudentIDCardModal
                    student={currentStudentObj}
                    isOpen={showStudentIDCardModal}
                    onClose={() => setShowStudentIDCardModal(false)}
                    onUpdateStudent={handleUpdateStudent}
                  />
                )}
              </div>
              </div>
            </div>
          ) : (
            <StudentAuth 
              onLogin={handleStudentLogin}
              onRegister={createStudentAccount}
              onBack={() => setView('home')}
              error={loginError || 'Please log in with your Student ID or Registered Email to access your student portal.'}
              onResetPassword={handleResetStudentPassword}
            />
          )
        )}

        {view === 'teacherLogin' && (
          (isSecretStaffUnlocked || role === UserRole.TEACHER || getDedicatedAppMode() === 'staff') ? (
            <TeacherLoginGateway 
              onLogin={handleTeacherLoginAttempt} 
              onBack={() => {
                maskAndCleanSecretUrl();
                setView('home');
              }} 
              error={loginError} 
              onResetPassword={handleResetTeacherPassword}
            />
          ) : (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-16 sm:py-20 text-center">
              <div className="max-w-md mx-auto">
                <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-200">
                  <span className="text-4xl block mb-3">🔒</span>
                  <h3 className="text-xl font-black text-blue-900 mb-2 font-serif">Staff Portal Restricted</h3>
                  <p className="text-xs text-slate-500 mb-6 font-medium leading-relaxed">
                    The staff and faculty portal gateway is strictly restricted to authorized school teachers.
                  </p>
                  <button
                    onClick={() => {
                      setView('home');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[44px] px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black rounded-xl text-xs uppercase tracking-wider shadow-md cursor-pointer"
                  >
                    Return to School Home
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {view === 'teacher' && (
          role === UserRole.TEACHER ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <TeacherDashboard 
                username={currentUser || 'Staff'} 
                assignedGrades={currentTeacherObj?.assignedGrades || []}
                assignmentRole={currentTeacherObj?.assignmentRole || 'class_teacher'}
                assignedSubjects={currentTeacherObj?.assignedSubjects || []}
                allStudents={state.studentAccounts}
                courses={state.courses}
                results={state.results}
                attendance={state.attendance}
                calendar={state.academicCalendar}
                announcements={state.announcements}
                allowedPages={currentTeacherObj?.allowedPages}
                resultPublishRequests={state.resultPublishRequests || []}
                timedStaffDelegations={state.timedStaffDelegations || []}
                onOpenAdminDelegation={() => {
                  setView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onAddCourse={addCourse}
                onDuplicateCourse={duplicateCourse}
                onAddResult={addResult}
                onMarkAttendance={markAttendance}
                onBatchMarkAttendance={handleBatchMarkAttendance}
                onShiftStudent={shiftStudentToNextClass}
                onBatchShiftStudents={shiftMultipleStudentsToNextClass}
                timetables={state.timetables || []}
                examTimetables={state.examTimetables || []}
                onSaveTimetable={handleSaveClassTimetable}
                parentMessages={state.parentStaffMessages || []}
                parents={state.parents || []}
                onSendParentMessage={handleSendParentMessage}
                onOpenParentMessaging={() => {
                  setView('parentStaffChat');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onRequestPublishResults={handleRequestPublishResults}
                onSendResultsToPupils={handleSendResultsToPupils}
                onBatchSaveResults={handleBatchSaveResults}
                canCreateStudents={currentTeacherObj?.canCreateStudents}
                onAddStudent={handleAddStudentAccount}
                onAddParentAccount={handleAddParentAccount}
                onUpdateStudent={handleUpdateStudent}
                gradingCriteria={state.gradingCriteria}
                currentTerm={state.activeTerm || 'First Term'}
              />
              </div>
            </div>
          ) : (
            <TeacherLoginGateway 
              onLogin={handleTeacherLoginAttempt} 
              onBack={() => {
                maskAndCleanSecretUrl();
                setView('home');
              }} 
              error={loginError} 
              onResetPassword={handleResetTeacherPassword}
            />
          )
        )}

        {view === 'feeChecker' && (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
            <div className="max-w-5xl mx-auto">
              <StudentFeeChecker 
                fees={state.fees}
                students={state.studentAccounts}
                payments={state.payments}
                currentStudent={currentStudentObj || null}
                isLoggedIn={role === UserRole.STUDENT && !!currentStudentObj}
                onLogin={(emailOrId, pass) => {
                  return handleStudentLogin(emailOrId, pass);
                }}
                onPayFees={() => {
                  setView('apply');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onBack={() => {
                  setView(role === UserRole.STUDENT ? 'portal' : 'home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToRegister={() => {
                  setView('studentAuth');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                bankAccountConfig={state.bankAccountConfig}
              />
            </div>
          </div>
        )}

        {view === 'resultChecker' && (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
            <div className="max-w-5xl mx-auto">
              <StudentResultChecker 
                students={state.studentAccounts}
                results={state.results}
                payments={state.payments}
                currentParent={currentParentObj || null}
                isParentLoggedIn={role === UserRole.PARENT && !!currentParentObj}
                onParentLogin={(emailOrPhone, pass) => handleParentLogin(emailOrPhone, pass, null)}
                onGoToParentAuth={() => {
                  setView('parentAuth');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToParentPortal={() => {
                  handleNav('parentPortal');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                resultPublishRequests={state.resultPublishRequests || []}
                activeTerm={state.activeTerm || 'First Term'}
                currentStudent={currentStudentObj || null}
                isLoggedIn={role === UserRole.STUDENT && !!currentStudentObj}
                onLogin={(emailOrId, pass) => {
                  return handleStudentLogin(emailOrId, pass);
                }}
                onSubmitResultPayment={(paymentData) => {
                  return handleSubmitParentPayment(paymentData);
                }}
                onBack={() => {
                  setView(role === UserRole.PARENT ? 'parentPortal' : role === UserRole.STUDENT ? 'portal' : 'home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToStudentAuth={() => {
                  setView('studentAuth');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                bankAccountConfig={state.bankAccountConfig}
                resultCheckerFees={state.resultCheckerFees}
                resultCheckerFeesByGrade={state.resultCheckerFeesByGrade}
              />
            </div>
          </div>
        )}

        {view === 'studentReceipts' && (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
            <div className="max-w-6xl mx-auto">
              <StudentReceiptsDownload 
                payments={state.payments}
                students={state.studentAccounts}
                currentStudent={currentStudentObj || null}
                isLoggedIn={role === UserRole.STUDENT && !!currentStudentObj}
                onLogin={(emailOrId, pass) => handleStudentLogin(emailOrId, pass)}
                onBack={() => {
                  setView(role === UserRole.STUDENT ? 'portal' : role === UserRole.PARENT ? 'parentPortal' : 'home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onPayFees={() => {
                  setView('apply');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          </div>
        )}

        {view === 'admin' && (
          role === UserRole.ADMIN ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <AdminPanel 
                fees={state.fees} 
                applications={state.applications}
                announcements={state.announcements}
                teachers={state.teachers}
                results={state.results}
                courses={state.courses}
                attendance={state.attendance}
                students={state.studentAccounts}
                parents={state.parents || []}
                calendar={state.academicCalendar}
                onUpdateFee={updateFees}
                onUpdateAllFees={updateAllFees}
                resultCheckerFeesByGrade={state.resultCheckerFeesByGrade}
                userPagesAccess={state.userPagesAccess}
                onUpdateUserPagesAccess={handleUpdateUserPagesAccess}
                onAddAnnouncement={addAnnouncement}
                onUpdateAnnouncement={updateAnnouncement}
                onDeleteAnnouncement={deleteAnnouncement}
                onCreateTeacher={createTeacherAccount}
                onUpdateTeacher={handleUpdateTeacher}
                onUpdateTeacherPermissions={updateTeacherPermissions}
                onDeleteTeacher={deleteTeacherAccount}
                onAddCourse={addCourse}
                onDuplicateCourse={duplicateCourse}
                onUpdateCalendar={updateCalendar}
                onToggleStudentEntry={toggleStudentEntry}
                onAdminLinkChild={handleAdminLinkChild}
                onAdminUnlinkChild={handleAdminUnlinkChild}
                payments={state.payments}
                resultPublishRequests={state.resultPublishRequests || []}
                onConfirmPayment={handleConfirmPayment}
                onDeclinePayment={handleDeclinePayment}
                onConfirmAllPending={handleConfirmAllPending}
                onAddChatMessage={handleAddPaymentChatMessage}
                onApprovePublishRequest={handleApprovePublishRequest}
                onRejectPublishRequest={handleRejectPublishRequest}
                onBroadcastResultsToClass={handleSendResultsToPupils}
                timedStaffDelegations={state.timedStaffDelegations || []}
                onGrantStaffDelegation={handleGrantStaffDelegation}
                onRevokeStaffDelegation={handleRevokeStaffDelegation}
                activeTerm={state.activeTerm || 'First Term'}
                onAdvanceTerm={handleAdvanceTerm}
                onNavigateToView={setView}
                bankAccountConfig={state.bankAccountConfig}
                onUpdateBankAccountConfig={handleUpdateBankAccountConfig}
                onMarkAttendance={markAttendance}
                onUpdateStudentBalance={handleUpdateStudentBalance}
                onAddStudent={handleAddStudentAccount}
                onAddParent={handleAddParentAccount}
                assignments={state.assignments || []}
                onAddAssignment={handleAddAssignment}
                onUpdateAssignment={handleUpdateAssignment}
                onDeleteAssignment={handleDeleteAssignment}
                gradingCriteria={state.gradingCriteria}
                onSaveGradingCriteria={handleSaveGradingCriteria}
                onRecordDirectPayment={handleRecordDirectPayment}
                onUpdateStudent={handleUpdateStudent}
                onSaveResult={handleSaveAdminResult}
                onDeleteResult={handleDeleteResult}
                onBatchSaveResults={handleBatchSaveResults}
                examTimetables={state.examTimetables || []}
                onSaveExamTimetable={handleSaveExamTimetable}
                onDeleteExamTimetable={handleDeleteExamTimetable}
                cbtExams={state.cbtExams || []}
                cbtAttempts={state.cbtAttempts || []}
                onSaveCbtExam={handleSaveCbtExam}
                onDeleteCbtExam={handleDeleteCbtExam}
                onLaunchCbtExam={(examId) => {
                  setSelectedCbtExamId(examId);
                  setSelectedCbtGrade(null);
                  setView('cbtExam');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
              </div>
            </div>
          ) : (role === UserRole.TEACHER && activeTeacherDelegation) ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <AdminPanel 
                fees={state.fees} 
                applications={state.applications}
                announcements={state.announcements}
                teachers={state.teachers}
                results={state.results}
                courses={state.courses}
                attendance={state.attendance}
                students={state.studentAccounts}
                parents={state.parents || []}
                calendar={state.academicCalendar}
                onUpdateFee={updateFees}
                onUpdateAllFees={updateAllFees}
                resultCheckerFeesByGrade={state.resultCheckerFeesByGrade}
                userPagesAccess={state.userPagesAccess}
                onUpdateUserPagesAccess={handleUpdateUserPagesAccess}
                onAddAnnouncement={addAnnouncement}
                onUpdateAnnouncement={updateAnnouncement}
                onDeleteAnnouncement={deleteAnnouncement}
                onCreateTeacher={createTeacherAccount}
                onUpdateTeacher={handleUpdateTeacher}
                onUpdateTeacherPermissions={updateTeacherPermissions}
                onDeleteTeacher={deleteTeacherAccount}
                onAddCourse={addCourse}
                onDuplicateCourse={duplicateCourse}
                onUpdateCalendar={updateCalendar}
                onToggleStudentEntry={toggleStudentEntry}
                onAdminLinkChild={handleAdminLinkChild}
                onAdminUnlinkChild={handleAdminUnlinkChild}
                payments={state.payments}
                resultPublishRequests={state.resultPublishRequests || []}
                onConfirmPayment={handleConfirmPayment}
                onDeclinePayment={handleDeclinePayment}
                onConfirmAllPending={handleConfirmAllPending}
                onAddChatMessage={handleAddPaymentChatMessage}
                onApprovePublishRequest={handleApprovePublishRequest}
                onRejectPublishRequest={handleRejectPublishRequest}
                onBroadcastResultsToClass={handleSendResultsToPupils}
                allowedAdminSections={activeTeacherDelegation.grantedSections}
                delegationExpiresAt={activeTeacherDelegation.expiresAt}
                activeStaffName={activeTeacherDelegation.teacherName}
                activeTerm={state.activeTerm || 'First Term'}
                onNavigateToView={setView}
                bankAccountConfig={state.bankAccountConfig}
                onUpdateBankAccountConfig={handleUpdateBankAccountConfig}
                onMarkAttendance={markAttendance}
                onUpdateStudentBalance={handleUpdateStudentBalance}
                onAddStudent={handleAddStudentAccount}
                onAddParent={handleAddParentAccount}
                assignments={state.assignments || []}
                onAddAssignment={handleAddAssignment}
                onUpdateAssignment={handleUpdateAssignment}
                onDeleteAssignment={handleDeleteAssignment}
                gradingCriteria={state.gradingCriteria}
                onSaveGradingCriteria={handleSaveGradingCriteria}
                onRecordDirectPayment={handleRecordDirectPayment}
                onUpdateStudent={handleUpdateStudent}
                onSaveResult={handleSaveAdminResult}
                onDeleteResult={handleDeleteResult}
                onBatchSaveResults={handleBatchSaveResults}
                examTimetables={state.examTimetables || []}
                onSaveExamTimetable={handleSaveExamTimetable}
                onDeleteExamTimetable={handleDeleteExamTimetable}
                cbtExams={state.cbtExams || []}
                cbtAttempts={state.cbtAttempts || []}
                onSaveCbtExam={handleSaveCbtExam}
                onDeleteCbtExam={handleDeleteCbtExam}
                onLaunchCbtExam={(examId) => {
                  setSelectedCbtExamId(examId);
                  setSelectedCbtGrade(null);
                  setView('cbtExam');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onExitDelegation={() => {
                  setView('teacher');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
              </div>
            </div>
          ) : (isSecretAdminUnlocked || activeTeacherDelegation || getDedicatedAppMode() === 'admin') ? (
            <AdminLoginGateway 
              onLogin={handleAdminLoginAttempt}
              onBack={() => {
                maskAndCleanSecretUrl();
                setView('home');
              }}
              error={loginError}
              onResetKey={handleResetAdminKey}
            />
          ) : (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-16 sm:py-20 text-center">
              <div className="max-w-md mx-auto">
                <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-200">
                  <span className="text-4xl block mb-3">🔒</span>
                  <h3 className="text-xl font-black text-blue-900 mb-2 font-serif">Proprietor Access Restricted</h3>
                  <p className="text-xs text-slate-500 mb-6 font-medium leading-relaxed">
                    The proprietor portal gateway is restricted and can only be accessed through designated administrative authorization.
                  </p>
                  <button
                    onClick={() => {
                      setView('home');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[44px] px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-yellow-400 font-black rounded-xl text-xs uppercase tracking-wider shadow-md cursor-pointer"
                  >
                    Return to School Home
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {/* ATTENDANCE CAMERA SCANNING: STRICTLY FOR ADMIN & STAFF ONLY */}
        {view === 'attendanceScanning' && (
          (role === UserRole.ADMIN || (role === UserRole.TEACHER && activeTeacherDelegation)) ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <AdminPanel 
                fees={state.fees} 
                applications={state.applications}
                announcements={state.announcements}
                teachers={state.teachers}
                results={state.results}
                courses={state.courses}
                attendance={state.attendance}
                students={state.studentAccounts}
                parents={state.parents || []}
                calendar={state.academicCalendar}
                onUpdateFee={updateFees}
                onUpdateAllFees={updateAllFees}
                resultCheckerFeesByGrade={state.resultCheckerFeesByGrade}
                userPagesAccess={state.userPagesAccess}
                onUpdateUserPagesAccess={handleUpdateUserPagesAccess}
                onAddAnnouncement={addAnnouncement}
                onUpdateAnnouncement={updateAnnouncement}
                onDeleteAnnouncement={deleteAnnouncement}
                onCreateTeacher={createTeacherAccount}
                onUpdateTeacherPermissions={updateTeacherPermissions}
                onDeleteTeacher={deleteTeacherAccount}
                onAddCourse={addCourse}
                onDuplicateCourse={duplicateCourse}
                onUpdateCalendar={updateCalendar}
                onToggleStudentEntry={toggleStudentEntry}
                onAdminLinkChild={handleAdminLinkChild}
                onAdminUnlinkChild={handleAdminUnlinkChild}
                payments={state.payments}
                resultPublishRequests={state.resultPublishRequests || []}
                onConfirmPayment={handleConfirmPayment}
                onDeclinePayment={handleDeclinePayment}
                onConfirmAllPending={handleConfirmAllPending}
                onAddChatMessage={handleAddPaymentChatMessage}
                onApprovePublishRequest={handleApprovePublishRequest}
                onRejectPublishRequest={handleRejectPublishRequest}
                onBroadcastResultsToClass={handleSendResultsToPupils}
                timedStaffDelegations={state.timedStaffDelegations || []}
                onGrantStaffDelegation={handleGrantStaffDelegation}
                onRevokeStaffDelegation={handleRevokeStaffDelegation}
                activeTerm={state.activeTerm || 'First Term'}
                onAdvanceTerm={handleAdvanceTerm}
                onNavigateToView={setView}
                bankAccountConfig={state.bankAccountConfig}
                onUpdateBankAccountConfig={handleUpdateBankAccountConfig}
                onMarkAttendance={markAttendance}
                onUpdateStudentBalance={handleUpdateStudentBalance}
                onAddStudent={handleAddStudentAccount}
                onAddParent={handleAddParentAccount}
                assignments={state.assignments || []}
                onAddAssignment={handleAddAssignment}
                onUpdateAssignment={handleUpdateAssignment}
                onDeleteAssignment={handleDeleteAssignment}
                examTimetables={state.examTimetables || []}
                onSaveExamTimetable={handleSaveExamTimetable}
                onDeleteExamTimetable={handleDeleteExamTimetable}
                cbtExams={state.cbtExams || []}
                cbtAttempts={state.cbtAttempts || []}
                onSaveCbtExam={handleSaveCbtExam}
                onDeleteCbtExam={handleDeleteCbtExam}
                onLaunchCbtExam={(examId) => {
                  setSelectedCbtExamId(examId);
                  setSelectedCbtGrade(null);
                  setView('cbtExam');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                initialTab="attendanceScanning"
              />
              </div>
            </div>
          ) : role === UserRole.TEACHER ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <TeacherDashboard 
                username={currentUser || 'Staff'} 
                assignedGrades={currentTeacherObj?.assignedGrades || []}
                assignmentRole={currentTeacherObj?.assignmentRole || 'class_teacher'}
                assignedSubjects={currentTeacherObj?.assignedSubjects || []}
                allStudents={state.studentAccounts}
                courses={state.courses}
                results={state.results}
                attendance={state.attendance}
                calendar={state.academicCalendar}
                announcements={state.announcements}
                allowedPages={currentTeacherObj?.allowedPages}
                resultPublishRequests={state.resultPublishRequests || []}
                timedStaffDelegations={state.timedStaffDelegations || []}
                onOpenAdminDelegation={() => {
                  setView('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onAddCourse={addCourse}
                onDuplicateCourse={duplicateCourse}
                onAddResult={addResult}
                onMarkAttendance={markAttendance}
                onBatchMarkAttendance={handleBatchMarkAttendance}
                onShiftStudent={shiftStudentToNextClass}
                onBatchShiftStudents={shiftMultipleStudentsToNextClass}
                timetables={state.timetables || []}
                examTimetables={state.examTimetables || []}
                onSaveTimetable={handleSaveClassTimetable}
                parentMessages={state.parentStaffMessages || []}
                parents={state.parents || []}
                onSendParentMessage={handleSendParentMessage}
                onOpenParentMessaging={() => {
                  setView('parentStaffChat');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onRequestPublishResults={handleRequestPublishResults}
                onSendResultsToPupils={handleSendResultsToPupils}
                onBatchSaveResults={handleBatchSaveResults}
                canCreateStudents={currentTeacherObj?.canCreateStudents}
                onAddStudent={handleAddStudentAccount}
                onAddParentAccount={handleAddParentAccount}
                onUpdateStudent={handleUpdateStudent}
                gradingCriteria={state.gradingCriteria}
                currentTerm={state.activeTerm || 'First Term'}
                initialTab="attendanceScanning"
              />
              </div>
            </div>
          ) : (
            /* ACCESS RESTRICTED FOR STUDENTS, PARENTS, AND PUBLIC */
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-16 sm:py-20 text-center">
              <div className="max-w-2xl mx-auto">
              <div className="bg-white rounded-3xl p-10 border-4 border-rose-200 shadow-2xl space-y-4">
                <div className="w-20 h-20 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-4xl font-black">
                  🔒
                </div>
                <h3 className="font-serif font-black text-2xl text-blue-950">
                  Attendance Scanner: Authorized Staff & Admin Only
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Camera QR attendance scanning is restricted strictly to God's Hand Model School administrators and teaching staff. Students and guardians should access their personal passes through the Student or Parent Portals.
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setView('teacherLogin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-5 py-2.5 bg-blue-900 text-yellow-400 rounded-xl font-black text-xs uppercase tracking-wider"
                  >
                    Staff Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setView('admin');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-5 py-2.5 bg-yellow-400 text-blue-950 rounded-xl font-black text-xs uppercase tracking-wider"
                  >
                    Admin Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setView('home');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-black text-xs uppercase tracking-wider"
                  >
                    School Home
                  </button>
                </div>
              </div>
              </div>
            </div>
          )
        )}

        {view === 'parentStaffChat' && (
          (role === UserRole.PARENT || role === UserRole.TEACHER || role === UserRole.ADMIN) ? (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-8 sm:py-12">
              <div className="max-w-6xl mx-auto">
              <ParentStaffMessaging
                currentUserRole={role}
                currentUserName={currentUser || (role === UserRole.PARENT ? (currentParentObj?.fullName || 'Parent') : 'User')}
                currentParent={currentParentObj}
                currentTeacher={currentTeacherObj}
                parents={state.parents || []}
                students={state.studentAccounts || []}
                teachers={state.teachers || []}
                messages={state.parentStaffMessages || []}
                onSendMessage={handleSendParentMessage}
                onEditMessage={handleEditParentMessage}
                onDeleteMessage={handleDeleteParentMessage}
                onDeleteMultipleMessages={handleDeleteMultipleParentMessages}
                onReactMessage={handleReactParentMessage}
                onMarkAsRead={handleMarkParentMessagesRead}
                onInitiateCall={handleInitiateCall}
                onBack={() => {
                  setView(role === UserRole.PARENT ? 'parentPortal' : role === UserRole.TEACHER ? 'teacher' : 'home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onGoToCommunityHub={() => {
                  setView('communityHub');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
              </div>
            </div>
          ) : (
            <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-16 text-center">
              <div className="max-w-xl mx-auto">
                <div className="bg-white p-8 rounded-3xl border-2 border-slate-200 shadow-xl space-y-4">
                  <span className="text-5xl block">🔒</span>
                  <h3 className="font-serif font-black text-2xl text-blue-950">Direct Calls & Messaging Restricted</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Direct voice/video calls and parent-staff communications are reserved strictly for registered parents, faculty teachers, and school administrators.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView(role === UserRole.STUDENT ? 'portal' : 'home')}
                    className="min-h-[44px] px-6 py-3 bg-blue-900 text-yellow-400 rounded-xl font-black text-xs uppercase shadow-md"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
            </div>
          )
        )}

        {view === 'communityHub' && (
          <div className="w-full max-w-full overflow-x-hidden px-4 sm:px-6 py-6 sm:py-10">
            <div className="max-w-7xl mx-auto">
            <SchoolCommunityHub
              currentUserRole={role}
              currentUserId={currentUser || (currentParentObj?.id) || 'usr-' + Date.now()}
              currentUserName={currentUser || (currentParentObj?.fullName) || 'School Member'}
              students={state.studentAccounts || []}
              teachers={state.teachers || []}
              parents={state.parents || []}
              chatMessages={state.chatMessages || []}
              meetings={state.meetings || []}
              callSessions={state.callSessions || []}
              callRecordings={state.callRecordings || []}
              onSaveCallRecording={(recording) => {
                setState(prev => ({
                  ...prev,
                  callRecordings: [recording, ...(prev.callRecordings || []).filter(r => r.id !== recording.id)]
                }));
                realtimeService.saveCallRecording(recording);
              }}
              onDeleteCallRecording={(recordingId) => {
                setState(prev => ({
                  ...prev,
                  callRecordings: (prev.callRecordings || []).filter(r => r.id !== recordingId)
                }));
                realtimeService.deleteCallRecording(recordingId);
              }}
              onSendChatMessage={handleSendChatMessage}
              onEditChatMessage={handleEditChatMessage}
              onDeleteChatMessage={handleDeleteChatMessage}
              onDeleteMultipleChatMessages={handleDeleteMultipleChatMessages}
              onCreateMeeting={handleCreateMeeting}
              onInitiateCall={handleInitiateCall}
              onUpdateCallStatus={handleUpdateCallStatus}
              onBack={() => {
                setView('home');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onGoToParentMessaging={() => {
                setView('parentStaffChat');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
            </div>
          </div>
        )}
        {view === 'cbtExam' && (
          <StudentCbtPortal
            exams={state.cbtExams || []}
            initialExamId={selectedCbtExamId}
            initialGradeFilter={selectedCbtGrade}
            currentStudent={currentStudentObj || null}
            onSubmitAttempt={handleSubmitCbtAttempt}
            onBack={() => {
              setSelectedCbtExamId(null);
              if (typeof window !== 'undefined' && window.location.search.includes('cbt=')) {
                try {
                  window.history.replaceState(null, '', window.location.pathname);
                } catch {
                  // ignore
                }
              }
              setView(role === UserRole.STUDENT ? 'portal' : role === UserRole.ADMIN ? 'admin' : 'home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
          </>
        )}
      </main>

      <Footer 
        isAdmin={role === UserRole.ADMIN}
        onCheckFees={() => {
          setView('feeChecker');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenSqlModal={role === UserRole.ADMIN ? () => setShowSqlModal(true) : undefined}
        onNavigate={(targetView: string) => {
          if (['home', 'portal', 'apply', 'admin', 'teacherLogin', 'teacher', 'studentAuth', 'feeChecker', 'parentAuth', 'parentPortal', 'about', 'studentReceipts', 'resultChecker', 'parentStaffChat', 'communityHub', 'cbtExam'].includes(targetView)) {
            if (targetView === 'cbtExam') {
              setSelectedCbtExamId(null);
            }
            handleNav(targetView as any);
          } else {
            setView('home');
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Floating WhatsApp Contact Widget */}
      <WhatsAppChatWidget />

      {/* PWA Download Notification and Installation Modal */}
      <PWADownloadPrompt 
        forceModalOpen={isDownloadModalOpen}
        onCloseModal={() => setIsDownloadModalOpen(false)}
      />

      {/* Supabase Master SQL & Realtime Configuration Viewer Modal - Strictly Admin */}
      {role === UserRole.ADMIN && (
        <RealtimeSqlViewerModal
          isOpen={showSqlModal}
          onClose={() => setShowSqlModal(false)}
        />
      )}

      {/* Local Offline Smart Search & Multi-Filter Modal */}
      <LocalSmartSearchModal
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          setSearchInitialQuery('');
        }}
        initialQuery={searchInitialQuery}
        state={state}
        role={role}
        currentStudent={currentStudentObj}
        currentParent={currentParentObj}
        currentTeacher={currentTeacherObj}
        onNavigate={(targetView) => handleNav(targetView)}
      />

      {/* Welcome Splash Screen */}
      {showSplashScreen && (
        <SplashScreen 
          onFinish={() => setShowSplashScreen(false)} 
        />
      )}
    </div>
  );
};

export default App;
