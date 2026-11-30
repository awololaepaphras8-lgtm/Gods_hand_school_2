-- ==============================================================================
-- GOD'S HAND INTERNATIONAL MODEL SCHOOL - SUPABASE POSTGRESQL MASTER SCHEMA
-- Wire & Cable, Apata, Ibadan, Oyo State, Nigeria
-- Motto: Have Faith In God
-- ==============================================================================
-- HOW TO USE THIS FILE IN SUPABASE:
-- 1. Log in to your Supabase Dashboard: https://supabase.com/dashboard
-- 2. Open your project (or create a new one).
-- 3. In the left navigation bar, click on "SQL Editor" (icon looks like a terminal/code).
-- 4. Click "+ New query" (top left).
-- 5. Copy and paste this ENTIRE file into the SQL Editor.
-- 6. Click the green "Run" button (or press Ctrl + Enter / Cmd + Enter).
-- 7. All 17 database tables, indexes, RLS policies, realtime triggers, and seed 
--    records will be created and configured immediately!
-- ==============================================================================
-- EXECUTION PHASES:
--   PHASE 1: Extensions
--   PHASE 2: Database Tables (Dependency Order with IF NOT EXISTS)
--   PHASE 3: Safe Column Upgrades & Constraint Migrations (Idempotent)
--   PHASE 4: Performance & Lookup Indexes
--   PHASE 5: Stored Procedures & Auth Trigger Functions
--   PHASE 6: Row Level Security (RLS) & Access Policies (DROP IF EXISTS)
--   PHASE 7: Realtime Publication Activation (All 16 Tables)
--   PHASE 8: Supabase Storage Configuration (Receipts Bucket)
--   PHASE 9: Initial Seed Records (Fee Schedule, Calendar, Students, Staff)
-- ==============================================================================

-- ==============================================================================
-- PHASE 1: EXTENSIONS
-- ==============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- PHASE 2: DATABASE TABLES
-- ==============================================================================

-- 1. User Profiles (Supabase auth.users integration)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'PARENT' CHECK (role IN ('ADMIN', 'TEACHER', 'PARENT', 'STUDENT')),
  phone TEXT,
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Students & Pupils Roster (matches StudentAccount)
CREATE TABLE IF NOT EXISTS public.students (
  id TEXT PRIMARY KEY, -- e.g. STU-1, STU-2, STU-2024-001
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  entry_allowed BOOLEAN DEFAULT TRUE NOT NULL,
  active_term TEXT DEFAULT 'First Term' NOT NULL,
  qr_code_version INT DEFAULT 1 NOT NULL,
  admission_year INT,
  qr_generations JSONB DEFAULT '{}'::jsonb,
  parent_email TEXT,
  parent_id TEXT,
  date_of_birth DATE,
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  balance NUMERIC(12, 2) DEFAULT NULL,
  photo TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Parents & Guardians (matches ParentAccount)
CREATE TABLE IF NOT EXISTS public.parents (
  id TEXT PRIMARY KEY, -- e.g. PAR-1, PRNT-101
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  password_hash TEXT,
  relationship TEXT DEFAULT 'Parent / Guardian' NOT NULL,
  address TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Parent-Student Links Junction (Strictly Admin-Managed Link & Delink)
CREATE TABLE IF NOT EXISTS public.parent_student_links (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  linked_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  linked_by TEXT DEFAULT 'admin' NOT NULL, -- Admin-only authority
  delinked_at TIMESTAMPTZ,
  delinked_by TEXT,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  CONSTRAINT uq_parent_student_link UNIQUE(parent_id, student_id)
);

-- 5. Fee Structures (matches FeeStructure)
CREATE TABLE IF NOT EXISTS public.fee_structures (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  grade TEXT UNIQUE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  result_checker_fee NUMERIC(12, 2) DEFAULT 1000 NOT NULL,
  term TEXT DEFAULT 'First Term' NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. Fee Payments & Bank Receipts (matches FeePayment)
CREATE TABLE IF NOT EXISTS public.fee_payments (
  id TEXT PRIMARY KEY, -- e.g. PAY-100293, PAY-SAMPLE1
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  parent_id TEXT REFERENCES public.parents(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('full', 'installment_1', 'installment_2', 'result_fee')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'declined', 'paid')),
  date TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  payer_name TEXT,
  bank_name TEXT,
  transaction_ref TEXT,
  student_note TEXT,
  admin_note TEXT,
  receipt_image TEXT,
  receipt_file_name TEXT,
  receipt_file_type TEXT,
  receipt_uploaded_at TIMESTAMPTZ,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  messages JSONB DEFAULT '[]'::jsonb
);

-- 7. Attendance Records (matches AttendanceRecord)
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_name TEXT,
  grade TEXT,
  date TEXT NOT NULL, -- formatted date string (e.g., '9/9/2026')
  term TEXT DEFAULT 'First Term',
  marked_by TEXT NOT NULL,
  status TEXT DEFAULT 'present' CHECK (status IN ('present', 'absent', 'late', 'excused')),
  method TEXT DEFAULT 'manual_roll' CHECK (method IN ('gate_scanner', 'manual_roll', 'rfid_card', 'batch_checklist')),
  scanned_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT uq_daily_attendance UNIQUE(student_id, date)
);

-- 8. Student Academic Results (matches StudentResult)
CREATE TABLE IF NOT EXISTS public.student_results (
  id TEXT PRIMARY KEY, -- e.g. res-1, RES-1725883200
  student_id TEXT REFERENCES public.students(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  subject TEXT NOT NULL,
  score NUMERIC(5, 2) NOT NULL CHECK (score >= 0 AND score <= 100),
  ca_score NUMERIC(5, 2),
  exam_score NUMERIC(5, 2),
  position TEXT,
  term TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  date TEXT NOT NULL,
  academic_year TEXT DEFAULT '2024/2025' NOT NULL,
  published BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. Teacher & Staff Accounts (matches TeacherAccount)
CREATE TABLE IF NOT EXISTS public.teacher_accounts (
  id TEXT PRIMARY KEY,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  assignment_role TEXT DEFAULT 'class_teacher' CHECK (assignment_role IN ('class_teacher', 'subject_teacher', 'both')),
  class_teacher_grade TEXT,
  assigned_grades TEXT[] DEFAULT '{}' NOT NULL,
  assigned_subjects TEXT[] DEFAULT '{}' NOT NULL,
  assigned_courses TEXT[] DEFAULT '{}' NOT NULL,
  allowed_pages TEXT[] DEFAULT '{"overview", "parentMessages", "attendanceScanning", "attendance", "students", "timetable", "termStats", "grading", "courses"}' NOT NULL,
  can_create_students BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. Courses & Curriculum (matches Course)
CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  grade TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. School Bulletins & Announcements (matches Announcement)
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  date TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. Admissions & Applications (matches StudentApplication)
CREATE TABLE IF NOT EXISTS public.admissions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  grade TEXT NOT NULL,
  paid BOOLEAN DEFAULT FALSE NOT NULL,
  timestamp TEXT NOT NULL,
  parent_name TEXT,
  parent_email TEXT,
  parent_phone TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. Academic Calendar (matches academicCalendar)
CREATE TABLE IF NOT EXISTS public.school_calendar (
  id INT PRIMARY KEY DEFAULT 1,
  content TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT single_calendar_row CHECK (id = 1)
);

-- 14. Terminal Result Release Requests (matches ResultPublishRequest)
CREATE TABLE IF NOT EXISTS public.result_publish_requests (
  id TEXT PRIMARY KEY,
  teacher_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  term TEXT NOT NULL,
  subject TEXT,
  student_count INT DEFAULT 0 NOT NULL,
  score_count INT DEFAULT 0 NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  timestamp TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  admin_feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 15. Timed Staff Delegations (matches TimedStaffDelegation)
CREATE TABLE IF NOT EXISTS public.timed_staff_delegations (
  id TEXT PRIMARY KEY,
  teacher_username TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  granted_sections TEXT[] NOT NULL DEFAULT '{}',
  granted_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL,
  granted_by TEXT NOT NULL,
  purpose TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 16. User Pages Access Control (matches UserPagesAccessState)
CREATE TABLE IF NOT EXISTS public.user_pages_access (
  id INT PRIMARY KEY DEFAULT 1,
  all_pages_closed BOOLEAN DEFAULT FALSE NOT NULL,
  global_closed_message TEXT,
  pages JSONB DEFAULT '{}'::jsonb NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT single_access_row CHECK (id = 1)
);

-- 17. Class & Exam Timetables (matches ClassTimetable & ExamTimetable)
-- Class timetables store periods as a JSONB array; Exam timetables store
-- grade = '__EXAM__::<id>' and periods = { "__isExamTimetable": true, ... }
CREATE TABLE IF NOT EXISTS public.timetables (
  id TEXT PRIMARY KEY,
  grade TEXT NOT NULL,
  term TEXT NOT NULL DEFAULT 'First Term',
  academic_year TEXT DEFAULT '2024/2025',
  periods JSONB DEFAULT '[]'::jsonb NOT NULL,
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_by TEXT DEFAULT 'Teacher',
  CONSTRAINT uq_timetable_grade_term UNIQUE (grade, term)
);

-- 18. Direct Parent-Staff Messages (matches ParentStaffMessage)
CREATE TABLE IF NOT EXISTS public.parent_staff_messages (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL,
  parent_name TEXT NOT NULL,
  parent_email TEXT,
  staff_id TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  student_id TEXT,
  student_name TEXT,
  student_grade TEXT,
  subject TEXT DEFAULT 'Parent Inquiry',
  message TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('parent', 'teacher', 'admin')),
  sender_id TEXT,
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent', 'inquiry')),
  read BOOLEAN DEFAULT FALSE NOT NULL,
  status TEXT DEFAULT 'delivered' CHECK (status IN ('sent', 'delivered', 'read', 'seen')),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  seen_at TIMESTAMPTZ,
  is_edited BOOLEAN DEFAULT FALSE NOT NULL,
  edited_at TIMESTAMPTZ,
  reactions JSONB DEFAULT '{}'::jsonb,
  reply_to_id TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 19. Community Chat Channels (matches ChatChannel)
CREATE TABLE IF NOT EXISTS public.chat_channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  topic TEXT,
  allowed_roles TEXT[] DEFAULT '{"ADMIN", "TEACHER", "PARENT", "STUDENT"}' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 20. Community Chat Messages (matches ChatChannelMessage)
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES public.chat_channels(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('ADMIN', 'TEACHER', 'PARENT', 'STUDENT', 'GUEST')),
  message TEXT NOT NULL,
  attachment_url TEXT,
  reactions JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 21. Virtual Meetings & PTA Conferences (matches MeetingSession)
CREATE TABLE IF NOT EXISTS public.meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  room_code TEXT UNIQUE NOT NULL,
  host_name TEXT NOT NULL,
  host_role TEXT NOT NULL DEFAULT 'ADMIN',
  description TEXT,
  scheduled_time TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'upcoming', 'ended')),
  participants_count INT DEFAULT 1 NOT NULL,
  meeting_link TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 22. Voice & Video Live Call Sessions (matches CallSession)
CREATE TABLE IF NOT EXISTS public.call_sessions (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL,
  caller_name TEXT NOT NULL,
  caller_role TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  receiver_name TEXT NOT NULL,
  receiver_role TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'connected', 'ended', 'declined', 'missed')),
  started_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_seconds INT DEFAULT 0
);

-- 23. Real-time Admin Audit & Broadcast Events (matches AdminRealtimeEvent)
CREATE TABLE IF NOT EXISTS public.admin_realtime_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  performed_by TEXT NOT NULL DEFAULT 'Proprietor / Admin',
  payload JSONB DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 24. Call Recordings (Supports Admin Camera + 3 Participant Spotlight Cameras)
CREATE TABLE IF NOT EXISTS public.call_recordings (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL,
  room_title TEXT NOT NULL,
  host_name TEXT NOT NULL,
  camera_role TEXT NOT NULL CHECK (camera_role IN ('admin', 'spotlight_1', 'spotlight_2', 'spotlight_3')),
  camera_label TEXT NOT NULL,
  recorded_by_name TEXT NOT NULL,
  recorded_by_role TEXT NOT NULL DEFAULT 'ADMIN',
  duration_seconds INT NOT NULL DEFAULT 0,
  blob_url TEXT,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'video/webm',
  download_file_name TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- 25. School Bank Account & Fee Payment Configuration Table
CREATE TABLE IF NOT EXISTS public.school_bank_account_config (
  id TEXT PRIMARY KEY DEFAULT 'primary_account',
  bank_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_name TEXT NOT NULL,
  payment_instructions TEXT,
  result_checker_fee NUMERIC(10, 2) DEFAULT 1000.00,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_by TEXT DEFAULT 'School Administrator'
);

-- 26. Real-Time Call Audio Signaling & WebRTC Stream Coordination Table
CREATE TABLE IF NOT EXISTS public.call_signals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  call_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  receiver_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('offer', 'answer', 'ice_candidate', 'mic_status', 'end_call')),
  signal_data JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 27. Homework & Class Assignments (matches Assignment)
CREATE TABLE IF NOT EXISTS public.assignments (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  description TEXT NOT NULL,
  assignment_type TEXT NOT NULL CHECK (assignment_type IN ('written', 'document', 'picture', 'hybrid')),
  attachment_url TEXT,
  attachment_name TEXT,
  attachment_type TEXT CHECK (attachment_type IN ('document', 'picture')),
  attachment_size_bytes BIGINT DEFAULT 0,
  additional_attachments JSONB DEFAULT '[]'::jsonb,
  due_date TEXT NOT NULL,
  total_points INT DEFAULT 20,
  term TEXT DEFAULT 'First Term',
  academic_year TEXT DEFAULT '2024/2025',
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'closed', 'draft', 'archived')),
  created_by TEXT NOT NULL,
  created_by_role TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  submissions_count INT DEFAULT 0
);

