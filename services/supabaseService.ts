import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';
import { 
  AppState, 
  StudentAccount, 
  ParentAccount, 
  FeePayment, 
  AttendanceRecord, 
  StudentResult, 
  Course, 
  Announcement, 
  StudentApplication, 
  TeacherAccount,
  FeeStructure,
  ResultPublishRequest,
  TimedStaffDelegation,
  UserPagesAccessState,
  ClassTimetable,
  ExamTimetable,
  ParentStaffMessage,
  ChatChannelMessage,
  MeetingSession,
  CallSession,
  AdminRealtimeEvent,
  CallRecording,
  SchoolBankAccountConfig,
  Assignment,
  AssignmentSubmission,
  ResultCheckerFeeRecord,
  GradingCriterion,
  CbtExam,
  CbtQuestion,
  CbtAttempt,
  CbtOptionKey
} from '../types';
import { INITIAL_STUDENT_HASH, INITIAL_PARENT_HASH, INITIAL_STAFF_HASH } from '../utils/authSecurity';
import { hydrateAdminSecurityKeyHash } from '../utils/adminSecurity';

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL || 'https://jzuifdntpxjrmmrpvqfc.supabase.co';
const SUPABASE_ANON_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || 'sb_publishable_aBlhb0SIKKE-uWUx_hL-dw_dfgeCZ1B';

export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    SUPABASE_URL && 
    SUPABASE_ANON_KEY && 
    !SUPABASE_URL.includes('your-project-id') && 
    !SUPABASE_ANON_KEY.includes('your-supabase-anon-public-key')
  );
};

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

// Multi-tab real-time broadcast channel for instantaneous zero-latency sync in the browser
let crossTabChannel: BroadcastChannel | null = null;
try {
  if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
    crossTabChannel = new BroadcastChannel('gods_hand_model_school_realtime');
  }
} catch (e) {
  console.warn('BroadcastChannel not supported in current environment', e);
}

export type RealtimeSyncCallback = (updatedState: Partial<AppState>) => void;

/**
 * Broadcast local state changes to other open tabs/windows in real time
 */
export const broadcastLocalChange = (payload: { type: string; data: any }) => {
  if (crossTabChannel) {
    try {
      crossTabChannel.postMessage(payload);
    } catch (err) {
      console.error('Failed to post message to BroadcastChannel', err);
    }
  }
};

export interface CallSignalPayload {
  callId: string;
  senderId: string;
  receiverId: string;
  type: 'offer' | 'answer' | 'ice_candidate' | 'mic_status' | 'end_call';
  payload: any;
}

const callSignalListeners = new Set<(signal: CallSignalPayload) => void>();

export const emitCallSignal = (signal: CallSignalPayload) => {
  callSignalListeners.forEach(listener => {
    try {
      listener(signal);
    } catch (err) {
      console.warn('Call signal listener error:', err);
    }
  });
};

export const subscribeToCallSignals = (
  listener: (signal: CallSignalPayload) => void
): (() => void) => {
  callSignalListeners.add(listener);
  return () => {
    callSignalListeners.delete(listener);
  };
};

/**
 * Upload receipt image, assignment attachment, or WebM call recording to Supabase Storage.
 * Returns the public URL on success, or null if Storage is unavailable/offline.
 */
export const uploadMediaToStorage = async (
  bucket: 'receipts' | 'call_recordings' | 'assignments',
  filePath: string,
  fileOrBlob: File | Blob,
  contentType?: string
): Promise<string | null> => {
  if (!supabase) return null;
  try {
    const cleanPath = filePath.replace(/^\/+/, '').replace(/[^a-zA-Z0-9._/-]/g, '_');
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(cleanPath, fileOrBlob, {
        cacheControl: '3600',
        upsert: true,
        contentType: contentType || (fileOrBlob as File).type || undefined
      });
    if (error || !data) {
      return null;
    }
    const { data: publicUrlData } = supabase.storage.from(bucket).getPublicUrl(data.path);
    return publicUrlData?.publicUrl || null;
  } catch {
    return null;
  }
};

/**
 * Fetch full school dataset from Supabase PostgreSQL tables
 */
export const fetchSupabaseState = async (): Promise<Partial<AppState> | null> => {
  if (!supabase) return null;

  try {
    const [
      studentsRes,
      parentsRes,
      linksRes,
      feesRes,
      paymentsRes,
      attendanceRes,
      resultsRes,
      teachersRes,
      coursesRes,
      announcementsRes,
      admissionsRes,
      calendarRes,
      publishReqsRes,
      delegationsRes,
      userPagesRes,
      timetablesRes,
      parentStaffMessagesRes,
      chatMessagesRes,
      meetingsRes,
      callSessionsRes,
      adminEventsRes,
      bankAccountRes,
      assignmentsRes,
      submissionsRes,
      resultCheckerFeesRes,
      callRecordingsRes,
      gradingCriteriaRes,
      schoolSettingsRes,
      cbtExamsRes,
      cbtQuestionsRes,
      cbtAttemptsRes
    ] = await Promise.all([
      supabase.from('students').select('*'),
      supabase.from('parents').select('*'),
      supabase.from('parent_student_links').select('*').eq('is_active', true),
      supabase.from('fee_structures').select('*'),
      supabase.from('fee_payments').select('*').order('date', { ascending: false }),
      supabase.from('attendance_records').select('*').order('scanned_at', { ascending: false }),
      supabase.from('student_results').select('*'),
      supabase.from('teacher_accounts').select('*'),
      supabase.from('courses').select('*'),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
      supabase.from('admissions').select('*').order('created_at', { ascending: false }),
      supabase.from('school_calendar').select('*').eq('id', 1).single(),
      supabase.from('result_publish_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('timed_staff_delegations').select('*').order('created_at', { ascending: false }),
      supabase.from('user_pages_access').select('*').eq('id', 1).maybeSingle(),
      supabase.from('timetables').select('*').order('updated_at', { ascending: false }),
      supabase.from('parent_staff_messages').select('*').order('created_at', { ascending: true }),
      supabase.from('chat_messages').select('*').order('created_at', { ascending: true }),
      supabase.from('meetings').select('*').order('created_at', { ascending: false }),
      supabase.from('call_sessions').select('*').order('started_at', { ascending: false }),
      supabase.from('admin_realtime_events').select('*').order('timestamp', { ascending: false }).limit(50),
      supabase.from('school_bank_account_config').select('*').limit(1).maybeSingle(),
      supabase.from('assignments').select('*').order('created_at', { ascending: false }),
      supabase.from('assignment_submissions').select('*').order('submitted_at', { ascending: false }),
      supabase.from('result_checker_fees').select('*').order('created_at', { ascending: true }),
      supabase.from('call_recordings').select('*').order('created_at', { ascending: false }),
      supabase.from('grading_criteria').select('*').order('sort_order', { ascending: true }),
      supabase.from('school_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('cbt_exams').select('*').order('created_at', { ascending: false }),
      supabase.from('cbt_questions').select('*').order('question_order', { ascending: true }),
      supabase.from('cbt_attempts').select('*').order('submitted_at', { ascending: false })
    ]);

    const partial: Partial<AppState> = {
      studentAccounts: [],
      parents: [],
      payments: [],
      attendance: [],
      results: [],
      teachers: [],
      courses: [],
      announcements: [],
      applications: [],
      fees: {},
      resultPublishRequests: [],
      timedStaffDelegations: [],
      timetables: [],
      examTimetables: [],
      parentStaffMessages: [],
      chatMessages: [],
      meetings: [],
      callSessions: [],
      adminEvents: [],
      callRecordings: [],
      assignments: [],
      assignmentSubmissions: [],
      cbtExams: [],
      cbtAttempts: []
    };

    // 1. Students
    if (studentsRes.data && studentsRes.data.length > 0) {
      partial.studentAccounts = studentsRes.data.map((s: any): StudentAccount => ({
        id: s.id,
        name: s.name,
        email: s.email || '',
        password: s.password_hash || INITIAL_STUDENT_HASH,
        grade: s.grade,
        createdAt: s.created_at,
        entryAllowed: s.entry_allowed ?? true,
        activeTerm: s.active_term || 'First Term',
        qrCodeVersion: s.qr_code_version || 1,
        admissionYear: s.admission_year,
        qrGenerations: s.qr_generations || {},
        parentEmail: s.parent_email,
        parentId: s.parent_id,
        balance: s.balance !== null && s.balance !== undefined ? Number(s.balance) : undefined,
        photo: s.photo || undefined,
        gender: s.gender || undefined,
        nin: s.nin || undefined,
        dateOfBirth: s.date_of_birth || undefined,
        bloodGroup: s.blood_group || undefined,
        emergencyContact: s.emergency_contact || undefined,
        phone: s.phone || undefined,
        createdBy: s.created_by || undefined
      }));
    }

    // 2. Parents with childrenStudentIds from parent_student_links
    if (parentsRes.data && parentsRes.data.length > 0) {
      const links = linksRes.data || [];
      partial.parents = parentsRes.data.map((p: any): ParentAccount => {
        const childIds = links
          .filter((l: any) => l.parent_id === p.id)
          .map((l: any) => l.student_id);

        return {
          id: p.id,
          fullName: p.full_name,
          email: p.email,
          phone: p.phone,
          password: p.password_hash || INITIAL_PARENT_HASH,
          relationship: p.relationship || 'Parent',
          address: p.address || '',
          childrenStudentIds: childIds,
          createdAt: p.created_at
        };
      });
    }

    // 3. Fee Structures (Tuition + Optional Per-Class Result Checker Price)
    if (feesRes.data && feesRes.data.length > 0) {
      const feeObj: FeeStructure = {};
      const resultFeeObj: FeeStructure = {};
      feesRes.data.forEach((f: any) => {
        feeObj[f.grade] = Number(f.amount);
        if (f.result_checker_fee !== null && f.result_checker_fee !== undefined && Number(f.result_checker_fee) > 0) {
          resultFeeObj[f.grade] = Number(f.result_checker_fee);
        }
      });
      partial.fees = feeObj;
      if (Object.keys(resultFeeObj).length > 0) {
        partial.resultCheckerFeesByGrade = resultFeeObj;
      }
    }

    // 4. Payments
    if (paymentsRes.data && paymentsRes.data.length > 0) {
      partial.payments = paymentsRes.data.map((pay: any): FeePayment => ({
        id: pay.id,
        studentId: pay.student_id,
        studentName: pay.student_name,
        amount: Number(pay.amount),
        amountPaid: pay.amount_paid != null ? Number(pay.amount_paid) : Number(pay.amount),
        amountRemaining: pay.amount_remaining != null ? Number(pay.amount_remaining) : undefined,
        totalExpected: pay.total_expected != null ? Number(pay.total_expected) : undefined,
        term: pay.term || undefined,
        session: pay.session || undefined,
        grade: pay.grade,
        type: pay.type,
        date: pay.date,
        status: pay.status,
        receiptImage: pay.receipt_image,
        receiptFileName: pay.receipt_file_name,
        receiptFileType: pay.receipt_file_type,
        receiptUploadedAt: pay.receipt_uploaded_at,
        bankName: pay.bank_name,
        payerName: pay.payer_name,
        transactionRef: pay.transaction_ref,
        studentNote: pay.student_note,
        adminNote: pay.admin_note,
        reviewedAt: pay.reviewed_at,
        reviewedBy: pay.reviewed_by,
        messages: pay.messages || []
      }));
    }

    // 5. Attendance
    if (attendanceRes.data && attendanceRes.data.length > 0) {
      partial.attendance = attendanceRes.data.map((att: any): AttendanceRecord => ({
        studentId: att.student_id,
        date: att.date,
        markedBy: att.marked_by,
        term: att.term || 'First Term'
      }));
    }

    // 6. Results
    if (resultsRes.data && resultsRes.data.length > 0) {
      partial.results = resultsRes.data.map((r: any): StudentResult => ({
        id: r.id,
        studentId: r.student_id || undefined,
        studentName: r.student_name,
        grade: r.grade,
        subject: r.subject,
        score: Number(r.score),
        caScore: r.ca_score != null ? Number(r.ca_score) : undefined,
        examScore: r.exam_score != null ? Number(r.exam_score) : undefined,
        position: r.position,
        published: r.published ?? true,
        term: r.term,
        session: r.academic_year || undefined,
        teacherName: r.teacher_name,
        date: r.date
      }));
    }

    // 7. Teachers
    if (teachersRes.data && teachersRes.data.length > 0) {
      partial.teachers = teachersRes.data.map((t: any): TeacherAccount => ({
        id: t.id,
        username: t.username,
        password: t.password_hash || INITIAL_STAFF_HASH,
        createdAt: t.created_at,
        assignmentRole: t.assignment_role || (t.assigned_subjects && t.assigned_subjects.length > 0 && (!t.assigned_grades || t.assigned_grades.length === 0) ? 'subject_teacher' : (t.assigned_subjects && t.assigned_subjects.length > 0 && t.assigned_grades && t.assigned_grades.length > 0 ? 'both' : 'class_teacher')),
        assignedGrades: t.assigned_grades || [],
        classTeacherGrade: t.class_teacher_grade || undefined,
        assignedSubjects: t.assigned_subjects || [],
        assignedCourses: t.assigned_courses || [],
        allowedPages: t.allowed_pages,
        canCreateStudents: t.can_create_students ?? false
      }));
    }

    // 8. Courses
    if (coursesRes.data && coursesRes.data.length > 0) {
      partial.courses = coursesRes.data.map((c: any): Course => ({
        id: c.id,
        name: c.name,
        grade: c.grade,
        description: c.description || ''
      }));
    }

    // 9. Announcements
    if (announcementsRes.data && announcementsRes.data.length > 0) {
      partial.announcements = announcementsRes.data.map((a: any): Announcement => ({
        id: a.id,
        title: a.title,
        content: a.content,
        date: a.date
      }));
    }

    // 10. Admissions
    if (admissionsRes.data && admissionsRes.data.length > 0) {
      partial.applications = admissionsRes.data.map((adm: any): StudentApplication => ({
        id: adm.id,
        name: adm.name,
        email: adm.email,
        grade: adm.grade,
        paid: adm.paid,
        timestamp: adm.timestamp
      }));
    }

    // 11. Calendar
    if (calendarRes.data && calendarRes.data.content) {
      partial.academicCalendar = calendarRes.data.content;
    }

    // 12. Result Publish Requests
    if (publishReqsRes && publishReqsRes.data && publishReqsRes.data.length > 0) {
      partial.resultPublishRequests = publishReqsRes.data.map((req: any): ResultPublishRequest => ({
        id: req.id,
        teacherName: req.teacher_name,
        grade: req.grade,
        term: req.term,
        subject: req.subject,
        studentCount: Number(req.student_count || 0),
        scoreCount: Number(req.score_count || 0),
        status: req.status,
        timestamp: req.timestamp,
        reviewedAt: req.reviewed_at,
        reviewedBy: req.reviewed_by,
        adminFeedback: req.admin_feedback
      }));
    }

    // 13. Timed Staff Delegations
    if (delegationsRes && delegationsRes.data && delegationsRes.data.length > 0) {
      partial.timedStaffDelegations = delegationsRes.data.map((del: any): TimedStaffDelegation => ({
        id: del.id,
        teacherUsername: del.teacher_username,
        teacherName: del.teacher_name,
        grantedSections: del.granted_sections || [],
        grantedAt: del.granted_at,
        expiresAt: del.expires_at,
        durationMinutes: Number(del.duration_minutes || 60),
        grantedBy: del.granted_by,
        purpose: del.purpose,
        status: del.status
      }));
    }

    // 14. User Pages Access Control
    if (userPagesRes && userPagesRes.data) {
      partial.userPagesAccess = {
        allPagesClosed: userPagesRes.data.all_pages_closed ?? false,
        globalClosedMessage: userPagesRes.data.global_closed_message,
        pages: userPagesRes.data.pages || {}
      };
    }

    // 15. Class Timetables & Exam Timetables
    if (timetablesRes && timetablesRes.data && timetablesRes.data.length > 0) {
      const classList: ClassTimetable[] = [];
      const examList: ExamTimetable[] = [];
      timetablesRes.data.forEach((tt: any) => {
        const parsedPeriods = Array.isArray(tt.periods)
          ? tt.periods
          : (typeof tt.periods === 'string' ? JSON.parse(tt.periods) : tt.periods);

        if ((typeof tt.grade === 'string' && tt.grade.startsWith('__EXAM__::')) || (parsedPeriods && !Array.isArray(parsedPeriods) && parsedPeriods.__isExamTimetable)) {
          const examObj = parsedPeriods as ExamTimetable;
          examList.push({
            id: examObj.id || tt.id,
            title: examObj.title || 'Examination Timetable',
            examType: examObj.examType || 'Terminal Exam',
            term: examObj.term || tt.term || 'First Term',
            academicYear: examObj.academicYear || tt.academic_year || '2025/2026 Academic Session',
            columns: Array.isArray(examObj.columns) ? examObj.columns : [],
            rows: Array.isArray(examObj.rows) ? examObj.rows : [],
            notes: examObj.notes ?? tt.notes ?? '',
            published: examObj.published ?? true,
            updatedAt: examObj.updatedAt || tt.updated_at || new Date().toISOString(),
            updatedBy: examObj.updatedBy || tt.updated_by || 'School Administrator'
          });
        } else {
          classList.push({
            id: tt.id,
            grade: tt.grade,
            term: tt.term || 'First Term',
            academicYear: tt.academic_year || '2024/2025',
            periods: Array.isArray(parsedPeriods) ? parsedPeriods : [],
            notes: tt.notes || '',
            updatedAt: tt.updated_at || new Date().toISOString(),
            updatedBy: tt.updated_by || 'Teacher'
          });
        }
      });
      partial.timetables = classList;
      partial.examTimetables = examList;
    }

    // 16. Parent-Staff Direct Messages
    if (parentStaffMessagesRes && parentStaffMessagesRes.data && parentStaffMessagesRes.data.length > 0) {
      partial.parentStaffMessages = parentStaffMessagesRes.data.map((m: any): ParentStaffMessage => ({
        id: m.id,
        parentId: m.parent_id,
        parentName: m.parent_name,
        parentEmail: m.parent_email,
        staffId: m.staff_id,
        staffName: m.staff_name,
        studentId: m.student_id,
        studentName: m.student_name,
        studentGrade: m.student_grade,
        subject: m.subject || 'Parent Inquiry',
        message: m.message,
        senderRole: m.sender_role,
        senderId: m.sender_id || (m.sender_role === 'parent' ? m.parent_id : m.staff_id),
        priority: m.priority || 'normal',
        read: m.read ?? false,
        status: m.status || (m.read ? 'read' : 'delivered'),
        deliveredAt: m.delivered_at,
        readAt: m.read_at,
        seenAt: m.seen_at,
        isEdited: m.is_edited ?? false,
        editedAt: m.edited_at,
        reactions: m.reactions || {},
        replyToId: m.reply_to_id,
        timestamp: m.created_at || new Date().toISOString()
      }));
    }

    // 17. Community Chat Messages
    if (chatMessagesRes && chatMessagesRes.data && chatMessagesRes.data.length > 0) {
      partial.chatMessages = chatMessagesRes.data.map((cm: any): ChatChannelMessage => ({
        id: cm.id,
        channelId: cm.channel_id,
        senderId: cm.sender_id,
        senderName: cm.sender_name,
        senderRole: cm.sender_role,
        message: cm.message,
        attachmentUrl: cm.attachment_url,
        reactions: cm.reactions || {},
        timestamp: cm.created_at || new Date().toISOString()
      }));
    }

    // 18. Virtual Meetings
    if (meetingsRes && meetingsRes.data && meetingsRes.data.length > 0) {
      partial.meetings = meetingsRes.data.map((mtg: any): MeetingSession => ({
        id: mtg.id,
        title: mtg.title,
        roomCode: mtg.room_code,
        hostName: mtg.host_name,
        hostRole: mtg.host_role,
        description: mtg.description,
        scheduledTime: mtg.scheduled_time,
        status: mtg.status,
        participantsCount: Number(mtg.participants_count || 1),
        meetingLink: mtg.meeting_link,
        createdAt: mtg.created_at || new Date().toISOString()
      }));
    }

    // 19. Call Sessions
    if (callSessionsRes && callSessionsRes.data && callSessionsRes.data.length > 0) {
      partial.callSessions = callSessionsRes.data.map((c: any): CallSession => ({
        id: c.id,
        callerId: c.caller_id,
        callerName: c.caller_name,
        callerRole: c.caller_role,
        receiverId: c.receiver_id,
        receiverName: c.receiver_name,
        receiverRole: c.receiver_role,
        type: c.type,
        status: c.status,
        startedAt: c.started_at,
        endedAt: c.ended_at,
        durationSeconds: Number(c.duration_seconds || 0)
      }));
    }

    // 20. Admin Realtime Events
    if (adminEventsRes && adminEventsRes.data && adminEventsRes.data.length > 0) {
      partial.adminEvents = adminEventsRes.data.map((ev: any): AdminRealtimeEvent => ({
        id: ev.id,
        action: ev.action,
        details: ev.details,
        performedBy: ev.performed_by,
        timestamp: ev.timestamp
      }));
    }

    // 21. School Bank Account Configuration
    if (bankAccountRes && bankAccountRes.data && (bankAccountRes.data.bank_name || bankAccountRes.data.account_number)) {
      const b = bankAccountRes.data;
      partial.bankAccountConfig = {
        bankName: b.bank_name,
        accountNumber: b.account_number,
        accountName: b.account_name,
        paymentInstructions: b.payment_instructions,
        resultCheckerFee: b.result_checker_fee != null ? Number(b.result_checker_fee) : undefined,
        updatedAt: b.updated_at,
        updatedBy: b.updated_by
      };
    }

    // 22. Class Homework & Assignments
    if (assignmentsRes && assignmentsRes.data && assignmentsRes.data.length > 0) {
      partial.assignments = assignmentsRes.data.map((a: any): Assignment => ({
        id: a.id,
        title: a.title,
        subject: a.subject,
        grade: a.grade,
        description: a.description || '',
        assignmentType: a.assignment_type || 'written',
        attachmentUrl: a.attachment_url || undefined,
        attachmentName: a.attachment_name || undefined,
        attachmentType: a.attachment_type || undefined,
        attachmentSizeBytes: a.attachment_size_bytes ? Number(a.attachment_size_bytes) : undefined,
        additionalAttachments: Array.isArray(a.additional_attachments) ? a.additional_attachments : [],
        dueDate: a.due_date,
        totalPoints: Number(a.total_points || 20),
        term: a.term || 'First Term',
        academicYear: a.academic_year || '2024/2025',
        status: a.status || 'active',
        createdBy: a.created_by,
        createdByRole: a.created_by_role || 'teacher',
        createdAt: a.created_at || new Date().toISOString(),
        updatedAt: a.updated_at,
        submissionsCount: Number(a.submissions_count || 0)
      }));
    }

    // 23. Assignment Submissions
    if (submissionsRes && submissionsRes.data && submissionsRes.data.length > 0) {
      partial.assignmentSubmissions = submissionsRes.data.map((s: any): AssignmentSubmission => ({
        id: s.id,
        assignmentId: s.assignment_id,
        studentId: s.student_id,
        studentName: s.student_name,
        grade: s.grade,
        writtenAnswer: s.written_answer || undefined,
        attachmentUrl: s.attachment_url || undefined,
        attachmentName: s.attachment_name || undefined,
        attachmentType: s.attachment_type || undefined,
        submittedAt: s.submitted_at || new Date().toISOString(),
        status: s.status || 'submitted',
        score: s.score != null ? Number(s.score) : undefined,
        feedback: s.feedback || undefined,
        gradedBy: s.graded_by || undefined,
        gradedAt: s.graded_at || undefined
      }));
    }

    // 24. Result Checker Fees
    if (resultCheckerFeesRes && resultCheckerFeesRes.data && resultCheckerFeesRes.data.length > 0) {
      partial.resultCheckerFees = resultCheckerFeesRes.data.map((rcf: any): ResultCheckerFeeRecord => ({
        id: rcf.id,
        term: rcf.term,
        session: rcf.session,
        feeAmount: Number(rcf.fee_amount),
        feeKobo: rcf.fee_kobo ? Number(rcf.fee_kobo) : Number(rcf.fee_amount) * 100,
        description: rcf.description || undefined,
        isActive: rcf.is_active ?? true,
        updatedAt: rcf.updated_at,
        updatedBy: rcf.updated_by || 'School Administrator'
      }));
    }

    // 25. Call Recordings
    if (callRecordingsRes && callRecordingsRes.data && callRecordingsRes.data.length > 0) {
      partial.callRecordings = callRecordingsRes.data.map((rec: any): CallRecording => ({
        id: rec.id,
        roomCode: rec.room_code,
        roomTitle: rec.room_title,
        hostName: rec.host_name,
        cameraRole: rec.camera_role,
        cameraLabel: rec.camera_label,
        recordedByName: rec.recorded_by_name,
        recordedByRole: rec.recorded_by_role || 'ADMIN',
        durationSeconds: Number(rec.duration_seconds || 0),
        blobUrl: rec.blob_url || undefined,
        fileSizeBytes: Number(rec.file_size_bytes || 0),
        mimeType: rec.mime_type || 'video/webm',
        downloadFileName: rec.download_file_name || undefined,
        createdAt: rec.created_at || new Date().toISOString()
      }));
    }

    // 26. Grading Criteria
    if (gradingCriteriaRes && gradingCriteriaRes.data && gradingCriteriaRes.data.length > 0) {
      partial.gradingCriteria = gradingCriteriaRes.data.map((gc: any): GradingCriterion => ({
        id: gc.id,
        gradeLetter: gc.grade_letter,
        minScore: Number(gc.min_score),
        maxScore: Number(gc.max_score),
        remark: gc.remark,
        description: gc.description || undefined,
        color: gc.color || '#16a34a'
      }));
    }

    // 27. Global School Settings (active_term + synced admin_security_hash)
    if (schoolSettingsRes && schoolSettingsRes.data) {
      const ss = schoolSettingsRes.data;
      if (ss.active_term === 'First Term' || ss.active_term === 'Second Term' || ss.active_term === 'Third Term') {
        partial.activeTerm = ss.active_term;
      }
      if (ss.admin_security_hash) {
        hydrateAdminSecurityKeyHash(ss.admin_security_hash);
      }
    }

    // 28. Timed Objective CBT Exams & Questions
    if (cbtExamsRes && cbtExamsRes.data) {
      const allQuestions = (cbtQuestionsRes?.data || []).map((q: any): CbtQuestion => ({
        id: q.id,
        examId: q.exam_id,
        questionText: q.question_text,
        optionA: q.option_a,
        optionB: q.option_b,
        optionC: q.option_c,
        optionD: q.option_d,
        correctOption: (q.correct_option || 'A').toUpperCase() as CbtOptionKey,
        questionOrder: Number(q.question_order || 0),
        createdAt: q.created_at
      }));

      partial.cbtExams = cbtExamsRes.data.map((ex: any): CbtExam => ({
        id: ex.id,
        title: ex.title,
        subject: ex.subject,
        grade: ex.grade,
        durationMinutes: Number(ex.duration_minutes || 30),
        questionsPerStudent: ex.questions_per_student != null ? Number(ex.questions_per_student) : undefined,
        shuffleQuestions: ex.shuffle_questions ?? true,
        isPublished: ex.is_published ?? true,
        createdBy: ex.created_by || 'School Administrator',
        createdAt: ex.created_at || new Date().toISOString(),
        updatedAt: ex.updated_at,
        questions: allQuestions
          .filter(q => q.examId === ex.id)
          .sort((a, b) => a.questionOrder - b.questionOrder)
      }));
    }

    // 29. CBT Student Attempts & Scores
    if (cbtAttemptsRes && cbtAttemptsRes.data) {
      partial.cbtAttempts = cbtAttemptsRes.data.map((at: any): CbtAttempt => ({
        id: at.id,
        examId: at.exam_id,
        studentName: at.student_name,
        studentId: at.student_id || undefined,
        grade: at.grade || undefined,
        answers: at.answers || {},
        score: Number(at.score || 0),
        totalQuestions: Number(at.total_questions || 0),
        percentage: Number(at.percentage || 0),
        timeTakenSeconds: Number(at.time_taken_seconds || 0),
        submittedReason: at.submitted_reason === 'timeout' ? 'timeout' : 'manual',
        startedAt: at.started_at || undefined,
        submittedAt: at.submitted_at || new Date().toISOString()
      }));
    }

    return partial;
  } catch (err) {
    console.error('Error fetching state from Supabase:', err);
    return null;
  }
};

/**
 * Setup Realtime Subscriptions for Supabase and BroadcastChannel
 */
export const setupRealtimeSync = (
  onStateUpdate: (updater: (prev: AppState) => AppState) => void
): (() => void) => {
  let supabaseChannel: RealtimeChannel | null = null;

  // 1. Listen to BroadcastChannel across browser tabs for immediate zero-latency sync
  const handleBroadcastMessage = (event: MessageEvent) => {
    const { type, data } = event.data || {};
    if (!type) return;

    switch (type) {
      case 'PAYMENT_ADDED_OR_UPDATED':
        onStateUpdate(prev => {
          const exists = prev.payments.some(p => p.id === data.id);
          const updatedPayments = exists
            ? prev.payments.map(p => p.id === data.id ? { ...p, ...data } : p)
            : [data, ...prev.payments];
          return { ...prev, payments: updatedPayments };
        });
        break;

      case 'PAYMENT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          payments: prev.payments.filter(p => p.id !== data.id)
        }));
        break;

      case 'ATTENDANCE_RECORDED':
        onStateUpdate(prev => {
          const filtered = prev.attendance.filter(
            a => !(a.studentId === data.studentId && a.date === data.date && (a.term || 'First Term') === (data.term || 'First Term'))
          );
          return { ...prev, attendance: [data, ...filtered] };
        });
        break;

      case 'ATTENDANCE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          attendance: prev.attendance.filter(
            a => !(a.studentId === data.studentId && a.date === data.date)
          )
        }));
        break;

      case 'ANNOUNCEMENT_ADDED':
        onStateUpdate(prev => ({
          ...prev,
          announcements: [data, ...prev.announcements.filter(a => a.id !== data.id)]
        }));
        break;

      case 'ANNOUNCEMENT_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          announcements: prev.announcements.map(a => a.id === data.id ? data : a)
        }));
        break;

      case 'ANNOUNCEMENT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          announcements: prev.announcements.filter(a => a.id !== data.id)
        }));
        break;

      case 'RESULT_ADDED':
      case 'RESULT_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          results: [...prev.results.filter(r => r.id !== data.id), data]
        }));
        break;

      case 'RESULT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          results: prev.results.filter(r => r.id !== data.id)
        }));
        break;

      case 'CHILD_LINKED':
        onStateUpdate(prev => {
          const { parentId, studentId } = data;
          return {
            ...prev,
            parents: (prev.parents || []).map(p => {
              if (p.id === parentId) {
                const currentChildren = p.childrenStudentIds || [];
                if (!currentChildren.includes(studentId)) {
                  return { ...p, childrenStudentIds: [...currentChildren, studentId] };
                }
              }
              return p;
            }),
            studentAccounts: prev.studentAccounts.map(s => {
              if (s.id === studentId) {
                return { ...s, parentId };
              }
              return s;
            })
          };
        });
        break;

      case 'CHILD_DELINKED':
        onStateUpdate(prev => {
          const { parentId, studentId } = data;
          return {
            ...prev,
            parents: (prev.parents || []).map(p => {
              if (p.id === parentId) {
                return { ...p, childrenStudentIds: (p.childrenStudentIds || []).filter(id => id !== studentId) };
              }
              return p;
            }),
            studentAccounts: prev.studentAccounts.map(s => {
              if (s.id === studentId && s.parentId === parentId) {
                return { ...s, parentId: undefined };
              }
              return s;
            })
          };
        });
        break;

      case 'STUDENT_ENTRY_TOGGLED':
        onStateUpdate(prev => ({
          ...prev,
          studentAccounts: prev.studentAccounts.map(s => 
            s.id === data.studentId ? { ...s, entryAllowed: data.entryAllowed } : s
          )
        }));
        break;

      case 'STUDENT_PHOTO_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          studentAccounts: prev.studentAccounts.map(s => 
            s.id === data.studentId ? { ...s, photo: data.photo } : s
          )
        }));
        break;

      case 'STUDENT_ADDED':
      case 'STUDENT_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          studentAccounts: [...prev.studentAccounts.filter(s => s.id !== data.id), data]
        }));
        break;

      case 'STUDENT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          studentAccounts: prev.studentAccounts.filter(s => s.id !== data.id)
        }));
        break;

      case 'PARENT_REGISTERED':
      case 'PARENT_UPDATED':
        onStateUpdate(prev => {
          const list = prev.parents || [];
          const exists = list.some(p => p.id === data.id);
          return {
            ...prev,
            parents: exists
              ? list.map(p => p.id === data.id ? { ...p, ...data } : p)
              : [...list, data]
          };
        });
        break;

      case 'PARENT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          parents: (prev.parents || []).filter(p => p.id !== data.id)
        }));
        break;

      case 'COURSE_ADDED':
      case 'COURSE_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          courses: [...prev.courses.filter(c => c.id !== data.id), data]
        }));
        break;

      case 'COURSE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          courses: prev.courses.filter(c => c.id !== data.id)
        }));
        break;

      case 'FEES_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          fees: { ...prev.fees, [data.grade]: data.amount },
          resultCheckerFeesByGrade:
            data.resultCheckerFee !== undefined
              ? { ...(prev.resultCheckerFeesByGrade || {}), [data.grade]: data.resultCheckerFee }
              : prev.resultCheckerFeesByGrade
        }));
        break;

      case 'FEES_REPLACED':
        if (data) {
          const nextFees = data.fees || data;
          const nextResultFees = data.resultCheckerFeesByGrade;
          onStateUpdate(prev => ({
            ...prev,
            fees: nextFees,
            resultCheckerFeesByGrade: nextResultFees ?? prev.resultCheckerFeesByGrade
          }));
        }
        break;

      case 'CALENDAR_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          academicCalendar: data.content
        }));
        break;

      case 'TEACHER_ADDED':
      case 'TEACHER_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          teachers: [...prev.teachers.filter(t => t.id !== data.id), data]
        }));
        break;

      case 'TEACHER_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          teachers: prev.teachers.filter(t => t.id !== data.id)
        }));
        break;

      case 'USER_PAGES_ACCESS_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          userPagesAccess: data
        }));
        break;

      case 'RESULT_PUBLISH_REQUEST_ADDED':
      case 'RESULT_PUBLISH_REQUEST_UPDATED':
        onStateUpdate(prev => {
          const list = prev.resultPublishRequests || [];
          const exists = list.some(r => r.id === data.id);
          return {
            ...prev,
            resultPublishRequests: exists
              ? list.map(r => r.id === data.id ? data : r)
              : [data, ...list]
          };
        });
        break;

      case 'TIMED_DELEGATION_ADDED':
      case 'TIMED_DELEGATION_UPDATED':
        onStateUpdate(prev => {
          const list = prev.timedStaffDelegations || [];
          const exists = list.some(d => d.id === data.id);
          return {
            ...prev,
            timedStaffDelegations: exists
              ? list.map(d => d.id === data.id ? data : d)
              : [data, ...list]
          };
        });
        break;

      case 'TIMETABLE_SAVED':
        onStateUpdate(prev => {
          const list = prev.timetables || [];
          const exists = list.some(t => t.id === data.id || (t.grade === data.grade && (t.term || 'First Term') === (data.term || 'First Term')));
          return {
            ...prev,
            timetables: exists
              ? list.map(t => (t.id === data.id || (t.grade === data.grade && (t.term || 'First Term') === (data.term || 'First Term'))) ? data : t)
              : [...list, data]
          };
        });
        break;

      case 'TIMETABLE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          timetables: (prev.timetables || []).filter(t => t.id !== data.id)
        }));
        break;

      case 'EXAM_TIMETABLE_SAVED':
        onStateUpdate(prev => {
          const list = prev.examTimetables || [];
          const exists = list.some(t => t.id === data.id);
          return {
            ...prev,
            examTimetables: exists
              ? list.map(t => t.id === data.id ? data : t)
              : [data, ...list]
          };
        });
        break;

      case 'EXAM_TIMETABLE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          examTimetables: (prev.examTimetables || []).filter(t => t.id !== data.id)
        }));
        break;

      case 'APPLICATION_SUBMITTED':
        onStateUpdate(prev => ({
          ...prev,
          applications: [data, ...(prev.applications || []).filter(a => a.id !== data.id)]
        }));
        break;

      case 'PARENT_STAFF_MESSAGE_SENT':
        onStateUpdate(prev => {
          const list = prev.parentStaffMessages || [];
          const exists = list.some(m => m.id === data.id);
          return {
            ...prev,
            parentStaffMessages: exists
              ? list.map(m => m.id === data.id ? { ...m, ...data } : m)
              : [...list, data]
          };
        });
        break;

      case 'PARENT_STAFF_MESSAGE_EDITED':
        onStateUpdate(prev => ({
          ...prev,
          parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
            m.id === data.id
              ? { ...m, message: data.message, isEdited: true, editedAt: data.editedAt || new Date().toISOString() }
              : m
          )
        }));
        break;

      case 'PARENT_STAFF_MESSAGE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          parentStaffMessages: (prev.parentStaffMessages || []).filter(m => m.id !== data.id)
        }));
        break;

      case 'PARENT_STAFF_MESSAGE_REACTED':
        onStateUpdate(prev => ({
          ...prev,
          parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
            m.id === data.id ? { ...m, reactions: data.reactions } : m
          )
        }));
        break;

      case 'PARENT_STAFF_MESSAGES_READ':
        onStateUpdate(prev => ({
          ...prev,
          parentStaffMessages: (prev.parentStaffMessages || []).map(m =>
            (data.ids || []).includes(m.id)
              ? { ...m, read: true, status: 'read', readAt: data.readAt || new Date().toISOString() }
              : m
          )
        }));
        break;

      case 'CHAT_MESSAGE_SENT':
        onStateUpdate(prev => {
          const list = prev.chatMessages || [];
          const exists = list.some(m => m.id === data.id);
          return {
            ...prev,
            chatMessages: exists ? list : [...list, data]
          };
        });
        break;

      case 'CHAT_MESSAGE_EDITED':
        onStateUpdate(prev => ({
          ...prev,
          chatMessages: (prev.chatMessages || []).map(m =>
            m.id === data.messageId ? { ...m, message: data.message } : m
          )
        }));
        break;

      case 'CHAT_MESSAGE_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          chatMessages: (prev.chatMessages || []).filter(m => m.id !== data.messageId)
        }));
        break;

      case 'CHAT_MESSAGES_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          chatMessages: (prev.chatMessages || []).filter(m => !(data.ids || []).includes(m.id))
        }));
        break;

      case 'PARENT_STAFF_MESSAGES_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          parentStaffMessages: (prev.parentStaffMessages || []).filter(m => !(data.ids || []).includes(m.id))
        }));
        break;

      case 'MEETING_CREATED':
      case 'MEETING_UPDATED':
        onStateUpdate(prev => {
          const list = prev.meetings || [];
          const exists = list.some(m => m.id === data.id || m.roomCode === data.roomCode);
          return {
            ...prev,
            meetings: exists
              ? list.map(m => (m.id === data.id || m.roomCode === data.roomCode) ? { ...m, ...data } : m)
              : [data, ...list]
          };
        });
        break;

      case 'CALL_INITIATED':
      case 'CALL_STATUS_UPDATED':
        onStateUpdate(prev => {
          const list = prev.callSessions || [];
          const exists = list.some(c => c.id === data.id);
          return {
            ...prev,
            callSessions: exists
              ? list.map(c => c.id === data.id ? { ...c, ...data } : c)
              : [data, ...list]
          };
        });
        break;

      case 'ADMIN_EVENT_BROADCAST':
        onStateUpdate(prev => ({
          ...prev,
          adminEvents: [data, ...(prev.adminEvents || [])]
        }));
        break;

      case 'ACADEMIC_TERM_ADVANCED':
        if (data && data.activeTerm) {
          onStateUpdate(prev => ({
            ...prev,
            activeTerm: data.activeTerm,
            studentAccounts: prev.studentAccounts.map(s => ({
              ...s,
              activeTerm: data.activeTerm
            }))
          }));
        }
        break;

      case 'BANK_ACCOUNT_CONFIG_UPDATED':
        if (data) {
          onStateUpdate(prev => ({
            ...prev,
            bankAccountConfig: data
          }));
        }
        break;

      case 'STUDENT_BALANCE_UPDATED':
        if (data && data.studentId) {
          onStateUpdate(prev => ({
            ...prev,
            studentAccounts: prev.studentAccounts.map(s =>
              s.id === data.studentId ? { ...s, balance: data.balance } : s
            )
          }));
        }
        break;

      case 'ASSIGNMENT_ADDED':
        onStateUpdate(prev => ({
          ...prev,
          assignments: [data, ...(prev.assignments || []).filter(a => a.id !== data.id)]
        }));
        break;

      case 'ASSIGNMENT_UPDATED':
        onStateUpdate(prev => ({
          ...prev,
          assignments: (prev.assignments || []).map(a => a.id === data.id ? { ...a, ...data } : a)
        }));
        break;

      case 'ASSIGNMENT_DELETED':
        onStateUpdate(prev => ({
          ...prev,
          assignments: (prev.assignments || []).filter(a => a.id !== data.id)
        }));
        break;

      case 'ASSIGNMENT_SUBMISSION_ADDED':
        onStateUpdate(prev => {
          const list = prev.assignmentSubmissions || [];
          const exists = list.some(s => s.id === data.id || (s.assignmentId === data.assignmentId && s.studentId === data.studentId));
          const updated = exists
            ? list.map(s => (s.id === data.id || (s.assignmentId === data.assignmentId && s.studentId === data.studentId)) ? { ...s, ...data } : s)
            : [data, ...list];
          return {
            ...prev,
            assignmentSubmissions: updated
          };
        });
        break;

      case 'RESULT_CHECKER_FEE_UPDATED':
        if (data) {
          onStateUpdate(prev => {
            const list = prev.resultCheckerFees || [];
            const exists = list.some(f => f.id === data.id || (f.term === data.term && f.session === data.session));
            return {
              ...prev,
              resultCheckerFees: exists
                ? list.map(f => (f.id === data.id || (f.term === data.term && f.session === data.session)) ? { ...f, ...data } : f)
                : [...list, data]
            };
          });
        }
        break;

      case 'GRADING_CRITERIA_SAVED':
        if (Array.isArray(data)) {
          onStateUpdate(prev => ({
            ...prev,
            gradingCriteria: data
          }));
        }
        break;

      case 'CALL_SIGNAL_RECEIVED':
        if (data && data.callId) {
          emitCallSignal(data as CallSignalPayload);
        }
        break;

      case 'CBT_EXAM_SAVED':
        if (data && data.id) {
          onStateUpdate(prev => {
            const list = prev.cbtExams || [];
            const exists = list.some(ex => ex.id === data.id);
            return {
              ...prev,
              cbtExams: exists
                ? list.map(ex => ex.id === data.id ? data : ex)
                : [data, ...list]
            };
          });
        }
        break;

      case 'CBT_EXAM_DELETED':
        if (data && data.examId) {
          onStateUpdate(prev => ({
            ...prev,
            cbtExams: (prev.cbtExams || []).filter(ex => ex.id !== data.examId),
            cbtAttempts: (prev.cbtAttempts || []).filter(at => at.examId !== data.examId)
          }));
        }
        break;

      case 'CBT_ATTEMPT_SUBMITTED':
        if (data && data.id) {
          onStateUpdate(prev => {
            const list = prev.cbtAttempts || [];
            const exists = list.some(at => at.id === data.id);
            return {
              ...prev,
              cbtAttempts: exists
                ? list.map(at => at.id === data.id ? data : at)
                : [data, ...list]
            };
          });
        }
        break;

      case 'FULL_STATE_REFRESH':
        if (data.state) {
          onStateUpdate(() => data.state);
        }
        break;
    }
  };

  if (crossTabChannel) {
    crossTabChannel.addEventListener('message', handleBroadcastMessage);
  }

  // 2. Setup Supabase Realtime Channel if configured
  if (supabase) {
    supabaseChannel = supabase
      .channel('gods_hand_realtime_channel')
      // Listen to all public table changes across all events
      .on('postgres_changes', { event: '*', schema: 'public' }, async (payload) => {
        console.log('Realtime Postgres Change received:', payload);
        const { table, eventType } = payload;
        const newRecord = ((payload as any).new || {}) as any;
        const oldRecord = ((payload as any).old || {}) as any;

        switch (table) {
          case 'fee_payments':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: FeePayment = {
                id: newRecord.id,
                studentId: newRecord.student_id,
                studentName: newRecord.student_name,
                amount: Number(newRecord.amount),
                amountPaid: newRecord.amount_paid != null ? Number(newRecord.amount_paid) : Number(newRecord.amount),
                amountRemaining: newRecord.amount_remaining != null ? Number(newRecord.amount_remaining) : undefined,
                totalExpected: newRecord.total_expected != null ? Number(newRecord.total_expected) : undefined,
                term: newRecord.term || undefined,
                session: newRecord.session || undefined,
                grade: newRecord.grade,
                type: newRecord.type,
                date: newRecord.date,
                status: newRecord.status,
                receiptImage: newRecord.receipt_image,
                receiptFileName: newRecord.receipt_file_name,
                receiptFileType: newRecord.receipt_file_type,
                receiptUploadedAt: newRecord.receipt_uploaded_at,
                bankName: newRecord.bank_name,
                payerName: newRecord.payer_name,
                transactionRef: newRecord.transaction_ref,
                studentNote: newRecord.student_note,
                adminNote: newRecord.admin_note,
                reviewedAt: newRecord.reviewed_at,
                reviewedBy: newRecord.reviewed_by,
                messages: newRecord.messages || []
              };
              onStateUpdate(prev => {
                const exists = prev.payments.some(p => p.id === mapped.id);
                return {
                  ...prev,
                  payments: exists
                    ? prev.payments.map(p => p.id === mapped.id ? mapped : p)
                    : [mapped, ...prev.payments]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                payments: prev.payments.filter(p => p.id !== oldRecord.id)
              }));
            }
            break;

          case 'attendance_records':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: AttendanceRecord = {
                studentId: newRecord.student_id,
                date: newRecord.date,
                markedBy: newRecord.marked_by,
                term: newRecord.term || 'First Term'
              };
              onStateUpdate(prev => ({
                ...prev,
                attendance: [
                  mapped,
                  ...prev.attendance.filter(
                    a => !(a.studentId === mapped.studentId && a.date === mapped.date && (a.term || 'First Term') === mapped.term)
                  )
                ]
              }));
            } else if (eventType === 'DELETE' && oldRecord.student_id && oldRecord.date) {
              onStateUpdate(prev => ({
                ...prev,
                attendance: prev.attendance.filter(
                  a => !(a.studentId === oldRecord.student_id && a.date === oldRecord.date)
                )
              }));
            }
            break;

          case 'students':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: StudentAccount = {
                id: newRecord.id,
                name: newRecord.name,
                grade: newRecord.grade,
                email: newRecord.email || '',
                password: newRecord.password_hash || INITIAL_STUDENT_HASH,
                createdAt: newRecord.created_at || new Date().toISOString(),
                entryAllowed: newRecord.entry_allowed ?? true,
                activeTerm: newRecord.active_term || 'First Term',
                qrCodeVersion: newRecord.qr_code_version || 1,
                admissionYear: newRecord.admission_year,
                qrGenerations: newRecord.qr_generations || {},
                parentEmail: newRecord.parent_email,
                parentId: newRecord.parent_id,
                balance: newRecord.balance !== null && newRecord.balance !== undefined ? Number(newRecord.balance) : undefined,
                photo: newRecord.photo || undefined,
                gender: newRecord.gender || undefined,
                nin: newRecord.nin || undefined,
                dateOfBirth: newRecord.date_of_birth || undefined,
                bloodGroup: newRecord.blood_group || undefined,
                emergencyContact: newRecord.emergency_contact || undefined,
                phone: newRecord.phone || undefined,
                createdBy: newRecord.created_by || undefined
              };
              onStateUpdate(prev => {
                const exists = prev.studentAccounts.some(s => s.id === mapped.id);
                return {
                  ...prev,
                  studentAccounts: exists
                    ? prev.studentAccounts.map(s => s.id === mapped.id ? { ...s, ...mapped } : s)
                    : [...prev.studentAccounts, mapped]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                studentAccounts: prev.studentAccounts.filter(s => s.id !== oldRecord.id)
              }));
            }
            break;

          case 'parents':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              onStateUpdate(prev => {
                const existing = (prev.parents || []).find(p => p.id === newRecord.id);
                const mapped: ParentAccount = {
                  id: newRecord.id,
                  fullName: newRecord.full_name,
                  email: newRecord.email,
                  phone: newRecord.phone,
                  password: newRecord.password_hash || INITIAL_PARENT_HASH,
                  relationship: newRecord.relationship || 'Parent / Guardian',
                  address: newRecord.address || '',
                  childrenStudentIds: existing?.childrenStudentIds || [],
                  createdAt: newRecord.created_at || new Date().toISOString()
                };
                const exists = (prev.parents || []).some(p => p.id === mapped.id);
                return {
                  ...prev,
                  parents: exists
                    ? (prev.parents || []).map(p => p.id === mapped.id ? { ...p, ...mapped } : p)
                    : [...(prev.parents || []), mapped]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                parents: (prev.parents || []).filter(p => p.id !== oldRecord.id)
              }));
            }
            break;

          case 'parent_student_links':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              onStateUpdate(prev => {
                const active = newRecord.is_active !== false;
                const parentId = newRecord.parent_id;
                const studentId = newRecord.student_id;
                return {
                  ...prev,
                  parents: (prev.parents || []).map(p => {
                    if (p.id === parentId) {
                      const children = p.childrenStudentIds || [];
                      if (active && !children.includes(studentId)) {
                        return { ...p, childrenStudentIds: [...children, studentId] };
                      } else if (!active) {
                        return { ...p, childrenStudentIds: children.filter(id => id !== studentId) };
                      }
                    }
                    return p;
                  }),
                  studentAccounts: prev.studentAccounts.map(s => {
                    if (s.id === studentId) {
                      return { ...s, parentId: active ? parentId : undefined };
                    }
                    return s;
                  })
                };
              });
            } else if (eventType === 'DELETE') {
              onStateUpdate(prev => {
                const parentId = oldRecord.parent_id;
                const studentId = oldRecord.student_id;
                return {
                  ...prev,
                  parents: (prev.parents || []).map(p => {
                    if (p.id === parentId) {
                      return { ...p, childrenStudentIds: (p.childrenStudentIds || []).filter(id => id !== studentId) };
                    }
                    return p;
                  }),
                  studentAccounts: prev.studentAccounts.map(s => {
                    if (s.id === studentId && s.parentId === parentId) {
                      return { ...s, parentId: undefined };
                    }
                    return s;
                  })
                };
              });
            }
            break;

          case 'student_results':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: StudentResult = {
                id: newRecord.id,
                studentId: newRecord.student_id || undefined,
                studentName: newRecord.student_name,
                grade: newRecord.grade,
                subject: newRecord.subject,
                score: Number(newRecord.score),
                caScore: newRecord.ca_score != null ? Number(newRecord.ca_score) : undefined,
                examScore: newRecord.exam_score != null ? Number(newRecord.exam_score) : undefined,
                position: newRecord.position,
                published: newRecord.published ?? true,
                term: newRecord.term,
                session: newRecord.academic_year || undefined,
                teacherName: newRecord.teacher_name,
                date: newRecord.date
              };
              onStateUpdate(prev => ({
                ...prev,
                results: [...prev.results.filter(r => r.id !== mapped.id), mapped]
              }));
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                results: prev.results.filter(r => r.id !== oldRecord.id)
              }));
            }
            break;

          case 'teacher_accounts':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: TeacherAccount = {
                id: newRecord.id,
                username: newRecord.username,
                password: newRecord.password_hash || INITIAL_STAFF_HASH,
                createdAt: newRecord.created_at || new Date().toISOString(),
                assignmentRole: newRecord.assignment_role || (newRecord.assigned_subjects && newRecord.assigned_subjects.length > 0 && (!newRecord.assigned_grades || newRecord.assigned_grades.length === 0) ? 'subject_teacher' : (newRecord.assigned_subjects && newRecord.assigned_subjects.length > 0 && newRecord.assigned_grades && newRecord.assigned_grades.length > 0 ? 'both' : 'class_teacher')),
                assignedGrades: newRecord.assigned_grades || [],
                classTeacherGrade: newRecord.class_teacher_grade || undefined,
                assignedSubjects: newRecord.assigned_subjects || [],
                assignedCourses: newRecord.assigned_courses || [],
                allowedPages: newRecord.allowed_pages,
                canCreateStudents: newRecord.can_create_students ?? false
              };
              onStateUpdate(prev => {
                const exists = prev.teachers.some(t => t.id === mapped.id);
                return {
                  ...prev,
                  teachers: exists
                    ? prev.teachers.map(t => t.id === mapped.id ? mapped : t)
                    : [...prev.teachers, mapped]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                teachers: prev.teachers.filter(t => t.id !== oldRecord.id)
              }));
            }
            break;

          case 'courses':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: Course = {
                id: newRecord.id,
                name: newRecord.name,
                grade: newRecord.grade,
                description: newRecord.description || ''
              };
              onStateUpdate(prev => ({
                ...prev,
                courses: [...prev.courses.filter(c => c.id !== mapped.id), mapped]
              }));
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                courses: prev.courses.filter(c => c.id !== oldRecord.id)
              }));
            }
            break;

          case 'announcements':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: Announcement = {
                id: newRecord.id,
                title: newRecord.title,
                content: newRecord.content,
                date: newRecord.date
              };
              onStateUpdate(prev => {
                const exists = prev.announcements.some(a => a.id === mapped.id);
                return {
                  ...prev,
                  announcements: exists
                    ? prev.announcements.map(a => a.id === mapped.id ? mapped : a)
                    : [mapped, ...prev.announcements]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                announcements: prev.announcements.filter(a => a.id !== oldRecord.id)
              }));
            }
            break;

          case 'admissions':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mapped: StudentApplication = {
                id: newRecord.id,
                name: newRecord.name,
                email: newRecord.email,
                grade: newRecord.grade,
                paid: newRecord.paid ?? false,
                timestamp: newRecord.timestamp || newRecord.created_at || new Date().toISOString()
              };
              onStateUpdate(prev => ({
                ...prev,
                applications: [mapped, ...(prev.applications || []).filter(a => a.id !== mapped.id)]
              }));
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                applications: (prev.applications || []).filter(a => a.id !== oldRecord.id)
              }));
            }
            break;

          case 'fee_structures':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              onStateUpdate(prev => ({
                ...prev,
                fees: {
                  ...prev.fees,
                  [newRecord.grade]: Number(newRecord.amount)
                },
                resultCheckerFeesByGrade:
                  newRecord.result_checker_fee !== null &&
                  newRecord.result_checker_fee !== undefined &&
                  Number(newRecord.result_checker_fee) > 0
                    ? {
                        ...(prev.resultCheckerFeesByGrade || {}),
                        [newRecord.grade]: Number(newRecord.result_checker_fee)
                      }
                    : prev.resultCheckerFeesByGrade
              }));
            } else if (eventType === 'DELETE' && oldRecord.grade) {
              onStateUpdate(prev => {
                const nextFees = { ...prev.fees };
                delete nextFees[oldRecord.grade];
                const nextResultFees = { ...(prev.resultCheckerFeesByGrade || {}) };
                delete nextResultFees[oldRecord.grade];
                return { ...prev, fees: nextFees, resultCheckerFeesByGrade: nextResultFees };
              });
            }
            break;

          case 'school_calendar':
            if (newRecord && newRecord.content) {
              onStateUpdate(prev => ({
                ...prev,
                academicCalendar: newRecord.content
              }));
            }
            break;

          case 'result_publish_requests':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedReq: ResultPublishRequest = {
                id: newRecord.id,
                teacherName: newRecord.teacher_name,
                grade: newRecord.grade,
                term: newRecord.term,
                subject: newRecord.subject,
                studentCount: Number(newRecord.student_count || 0),
                scoreCount: Number(newRecord.score_count || 0),
                status: newRecord.status,
                timestamp: newRecord.timestamp,
                reviewedAt: newRecord.reviewed_at,
                reviewedBy: newRecord.reviewed_by,
                adminFeedback: newRecord.admin_feedback
              };
              onStateUpdate(prev => {
                const list = prev.resultPublishRequests || [];
                const exists = list.some(r => r.id === mappedReq.id);
                return {
                  ...prev,
                  resultPublishRequests: exists
                    ? list.map(r => r.id === mappedReq.id ? mappedReq : r)
                    : [mappedReq, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                resultPublishRequests: (prev.resultPublishRequests || []).filter(r => r.id !== oldRecord.id)
              }));
            }
            break;

          case 'timed_staff_delegations':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedDel: TimedStaffDelegation = {
                id: newRecord.id,
                teacherUsername: newRecord.teacher_username,
                teacherName: newRecord.teacher_name,
                grantedSections: newRecord.granted_sections || [],
                grantedAt: newRecord.granted_at,
                expiresAt: newRecord.expires_at,
                durationMinutes: Number(newRecord.duration_minutes || 60),
                grantedBy: newRecord.granted_by,
                purpose: newRecord.purpose,
                status: newRecord.status
              };
              onStateUpdate(prev => {
                const list = prev.timedStaffDelegations || [];
                const exists = list.some(d => d.id === mappedDel.id);
                return {
                  ...prev,
                  timedStaffDelegations: exists
                    ? list.map(d => d.id === mappedDel.id ? mappedDel : d)
                    : [mappedDel, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                timedStaffDelegations: (prev.timedStaffDelegations || []).filter(d => d.id !== oldRecord.id)
              }));
            }
            break;

          case 'user_pages_access':
            if (newRecord) {
              onStateUpdate(prev => ({
                ...prev,
                userPagesAccess: {
                  allPagesClosed: newRecord.all_pages_closed ?? false,
                  globalClosedMessage: newRecord.global_closed_message,
                  pages: newRecord.pages || {}
                }
              }));
            }
            break;

          case 'timetables':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const parsedPeriods = Array.isArray(newRecord.periods)
                ? newRecord.periods
                : (typeof newRecord.periods === 'string' ? JSON.parse(newRecord.periods) : newRecord.periods);

              if ((typeof newRecord.grade === 'string' && newRecord.grade.startsWith('__EXAM__::')) || (parsedPeriods && !Array.isArray(parsedPeriods) && parsedPeriods.__isExamTimetable)) {
                const examObj = parsedPeriods as ExamTimetable;
                const mappedExam: ExamTimetable = {
                  id: examObj.id || newRecord.id,
                  title: examObj.title || 'Examination Timetable',
                  examType: examObj.examType || 'Terminal Exam',
                  term: examObj.term || newRecord.term || 'First Term',
                  academicYear: examObj.academicYear || newRecord.academic_year || '2025/2026 Academic Session',
                  columns: Array.isArray(examObj.columns) ? examObj.columns : [],
                  rows: Array.isArray(examObj.rows) ? examObj.rows : [],
                  notes: examObj.notes ?? newRecord.notes ?? '',
                  published: examObj.published ?? true,
                  updatedAt: examObj.updatedAt || newRecord.updated_at || new Date().toISOString(),
                  updatedBy: examObj.updatedBy || newRecord.updated_by || 'School Administrator'
                };
                onStateUpdate(prev => {
                  const list = prev.examTimetables || [];
                  const exists = list.some(t => t.id === mappedExam.id);
                  return {
                    ...prev,
                    examTimetables: exists
                      ? list.map(t => t.id === mappedExam.id ? mappedExam : t)
                      : [mappedExam, ...list]
                  };
                });
              } else {
                const mappedTt: ClassTimetable = {
                  id: newRecord.id,
                  grade: newRecord.grade,
                  term: newRecord.term || 'First Term',
                  academicYear: newRecord.academic_year || '2024/2025',
                  periods: Array.isArray(parsedPeriods) ? parsedPeriods : [],
                  notes: newRecord.notes || '',
                  updatedAt: newRecord.updated_at || new Date().toISOString(),
                  updatedBy: newRecord.updated_by || 'Teacher'
                };
                onStateUpdate(prev => {
                  const list = prev.timetables || [];
                  const exists = list.some(t => t.id === mappedTt.id || (t.grade === mappedTt.grade && (t.term || 'First Term') === (mappedTt.term || 'First Term')));
                  return {
                    ...prev,
                    timetables: exists
                      ? list.map(t => (t.id === mappedTt.id || (t.grade === mappedTt.grade && (t.term || 'First Term') === (mappedTt.term || 'First Term'))) ? mappedTt : t)
                      : [...list, mappedTt]
                  };
                });
              }
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                timetables: (prev.timetables || []).filter(t => t.id !== oldRecord.id),
                examTimetables: (prev.examTimetables || []).filter(t => t.id !== oldRecord.id)
              }));
            }
            break;

          case 'parent_staff_messages':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedMsg: ParentStaffMessage = {
                id: newRecord.id,
                parentId: newRecord.parent_id,
                parentName: newRecord.parent_name,
                parentEmail: newRecord.parent_email,
                staffId: newRecord.staff_id,
                staffName: newRecord.staff_name,
                studentId: newRecord.student_id,
                studentName: newRecord.student_name,
                studentGrade: newRecord.student_grade,
                subject: newRecord.subject || 'Parent Inquiry',
                message: newRecord.message,
                senderRole: newRecord.sender_role,
                senderId: newRecord.sender_id || (newRecord.sender_role === 'parent' ? newRecord.parent_id : newRecord.staff_id),
                priority: newRecord.priority || 'normal',
                read: newRecord.read ?? false,
                status: newRecord.status || (newRecord.read ? 'read' : 'delivered'),
                deliveredAt: newRecord.delivered_at,
                readAt: newRecord.read_at,
                seenAt: newRecord.seen_at,
                isEdited: newRecord.is_edited ?? false,
                editedAt: newRecord.edited_at,
                reactions: newRecord.reactions || {},
                replyToId: newRecord.reply_to_id,
                timestamp: newRecord.created_at || new Date().toISOString()
              };
              onStateUpdate(prev => {
                const list = prev.parentStaffMessages || [];
                const exists = list.some(m => m.id === mappedMsg.id);
                return {
                  ...prev,
                  parentStaffMessages: exists
                    ? list.map(m => m.id === mappedMsg.id ? mappedMsg : m)
                    : [...list, mappedMsg]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                parentStaffMessages: (prev.parentStaffMessages || []).filter(m => m.id !== oldRecord.id)
              }));
            }
            break;

          case 'chat_messages':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedChat: ChatChannelMessage = {
                id: newRecord.id,
                channelId: newRecord.channel_id,
                senderId: newRecord.sender_id,
                senderName: newRecord.sender_name,
                senderRole: newRecord.sender_role,
                message: newRecord.message,
                attachmentUrl: newRecord.attachment_url,
                reactions: newRecord.reactions || {},
                timestamp: newRecord.created_at || new Date().toISOString()
              };
              onStateUpdate(prev => {
                const list = prev.chatMessages || [];
                const exists = list.some(m => m.id === mappedChat.id);
                return {
                  ...prev,
                  chatMessages: exists 
                    ? list.map(m => m.id === mappedChat.id ? mappedChat : m)
                    : [...list, mappedChat]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                chatMessages: (prev.chatMessages || []).filter(m => m.id !== oldRecord.id)
              }));
            }
            break;

          case 'meetings':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedMtg: MeetingSession = {
                id: newRecord.id,
                title: newRecord.title,
                roomCode: newRecord.room_code,
                hostName: newRecord.host_name,
                hostRole: newRecord.host_role,
                description: newRecord.description,
                scheduledTime: newRecord.scheduled_time,
                status: newRecord.status,
                participantsCount: Number(newRecord.participants_count || 1),
                meetingLink: newRecord.meeting_link,
                createdAt: newRecord.created_at || new Date().toISOString()
              };
              onStateUpdate(prev => {
                const list = prev.meetings || [];
                const exists = list.some(m => m.id === mappedMtg.id);
                return {
                  ...prev,
                  meetings: exists
                    ? list.map(m => m.id === mappedMtg.id ? mappedMtg : m)
                    : [mappedMtg, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                meetings: (prev.meetings || []).filter(m => m.id !== oldRecord.id)
              }));
            }
            break;

          case 'call_sessions':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedCall: CallSession = {
                id: newRecord.id,
                callerId: newRecord.caller_id,
                callerName: newRecord.caller_name,
                callerRole: newRecord.caller_role,
                receiverId: newRecord.receiver_id,
                receiverName: newRecord.receiver_name,
                receiverRole: newRecord.receiver_role,
                type: newRecord.type,
                status: newRecord.status,
                startedAt: newRecord.started_at,
                endedAt: newRecord.ended_at,
                durationSeconds: Number(newRecord.duration_seconds || 0)
              };
              onStateUpdate(prev => {
                const list = prev.callSessions || [];
                const exists = list.some(c => c.id === mappedCall.id);
                return {
                  ...prev,
                  callSessions: exists
                    ? list.map(c => c.id === mappedCall.id ? mappedCall : c)
                    : [mappedCall, ...list]
                };
              });
            }
            break;

          case 'admin_realtime_events':
            if (eventType === 'INSERT') {
              const mappedEv: AdminRealtimeEvent = {
                id: newRecord.id,
                action: newRecord.action,
                details: newRecord.details,
                performedBy: newRecord.performed_by,
                timestamp: newRecord.timestamp
              };
              onStateUpdate(prev => ({
                ...prev,
                adminEvents: [mappedEv, ...(prev.adminEvents || [])]
              }));
            }
            break;

          case 'call_recordings':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedRec = {
                id: newRecord.id,
                roomCode: newRecord.room_code,
                roomTitle: newRecord.room_title,
                hostName: newRecord.host_name,
                cameraRole: newRecord.camera_role,
                cameraLabel: newRecord.camera_label,
                recordedByName: newRecord.recorded_by_name,
                recordedByRole: newRecord.recorded_by_role,
                durationSeconds: Number(newRecord.duration_seconds || 0),
                blobUrl: newRecord.blob_url,
                fileSizeBytes: Number(newRecord.file_size_bytes || 0),
                mimeType: newRecord.mime_type || 'video/webm',
                downloadFileName: newRecord.download_file_name,
                createdAt: newRecord.created_at || new Date().toISOString()
              };
              onStateUpdate(prev => {
                const list = prev.callRecordings || [];
                const exists = list.some(r => r.id === mappedRec.id);
                return {
                  ...prev,
                  callRecordings: exists
                    ? list.map(r => r.id === mappedRec.id ? mappedRec : r)
                    : [mappedRec, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                callRecordings: (prev.callRecordings || []).filter(r => r.id !== oldRecord.id)
              }));
            }
            break;

          case 'school_bank_account_config':
            if (newRecord && (newRecord.bank_name || newRecord.account_number)) {
              onStateUpdate(prev => ({
                ...prev,
                bankAccountConfig: {
                  bankName: newRecord.bank_name,
                  accountNumber: newRecord.account_number,
                  accountName: newRecord.account_name,
                  paymentInstructions: newRecord.payment_instructions,
                  resultCheckerFee: newRecord.result_checker_fee != null ? Number(newRecord.result_checker_fee) : prev.bankAccountConfig?.resultCheckerFee,
                  updatedAt: newRecord.updated_at,
                  updatedBy: newRecord.updated_by
                }
              }));
            }
            break;

          case 'assignments':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedAssignment: Assignment = {
                id: newRecord.id,
                title: newRecord.title,
                subject: newRecord.subject,
                grade: newRecord.grade,
                description: newRecord.description || '',
                assignmentType: newRecord.assignment_type || 'written',
                attachmentUrl: newRecord.attachment_url || undefined,
                attachmentName: newRecord.attachment_name || undefined,
                attachmentType: newRecord.attachment_type || undefined,
                attachmentSizeBytes: newRecord.attachment_size_bytes ? Number(newRecord.attachment_size_bytes) : undefined,
                additionalAttachments: Array.isArray(newRecord.additional_attachments) ? newRecord.additional_attachments : [],
                dueDate: newRecord.due_date,
                totalPoints: Number(newRecord.total_points || 20),
                term: newRecord.term || 'First Term',
                academicYear: newRecord.academic_year || '2024/2025',
                status: newRecord.status || 'active',
                createdBy: newRecord.created_by,
                createdByRole: newRecord.created_by_role || 'teacher',
                createdAt: newRecord.created_at || new Date().toISOString(),
                updatedAt: newRecord.updated_at,
                submissionsCount: Number(newRecord.submissions_count || 0)
              };
              onStateUpdate(prev => {
                const list = prev.assignments || [];
                const exists = list.some(a => a.id === mappedAssignment.id);
                return {
                  ...prev,
                  assignments: exists
                    ? list.map(a => a.id === mappedAssignment.id ? mappedAssignment : a)
                    : [mappedAssignment, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                assignments: (prev.assignments || []).filter(a => a.id !== oldRecord.id)
              }));
            }
            break;

          case 'assignment_submissions':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedSub: AssignmentSubmission = {
                id: newRecord.id,
                assignmentId: newRecord.assignment_id,
                studentId: newRecord.student_id,
                studentName: newRecord.student_name,
                grade: newRecord.grade,
                writtenAnswer: newRecord.written_answer || undefined,
                attachmentUrl: newRecord.attachment_url || undefined,
                attachmentName: newRecord.attachment_name || undefined,
                attachmentType: newRecord.attachment_type || undefined,
                submittedAt: newRecord.submitted_at || new Date().toISOString(),
                status: newRecord.status || 'submitted',
                score: newRecord.score != null ? Number(newRecord.score) : undefined,
                feedback: newRecord.feedback || undefined,
                gradedBy: newRecord.graded_by || undefined,
                gradedAt: newRecord.graded_at || undefined
              };
              onStateUpdate(prev => {
                const list = prev.assignmentSubmissions || [];
                const exists = list.some(s => s.id === mappedSub.id || (s.assignmentId === mappedSub.assignmentId && s.studentId === mappedSub.studentId));
                return {
                  ...prev,
                  assignmentSubmissions: exists
                    ? list.map(s => (s.id === mappedSub.id || (s.assignmentId === mappedSub.assignmentId && s.studentId === mappedSub.studentId)) ? mappedSub : s)
                    : [mappedSub, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                assignmentSubmissions: (prev.assignmentSubmissions || []).filter(s => s.id !== oldRecord.id)
              }));
            }
            break;

          case 'result_checker_fees':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedFee: ResultCheckerFeeRecord = {
                id: newRecord.id,
                term: newRecord.term,
                session: newRecord.session,
                feeAmount: Number(newRecord.fee_amount),
                feeKobo: newRecord.fee_kobo ? Number(newRecord.fee_kobo) : Number(newRecord.fee_amount) * 100,
                description: newRecord.description || undefined,
                isActive: newRecord.is_active ?? true,
                updatedAt: newRecord.updated_at,
                updatedBy: newRecord.updated_by || 'School Administrator'
              };
              onStateUpdate(prev => {
                const list = prev.resultCheckerFees || [];
                const exists = list.some(f => f.id === mappedFee.id);
                return {
                  ...prev,
                  resultCheckerFees: exists
                    ? list.map(f => f.id === mappedFee.id ? mappedFee : f)
                    : [...list, mappedFee]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                resultCheckerFees: (prev.resultCheckerFees || []).filter(f => f.id !== oldRecord.id)
              }));
            }
            break;

          case 'grading_criteria':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedGc: GradingCriterion = {
                id: newRecord.id,
                gradeLetter: newRecord.grade_letter,
                minScore: Number(newRecord.min_score),
                maxScore: Number(newRecord.max_score),
                remark: newRecord.remark,
                description: newRecord.description || undefined,
                color: newRecord.color || '#16a34a'
              };
              onStateUpdate(prev => {
                const list = prev.gradingCriteria || [];
                const exists = list.some(g => g.id === mappedGc.id);
                const nextList = exists
                  ? list.map(g => g.id === mappedGc.id ? mappedGc : g)
                  : [...list, mappedGc];
                nextList.sort((a, b) => b.minScore - a.minScore);
                return { ...prev, gradingCriteria: nextList };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                gradingCriteria: (prev.gradingCriteria || []).filter(g => g.id !== oldRecord.id)
              }));
            }
            break;

          case 'school_settings':
            if ((eventType === 'INSERT' || eventType === 'UPDATE') && newRecord) {
              if (newRecord.admin_security_hash) {
                hydrateAdminSecurityKeyHash(newRecord.admin_security_hash);
              }
              if (newRecord.active_term) {
                onStateUpdate(prev => ({
                  ...prev,
                  activeTerm: newRecord.active_term,
                  studentAccounts: prev.studentAccounts.map(s => ({ ...s, activeTerm: newRecord.active_term }))
                }));
              }
            }
            break;

          case 'call_signals':
            if (eventType === 'INSERT' && newRecord && newRecord.call_id) {
              emitCallSignal({
                callId: newRecord.call_id,
                senderId: newRecord.sender_id,
                receiverId: newRecord.receiver_id,
                type: newRecord.type,
                payload: newRecord.signal_data
              });
            }
            break;

          case 'cbt_exams':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              onStateUpdate(prev => {
                const list = prev.cbtExams || [];
                const existing = list.find(e => e.id === newRecord.id);
                const mappedExam: CbtExam = {
                  id: newRecord.id,
                  title: newRecord.title,
                  subject: newRecord.subject,
                  grade: newRecord.grade,
                  durationMinutes: Number(newRecord.duration_minutes || 30),
                  questionsPerStudent: newRecord.questions_per_student != null ? Number(newRecord.questions_per_student) : undefined,
                  shuffleQuestions: newRecord.shuffle_questions ?? true,
                  isPublished: newRecord.is_published ?? true,
                  createdBy: newRecord.created_by || 'School Administrator',
                  createdAt: newRecord.created_at || new Date().toISOString(),
                  updatedAt: newRecord.updated_at,
                  questions: existing?.questions || []
                };
                return {
                  ...prev,
                  cbtExams: existing
                    ? list.map(e => e.id === mappedExam.id ? mappedExam : e)
                    : [mappedExam, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                cbtExams: (prev.cbtExams || []).filter(e => e.id !== oldRecord.id),
                cbtAttempts: (prev.cbtAttempts || []).filter(a => a.examId !== oldRecord.id)
              }));
            }
            break;

          case 'cbt_questions':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedQ: CbtQuestion = {
                id: newRecord.id,
                examId: newRecord.exam_id,
                questionText: newRecord.question_text,
                optionA: newRecord.option_a,
                optionB: newRecord.option_b,
                optionC: newRecord.option_c,
                optionD: newRecord.option_d,
                correctOption: (newRecord.correct_option || 'A').toUpperCase() as CbtOptionKey,
                questionOrder: Number(newRecord.question_order || 0),
                createdAt: newRecord.created_at
              };
              onStateUpdate(prev => ({
                ...prev,
                cbtExams: (prev.cbtExams || []).map(ex => {
                  if (ex.id !== mappedQ.examId) return ex;
                  const exists = ex.questions.some(q => q.id === mappedQ.id);
                  const nextQuestions = exists
                    ? ex.questions.map(q => q.id === mappedQ.id ? mappedQ : q)
                    : [...ex.questions, mappedQ];
                  nextQuestions.sort((a, b) => a.questionOrder - b.questionOrder);
                  return { ...ex, questions: nextQuestions };
                })
              }));
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                cbtExams: (prev.cbtExams || []).map(ex => ({
                  ...ex,
                  questions: ex.questions.filter(q => q.id !== oldRecord.id)
                }))
              }));
            }
            break;

          case 'cbt_attempts':
            if (eventType === 'INSERT' || eventType === 'UPDATE') {
              const mappedAttempt: CbtAttempt = {
                id: newRecord.id,
                examId: newRecord.exam_id,
                studentName: newRecord.student_name,
                studentId: newRecord.student_id || undefined,
                grade: newRecord.grade || undefined,
                answers: newRecord.answers || {},
                score: Number(newRecord.score || 0),
                totalQuestions: Number(newRecord.total_questions || 0),
                percentage: Number(newRecord.percentage || 0),
                timeTakenSeconds: Number(newRecord.time_taken_seconds || 0),
                submittedReason: newRecord.submitted_reason === 'timeout' ? 'timeout' : 'manual',
                startedAt: newRecord.started_at || undefined,
                submittedAt: newRecord.submitted_at || new Date().toISOString()
              };
              onStateUpdate(prev => {
                const list = prev.cbtAttempts || [];
                const exists = list.some(a => a.id === mappedAttempt.id);
                return {
                  ...prev,
                  cbtAttempts: exists
                    ? list.map(a => a.id === mappedAttempt.id ? mappedAttempt : a)
                    : [mappedAttempt, ...list]
                };
              });
            } else if (eventType === 'DELETE' && oldRecord.id) {
              onStateUpdate(prev => ({
                ...prev,
                cbtAttempts: (prev.cbtAttempts || []).filter(a => a.id !== oldRecord.id)
              }));
            }
            break;

          default:
            break;
        }
      })
      .subscribe((status) => {
        console.log('Supabase Realtime Channel status:', status);
      });
  }

  return () => {
    if (crossTabChannel) {
      crossTabChannel.removeEventListener('message', handleBroadcastMessage);
    }
    if (supabaseChannel && supabase) {
      supabase.removeChannel(supabaseChannel);
    }
  };
};