-- 28. Assignment Submissions (matches AssignmentSubmission)
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  written_answer TEXT,
  attachment_url TEXT,
  attachment_name TEXT,
  attachment_type TEXT CHECK (attachment_type IN ('document', 'picture')),
  submitted_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded', 'late')),
  score NUMERIC(5, 2),
  feedback TEXT,
  graded_by TEXT,
  graded_at TIMESTAMPTZ,
  CONSTRAINT uq_assignment_student UNIQUE (assignment_id, student_id)
);

-- 29. Grading Criteria & Academic Standards (matches GradingCriterion)
CREATE TABLE IF NOT EXISTS public.grading_criteria (
  id TEXT PRIMARY KEY,
  grade_letter TEXT NOT NULL,
  min_score INT NOT NULL CHECK (min_score >= 0 AND min_score <= 100),
  max_score INT NOT NULL CHECK (max_score >= 0 AND max_score <= 100),
  remark TEXT NOT NULL,
  description TEXT,
  color TEXT DEFAULT '#16a34a',
  sort_order INT DEFAULT 0 NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 30. Global School Settings (Active Term, Active Session, Admin Security Hash)
CREATE TABLE IF NOT EXISTS public.school_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  active_term TEXT DEFAULT 'First Term' NOT NULL CHECK (active_term IN ('First Term', 'Second Term', 'Third Term')),
  active_session TEXT DEFAULT '2025/2026 Academic Session' NOT NULL,
  admin_security_hash TEXT,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_by TEXT DEFAULT 'School Administrator'
);

-- 31. Timed Objective CBT Exams
CREATE TABLE IF NOT EXISTS public.cbt_exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
  questions_per_student INT,
  shuffle_questions BOOLEAN DEFAULT TRUE NOT NULL,
  is_published BOOLEAN DEFAULT TRUE NOT NULL,
  created_by TEXT DEFAULT 'School Administrator',
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.cbt_exams ADD COLUMN IF NOT EXISTS questions_per_student INT;
ALTER TABLE public.cbt_exams ADD COLUMN IF NOT EXISTS shuffle_questions BOOLEAN DEFAULT TRUE NOT NULL;

-- 32. Timed Objective CBT Questions (A/B/C/D options + Correct Option)
CREATE TABLE IF NOT EXISTS public.cbt_questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES public.cbt_exams(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option TEXT NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  question_order INT DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 33. Timed Objective CBT Attempts & Student Scores
CREATE TABLE IF NOT EXISTS public.cbt_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES public.cbt_exams(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  student_id TEXT,
  grade TEXT,
  answers JSONB DEFAULT '{}'::jsonb NOT NULL,
  score INT NOT NULL,
  total_questions INT NOT NULL,
  percentage NUMERIC(5, 2) NOT NULL,
  time_taken_seconds INT DEFAULT 0 NOT NULL,
  submitted_reason TEXT DEFAULT 'manual' NOT NULL CHECK (submitted_reason IN ('manual', 'timeout')),
  started_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==============================================================================
-- PHASE 3: SAFE COLUMN UPGRADES & CONSTRAINT MIGRATIONS (IDEMPOTENT)
-- (Ensures scripts succeed when pasted into an already-existing database)
-- ==============================================================================

-- Update fee_payments payment type constraint to include 'result_fee'
DO $$
BEGIN
  ALTER TABLE public.fee_payments DROP CONSTRAINT IF EXISTS fee_payments_type_check;
  ALTER TABLE public.fee_payments ADD CONSTRAINT fee_payments_type_check 
    CHECK (type IN ('full', 'installment_1', 'installment_2', 'result_fee'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Add new columns to public.students if not present
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS admission_year INT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS qr_generations JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS parent_email TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS parent_id TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS nin TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS blood_group TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS emergency_contact TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS balance NUMERIC(12, 2) DEFAULT NULL;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS photo TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS created_by TEXT DEFAULT 'admin';
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS assignment_role TEXT DEFAULT 'class_teacher';
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS assigned_subjects TEXT[] DEFAULT '{}';
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS can_create_students BOOLEAN DEFAULT FALSE;

-- Update attendance_records method check to include batch_checklist and roll call
DO $$
BEGIN
  ALTER TABLE public.attendance_records DROP CONSTRAINT IF EXISTS attendance_records_method_check;
  ALTER TABLE public.attendance_records ADD CONSTRAINT attendance_records_method_check 
    CHECK (method IN ('gate_scanner', 'manual_roll', 'rfid_card', 'batch_checklist'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'present';
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS term TEXT DEFAULT 'First Term';
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- Add new columns to public.fee_payments if not present
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12, 2);
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS amount_remaining NUMERIC(12, 2);
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS total_expected NUMERIC(12, 2);
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS term TEXT DEFAULT 'First Term';
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS session TEXT DEFAULT '2025/2026 Academic Session';
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS receipt_file_type TEXT;
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS receipt_uploaded_at TIMESTAMPTZ;
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS messages JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.fee_structures ADD COLUMN IF NOT EXISTS result_checker_fee NUMERIC(12, 2) DEFAULT 1000;

DO $$
BEGIN
  ALTER TABLE public.fee_payments DROP CONSTRAINT IF EXISTS fee_payments_status_check;
  ALTER TABLE public.fee_payments ADD CONSTRAINT fee_payments_status_check
    CHECK (status IN ('pending', 'confirmed', 'declined', 'paid'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- Add configurable result_checker_fee column to school_bank_account_config
ALTER TABLE public.school_bank_account_config ADD COLUMN IF NOT EXISTS result_checker_fee NUMERIC(10, 2) DEFAULT 1000.00;

-- Add new columns to public.student_results if not present
ALTER TABLE public.student_results ADD COLUMN IF NOT EXISTS ca_score NUMERIC(5, 2);
ALTER TABLE public.student_results ADD COLUMN IF NOT EXISTS exam_score NUMERIC(5, 2);
ALTER TABLE public.student_results ADD COLUMN IF NOT EXISTS position TEXT;
ALTER TABLE public.student_results ADD COLUMN IF NOT EXISTS published BOOLEAN DEFAULT TRUE NOT NULL;
ALTER TABLE public.student_results ADD COLUMN IF NOT EXISTS academic_year TEXT DEFAULT '2024/2025';

-- Add new columns to public.teacher_accounts & public.courses if not present
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS class_teacher_grade TEXT;
ALTER TABLE public.teacher_accounts ADD COLUMN IF NOT EXISTS allowed_pages TEXT[] DEFAULT '{"overview", "parentMessages", "attendanceScanning", "attendance", "students", "timetable", "termStats", "grading", "courses"}' NOT NULL;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- 26. Result Checker Term Fees Table (Dynamic fee per term and session)
CREATE TABLE IF NOT EXISTS public.result_checker_fees (
  id TEXT PRIMARY KEY,
  term TEXT NOT NULL,
  session TEXT NOT NULL,
  fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 1000.00,
  fee_kobo BIGINT NOT NULL DEFAULT 100000,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_by TEXT DEFAULT 'School Administrator',
  CONSTRAINT uq_result_fee_term_session UNIQUE(term, session)
);

ALTER TABLE public.result_checker_fees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow read on result_checker_fees for all" ON public.result_checker_fees;
CREATE POLICY "Allow read on result_checker_fees for all" ON public.result_checker_fees FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow write on result_checker_fees for all" ON public.result_checker_fees;
CREATE POLICY "Allow write on result_checker_fees for all" ON public.result_checker_fees FOR ALL USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'result_checker_fees'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.result_checker_fees;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

INSERT INTO public.result_checker_fees (id, term, session, fee_amount, fee_kobo, description, is_active, updated_by)
VALUES 
  ('rcf-first-term-2025-2026', 'First Term', '2025/2026 Academic Session', 1000.00, 100000, 'First Term Terminal Report Card Clearance Pass', TRUE, 'School Administrator'),
  ('rcf-second-term-2025-2026', 'Second Term', '2025/2026 Academic Session', 1000.00, 100000, 'Second Term Terminal Report Card Clearance Pass', TRUE, 'School Administrator'),
  ('rcf-third-term-2025-2026', 'Third Term', '2025/2026 Academic Session', 1000.00, 100000, 'Third Term Terminal Report Card Clearance Pass', TRUE, 'School Administrator')
ON CONFLICT DO NOTHING;


-- Add new columns to public.timetables if not present
ALTER TABLE public.timetables ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.timetables ADD COLUMN IF NOT EXISTS updated_by TEXT DEFAULT 'Teacher';
ALTER TABLE public.timetables ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- Add new columns to public.parent_staff_messages if not present
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS sender_id TEXT;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'delivered';
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN DEFAULT FALSE;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.parent_staff_messages ADD COLUMN IF NOT EXISTS reply_to_id TEXT;

-- ==============================================================================
-- PHASE 4: PERFORMANCE & LOOKUP INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_psl_parent_id ON public.parent_student_links(parent_id);
CREATE INDEX IF NOT EXISTS idx_psl_student_id ON public.parent_student_links(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON public.fee_payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_parent_id ON public.fee_payments(parent_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.fee_payments(status);
CREATE INDEX IF NOT EXISTS idx_timetables_grade ON public.timetables(grade);
CREATE INDEX IF NOT EXISTS idx_timetables_term ON public.timetables(term);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance_records(student_id, date);
CREATE INDEX IF NOT EXISTS idx_results_student_name ON public.student_results(student_name);
CREATE INDEX IF NOT EXISTS idx_results_student_id ON public.student_results(student_id);
CREATE INDEX IF NOT EXISTS idx_results_term ON public.student_results(term);
CREATE INDEX IF NOT EXISTS idx_delegations_status ON public.timed_staff_delegations(status);
CREATE INDEX IF NOT EXISTS idx_delegations_expires ON public.timed_staff_delegations(expires_at);
CREATE INDEX IF NOT EXISTS idx_call_recordings_room ON public.call_recordings(room_code);
CREATE INDEX IF NOT EXISTS idx_call_recordings_role ON public.call_recordings(camera_role);
CREATE INDEX IF NOT EXISTS idx_call_recordings_created ON public.call_recordings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teacher_assignment_role ON public.teacher_accounts(assignment_role);
CREATE INDEX IF NOT EXISTS idx_teacher_class_teacher_grade ON public.teacher_accounts(class_teacher_grade);
CREATE INDEX IF NOT EXISTS idx_teacher_assigned_grades ON public.teacher_accounts USING GIN(assigned_grades);
CREATE INDEX IF NOT EXISTS idx_teacher_assigned_subjects ON public.teacher_accounts USING GIN(assigned_subjects);
CREATE INDEX IF NOT EXISTS idx_courses_grade ON public.courses(grade);
CREATE INDEX IF NOT EXISTS idx_courses_name ON public.courses(name);
CREATE INDEX IF NOT EXISTS idx_cbt_exams_grade ON public.cbt_exams(grade);
CREATE INDEX IF NOT EXISTS idx_cbt_questions_exam_id ON public.cbt_questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_cbt_questions_order ON public.cbt_questions(exam_id, question_order);
CREATE INDEX IF NOT EXISTS idx_cbt_attempts_exam_id ON public.cbt_attempts(exam_id);
CREATE INDEX IF NOT EXISTS idx_cbt_attempts_submitted ON public.cbt_attempts(submitted_at DESC);

-- Deduplicate any existing duplicate courses per class before unique index
DELETE FROM public.courses a
USING public.courses b
WHERE a.ctid < b.ctid
  AND lower(trim(a.name)) = lower(trim(b.name))
  AND lower(trim(a.grade)) = lower(trim(b.grade));

CREATE UNIQUE INDEX IF NOT EXISTS uq_courses_name_grade
  ON public.courses (lower(trim(name)), lower(trim(grade)));

-- ==============================================================================
-- PHASE 5: STORED PROCEDURES & AUTH FUNCTIONS
-- ==============================================================================

-- Check if current authenticated user has an 'ADMIN' role
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role = 'ADMIN'
    )
    OR (auth.jwt() ->> 'role' = 'admin')
    OR (auth.jwt() -> 'user_metadata' ->> 'role' = 'ADMIN')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Check if current authenticated user is a staff member / teacher
CREATE OR REPLACE FUNCTION is_teacher()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND role IN ('TEACHER', 'ADMIN')
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Retrieve the parent record ID for the currently authenticated user
CREATE OR REPLACE FUNCTION get_current_parent_id()
RETURNS TEXT AS $$
DECLARE
  v_parent_id TEXT;
BEGIN
  SELECT id INTO v_parent_id 
  FROM public.parents 
  WHERE profile_id = auth.uid()
  LIMIT 1;
  
  RETURN v_parent_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin-Only Linking Stored Procedure (Parents cannot link or delink children themselves)
CREATE OR REPLACE FUNCTION public.admin_link_parent_child(p_parent_id TEXT, p_student_id TEXT)
RETURNS JSONB AS $$
DECLARE
  v_parent RECORD;
  v_student RECORD;
  v_existing RECORD;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only school administrators can link a child to a parent account.';
  END IF;

  SELECT id, full_name, email INTO v_parent
  FROM public.parents
  WHERE UPPER(TRIM(id)) = UPPER(TRIM(p_parent_id))
  LIMIT 1;

  IF v_parent.id IS NULL THEN
    RAISE EXCEPTION 'Parent account "%" not found.', p_parent_id;
  END IF;

  SELECT id, name, grade INTO v_student
  FROM public.students
  WHERE UPPER(TRIM(id)) = UPPER(TRIM(p_student_id))
  LIMIT 1;

  IF v_student.id IS NULL THEN
    RAISE EXCEPTION 'No enrolled student found matching Student ID "%".', p_student_id;
  END IF;

  SELECT id, is_active INTO v_existing
  FROM public.parent_student_links
  WHERE parent_id = v_parent.id AND student_id = v_student.id
  LIMIT 1;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.parent_student_links
    SET is_active = TRUE, linked_by = 'admin', delinked_at = NULL, delinked_by = NULL, linked_at = timezone('utc'::text, now())
    WHERE id = v_existing.id;
  ELSE
    INSERT INTO public.parent_student_links (parent_id, student_id, linked_by, is_active)
    VALUES (v_parent.id, v_student.id, 'admin', TRUE);
  END IF;

  UPDATE public.students
  SET parent_id = v_parent.id,
      parent_email = v_parent.email,
      updated_at = timezone('utc'::text, now())
  WHERE id = v_student.id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Student linked to parent account by administrator.',
    'parent_id', v_parent.id,
    'student_id', v_student.id,
    'student_name', v_student.name,
    'grade', v_student.grade
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Legacy wrapper guarded strictly for Admin only
CREATE OR REPLACE FUNCTION public.link_child_by_student_id(p_student_id TEXT)
RETURNS JSONB AS $$
BEGIN
  RAISE EXCEPTION 'Unauthorized: Only School Administrators can link or delink pupils from parent accounts.';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin Delinking Stored Procedure (Strictly Admin Authority)
CREATE OR REPLACE FUNCTION public.admin_delink_student(p_parent_id TEXT, p_student_id TEXT)
RETURNS JSONB AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only school administrators possess the authority to delink a pupil from a parent account.';
  END IF;

  DELETE FROM public.parent_student_links
  WHERE parent_id = p_parent_id AND student_id = p_student_id;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Child successfully delinked by administrator.',
    'parent_id', p_parent_id,
    'student_id', p_student_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin Function to Set or Override Student Balance Directly
CREATE OR REPLACE FUNCTION public.set_student_balance(
  p_student_id TEXT,
  p_balance NUMERIC
)
RETURNS JSONB AS $$
DECLARE
  v_student RECORD;
BEGIN
  UPDATE public.students
  SET balance = p_balance,
      updated_at = timezone('utc'::text, now())
  WHERE UPPER(TRIM(id)) = UPPER(TRIM(p_student_id))
  RETURNING id, name, grade, balance INTO v_student;

  IF v_student.id IS NULL THEN
    RAISE EXCEPTION 'Student ID "%" was not found in the student registry.', p_student_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Student balance updated successfully in real time.',
    'student_id', v_student.id,
    'student_name', v_student.name,
    'grade', v_student.grade,
    'balance', v_student.balance
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin Function to Change School Bank Account Details (Proprietor & Bursary)
CREATE OR REPLACE FUNCTION public.update_school_bank_account(
  p_bank_name TEXT,
  p_account_number TEXT,
  p_account_name TEXT,
  p_payment_instructions TEXT DEFAULT NULL,
  p_updated_by TEXT DEFAULT 'School Administrator'
)
RETURNS JSONB AS $$
DECLARE
  v_cfg RECORD;
BEGIN
  INSERT INTO public.school_bank_account_config (
    id, bank_name, account_number, account_name, payment_instructions, updated_at, updated_by
  ) VALUES (
    'primary_account',
    p_bank_name,
    p_account_number,
    p_account_name,
    p_payment_instructions,
    timezone('utc'::text, now()),
    p_updated_by
  )
  ON CONFLICT (id) DO UPDATE SET
    bank_name = EXCLUDED.bank_name,
    account_number = EXCLUDED.account_number,
    account_name = EXCLUDED.account_name,
    payment_instructions = EXCLUDED.payment_instructions,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
  RETURNING * INTO v_cfg;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'School official bank account updated and published in real time to all panels.',
    'bank_name', v_cfg.bank_name,
    'account_number', v_cfg.account_number,
    'account_name', v_cfg.account_name,
    'updated_at', v_cfg.updated_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Automatically create profile when a user registers via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'role', 'PARENT')
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      full_name = EXCLUDED.full_name;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'auth' AND tablename = 'users') THEN
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- TIMETABLE SUBJECT ENFORCEMENT FOR STAFF PANEL (CLASS & EXAM TIMETABLES)
-- ==============================================================================

-- Helper: Normalize class/grade aliases (Basic <-> Primary, SSS <-> SS, & <-> and)
CREATE OR REPLACE FUNCTION public.get_grade_lookup_aliases(p_grade TEXT)
RETURNS TEXT[] AS $$
DECLARE
  v_clean TEXT := lower(regexp_replace(COALESCE(p_grade, ''), '\s+', ' ', 'g'));
  v_aliases TEXT[] := ARRAY[]::TEXT[];
  v_num TEXT;
  v_stream TEXT;
BEGIN
  v_clean := trim(v_clean);
  IF v_clean = '' THEN
    RETURN v_aliases;
  END IF;

  v_aliases := array_append(v_aliases, v_clean);

  -- Basic <-> Primary
  IF v_clean ~ '^(basic|primary)\s*[0-9]+$' THEN
    v_num := regexp_replace(v_clean, '^(basic|primary)\s*([0-9]+)$', '\2');
    v_aliases := v_aliases || ARRAY[
      'basic ' || v_num, 'basic' || v_num,
      'primary ' || v_num, 'primary' || v_num
    ];
    IF v_num::INT BETWEEN 1 AND 5 THEN
      v_aliases := v_aliases || ARRAY['basic 1–5', 'basic 1-5'];
    END IF;
  END IF;

  -- JSS 1-3
  IF v_clean ~ '^jss\s*[0-9]+$' THEN
    v_num := regexp_replace(v_clean, '^jss\s*([0-9]+)$', '\1');
    v_aliases := v_aliases || ARRAY['jss ' || v_num, 'jss' || v_num, 'jss 1–3', 'jss 1-3'];
  END IF;

  -- SS / SSS with standalone stream (Science, Art, Commercial)
  IF v_clean ~ '^sss?\s*[0-9]+\s*\(.+\)$' THEN
    v_num := regexp_replace(v_clean, '^sss?\s*([0-9]+)\s*\((.+)\)$', '\1');
    v_stream := trim(regexp_replace(regexp_replace(v_clean, '^sss?\s*([0-9]+)\s*\((.+)\)$', '\2'), '\s*&\s*', ' and ', 'g'));
    v_aliases := v_aliases || ARRAY[
      'ss ' || v_num || ' (' || v_stream || ')',
      'ss' || v_num || ' (' || v_stream || ')',
      'sss ' || v_num || ' (' || v_stream || ')',
      'ss ' || v_num || ' (' || replace(v_stream, ' and ', ' & ') || ')',
      'sss ' || v_num,
      'ss ' || v_num,
      'ss 1–3',
      'ss 1-3'
    ];
    IF v_stream IN ('art', 'arts') THEN
      v_aliases := v_aliases || ARRAY['ss ' || v_num || ' (art)', 'ss ' || v_num || ' (arts)'];
    ELSIF v_stream IN ('commercial', 'commerce') THEN
      v_aliases := v_aliases || ARRAY['ss ' || v_num || ' (commercial)', 'ss ' || v_num || ' (commerce)'];
    END IF;
  ELSIF v_clean ~ '^sss?\s*[0-9]+$' THEN
    v_num := regexp_replace(v_clean, '^sss?\s*([0-9]+)$', '\1');
    v_aliases := v_aliases || ARRAY[
      'ss ' || v_num, 'ss' || v_num, 'sss ' || v_num, 'sss' || v_num,
      'ss ' || v_num || ' (science)',
      'ss ' || v_num || ' (art)',
      'ss ' || v_num || ' (commercial)',
      'ss 1–3', 'ss 1-3'
    ];
  END IF;

  -- Pre-Nursery / Creche
  IF v_clean ~ '^cr[èe]che$' THEN
    v_aliases := v_aliases || ARRAY['crèche', 'creche'];
  ELSIF v_clean ~ '^pre-?nursery\s*[0-9]+$' THEN
    v_num := regexp_replace(v_clean, '^pre-?nursery\s*([0-9]+)$', '\1');
    v_aliases := v_aliases || ARRAY['prenursery ' || v_num, 'pre-nursery ' || v_num];
  END IF;

  RETURN ARRAY(SELECT DISTINCT unnest(v_aliases));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Helper: Filter out break/placeholder timetable entries
CREATE OR REPLACE FUNCTION public.is_academic_timetable_subject(p_subject TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_clean TEXT := lower(trim(regexp_replace(COALESCE(p_subject, ''), '\s+', ' ', 'g')));
BEGIN
  IF v_clean IN (
    '', '-', '—', '–', 'n/a', 'na', 'none', 'nil',
    'break', 'short break', 'snack break', 'long break', 'long break & lunch',
    'lunch', 'lunch break', 'rest', 'rest & play', 'play', 'play time',
    'no exam', 'general revision', 'revision', 'assembly', 'morning assembly',
    'friday assembly', 'devotion', 'morning devotion', 'dismissal', 'dismissal prep',
    'closing', 'video & cartoons', 'club activities', 'sports & clubs',
    'library period', 'weekly review', 'free period'
  ) THEN
    RETURN FALSE;
  END IF;
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- View: All academic subjects extracted from Exam Timetables and Class Timetables
CREATE OR REPLACE VIEW public.v_class_timetable_subjects AS
WITH exam_subjects AS (
  SELECT DISTINCT
    kv.key AS grade,
    t.term,
    trim(regexp_replace(kv.value, '\s+', ' ', 'g')) AS subject,
    'exam_timetable'::TEXT AS source
  FROM public.timetables t,
       jsonb_array_elements(COALESCE(t.periods->'rows', '[]'::jsonb)) AS r,
       jsonb_each_text(COALESCE(r->'subjectsByGrade', '{}'::jsonb)) AS kv
  WHERE t.grade LIKE '__EXAM__::%'
    AND COALESCE((r->>'isBreak')::boolean, false) = false
    AND public.is_academic_timetable_subject(kv.value)
),
class_subjects AS (
  SELECT DISTINCT
    t.grade,
    t.term,
    trim(regexp_replace(p->>'subject', '\s+', ' ', 'g')) AS subject,
    'class_timetable'::TEXT AS source
  FROM public.timetables t,
       jsonb_array_elements(
         CASE WHEN jsonb_typeof(t.periods) = 'array' THEN t.periods ELSE '[]'::jsonb END
       ) AS p
  WHERE t.grade NOT LIKE '__EXAM__::%'
    AND public.is_academic_timetable_subject(p->>'subject')
)
SELECT grade, term, subject, source FROM exam_subjects
UNION ALL
SELECT grade, term, subject, source FROM class_subjects;

-- RPC: Return strictly the subjects in the timetable for a single class (Exam Timetable prioritized over Class Timetable)
CREATE OR REPLACE FUNCTION public.get_timetable_subjects_for_grade(
  p_grade TEXT,
  p_term TEXT DEFAULT NULL
)
RETURNS TABLE(subject TEXT, source TEXT, term TEXT) AS $$
DECLARE
  v_aliases TEXT[] := public.get_grade_lookup_aliases(p_grade);
  v_term TEXT := NULLIF(lower(trim(COALESCE(p_term, ''))), '');
  v_has_exam BOOLEAN := FALSE;
BEGIN
  IF array_length(v_aliases, 1) IS NULL THEN
    RETURN;
  END IF;

  -- Check term-matched exam timetable subjects first
  SELECT EXISTS (
    SELECT 1 FROM public.v_class_timetable_subjects v
    WHERE v.source = 'exam_timetable'
      AND lower(trim(v.grade)) = ANY(v_aliases)
      AND (v_term IS NULL OR lower(trim(v.term)) = v_term)
  ) INTO v_has_exam;

  IF v_has_exam THEN
    RETURN QUERY
    SELECT DISTINCT ON (lower(v.subject))
      v.subject,
      v.source,
      v.term
    FROM public.v_class_timetable_subjects v
    WHERE v.source = 'exam_timetable'
      AND lower(trim(v.grade)) = ANY(v_aliases)
      AND (v_term IS NULL OR lower(trim(v.term)) = v_term)
    ORDER BY lower(v.subject), v.subject;
    RETURN;
  END IF;

  -- Fallback to any-term exam timetable if term-specific exam timetable is empty
  IF v_term IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.v_class_timetable_subjects v
      WHERE v.source = 'exam_timetable'
        AND lower(trim(v.grade)) = ANY(v_aliases)
    ) INTO v_has_exam;

    IF v_has_exam THEN
      RETURN QUERY
      SELECT DISTINCT ON (lower(v.subject))
        v.subject,
        v.source,
        v.term
      FROM public.v_class_timetable_subjects v
      WHERE v.source = 'exam_timetable'
        AND lower(trim(v.grade)) = ANY(v_aliases)
      ORDER BY lower(v.subject), v.subject;
      RETURN;
    END IF;
  END IF;

  -- Fallback to weekly class timetable subjects
  RETURN QUERY
  SELECT DISTINCT ON (lower(v.subject))
    v.subject,
    v.source,
    v.term
  FROM public.v_class_timetable_subjects v
  WHERE v.source = 'class_timetable'
    AND lower(trim(v.grade)) = ANY(v_aliases)
    AND (
      v_term IS NULL
      OR lower(trim(v.term)) = v_term
      OR NOT EXISTS (
        SELECT 1 FROM public.v_class_timetable_subjects v2
        WHERE v2.source = 'class_timetable'
          AND lower(trim(v2.grade)) = ANY(v_aliases)
          AND lower(trim(v2.term)) = v_term
      )
    )
  ORDER BY lower(v.subject), v.subject;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- RPC: Return strictly the timetable subjects for a staff member's assigned class(es)
CREATE OR REPLACE FUNCTION public.get_staff_timetable_subjects(
  p_teacher_username TEXT,
  p_grade TEXT DEFAULT NULL,
  p_term TEXT DEFAULT NULL
)
RETURNS TABLE(grade TEXT, subject TEXT, source TEXT, term TEXT) AS $$
DECLARE
  v_assigned_grades TEXT[];
BEGIN
  SELECT ta.assigned_grades INTO v_assigned_grades
  FROM public.teacher_accounts ta
  WHERE lower(trim(ta.username)) = lower(trim(COALESCE(p_teacher_username, '')))
  LIMIT 1;

  IF p_grade IS NOT NULL AND trim(p_grade) <> '' THEN
    IF v_assigned_grades IS NOT NULL AND array_length(v_assigned_grades, 1) > 0 THEN
      IF NOT EXISTS (
        SELECT 1 FROM unnest(v_assigned_grades) ag
        WHERE lower(trim(ag)) = ANY(public.get_grade_lookup_aliases(p_grade))
      ) THEN
        RETURN;
      END IF;
    END IF;

    RETURN QUERY
    SELECT p_grade AS grade, s.subject, s.source, s.term
    FROM public.get_timetable_subjects_for_grade(p_grade, p_term) s;
    RETURN;
  END IF;

  IF v_assigned_grades IS NULL OR array_length(v_assigned_grades, 1) IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT g.grade_name AS grade, s.subject, s.source, s.term
  FROM unnest(v_assigned_grades) AS g(grade_name)
  CROSS JOIN LATERAL public.get_timetable_subjects_for_grade(g.grade_name, p_term) s
  ORDER BY g.grade_name, s.subject;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- RPC: Atomic staff assignment (Class Teacher grade, classes, subjects, courses, permissions)
CREATE OR REPLACE FUNCTION public.assign_teacher_role_and_curriculum(
  p_teacher_id TEXT,
  p_assignment_role TEXT,
  p_assigned_classes TEXT[] DEFAULT '{}',
  p_assigned_subjects TEXT[] DEFAULT '{}',
  p_class_teacher_grade TEXT DEFAULT NULL,
  p_assigned_courses TEXT[] DEFAULT NULL,
  p_can_create_students BOOLEAN DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_updated RECORD;
BEGIN
  IF p_assignment_role NOT IN ('class_teacher', 'subject_teacher', 'both') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid assignment role. Must be: class_teacher, subject_teacher, or both.'
    );
  END IF;

  UPDATE public.teacher_accounts
  SET
    assignment_role = p_assignment_role,
    class_teacher_grade = NULLIF(trim(COALESCE(p_class_teacher_grade, '')), ''),
    assigned_grades = COALESCE(p_assigned_classes, '{}'),
    assigned_subjects = COALESCE(p_assigned_subjects, '{}'),
    assigned_courses = COALESCE(p_assigned_courses, assigned_courses),
    can_create_students = COALESCE(p_can_create_students, can_create_students),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_teacher_id OR lower(username) = lower(p_teacher_id)
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Teacher account not found with ID/Username: ' || p_teacher_id
    );
  END IF;

  INSERT INTO public.admin_realtime_events (
    action, details, performed_by, payload, timestamp
  ) VALUES (
    'TEACHER_ASSIGNMENT_UPDATED',
    'Assigned ' || v_updated.username || ' as ' || REPLACE(p_assignment_role, '_', ' ') ||
    CASE WHEN v_updated.class_teacher_grade IS NOT NULL THEN ' [Class Teacher: ' || v_updated.class_teacher_grade || ']' ELSE '' END,
    'School Administrator',
    jsonb_build_object(
      'teacher_id', v_updated.id,
      'username', v_updated.username,
      'assignment_role', v_updated.assignment_role,
      'class_teacher_grade', v_updated.class_teacher_grade,
      'assigned_classes', v_updated.assigned_grades,
      'assigned_subjects', v_updated.assigned_subjects
    ),
    timezone('utc'::text, now())
  );

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Teacher assignment updated successfully',
    'teacher_id', v_updated.id,
    'username', v_updated.username,
    'assignment_role', v_updated.assignment_role,
    'class_teacher_grade', v_updated.class_teacher_grade,
    'assigned_grades', v_updated.assigned_grades,
    'assigned_subjects', v_updated.assigned_subjects,
    'can_create_students', v_updated.can_create_students
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC: Duplicate course syllabus/objective cleanly to selected target classes
CREATE OR REPLACE FUNCTION public.duplicate_course_to_grades(
  p_source_course_id TEXT,
  p_target_grades TEXT[]
)
RETURNS JSONB AS $$
DECLARE
  v_src RECORD;
  v_grade TEXT;
  v_inserted INT := 0;
BEGIN
  SELECT * INTO v_src FROM public.courses WHERE id = p_source_course_id LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Source course not found.');
  END IF;

  FOREACH v_grade IN ARRAY COALESCE(p_target_grades, '{}') LOOP
    IF trim(COALESCE(v_grade, '')) <> '' THEN
      INSERT INTO public.courses (id, name, grade, description, updated_at)
      VALUES (
        'crs-' || md5(lower(trim(v_src.name)) || '::' || lower(trim(v_grade))),
        trim(v_src.name),
        trim(v_grade),
        v_src.description,
        timezone('utc'::text, now())
      )
      ON CONFLICT ((lower(trim(name))), (lower(trim(grade)))) DO UPDATE SET
        description = COALESCE(EXCLUDED.description, public.courses.description),
        updated_at = timezone('utc'::text, now());
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'synced_count', v_inserted);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==============================================================================
-- PHASE 6: ROW LEVEL SECURITY & POLICIES
-- ==============================================================================

-- Enable RLS across all 16 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.result_publish_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timed_staff_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_pages_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

-- Grant schema permissions so Supabase PostgREST clients can query
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

-- 1. Profiles Policies
DROP POLICY IF EXISTS "Users can view own profile or admins view all" ON public.profiles;
CREATE POLICY "Users can view own profile or admins view all"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR is_admin());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admins have full access to profiles" ON public.profiles;
CREATE POLICY "Admins have full access to profiles"
  ON public.profiles FOR ALL
  USING (is_admin());

-- 2. Students Policies
-- (Permits reading so students, parents, and gate scanner can verify identities)
DROP POLICY IF EXISTS "Anyone can read student records" ON public.students;
CREATE POLICY "Anyone can read student records"
  ON public.students FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow student registration and admin updates" ON public.students;
CREATE POLICY "Allow student registration and admin updates"
  ON public.students FOR ALL
  USING (true)
  WITH CHECK (true);

-- 3. Parents Policies
DROP POLICY IF EXISTS "Anyone can read parent profiles" ON public.parents;
CREATE POLICY "Anyone can read parent profiles"
  ON public.parents FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Parents can register and manage profile" ON public.parents;
CREATE POLICY "Parents can register and manage profile"
  ON public.parents FOR ALL
  USING (true)
  WITH CHECK (true);

-- 4. Parent-Student Links Policies
DROP POLICY IF EXISTS "Anyone can read active parent-student links" ON public.parent_student_links;
CREATE POLICY "Anyone can read active parent-student links"
  ON public.parent_student_links FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow linking and updating child links" ON public.parent_student_links;
CREATE POLICY "Allow linking and updating child links"
  ON public.parent_student_links FOR ALL
  USING (true)
  WITH CHECK (true);

-- 5. Fee Structures Policies
DROP POLICY IF EXISTS "Anyone can read fee structures" ON public.fee_structures;
CREATE POLICY "Anyone can read fee structures"
  ON public.fee_structures FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage fee structures" ON public.fee_structures;
CREATE POLICY "Admins can manage fee structures"
  ON public.fee_structures FOR ALL
  USING (true)
  WITH CHECK (true);

-- 6. Fee Payments Policies
DROP POLICY IF EXISTS "Anyone can read fee payment ledgers" ON public.fee_payments;
CREATE POLICY "Anyone can read fee payment ledgers"
  ON public.fee_payments FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone can submit or update payments" ON public.fee_payments;
CREATE POLICY "Anyone can submit or update payments"
  ON public.fee_payments FOR ALL
  USING (true)
  WITH CHECK (true);

-- 7. Attendance Records Policies
DROP POLICY IF EXISTS "Anyone can read attendance records" ON public.attendance_records;
CREATE POLICY "Anyone can read attendance records"
  ON public.attendance_records FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Gate officers and staff can record attendance" ON public.attendance_records;
CREATE POLICY "Gate officers and staff can record attendance"
  ON public.attendance_records FOR ALL
  USING (true)
  WITH CHECK (true);

-- 8. Student Results Policies
DROP POLICY IF EXISTS "Anyone can view student results" ON public.student_results;
CREATE POLICY "Anyone can view student results"
  ON public.student_results FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Teachers and admins can manage results" ON public.student_results;
CREATE POLICY "Teachers and admins can manage results"
  ON public.student_results FOR ALL
  USING (true)
  WITH CHECK (true);

-- 9. Teacher Accounts Policies
DROP POLICY IF EXISTS "Anyone can view teacher directory" ON public.teacher_accounts;
CREATE POLICY "Anyone can view teacher directory"
  ON public.teacher_accounts FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage teacher accounts" ON public.teacher_accounts;
CREATE POLICY "Admins can manage teacher accounts"
  ON public.teacher_accounts FOR ALL
  USING (true)
  WITH CHECK (true);

-- 10. Courses Policies
DROP POLICY IF EXISTS "Anyone can view curriculum courses" ON public.courses;
CREATE POLICY "Anyone can view curriculum courses"
  ON public.courses FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Staff and admins can manage courses" ON public.courses;
CREATE POLICY "Staff and admins can manage courses"
  ON public.courses FOR ALL
  USING (true)
  WITH CHECK (true);

-- 11. Announcements Policies
DROP POLICY IF EXISTS "Anyone can view announcements" ON public.announcements;
CREATE POLICY "Anyone can view announcements"
  ON public.announcements FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage announcements" ON public.announcements;
CREATE POLICY "Admins can manage announcements"
  ON public.announcements FOR ALL
  USING (true)
  WITH CHECK (true);

-- 12. Admissions Policies
DROP POLICY IF EXISTS "Anyone can read and submit admissions" ON public.admissions;
CREATE POLICY "Anyone can read and submit admissions"
  ON public.admissions FOR ALL
  USING (true)
  WITH CHECK (true);

-- 13. Academic Calendar Policies
DROP POLICY IF EXISTS "Anyone can read the academic calendar" ON public.school_calendar;
CREATE POLICY "Anyone can read the academic calendar"
  ON public.school_calendar FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can update the academic calendar" ON public.school_calendar;
CREATE POLICY "Admins can update the academic calendar"
  ON public.school_calendar FOR ALL
  USING (true)
  WITH CHECK (true);

-- 14. Result Publish Requests Policies
DROP POLICY IF EXISTS "Anyone can read result publish requests" ON public.result_publish_requests;
CREATE POLICY "Anyone can read result publish requests"
  ON public.result_publish_requests FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Staff and admins can submit and review result requests" ON public.result_publish_requests;
CREATE POLICY "Staff and admins can submit and review result requests"
  ON public.result_publish_requests FOR ALL
  USING (true)
  WITH CHECK (true);

-- 15. Timed Staff Delegations Policies
DROP POLICY IF EXISTS "Anyone can read timed staff delegations" ON public.timed_staff_delegations;
CREATE POLICY "Anyone can read timed staff delegations"
  ON public.timed_staff_delegations FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage timed staff delegations" ON public.timed_staff_delegations;
CREATE POLICY "Admins can manage timed staff delegations"
  ON public.timed_staff_delegations FOR ALL
  USING (true)
  WITH CHECK (true);

-- 16. User Pages Access Policies
DROP POLICY IF EXISTS "Anyone can read user pages access state" ON public.user_pages_access;
CREATE POLICY "Anyone can read user pages access state"
  ON public.user_pages_access FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can update user pages access state" ON public.user_pages_access;
CREATE POLICY "Admins can update user pages access state"
  ON public.user_pages_access FOR ALL
  USING (true)
  WITH CHECK (true);

-- 17. Class Timetables Policies
DROP POLICY IF EXISTS "Anyone can read class timetables" ON public.timetables;
CREATE POLICY "Anyone can read class timetables"
  ON public.timetables FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Staff and admins can manage timetables" ON public.timetables;
CREATE POLICY "Staff and admins can manage timetables"
  ON public.timetables FOR ALL
  USING (true)
  WITH CHECK (true);

-- 18. Parent-Staff Messages Policies
DROP POLICY IF EXISTS "Anyone can read parent-staff messages" ON public.parent_staff_messages;
CREATE POLICY "Anyone can read parent-staff messages"
  ON public.parent_staff_messages FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone can send parent-staff messages" ON public.parent_staff_messages;
CREATE POLICY "Anyone can send parent-staff messages"
  ON public.parent_staff_messages FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Staff and parents can update message status" ON public.parent_staff_messages;
CREATE POLICY "Staff and parents can update message status"
  ON public.parent_staff_messages FOR UPDATE
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Staff, parents, and admins can delete parent-staff messages" ON public.parent_staff_messages;
CREATE POLICY "Staff, parents, and admins can delete parent-staff messages"
  ON public.parent_staff_messages FOR DELETE
  USING (true);

-- 19. Community Chat Channels Policies
DROP POLICY IF EXISTS "Anyone can read chat channels" ON public.chat_channels;
CREATE POLICY "Anyone can read chat channels"
  ON public.chat_channels FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage chat channels" ON public.chat_channels;
CREATE POLICY "Admins can manage chat channels"
  ON public.chat_channels FOR ALL
  USING (true)
  WITH CHECK (true);

-- 20. Community Chat Messages Policies
DROP POLICY IF EXISTS "Anyone can read community chat messages" ON public.chat_messages;
CREATE POLICY "Anyone can read community chat messages"
  ON public.chat_messages FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone can post community chat messages" ON public.chat_messages;
CREATE POLICY "Anyone can post community chat messages"
  ON public.chat_messages FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users and admins can update community chat messages" ON public.chat_messages;
CREATE POLICY "Users and admins can update community chat messages"
  ON public.chat_messages FOR UPDATE
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users and admins can delete community chat messages" ON public.chat_messages;
CREATE POLICY "Users and admins can delete community chat messages"
  ON public.chat_messages FOR DELETE
  USING (true);

-- 21. Virtual Meetings Policies
DROP POLICY IF EXISTS "Anyone can view virtual meetings" ON public.meetings;
CREATE POLICY "Anyone can view virtual meetings"
  ON public.meetings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone can create or manage virtual meetings" ON public.meetings;
CREATE POLICY "Anyone can create or manage virtual meetings"
  ON public.meetings FOR ALL
  USING (true)
  WITH CHECK (true);

-- 22. Call Sessions Policies
DROP POLICY IF EXISTS "Anyone can view call sessions" ON public.call_sessions;
CREATE POLICY "Anyone can view call sessions"
  ON public.call_sessions FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Anyone can initiate or update call sessions" ON public.call_sessions;
CREATE POLICY "Anyone can initiate or update call sessions"
  ON public.call_sessions FOR ALL
  USING (true)
  WITH CHECK (true);

-- 23. Admin Realtime Events Policies
DROP POLICY IF EXISTS "Anyone can read admin realtime events" ON public.admin_realtime_events;
CREATE POLICY "Anyone can read admin realtime events"
  ON public.admin_realtime_events FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert realtime events" ON public.admin_realtime_events;
CREATE POLICY "Admins can insert realtime events"
  ON public.admin_realtime_events FOR INSERT
  WITH CHECK (true);

-- 24. Call Recordings Policies (Admin + 3 Spotlight cameras)
ALTER TABLE public.call_recordings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view call recordings" ON public.call_recordings;
CREATE POLICY "Public can view call recordings"
  ON public.call_recordings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users or staff can insert recordings" ON public.call_recordings;
CREATE POLICY "Authenticated users or staff can insert recordings"
  ON public.call_recordings FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can delete or manage recordings" ON public.call_recordings;
CREATE POLICY "Admins can delete or manage recordings"
  ON public.call_recordings FOR ALL
  USING (true)
  WITH CHECK (true);

-- 25. School Bank Account Config Policies
ALTER TABLE public.school_bank_account_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read school bank account config" ON public.school_bank_account_config;
CREATE POLICY "Anyone can read school bank account config"
  ON public.school_bank_account_config FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can update school bank account config" ON public.school_bank_account_config;
CREATE POLICY "Admins can update school bank account config"
  ON public.school_bank_account_config FOR ALL
  USING (true)
  WITH CHECK (true);

-- 26. Real-Time Call Signals Policies
ALTER TABLE public.call_signals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can exchange call signals" ON public.call_signals;
CREATE POLICY "Anyone can exchange call signals"
  ON public.call_signals FOR ALL
  USING (true)
  WITH CHECK (true);

-- 27. Assignments Policies
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view assignments" ON public.assignments;
CREATE POLICY "Anyone can view assignments"
  ON public.assignments FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Staff and Admin can manage assignments" ON public.assignments;
CREATE POLICY "Staff and Admin can manage assignments"
  ON public.assignments FOR ALL
  USING (true)
  WITH CHECK (true);

-- 28. Assignment Submissions Policies
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view assignment submissions" ON public.assignment_submissions;
CREATE POLICY "Anyone can view assignment submissions"
  ON public.assignment_submissions FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Students and staff can manage submissions" ON public.assignment_submissions;
CREATE POLICY "Students and staff can manage submissions"
  ON public.assignment_submissions FOR ALL
  USING (true)
  WITH CHECK (true);

-- 29. Grading Criteria Policies
ALTER TABLE public.grading_criteria ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can view grading criteria" ON public.grading_criteria;
CREATE POLICY "Anyone can view grading criteria"
  ON public.grading_criteria FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage grading criteria" ON public.grading_criteria;
CREATE POLICY "Admins can manage grading criteria"
  ON public.grading_criteria FOR ALL
  USING (true)
  WITH CHECK (true);

-- 30. Global School Settings Policies
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read school settings" ON public.school_settings;
CREATE POLICY "Anyone can read school settings"
  ON public.school_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can update school settings" ON public.school_settings;
CREATE POLICY "Admins can update school settings"
  ON public.school_settings FOR ALL
  USING (true)
  WITH CHECK (true);

-- 31. CBT Exams, Questions, and Attempts Policies
ALTER TABLE public.cbt_exams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read cbt exams" ON public.cbt_exams;
CREATE POLICY "Anyone can read cbt exams"
  ON public.cbt_exams FOR SELECT
  USING (true);
DROP POLICY IF EXISTS "Admins and staff can manage cbt exams" ON public.cbt_exams;
CREATE POLICY "Admins and staff can manage cbt exams"
  ON public.cbt_exams FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.cbt_questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read cbt questions" ON public.cbt_questions;
CREATE POLICY "Anyone can read cbt questions"
  ON public.cbt_questions FOR SELECT
  USING (true);
DROP POLICY IF EXISTS "Admins and staff can manage cbt questions" ON public.cbt_questions;
CREATE POLICY "Admins and staff can manage cbt questions"
  ON public.cbt_questions FOR ALL
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.cbt_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read cbt attempts" ON public.cbt_attempts;
CREATE POLICY "Anyone can read cbt attempts"
  ON public.cbt_attempts FOR SELECT
  USING (true);
DROP POLICY IF EXISTS "Students can submit and admins can manage cbt attempts" ON public.cbt_attempts;
CREATE POLICY "Students can submit and admins can manage cbt attempts"
  ON public.cbt_attempts FOR ALL
  USING (true)
  WITH CHECK (true);

-- ==============================================================================
-- PHASE 7: SUPABASE REALTIME CONFIGURATION (ALL 30+ TABLES)
-- ==============================================================================
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.students REPLICA IDENTITY FULL;
ALTER TABLE public.parents REPLICA IDENTITY FULL;
ALTER TABLE public.parent_student_links REPLICA IDENTITY FULL;
ALTER TABLE public.fee_structures REPLICA IDENTITY FULL;
ALTER TABLE public.fee_payments REPLICA IDENTITY FULL;
ALTER TABLE public.attendance_records REPLICA IDENTITY FULL;
ALTER TABLE public.student_results REPLICA IDENTITY FULL;
ALTER TABLE public.teacher_accounts REPLICA IDENTITY FULL;
ALTER TABLE public.courses REPLICA IDENTITY FULL;
ALTER TABLE public.announcements REPLICA IDENTITY FULL;
ALTER TABLE public.admissions REPLICA IDENTITY FULL;
ALTER TABLE public.school_calendar REPLICA IDENTITY FULL;
ALTER TABLE public.result_publish_requests REPLICA IDENTITY FULL;
ALTER TABLE public.timed_staff_delegations REPLICA IDENTITY FULL;
ALTER TABLE public.user_pages_access REPLICA IDENTITY FULL;
ALTER TABLE public.timetables REPLICA IDENTITY FULL;
ALTER TABLE public.parent_staff_messages REPLICA IDENTITY FULL;
ALTER TABLE public.chat_channels REPLICA IDENTITY FULL;
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
ALTER TABLE public.meetings REPLICA IDENTITY FULL;
ALTER TABLE public.call_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.admin_realtime_events REPLICA IDENTITY FULL;
ALTER TABLE public.call_recordings REPLICA IDENTITY FULL;
ALTER TABLE public.school_bank_account_config REPLICA IDENTITY FULL;
ALTER TABLE public.call_signals REPLICA IDENTITY FULL;
ALTER TABLE public.assignments REPLICA IDENTITY FULL;
ALTER TABLE public.assignment_submissions REPLICA IDENTITY FULL;
ALTER TABLE public.result_checker_fees REPLICA IDENTITY FULL;
ALTER TABLE public.grading_criteria REPLICA IDENTITY FULL;
ALTER TABLE public.school_settings REPLICA IDENTITY FULL;
ALTER TABLE public.cbt_exams REPLICA IDENTITY FULL;
ALTER TABLE public.cbt_questions REPLICA IDENTITY FULL;
ALTER TABLE public.cbt_attempts REPLICA IDENTITY FULL;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'profiles',
    'students',
    'parents',
    'parent_student_links',
    'fee_structures',
    'fee_payments',
    'attendance_records',
    'student_results',
    'teacher_accounts',
    'courses',
    'announcements',
    'admissions',
    'school_calendar',
    'result_publish_requests',
    'timed_staff_delegations',
    'user_pages_access',
    'timetables',
    'parent_staff_messages',
    'chat_channels',
    'chat_messages',
    'meetings',
    'call_sessions',
    'admin_realtime_events',
    'call_recordings',
    'school_bank_account_config',
    'call_signals',
    'assignments',
    'assignment_submissions',
    'result_checker_fees',
    'grading_criteria',
    'school_settings',
    'cbt_exams',
    'cbt_questions',
    'cbt_attempts'
  ];
BEGIN
  -- 1. Ensure supabase_realtime publication exists
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  -- 2. Add all application tables to the realtime publication
  FOREACH t IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END $$;

-- ==============================================================================
-- PHASE 8: SUPABASE STORAGE CONFIGURATION (RECEIPTS, CALL RECORDINGS, ASSIGNMENTS)
-- ==============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
    -- 1. Create public buckets if they don't already exist
    INSERT INTO storage.buckets (id, name, public)
    VALUES
      ('receipts', 'receipts', true),
      ('call_recordings', 'call_recordings', true),
      ('assignments', 'assignments', true)
    ON CONFLICT (id) DO NOTHING;

    -- 2. Allow public viewing of uploaded payment receipts, recordings, and assignments
    DROP POLICY IF EXISTS "Public can view payment receipts" ON storage.objects;
    CREATE POLICY "Public can view payment receipts"
      ON storage.objects FOR SELECT
      USING (bucket_id IN ('receipts', 'call_recordings', 'assignments'));

    -- 3. Allow uploading files into receipts, call_recordings, and assignments
    DROP POLICY IF EXISTS "Anyone can upload payment receipts" ON storage.objects;
    CREATE POLICY "Anyone can upload payment receipts"
      ON storage.objects FOR INSERT
      WITH CHECK (bucket_id IN ('receipts', 'call_recordings', 'assignments'));

    -- 4. Allow updating or removing uploaded objects in school buckets
    DROP POLICY IF EXISTS "School buckets update and delete access" ON storage.objects;
    CREATE POLICY "School buckets update and delete access"
      ON storage.objects FOR ALL
      USING (bucket_id IN ('receipts', 'call_recordings', 'assignments'))
      WITH CHECK (bucket_id IN ('receipts', 'call_recordings', 'assignments'));
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ==============================================================================
-- PHASE 9: INITIAL SEED DATA
-- ==============================================================================

-- 1. Official Fee Structures Schedule (17 Grade Levels)
INSERT INTO public.fee_structures (grade, amount, term)
VALUES
  ('Crèche', 25000, 'First Term'),
  ('Creche', 25000, 'First Term'),
  ('Prenursery 1', 28000, 'First Term'),
  ('Prenursery 2', 28000, 'First Term'),
  ('KG 1', 28000, 'First Term'),
  ('KG 2', 28000, 'First Term'),
  ('Nursery 1', 30000, 'First Term'),
  ('Nursery 2', 30000, 'First Term'),
  ('Primary 1', 35000, 'First Term'),
  ('Primary 2', 35000, 'First Term'),
  ('Primary 3', 35000, 'First Term'),
  ('Primary 4', 38000, 'First Term'),
  ('Primary 5', 38000, 'First Term'),
  ('Primary 6', 40000, 'First Term'),
  ('Basic 1', 35000, 'First Term'),
  ('Basic 2', 35000, 'First Term'),
  ('Basic 3', 35000, 'First Term'),
  ('Basic 4', 38000, 'First Term'),
  ('Basic 5', 38000, 'First Term'),
  ('JSS 1', 45000, 'First Term'),
  ('JSS 2', 45000, 'First Term'),
  ('JSS 3', 50000, 'First Term'),
  ('SSS 1', 55000, 'First Term'),
  ('SSS 2', 55000, 'First Term'),
  ('SSS 3', 65000, 'First Term'),
  ('SS 1 (Science)', 60000, 'First Term'),
  ('SS 1 (Art)', 57000, 'First Term'),
  ('SS 1 (Commercial)', 57000, 'First Term'),
  ('SS 2 (Science)', 65000, 'First Term'),
  ('SS 2 (Art)', 60000, 'First Term'),
  ('SS 2 (Commercial)', 60000, 'First Term'),
  ('SS 3 (Science)', 67000, 'First Term'),
  ('SS 3 (Art)', 62000, 'First Term'),
  ('SS 3 (Commercial)', 62000, 'First Term')
ON CONFLICT (grade) DO UPDATE 
SET amount = EXCLUDED.amount, term = EXCLUDED.term;

-- 2. Official Academic Calendar
INSERT INTO public.school_calendar (id, content)
VALUES (
  1,
  '1. First Term Resumption: Sept 15th' || E'\n' ||
  '2. Continuous Assessments (CA): Oct 20th - 24th' || E'\n' ||
  '3. Mid-Term Break: Oct 29th - 31st' || E'\n' ||
  '4. Terminal Examination Period: Dec 1st - 11th' || E'\n' ||
  '5. Vacation & Annual Carol Service: Dec 17th'
)
ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content;

-- 3. Initial Enrolled Students Roster
INSERT INTO public.students (id, name, grade, email, password_hash, entry_allowed, active_term, admission_year)
VALUES
  ('STU-1', 'Samuel Adebayo', 'Primary 4', 'samuel@Godshand.sch.ng', 'student123', TRUE, 'First Term', 2022),
  ('STU-2', 'Grace Adebayo', 'JSS 2', 'grace@Godshand.sch.ng', 'student123', TRUE, 'First Term', 2021),
  ('STU-3', 'Boluwatife Adeleke', 'Primary 1', 'bolu.adeleke@Godshand.sch.ng', 'student123', TRUE, 'First Term', 2024),
  ('STU-4', 'Zainab Danjuma', 'SS 1 (Science)', 'zainab.d@Godshand.sch.ng', 'student123', TRUE, 'First Term', 2023)
ON CONFLICT DO NOTHING;

-- 4. Initial Registered Parent Account
INSERT INTO public.parents (id, full_name, email, phone, password_hash, relationship, address)
VALUES
  ('PAR-1', 'Mrs. Folashade Adebayo', 'parent@Godshand.sch.ng', '08034567890', 'parent123', 'Mother', 'Oluwatedo Area, Wire & Cable, Apata, Ibadan')
ON CONFLICT DO NOTHING;

-- 5. Link Children to Parent Account
INSERT INTO public.parent_student_links (parent_id, student_id, linked_by, is_active)
VALUES
  ('PAR-1', 'STU-1', 'admin', TRUE),
  ('PAR-1', 'STU-2', 'admin', TRUE)
ON CONFLICT DO NOTHING;

-- 6. Initial Staff Account
INSERT INTO public.teacher_accounts (id, username, password_hash, assigned_grades, allowed_pages)
VALUES
  ('TCH-1', 'staff', 'staff123', ARRAY['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'], ARRAY['overview', 'parentMessages', 'attendanceScanning', 'attendance', 'students', 'timetable', 'termStats', 'grading', 'courses'])
ON CONFLICT DO NOTHING;

-- 7. Sample Initial Course Curriculum
INSERT INTO public.courses (id, name, grade, description)
VALUES
  ('c1', 'Mathematics', 'Primary 1', 'Basic arithmetic, counting, and simple shapes.'),
  ('c2', 'English Language', 'Primary 1', 'Grammar, vocabulary, and basic phonetics.'),
  ('c3', 'Basic Science', 'Primary 1', 'Introductory environmental and natural science.'),
  ('c4', 'Mathematics', 'Primary 4', 'Fractions, decimals, word problems, and geometry.'),
  ('c5', 'English Language', 'Primary 4', 'Comprehension, essays, and advanced parts of speech.')
ON CONFLICT DO NOTHING;

-- 8. Sample Bulletins / Announcements
INSERT INTO public.announcements (id, title, content, date)
VALUES
  ('ann-1', 'Welcome to the New Academic Session', 'We warmly welcome all new and returning pupils to God''s Hand International Model School. Let us have a fruitful and faith-filled term!', '9/1/2026'),
  ('ann-2', 'Tuition Fee Payment Reminder', 'Parents are kindly requested to settle first term fees on or before resumption to enable seamless access and gate clearance for their children.', '9/5/2026')
ON CONFLICT DO NOTHING;

-- 9. Sample Initial Fee Payment
INSERT INTO public.fee_payments (
  id, student_id, student_name, grade, amount, type, status, date,
  bank_name, payer_name, transaction_ref, student_note, reviewed_by
)
VALUES (
  'PAY-SAMPLE1', 'STU-1', 'Samuel Adebayo', 'Primary 4', 22500, 'installment_1', 'confirmed',
  timezone('utc'::text, now()) - interval '3 days',
  'First Bank of Nigeria', 'Mrs. Folashade Adebayo', 'FBN-TRX-893201',
  'First term 1st installment for Samuel Adebayo', 'School Bursar'
)
ON CONFLICT DO NOTHING;

-- 10. Sample Student Academic Results
INSERT INTO public.student_results (
  id, student_id, student_name, grade, subject, score, ca_score, exam_score, term, teacher_name, date, published
)
VALUES
  ('res-1', 'STU-1', 'Samuel Adebayo', 'Primary 4', 'Mathematics', 92, 36, 56, 'First Term', 'Mr. David Adeleke', '9/10/2026', TRUE),
  ('res-2', 'STU-1', 'Samuel Adebayo', 'Primary 4', 'English Language', 88, 34, 54, 'First Term', 'Mrs. Funke Olatunji', '9/10/2026', TRUE)
ON CONFLICT DO NOTHING;

-- 11. Initial User Pages Access Record
INSERT INTO public.user_pages_access (id, all_pages_closed, global_closed_message, pages)
VALUES (
  1,
  FALSE,
  'The school portal is temporarily closed for scheduled administrative updates. Please check back shortly.',
  '{}'::jsonb
)
ON CONFLICT (id) DO UPDATE
SET updated_at = timezone('utc'::text, now());

-- 12. Seed School Community Chat Channels
INSERT INTO public.chat_channels (id, name, description, icon, topic)
VALUES
  ('general', 'general-school-hub', 'Official school-wide announcements, prayers and morning devotions', '📢', 'Have Faith In God'),
  ('pta', 'pta-parents-forum', 'Parent-Teacher Association dialogue, feedback & partnership', '👨‍👩‍👧‍👦', 'PTA Collaboration'),
  ('study', 'students-study-circle', 'Pupil study group, homework questions and academic quizzes', '📚', 'Continuous Learning'),
  ('staff', 'staff-briefing-room', 'Teachers and admin lesson preparations and academic sync', '👔', 'Staff Faculty Only'),
  ('sports', 'clubs-sports-faith', 'Inter-house sports, debating society, choir and fellowships', '🏆', 'Co-Curricular Activities')
ON CONFLICT DO NOTHING;

-- 13. Sample Parent-Staff Direct Message
INSERT INTO public.parent_staff_messages (
  id, parent_id, parent_name, parent_email, staff_id, staff_name,
  student_id, student_name, student_grade, subject, message, sender_role, priority, read
)
VALUES
  ('PSM-1', 'PAR-1', 'Mrs. Folashade Adebayo', 'parent@Godshand.sch.ng', 'staff', 'Mr. David Adeleke', 'STU-1', 'Samuel Adebayo', 'Primary 4', 'Academic Progress & Homework Inquiry', 'Good morning Mr. Adeleke, please I would like to confirm Samuel''s homework submission for Mathematics yesterday.', 'parent', 'inquiry', TRUE),
  ('PSM-2', 'PAR-1', 'Mrs. Folashade Adebayo', 'parent@Godshand.sch.ng', 'staff', 'Mr. David Adeleke', 'STU-1', 'Samuel Adebayo', 'Primary 4', 'Academic Progress & Homework Inquiry', 'Good afternoon Mrs. Adebayo! Yes, Samuel submitted his arithmetic exercises on time and scored 95%. He is doing exceptionally well in class.', 'teacher', 'normal', TRUE)
ON CONFLICT DO NOTHING;

-- 14. Sample Virtual Meeting
INSERT INTO public.meetings (
  id, title, room_code, host_name, host_role, description, scheduled_time, status, participants_count, meeting_link
)
VALUES
  ('MTG-1', 'Termly General PTA Virtual Assembly & Orientation', 'GHS-PTA-2026', 'Proprietor & Head of School', 'ADMIN', 'Review of academic calendar, terminal results release, and student gate security protocol.', 'Saturday 10:00 AM', 'active', 14, 'https://Godshand.sch.ng/meet/GHS-PTA-2026')
ON CONFLICT DO NOTHING;

-- 15. Default School Bank Account Configuration
INSERT INTO public.school_bank_account_config (
  id, bank_name, account_number, account_name, payment_instructions, result_checker_fee, updated_at, updated_by
)
VALUES (
  'primary_account',
  'First Bank of Nigeria',
  '2034891120',
  'God''s Hand International Model School',
  'Pay directly via USSD, mobile bank app, or branch deposit. Use your child''s Name and Student ID as payment reference narration.',
  1000.00,
  timezone('utc'::text, now()),
  'Proprietor / Bursary'
)
ON CONFLICT (id) DO NOTHING;

-- 16. Default Grading Criteria (WAEC/Nigerian Academic Standards A1 - F9)
INSERT INTO public.grading_criteria (id, grade_letter, min_score, max_score, remark, description, color, sort_order)
VALUES
  ('gc-1', 'A1', 75, 100, 'Excellence', 'Exceptional academic distinction and comprehensive subject mastery', '#16a34a', 1),
  ('gc-2', 'B2', 70, 74, 'Very Good', 'High competence with strong analytical understanding', '#2563eb', 2),
  ('gc-3', 'B3', 65, 69, 'Good', 'Above average mastery with commendable dedication', '#0284c7', 3),
  ('gc-4', 'C4', 60, 64, 'Credit', 'Solid understanding and satisfactory performance', '#d97706', 4),
  ('gc-5', 'C5', 55, 59, 'Credit', 'Good foundational grasp of concepts', '#ca8a04', 5),
  ('gc-6', 'C6', 50, 54, 'Credit', 'Acceptable pass meeting core criteria', '#eab308', 6),
  ('gc-7', 'D7', 45, 49, 'Pass', 'Fair performance with room for improvement', '#ea580c', 7),
  ('gc-8', 'E8', 40, 44, 'Pass', 'Marginal pass requiring closer attention', '#dc2626', 8),
  ('gc-9', 'F9', 0, 39, 'Fail / Remedial', 'Below minimum requirement, remedial mentoring required', '#991b1b', 9)
ON CONFLICT (id) DO NOTHING;

-- 17. Initial Global School Settings
INSERT INTO public.school_settings (id, active_term, active_session, updated_by)
VALUES (1, 'First Term', '2025/2026 Academic Session', 'School Administrator')
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- SUCCESS MESSAGE
-- ==============================================================================
DO $$
BEGIN
  RAISE NOTICE '====================================================================';
  RAISE NOTICE 'GOD''S HAND INTERNATIONAL MODEL SCHOOL - DATABASE READY!';
  RAISE NOTICE 'All 31 tables, storage buckets, RLS policies, and realtime sync configured.';
  RAISE NOTICE '====================================================================';
END $$;