/**
 * Realtime Persistence Actions:
 * These functions persist changes to Supabase (if connected) and instantly broadcast
 * across browser tabs so all dashboards update immediately without reloading.
 */
export const realtimeService = {
  // Record or update a fee payment
  recordPayment: async (payment: FeePayment) => {
    broadcastLocalChange({ type: 'PAYMENT_ADDED_OR_UPDATED', data: payment });

    if (supabase) {
      try {
        const basePayload = {
          id: payment.id,
          student_id: payment.studentId,
          student_name: payment.studentName,
          amount: payment.amount,
          amount_paid: payment.amountPaid ?? payment.amount,
          amount_remaining: payment.amountRemaining ?? null,
          total_expected: payment.totalExpected ?? null,
          term: payment.term || 'First Term',
          session: payment.session || '2025/2026 Academic Session',
          grade: payment.grade,
          type: payment.type,
          date: payment.date,
          status: payment.status || 'pending',
          bank_name: payment.bankName,
          payer_name: payment.payerName,
          transaction_ref: payment.transactionRef,
          student_note: payment.studentNote,
          admin_note: payment.adminNote,
          receipt_image: payment.receiptImage,
          receipt_file_name: payment.receiptFileName,
          receipt_file_type: payment.receiptFileType,
          receipt_uploaded_at: payment.receiptUploadedAt,
          reviewed_by: payment.reviewedBy,
          reviewed_at: payment.reviewedAt,
          messages: payment.messages || []
        };
        const { error } = await supabase.from('fee_payments').upsert(basePayload);
        // Fallback if database CHECK constraint has not yet added 'paid'
        if (error && payment.status === 'paid') {
          await supabase.from('fee_payments').upsert({
            ...basePayload,
            status: 'confirmed'
          });
        }
      } catch (err) {
        console.error('Supabase payment sync failed:', err);
      }
    }
  },

  // Delete payment
  deletePayment: async (id: string) => {
    broadcastLocalChange({ type: 'PAYMENT_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('fee_payments').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase payment delete failed:', err);
      }
    }
  },

  // Record gate attendance
  recordAttendance: async (record: AttendanceRecord) => {
    broadcastLocalChange({ type: 'ATTENDANCE_RECORDED', data: record });

    if (supabase) {
      try {
        await supabase.from('attendance_records').upsert(
          {
            student_id: record.studentId,
            date: record.date,
            marked_by: record.markedBy,
            term: record.term || 'First Term',
            method: 'gate_scanner',
            scanned_at: new Date().toISOString()
          },
          { onConflict: 'student_id,date' }
        );
      } catch (err) {
        console.error('Supabase attendance sync failed:', err);
      }
    }
  },

  // Delete attendance record
  deleteAttendance: async (studentId: string, date: string) => {
    broadcastLocalChange({ type: 'ATTENDANCE_DELETED', data: { studentId, date } });

    if (supabase) {
      try {
        await supabase
          .from('attendance_records')
          .delete()
          .match({ student_id: studentId, date });
      } catch (err) {
        console.error('Supabase attendance delete failed:', err);
      }
    }
  },

  // Add announcement
  addAnnouncement: async (announcement: Announcement) => {
    broadcastLocalChange({ type: 'ANNOUNCEMENT_ADDED', data: announcement });

    if (supabase) {
      try {
        await supabase.from('announcements').upsert({
          id: announcement.id,
          title: announcement.title,
          content: announcement.content,
          date: announcement.date
        });
      } catch (err) {
        console.error('Supabase announcement sync failed:', err);
      }
    }
  },

  // Update announcement
  updateAnnouncement: async (announcement: Announcement) => {
    broadcastLocalChange({ type: 'ANNOUNCEMENT_UPDATED', data: announcement });

    if (supabase) {
      try {
        await supabase.from('announcements').upsert({
          id: announcement.id,
          title: announcement.title,
          content: announcement.content,
          date: announcement.date
        });
      } catch (err) {
        console.error('Supabase announcement update failed:', err);
      }
    }
  },

  // Delete announcement
  deleteAnnouncement: async (id: string) => {
    broadcastLocalChange({ type: 'ANNOUNCEMENT_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('announcements').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase delete announcement failed:', err);
      }
    }
  },

  // Add or update student result
  addResult: async (result: StudentResult) => {
    broadcastLocalChange({ type: 'RESULT_ADDED', data: result });

    if (supabase) {
      try {
        await supabase.from('student_results').upsert({
          id: result.id,
          student_id: result.studentId || null,
          student_name: result.studentName,
          grade: result.grade,
          subject: result.subject,
          score: result.score,
          ca_score: result.caScore,
          exam_score: result.examScore,
          position: result.position,
          published: result.published ?? true,
          term: result.term,
          academic_year: result.session || '2025/2026 Academic Session',
          teacher_name: result.teacherName,
          date: result.date
        });
      } catch (err) {
        console.error('Supabase result sync failed:', err);
      }
    }
  },

  // Update student result
  updateResult: async (result: StudentResult) => {
    broadcastLocalChange({ type: 'RESULT_UPDATED', data: result });

    if (supabase) {
      try {
        await supabase.from('student_results').upsert({
          id: result.id,
          student_id: result.studentId || null,
          student_name: result.studentName,
          grade: result.grade,
          subject: result.subject,
          score: result.score,
          ca_score: result.caScore,
          exam_score: result.examScore,
          position: result.position,
          published: result.published ?? true,
          term: result.term,
          academic_year: result.session || '2025/2026 Academic Session',
          teacher_name: result.teacherName,
          date: result.date
        });
      } catch (err) {
        console.error('Supabase result update failed:', err);
      }
    }
  },

  // Delete student result
  deleteResult: async (id: string) => {
    broadcastLocalChange({ type: 'RESULT_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('student_results').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase result delete failed:', err);
      }
    }
  },

  // Link child (Admin-only authority)
  linkChild: async (parentId: string, studentId: string, parentEmail?: string) => {
    broadcastLocalChange({ type: 'CHILD_LINKED', data: { parentId, studentId } });

    if (supabase) {
      try {
        await supabase.from('parent_student_links').upsert({
          parent_id: parentId,
          student_id: studentId,
          linked_by: 'admin',
          is_active: true
        }, { onConflict: 'parent_id,student_id' });

        // Also update parent_id on the students record for two-way synchronization
        const studentUpdate: any = { parent_id: parentId, updated_at: new Date().toISOString() };
        if (parentEmail) studentUpdate.parent_email = parentEmail;
        await supabase
          .from('students')
          .update(studentUpdate)
          .eq('id', studentId);
      } catch (err) {
        console.error('Supabase link child failed:', err);
      }
    }
  },

  // Admin delink child
  delinkChild: async (parentId: string, studentId: string) => {
    broadcastLocalChange({ type: 'CHILD_DELINKED', data: { parentId, studentId } });

    if (supabase) {
      try {
        await supabase
          .from('parent_student_links')
          .delete()
          .match({ parent_id: parentId, student_id: studentId });

        // Clear parent_id on student record
        await supabase
          .from('students')
          .update({ parent_id: null })
          .eq('id', studentId);
      } catch (err) {
        console.error('Supabase delink child failed:', err);
      }
    }
  },

  // Toggle student gate entry clearance
  toggleStudentEntry: async (studentId: string, entryAllowed: boolean) => {
    broadcastLocalChange({ type: 'STUDENT_ENTRY_TOGGLED', data: { studentId, entryAllowed } });

    if (supabase) {
      try {
        await supabase
          .from('students')
          .update({ entry_allowed: entryAllowed, updated_at: new Date().toISOString() })
          .eq('id', studentId);
      } catch (err) {
        console.error('Supabase toggle entry failed:', err);
      }
    }
  },

  // Add or update student account
  addStudent: async (student: StudentAccount) => {
    broadcastLocalChange({ type: 'STUDENT_ADDED', data: student });

    if (supabase) {
      try {
        await supabase.from('students').upsert({
          id: student.id,
          name: student.name,
          grade: student.grade,
          email: student.email,
          password_hash: student.password,
          entry_allowed: student.entryAllowed ?? true,
          active_term: student.activeTerm || 'First Term',
          qr_code_version: student.qrCodeVersion || 1,
          admission_year: student.admissionYear,
          qr_generations: student.qrGenerations || {},
          parent_email: student.parentEmail,
          parent_id: student.parentId,
          balance: student.balance !== undefined ? student.balance : null,
          photo: student.photo || null,
          gender: student.gender || null,
          nin: student.nin || null,
          blood_group: student.bloodGroup || null,
          emergency_contact: student.emergencyContact || null,
          phone: student.phone || null,
          created_by: student.createdBy || null,
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase student upsert failed:', err);
      }
    }
  },

  // Update existing student account (profile, photo, NIN, blood group, password, etc.)
  updateStudent: async (studentUpdate: Partial<StudentAccount> & { id: string }) => {
    broadcastLocalChange({ type: 'STUDENT_UPDATED', data: studentUpdate });

    if (supabase) {
      try {
        const payload: any = { updated_at: new Date().toISOString() };
        if (studentUpdate.name !== undefined) payload.name = studentUpdate.name;
        if (studentUpdate.grade !== undefined) payload.grade = studentUpdate.grade;
        if (studentUpdate.email !== undefined) payload.email = studentUpdate.email;
        if (studentUpdate.password !== undefined) payload.password_hash = studentUpdate.password;
        if (studentUpdate.photo !== undefined) payload.photo = studentUpdate.photo;
        if (studentUpdate.nin !== undefined) payload.nin = studentUpdate.nin;
        if (studentUpdate.bloodGroup !== undefined) payload.blood_group = studentUpdate.bloodGroup;
        if (studentUpdate.gender !== undefined) payload.gender = studentUpdate.gender;
        if (studentUpdate.admissionYear !== undefined) payload.admission_year = studentUpdate.admissionYear;
        if (studentUpdate.parentEmail !== undefined) payload.parent_email = studentUpdate.parentEmail;
        if (studentUpdate.phone !== undefined) payload.phone = studentUpdate.phone;
        if (studentUpdate.emergencyContact !== undefined) payload.emergency_contact = studentUpdate.emergencyContact;
        if (studentUpdate.balance !== undefined) payload.balance = studentUpdate.balance;

        await supabase.from('students').update(payload).eq('id', studentUpdate.id);
      } catch (err) {
        console.error('Supabase student update failed:', err);
      }
    }
  },

  // Update student profile photo
  updateStudentPhoto: async (studentId: string, photo: string) => {
    broadcastLocalChange({ type: 'STUDENT_PHOTO_UPDATED', data: { studentId, photo } });

    if (supabase) {
      try {
        await supabase
          .from('students')
          .update({ photo, updated_at: new Date().toISOString() })
          .eq('id', studentId);
      } catch (err) {
        console.error('Supabase student photo update failed:', err);
      }
    }
  },

  // Write and set student outstanding balance directly
  updateStudentBalance: async (studentId: string, balance: number) => {
    broadcastLocalChange({ type: 'STUDENT_BALANCE_UPDATED', data: { studentId, balance } });

    if (supabase) {
      try {
        await supabase
          .from('students')
          .update({ balance, updated_at: new Date().toISOString() })
          .eq('id', studentId);
      } catch (err) {
        console.error('Supabase updateStudentBalance failed:', err);
      }
    }
  },

  // Update and broadcast official school bank account details to all panels in real-time
  updateBankAccountConfig: async (config: SchoolBankAccountConfig) => {
    broadcastLocalChange({ type: 'BANK_ACCOUNT_CONFIG_UPDATED', data: config });

    if (supabase) {
      try {
        await supabase.from('school_bank_account_config').upsert({
          id: 'primary_account',
          bank_name: config.bankName,
          account_number: config.accountNumber,
          account_name: config.accountName,
          payment_instructions: config.paymentInstructions || null,
          result_checker_fee: config.resultCheckerFee ?? 1000,
          updated_at: config.updatedAt || new Date().toISOString(),
          updated_by: config.updatedBy || 'School Administrator'
        });
      } catch (err) {
        console.error('Supabase updateBankAccountConfig failed:', err);
      }
    }
  },

  // Broadcast WebRTC call signaling for real-time voice transmission
  sendCallSignal: async (signal: {
    callId: string;
    senderId: string;
    receiverId: string;
    type: 'offer' | 'answer' | 'ice_candidate' | 'mic_status' | 'end_call';
    payload: any;
  }) => {
    broadcastLocalChange({ type: 'CALL_SIGNAL_RECEIVED', data: signal });

    if (supabase) {
      try {
        await supabase.from('call_signals').insert({
          call_id: signal.callId,
          sender_id: signal.senderId,
          receiver_id: signal.receiverId,
          type: signal.type,
          signal_data: signal.payload,
          created_at: new Date().toISOString()
        });
      } catch (err) {
        // Fallback gracefully to crossTabChannel
      }
    }
  },

  // Delete student account
  deleteStudent: async (studentId: string) => {
    broadcastLocalChange({ type: 'STUDENT_DELETED', data: { id: studentId } });

    if (supabase) {
      try {
        await supabase.from('students').delete().eq('id', studentId);
      } catch (err) {
        console.error('Supabase student delete failed:', err);
      }
    }
  },

  // Register or update parent account
  registerParent: async (parent: ParentAccount) => {
    broadcastLocalChange({ type: 'PARENT_REGISTERED', data: parent });

    if (supabase) {
      try {
        await supabase.from('parents').upsert({
          id: parent.id,
          full_name: parent.fullName,
          email: parent.email,
          phone: parent.phone,
          password_hash: parent.password,
          relationship: parent.relationship || 'Parent / Guardian',
          address: parent.address || '',
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase parent upsert failed:', err);
      }
    }
  },

  // Delete parent account
  deleteParent: async (parentId: string) => {
    broadcastLocalChange({ type: 'PARENT_DELETED', data: { id: parentId } });

    if (supabase) {
      try {
        await supabase.from('parents').delete().eq('id', parentId);
      } catch (err) {
        console.error('Supabase parent delete failed:', err);
      }
    }
  },

  // Add or update course
  addCourse: async (course: Course) => {
    broadcastLocalChange({ type: 'COURSE_ADDED', data: course });

    if (supabase) {
      try {
        await supabase.from('courses').upsert({
          id: course.id,
          name: course.name,
          grade: course.grade,
          description: course.description
        });
      } catch (err) {
        console.error('Supabase add course failed:', err);
      }
    }
  },

  // Delete course
  deleteCourse: async (courseId: string) => {
    broadcastLocalChange({ type: 'COURSE_DELETED', data: { id: courseId } });

    if (supabase) {
      try {
        await supabase.from('courses').delete().eq('id', courseId);
      } catch (err) {
        console.error('Supabase course delete failed:', err);
      }
    }
  },

  // Update fees (single grade)
  updateFee: async (grade: string, amount: number) => {
    broadcastLocalChange({ type: 'FEES_UPDATED', data: { grade, amount } });

    if (supabase) {
      try {
        await supabase.from('fee_structures').upsert({
          grade,
          amount,
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase update fee failed:', err);
      }
    }
  },

  // Replace fee configuration: deletes old database entries and inserts only the new active tuition & result fees
  replaceFeeConfiguration: async (
    newFees: { [key: string]: number },
    newResultFees?: { [key: string]: number }
  ) => {
    broadcastLocalChange({
      type: 'FEES_REPLACED',
      data: { fees: newFees, resultCheckerFeesByGrade: newResultFees }
    });

    if (supabase) {
      try {
        // Delete all old fee records from database
        await supabase.from('fee_structures').delete().neq('grade', '__FORCE_PURGE_ALL__');

        // Insert new active fee records (including per-class result_checker_fee)
        const rowsWithResultFee = Object.entries(newFees).map(([grade, amount]) => ({
          grade,
          amount,
          result_checker_fee:
            newResultFees && typeof newResultFees[grade] === 'number' && newResultFees[grade] > 0
              ? newResultFees[grade]
              : 1000,
          term: 'First Term',
          updated_at: new Date().toISOString()
        }));

        if (rowsWithResultFee.length > 0) {
          const { error } = await supabase.from('fee_structures').insert(rowsWithResultFee);
          if (error) {
            // Graceful fallback if result_checker_fee column hasn't been added via SQL yet
            const basicRows = Object.entries(newFees).map(([grade, amount]) => ({
              grade,
              amount,
              term: 'First Term',
              updated_at: new Date().toISOString()
            }));
            await supabase.from('fee_structures').insert(basicRows);
          }
        }
      } catch (err) {
        console.error('Supabase replace fee configuration failed:', err);
      }
    }
  },

  // Update academic calendar
  updateCalendar: async (content: string) => {
    broadcastLocalChange({ type: 'CALENDAR_UPDATED', data: { content } });

    if (supabase) {
      try {
        await supabase.from('school_calendar').upsert({
          id: 1,
          content,
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase update calendar failed:', err);
      }
    }
  },

  // Add or update teacher account
  addTeacher: async (teacher: TeacherAccount) => {
    broadcastLocalChange({ type: 'TEACHER_ADDED', data: teacher });

    if (supabase) {
      try {
        await supabase.from('teacher_accounts').upsert({
          id: teacher.id,
          username: teacher.username,
          password_hash: teacher.password,
          assignment_role: teacher.assignmentRole || (teacher.assignedSubjects && teacher.assignedSubjects.length > 0 && (!teacher.assignedGrades || teacher.assignedGrades.length === 0) ? 'subject_teacher' : (teacher.assignedSubjects && teacher.assignedSubjects.length > 0 && teacher.assignedGrades && teacher.assignedGrades.length > 0 ? 'both' : 'class_teacher')),
          assigned_grades: teacher.assignedGrades || [],
          class_teacher_grade: teacher.classTeacherGrade || null,
          assigned_subjects: teacher.assignedSubjects || [],
          assigned_courses: teacher.assignedCourses || [],
          allowed_pages: teacher.allowedPages || ['overview', 'students', 'termStats', 'grading', 'attendance', 'courses'],
          can_create_students: teacher.canCreateStudents ?? false,
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase teacher upsert failed:', err);
      }
    }
  },

  // Update Result Checker Fee for a term/session
  updateResultCheckerFee: async (feeRecord: ResultCheckerFeeRecord) => {
    broadcastLocalChange({ type: 'RESULT_CHECKER_FEE_UPDATED', data: feeRecord });

    if (supabase) {
      try {
        await supabase.from('result_checker_fees').upsert({
          id: feeRecord.id,
          term: feeRecord.term,
          session: feeRecord.session,
          fee_amount: feeRecord.feeAmount,
          fee_kobo: feeRecord.feeKobo || (feeRecord.feeAmount * 100),
          description: feeRecord.description || null,
          is_active: feeRecord.isActive ?? true,
          updated_at: new Date().toISOString(),
          updated_by: feeRecord.updatedBy || 'School Administrator'
        });
      } catch (err) {
        console.error('Supabase updateResultCheckerFee failed:', err);
      }
    }
  },

  // Delete teacher account
  deleteTeacher: async (teacherId: string) => {
    broadcastLocalChange({ type: 'TEACHER_DELETED', data: { id: teacherId } });

    if (supabase) {
      try {
        await supabase.from('teacher_accounts').delete().eq('id', teacherId);
      } catch (err) {
        console.error('Supabase teacher delete failed:', err);
      }
    }
  },

  // Update user pages access permissions
  updateUserPagesAccess: async (accessState: UserPagesAccessState) => {
    broadcastLocalChange({ type: 'USER_PAGES_ACCESS_UPDATED', data: accessState });

    if (supabase) {
      try {
        await supabase.from('user_pages_access').upsert({
          id: 1,
          all_pages_closed: accessState.allPagesClosed,
          global_closed_message: accessState.globalClosedMessage,
          pages: accessState.pages,
          updated_at: new Date().toISOString()
        });
      } catch (err) {
        console.error('Supabase update user pages access failed:', err);
      }
    }
  },

  // Submit or update result publication request
  submitResultPublishRequest: async (req: ResultPublishRequest) => {
    broadcastLocalChange({ type: 'RESULT_PUBLISH_REQUEST_ADDED', data: req });

    if (supabase) {
      try {
        await supabase.from('result_publish_requests').upsert({
          id: req.id,
          teacher_name: req.teacherName,
          grade: req.grade,
          term: req.term,
          subject: req.subject,
          student_count: req.studentCount,
          score_count: req.scoreCount,
          status: req.status,
          timestamp: req.timestamp,
          reviewed_at: req.reviewedAt,
          reviewed_by: req.reviewedBy,
          admin_feedback: req.adminFeedback
        });
      } catch (err) {
        console.error('Supabase result publish request failed:', err);
      }
    }
  },

  // Add or update timed staff delegation
  addTimedStaffDelegation: async (delegation: TimedStaffDelegation) => {
    broadcastLocalChange({ type: 'TIMED_DELEGATION_ADDED', data: delegation });

    if (supabase) {
      try {
        await supabase.from('timed_staff_delegations').upsert({
          id: delegation.id,
          teacher_username: delegation.teacherUsername,
          teacher_name: delegation.teacherName,
          granted_sections: delegation.grantedSections,
          granted_at: delegation.grantedAt,
          expires_at: delegation.expiresAt,
          duration_minutes: delegation.durationMinutes,
          granted_by: delegation.grantedBy,
          purpose: delegation.purpose,
          status: delegation.status
        });
      } catch (err) {
        console.error('Supabase timed delegation failed:', err);
      }
    }
  },

  // Update timed staff delegation status
  updateTimedStaffDelegation: async (delegation: TimedStaffDelegation) => {
    broadcastLocalChange({ type: 'TIMED_DELEGATION_UPDATED', data: delegation });

    if (supabase) {
      try {
        await supabase.from('timed_staff_delegations').upsert({
          id: delegation.id,
          teacher_username: delegation.teacherUsername,
          teacher_name: delegation.teacherName,
          granted_sections: delegation.grantedSections,
          granted_at: delegation.grantedAt,
          expires_at: delegation.expiresAt,
          duration_minutes: delegation.durationMinutes,
          granted_by: delegation.grantedBy,
          purpose: delegation.purpose,
          status: delegation.status
        });
      } catch (err) {
        console.error('Supabase timed delegation update failed:', err);
      }
    }
  },

  // Submit admission application
  submitApplication: async (app: StudentApplication) => {
    broadcastLocalChange({ type: 'APPLICATION_SUBMITTED', data: app });

    if (supabase) {
      try {
        await supabase.from('admissions').upsert({
          id: app.id,
          name: app.name,
          email: app.email,
          grade: app.grade,
          paid: app.paid ?? false,
          timestamp: app.timestamp
        });
      } catch (err) {
        console.error('Supabase admission submission failed:', err);
      }
    }
  },

  // Delete admission application
  deleteApplication: async (id: string) => {
    if (supabase) {
      try {
        await supabase.from('admissions').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase delete admission failed:', err);
      }
    }
  },

  // Save or update class timetable
  saveClassTimetable: async (timetable: ClassTimetable) => {
    broadcastLocalChange({ type: 'TIMETABLE_SAVED', data: timetable });

    if (supabase) {
      try {
        const { error } = await supabase.from('timetables').upsert({
          id: timetable.id,
          grade: timetable.grade,
          term: timetable.term,
          academic_year: timetable.academicYear,
          periods: timetable.periods,
          notes: timetable.notes || null,
          updated_at: timetable.updatedAt,
          updated_by: timetable.updatedBy
        }, { onConflict: 'id' });

        if (error) {
          console.error('Supabase saveClassTimetable error:', error);
        }
      } catch (err) {
        console.error('Supabase save timetable failed:', err);
      }
    }
  },

  // Delete class timetable
  deleteClassTimetable: async (id: string) => {
    broadcastLocalChange({ type: 'TIMETABLE_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('timetables').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase delete timetable failed:', err);
      }
    }
  },

  // Save or update exam timetable spreadsheet
  saveExamTimetable: async (examTimetable: ExamTimetable) => {
    broadcastLocalChange({ type: 'EXAM_TIMETABLE_SAVED', data: examTimetable });

    if (supabase) {
      try {
        const { error } = await supabase.from('timetables').upsert({
          id: examTimetable.id,
          grade: `__EXAM__::${examTimetable.id}`,
          term: examTimetable.term,
          academic_year: examTimetable.academicYear,
          periods: { __isExamTimetable: true, ...examTimetable },
          notes: examTimetable.notes || null,
          updated_at: examTimetable.updatedAt,
          updated_by: examTimetable.updatedBy
        }, { onConflict: 'id' });

        if (error) {
          console.error('Supabase saveExamTimetable error:', error);
        }
      } catch (err) {
        console.error('Supabase save exam timetable failed:', err);
      }
    }
  },

  // Delete exam timetable spreadsheet
  deleteExamTimetable: async (id: string) => {
    broadcastLocalChange({ type: 'EXAM_TIMETABLE_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('timetables').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase delete exam timetable failed:', err);
      }
    }
  },

  // Send Parent-Staff Direct Message
  sendParentStaffMessage: async (msg: ParentStaffMessage) => {
    const enrichedMsg: ParentStaffMessage = {
      ...msg,
      status: msg.status || 'delivered',
      deliveredAt: msg.deliveredAt || new Date().toISOString()
    };
    broadcastLocalChange({ type: 'PARENT_STAFF_MESSAGE_SENT', data: enrichedMsg });

    if (supabase) {
      try {
        await supabase.from('parent_staff_messages').upsert({
          id: enrichedMsg.id,
          parent_id: enrichedMsg.parentId,
          parent_name: enrichedMsg.parentName,
          parent_email: enrichedMsg.parentEmail,
          staff_id: enrichedMsg.staffId,
          staff_name: enrichedMsg.staffName,
          student_id: enrichedMsg.studentId,
          student_name: enrichedMsg.studentName,
          student_grade: enrichedMsg.studentGrade,
          subject: enrichedMsg.subject,
          message: enrichedMsg.message,
          sender_role: enrichedMsg.senderRole,
          sender_id: enrichedMsg.senderId,
          priority: enrichedMsg.priority || 'normal',
          read: enrichedMsg.read ?? false,
          status: enrichedMsg.status || 'delivered',
          delivered_at: enrichedMsg.deliveredAt,
          read_at: enrichedMsg.readAt,
          is_edited: enrichedMsg.isEdited ?? false,
          edited_at: enrichedMsg.editedAt,
          reactions: enrichedMsg.reactions || {},
          reply_to_id: enrichedMsg.replyToId,
          created_at: enrichedMsg.timestamp
        });
      } catch (err) {
        console.error('Supabase sendParentStaffMessage failed:', err);
      }
    }
  },

  // Edit Parent-Staff Message (Only transmitter can edit)
  editParentStaffMessage: async (messageId: string, newMessage: string) => {
    const editedAt = new Date().toISOString();
    broadcastLocalChange({
      type: 'PARENT_STAFF_MESSAGE_EDITED',
      data: { id: messageId, message: newMessage, editedAt }
    });

    if (supabase) {
      try {
        await supabase.from('parent_staff_messages').update({
          message: newMessage,
          is_edited: true,
          edited_at: editedAt
        }).eq('id', messageId);
      } catch (err) {
        console.error('Supabase editParentStaffMessage failed:', err);
      }
    }
  },

  // Delete Parent-Staff Message (Only transmitter can delete)
  deleteParentStaffMessage: async (messageId: string) => {
    broadcastLocalChange({
      type: 'PARENT_STAFF_MESSAGE_DELETED',
      data: { id: messageId }
    });

    if (supabase) {
      try {
        await supabase.from('parent_staff_messages').delete().eq('id', messageId);
      } catch (err) {
        console.error('Supabase deleteParentStaffMessage failed:', err);
      }
    }
  },

  // Delete multiple selected Parent-Staff Messages
  deleteParentStaffMessages: async (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    broadcastLocalChange({
      type: 'PARENT_STAFF_MESSAGES_DELETED',
      data: { ids: messageIds }
    });

    if (supabase) {
      try {
        await supabase.from('parent_staff_messages').delete().in('id', messageIds);
      } catch (err) {
        console.error('Supabase deleteParentStaffMessages failed:', err);
      }
    }
  },

  // React to Parent-Staff Message with Emoji
  reactParentStaffMessage: async (messageId: string, emoji: string, userId: string, currentReactions: { [emoji: string]: string[] } = {}) => {
    const updatedReactions = { ...currentReactions };
    const currentUsers = updatedReactions[emoji] || [];
    if (currentUsers.includes(userId)) {
      updatedReactions[emoji] = currentUsers.filter(u => u !== userId);
      if (updatedReactions[emoji].length === 0) {
        delete updatedReactions[emoji];
      }
    } else {
      updatedReactions[emoji] = [...currentUsers, userId];
    }

    broadcastLocalChange({
      type: 'PARENT_STAFF_MESSAGE_REACTED',
      data: { id: messageId, reactions: updatedReactions }
    });

    if (supabase) {
      try {
        await supabase.from('parent_staff_messages').update({
          reactions: updatedReactions
        }).eq('id', messageId);
      } catch (err) {
        console.error('Supabase reactParentStaffMessage failed:', err);
      }
    }
  },

  // Mark Parent-Staff Messages as Read/Seen by Recipient
  markParentStaffMessagesRead: async (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    const now = new Date().toISOString();
    broadcastLocalChange({
      type: 'PARENT_STAFF_MESSAGES_READ',
      data: { ids: messageIds, readAt: now }
    });

    if (supabase) {
      try {
        await supabase
          .from('parent_staff_messages')
          .update({ read: true, status: 'read', read_at: now, seen_at: now })
          .in('id', messageIds);
      } catch (err) {
        console.error('Supabase markParentStaffMessagesRead failed:', err);
      }
    }
  },

  // Send Community Chat Channel Message
  sendChatMessage: async (chatMsg: ChatChannelMessage) => {
    broadcastLocalChange({ type: 'CHAT_MESSAGE_SENT', data: chatMsg });

    if (supabase) {
      try {
        await supabase.from('chat_messages').insert({
          id: chatMsg.id,
          channel_id: chatMsg.channelId,
          sender_id: chatMsg.senderId,
          sender_name: chatMsg.senderName,
          sender_role: chatMsg.senderRole,
          message: chatMsg.message,
          attachment_url: chatMsg.attachmentUrl,
          reactions: chatMsg.reactions || {},
          created_at: chatMsg.timestamp
        });
      } catch (err) {
        console.error('Supabase sendChatMessage failed:', err);
      }
    }
  },

  // Edit Community Chat Channel Message
  editChatMessage: async (messageId: string, newMessage: string) => {
    broadcastLocalChange({ type: 'CHAT_MESSAGE_EDITED', data: { messageId, message: newMessage } });

    if (supabase) {
      try {
        await supabase.from('chat_messages').update({ message: newMessage }).eq('id', messageId);
      } catch (err) {
        console.error('Supabase editChatMessage failed:', err);
      }
    }
  },

  // Delete Community Chat Channel Message
  deleteChatMessage: async (messageId: string) => {
    broadcastLocalChange({ type: 'CHAT_MESSAGE_DELETED', data: { messageId } });

    if (supabase) {
      try {
        await supabase.from('chat_messages').delete().eq('id', messageId);
      } catch (err) {
        console.error('Supabase deleteChatMessage failed:', err);
      }
    }
  },

  // Delete multiple selected Community Chat Channel Messages
  deleteChatMessages: async (messageIds: string[]) => {
    if (!messageIds || messageIds.length === 0) return;
    broadcastLocalChange({ type: 'CHAT_MESSAGES_DELETED', data: { ids: messageIds } });

    if (supabase) {
      try {
        await supabase.from('chat_messages').delete().in('id', messageIds);
      } catch (err) {
        console.error('Supabase deleteChatMessages failed:', err);
      }
    }
  },

  // Create or Schedule Virtual Meeting
  createMeeting: async (meeting: MeetingSession) => {
    broadcastLocalChange({ type: 'MEETING_CREATED', data: meeting });

    if (supabase) {
      try {
        await supabase.from('meetings').upsert({
          id: meeting.id,
          title: meeting.title,
          room_code: meeting.roomCode,
          host_name: meeting.hostName,
          host_role: meeting.hostRole,
          description: meeting.description,
          scheduled_time: meeting.scheduledTime,
          status: meeting.status,
          participants_count: meeting.participantsCount || 1,
          meeting_link: meeting.meetingLink,
          created_at: meeting.createdAt
        });
      } catch (err) {
        console.error('Supabase createMeeting failed:', err);
      }
    }
  },

  // Initiate Live Voice or Video Call
  initiateCall: async (call: CallSession) => {
    broadcastLocalChange({ type: 'CALL_INITIATED', data: call });

    if (supabase) {
      try {
        await supabase.from('call_sessions').upsert({
          id: call.id,
          caller_id: call.callerId,
          caller_name: call.callerName,
          caller_role: call.callerRole,
          receiver_id: call.receiverId,
          receiver_name: call.receiverName,
          receiver_role: call.receiverRole,
          type: call.type,
          status: call.status,
          started_at: call.startedAt,
          ended_at: call.endedAt,
          duration_seconds: call.durationSeconds || 0
        });
      } catch (err) {
        console.error('Supabase initiateCall failed:', err);
      }
    }
  },

  // Update Call Session Status (e.g. connected, ended)
  updateCallStatus: async (callId: string, status: CallSession['status']) => {
    const updated = { id: callId, status, endedAt: status === 'ended' ? new Date().toISOString() : undefined };
    broadcastLocalChange({ type: 'CALL_STATUS_UPDATED', data: updated });

    if (supabase) {
      try {
        await supabase.from('call_sessions').update({
          status,
          ended_at: status === 'ended' ? new Date().toISOString() : undefined
        }).eq('id', callId);
      } catch (err) {
        console.error('Supabase updateCallStatus failed:', err);
      }
    }
  },

  // Broadcast Real-time Admin Action
  broadcastAdminEvent: async (event: AdminRealtimeEvent) => {
    broadcastLocalChange({ type: 'ADMIN_EVENT_BROADCAST', data: event });

    if (supabase) {
      try {
        await supabase.from('admin_realtime_events').insert({
          id: event.id,
          action: event.action,
          details: event.details,
          performed_by: event.performedBy,
          timestamp: event.timestamp
        });
      } catch (err) {
        console.error('Supabase broadcastAdminEvent failed:', err);
      }
    }
  },

  // Advance whole school academic term
  advanceAcademicTerm: async (newTerm: 'First Term' | 'Second Term' | 'Third Term') => {
    broadcastLocalChange({ type: 'ACADEMIC_TERM_ADVANCED', data: { activeTerm: newTerm } });

    if (supabase) {
      try {
        await supabase.from('school_settings').upsert({
          id: 1,
          active_term: newTerm,
          updated_at: new Date().toISOString(),
          updated_by: 'Proprietor (Admin)'
        });
        await supabase.from('admin_realtime_events').insert({
          id: 'EVT-' + Date.now(),
          action: 'ACADEMIC_TERM_ADVANCED',
          details: `School academic session advanced to ${newTerm}`,
          performed_by: 'Proprietor (Admin)',
          timestamp: new Date().toISOString()
        });
        await supabase.from('students').update({ active_term: newTerm, updated_at: new Date().toISOString() }).neq('id', 'NONE');
      } catch (err) {
        console.error('Supabase advanceAcademicTerm failed:', err);
      }
    }
  },

  // Persist grading criteria to Supabase
  saveGradingCriteria: async (criteria: GradingCriterion[]) => {
    broadcastLocalChange({ type: 'GRADING_CRITERIA_SAVED', data: criteria });

    if (supabase) {
      try {
        const now = new Date().toISOString();
        const rows = criteria.map((c, idx) => ({
          id: c.id,
          grade_letter: c.gradeLetter,
          min_score: c.minScore,
          max_score: c.maxScore,
          remark: c.remark,
          description: c.description || null,
          color: c.color || '#16a34a',
          sort_order: idx + 1,
          updated_at: now
        }));
        if (rows.length > 0) {
          await supabase.from('grading_criteria').upsert(rows);
        }
        const activeIds = new Set(criteria.map(c => c.id));
        const { data: existing } = await supabase.from('grading_criteria').select('id');
        if (existing) {
          const toDelete = existing.filter((row: any) => !activeIds.has(row.id)).map((row: any) => row.id);
          if (toDelete.length > 0) {
            await supabase.from('grading_criteria').delete().in('id', toDelete);
          }
        }
      } catch (err) {
        console.error('Supabase saveGradingCriteria failed:', err);
      }
    }
  },

  // Persist proprietor SHA-256 admin key hash across devices
  updateAdminSecurityHash: async (hash: string) => {
    if (supabase && hash) {
      try {
        await supabase.from('school_settings').upsert({
          id: 1,
          admin_security_hash: hash,
          updated_at: new Date().toISOString(),
          updated_by: 'Proprietor (Key Reset)'
        });
      } catch (err) {
        console.error('Supabase updateAdminSecurityHash failed:', err);
      }
    }
  },

  // Upload media helper exposed through realtimeService
  uploadMediaToStorage,

  // Save or update participant call recording
  saveCallRecording: async (recording: CallRecording) => {
    broadcastLocalChange({ type: 'CALL_RECORDING_SAVED', data: recording });

    if (supabase) {
      try {
        await supabase.from('call_recordings').upsert({
          id: recording.id,
          room_code: recording.roomCode,
          room_title: recording.roomTitle,
          host_name: recording.hostName,
          camera_role: recording.cameraRole,
          camera_label: recording.cameraLabel,
          recorded_by_name: recording.recordedByName,
          recorded_by_role: recording.recordedByRole,
          duration_seconds: recording.durationSeconds,
          blob_url: recording.blobUrl,
          file_size_bytes: recording.fileSizeBytes,
          mime_type: recording.mimeType,
          download_file_name: recording.downloadFileName,
          created_at: recording.createdAt
        });
      } catch (err) {
        console.error('Supabase saveCallRecording failed:', err);
      }
    }
  },

  // Delete call recording
  deleteCallRecording: async (recordingId: string) => {
    broadcastLocalChange({ type: 'CALL_RECORDING_DELETED', data: { recordingId } });

    if (supabase) {
      try {
        await supabase.from('call_recordings').delete().eq('id', recordingId);
      } catch (err) {
        console.error('Supabase deleteCallRecording failed:', err);
      }
    }
  },

  // Create or publish homework/assignment
  createAssignment: async (assignment: Assignment) => {
    broadcastLocalChange({ type: 'ASSIGNMENT_ADDED', data: assignment });

    if (supabase) {
      try {
        await supabase.from('assignments').upsert({
          id: assignment.id,
          title: assignment.title,
          subject: assignment.subject,
          grade: assignment.grade,
          description: assignment.description,
          assignment_type: assignment.assignmentType,
          attachment_url: assignment.attachmentUrl,
          attachment_name: assignment.attachmentName,
          attachment_type: assignment.attachmentType,
          attachment_size_bytes: assignment.attachmentSizeBytes || 0,
          additional_attachments: assignment.additionalAttachments || [],
          due_date: assignment.dueDate,
          total_points: assignment.totalPoints,
          term: assignment.term,
          academic_year: assignment.academicYear,
          status: assignment.status,
          created_by: assignment.createdBy,
          created_by_role: assignment.createdByRole,
          created_at: assignment.createdAt,
          updated_at: assignment.updatedAt || new Date().toISOString(),
          submissions_count: assignment.submissionsCount || 0
        });
      } catch (err) {
        console.error('Supabase createAssignment failed:', err);
      }
    }
  },

  // Update existing homework/assignment
  updateAssignment: async (assignment: Assignment) => {
    broadcastLocalChange({ type: 'ASSIGNMENT_UPDATED', data: assignment });

    if (supabase) {
      try {
        await supabase.from('assignments').update({
          title: assignment.title,
          subject: assignment.subject,
          grade: assignment.grade,
          description: assignment.description,
          assignment_type: assignment.assignmentType,
          attachment_url: assignment.attachmentUrl,
          attachment_name: assignment.attachmentName,
          attachment_type: assignment.attachmentType,
          attachment_size_bytes: assignment.attachmentSizeBytes || 0,
          additional_attachments: assignment.additionalAttachments || [],
          due_date: assignment.dueDate,
          total_points: assignment.totalPoints,
          term: assignment.term,
          academic_year: assignment.academicYear,
          status: assignment.status,
          updated_at: new Date().toISOString(),
          submissions_count: assignment.submissionsCount || 0
        }).eq('id', assignment.id);
      } catch (err) {
        console.error('Supabase updateAssignment failed:', err);
      }
    }
  },

  // Delete homework/assignment
  deleteAssignment: async (id: string) => {
    broadcastLocalChange({ type: 'ASSIGNMENT_DELETED', data: { id } });

    if (supabase) {
      try {
        await supabase.from('assignments').delete().eq('id', id);
      } catch (err) {
        console.error('Supabase deleteAssignment failed:', err);
      }
    }
  },

  // Submit student homework solution or grade submission
  submitAssignment: async (submission: AssignmentSubmission) => {
    broadcastLocalChange({ type: 'ASSIGNMENT_SUBMISSION_ADDED', data: submission });

    if (supabase) {
      try {
        await supabase.from('assignment_submissions').upsert({
          id: submission.id,
          assignment_id: submission.assignmentId,
          student_id: submission.studentId,
          student_name: submission.studentName,
          grade: submission.grade,
          written_answer: submission.writtenAnswer,
          attachment_url: submission.attachmentUrl,
          attachment_name: submission.attachmentName,
          attachment_type: submission.attachmentType,
          submitted_at: submission.submittedAt,
          status: submission.status,
          score: submission.score,
          feedback: submission.feedback,
          graded_by: submission.gradedBy,
          graded_at: submission.gradedAt
        });

        // Refresh submission count
        const { count } = await supabase
          .from('assignment_submissions')
          .select('*', { count: 'exact', head: true })
          .eq('assignment_id', submission.assignmentId);

        if (count !== null) {
          await supabase.from('assignments').update({ submissions_count: count }).eq('id', submission.assignmentId);
        }
      } catch (err) {
        console.error('Supabase submitAssignment failed:', err);
      }
    }
  },

  // Save or update a Timed Objective CBT Exam + all of its objective questions
  saveCbtExamWithQuestions: async (exam: CbtExam): Promise<{ ok: boolean; error?: string }> => {
    broadcastLocalChange({ type: 'CBT_EXAM_SAVED', data: exam });

    if (!supabase) {
      return { ok: true };
    }

    try {
      const now = new Date().toISOString();
      const { error: examError } = await supabase.from('cbt_exams').upsert({
        id: exam.id,
        title: exam.title,
        subject: exam.subject,
        grade: exam.grade,
        duration_minutes: exam.durationMinutes,
        questions_per_student: exam.questionsPerStudent || exam.questions.length,
        shuffle_questions: exam.shuffleQuestions !== false,
        is_published: exam.isPublished,
        created_by: exam.createdBy || 'School Administrator',
        created_at: exam.createdAt || now,
        updated_at: exam.updatedAt || now
      });

      if (examError) {
        return { ok: false, error: examError.message };
      }

      // Remove any questions that were deleted during editing before upserting current list
      const keepIds = exam.questions.map(q => q.id);
      const { data: existingRows } = await supabase
        .from('cbt_questions')
        .select('id')
        .eq('exam_id', exam.id);

      const idsToDelete = (existingRows || [])
        .map((r: any) => r.id)
        .filter((id: string) => !keepIds.includes(id));

      if (idsToDelete.length > 0) {
        await supabase.from('cbt_questions').delete().in('id', idsToDelete);
      }

      if (exam.questions.length > 0) {
        const questionRows = exam.questions.map((q, idx) => ({
          id: q.id,
          exam_id: exam.id,
          question_text: q.questionText,
          option_a: q.optionA,
          option_b: q.optionB,
          option_c: q.optionC,
          option_d: q.optionD,
          correct_option: q.correctOption,
          question_order: q.questionOrder || idx + 1,
          created_at: q.createdAt || now
        }));

        const { error: qError } = await supabase.from('cbt_questions').upsert(questionRows);
        if (qError) {
          return { ok: false, error: qError.message };
        }
      }

      return { ok: true };
    } catch (err: any) {
      console.error('Supabase saveCbtExamWithQuestions failed:', err);
      return { ok: false, error: err?.message || 'Failed to save CBT exam to Supabase' };
    }
  },

  // Delete a CBT exam (cascades to questions and attempts)
  deleteCbtExam: async (examId: string) => {
    broadcastLocalChange({ type: 'CBT_EXAM_DELETED', data: { examId } });

    if (supabase) {
      try {
        await supabase.from('cbt_exams').delete().eq('id', examId);
      } catch (err) {
        console.error('Supabase deleteCbtExam failed:', err);
      }
    }
  },

  // Save a student's scored CBT attempt directly to Supabase
  submitCbtAttempt: async (attempt: CbtAttempt): Promise<{ ok: boolean; error?: string }> => {
    broadcastLocalChange({ type: 'CBT_ATTEMPT_SUBMITTED', data: attempt });

    if (!supabase) {
      return { ok: true };
    }

    try {
      const { error } = await supabase.from('cbt_attempts').upsert({
        id: attempt.id,
        exam_id: attempt.examId,
        student_name: attempt.studentName,
        student_id: attempt.studentId || null,
        grade: attempt.grade || null,
        answers: attempt.answers || {},
        score: attempt.score,
        total_questions: attempt.totalQuestions,
        percentage: attempt.percentage,
        time_taken_seconds: attempt.timeTakenSeconds,
        submitted_reason: attempt.submittedReason,
        started_at: attempt.startedAt || null,
        submitted_at: attempt.submittedAt
      });

      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      console.error('Supabase submitCbtAttempt failed:', err);
      return { ok: false, error: err?.message || 'Failed to save CBT attempt to Supabase' };
    }
  }
};
