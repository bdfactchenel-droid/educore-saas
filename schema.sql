-- =========================================================
-- EduCore SaaS — Unified Production Database Schema (D1)
-- Supports: Multi-Tenant, Multi-Session (School & College),
-- BD Board Exams, Academic Hub, Campus, Portals, AI & Branding
-- =========================================================

-- 1. PLATFORM & TENANTS
CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subdomain TEXT UNIQUE NOT NULL,
    custom_domain TEXT DEFAULT '',
    eiin TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    principal_name TEXT DEFAULT '',
    principal_msg TEXT DEFAULT 'Welcome to our institution.',
    motto TEXT DEFAULT 'Quality Education & Moral Excellence',
    brand_color TEXT DEFAULT '#68246D',
    logo_svg TEXT DEFAULT '',
    features_json TEXT DEFAULT '{}',
    grading_rules_json TEXT DEFAULT '',
    optional_subject_rule TEXT DEFAULT 'bonus',
    plan_name TEXT DEFAULT 'Pro Monthly',
    monthly_fee INTEGER DEFAULT 2500,
    subscription_status TEXT DEFAULT 'active',
    expires_at TEXT NOT NULL,
    sms_balance INTEGER DEFAULT 1000,
    result_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS branches (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    is_main INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_branches_tenant ON branches(tenant_id);

-- Multi-Session for School + College (e.g. 2026, 2025-2026, 2026-2027 active together)
CREATE TABLE IF NOT EXISTS academic_sessions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    session_name TEXT NOT NULL,
    wing TEXT DEFAULT 'all',          -- 'school' | 'college' | 'all'
    status TEXT DEFAULT 'active',     -- 'active' | 'admission_open' | 'archived'
    is_current INTEGER DEFAULT 0,     -- primary default session
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sessions_tenant ON academic_sessions(tenant_id, status);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    tenant_id TEXT,
    branch_id TEXT DEFAULT 'main',
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    last_login_at TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id, role);

-- 2. STUDENTS, PHOTOS & MULTI-YEAR ENROLLMENT
CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    branch_id TEXT DEFAULT 'main',
    student_uid TEXT NOT NULL,
    admission_no TEXT DEFAULT '',
    reg_no TEXT DEFAULT '',
    name TEXT NOT NULL,
    name_bn TEXT DEFAULT '',
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'A',
    shift TEXT DEFAULT 'Day',
    group_name TEXT DEFAULT 'General',
    roll INTEGER NOT NULL,
    session_year TEXT DEFAULT '2026',
    gender TEXT DEFAULT 'Male',
    dob TEXT DEFAULT '',
    admission_date TEXT DEFAULT '',
    religion TEXT DEFAULT 'Islam',
    category TEXT DEFAULT 'General',
    nationality TEXT DEFAULT 'Bangladeshi',
    blood_group TEXT DEFAULT 'N/A',
    birth_reg_no TEXT DEFAULT '',
    father_name TEXT DEFAULT '',
    father_name_bn TEXT DEFAULT '',
    father_nid TEXT DEFAULT '',
    father_dob TEXT DEFAULT '',
    father_occupation TEXT DEFAULT '',
    father_occupation_bn TEXT DEFAULT '',
    father_phone TEXT DEFAULT '',
    father_income INTEGER DEFAULT 0,
    mother_name TEXT DEFAULT '',
    mother_name_bn TEXT DEFAULT '',
    mother_nid TEXT DEFAULT '',
    mother_dob TEXT DEFAULT '',
    mother_occupation TEXT DEFAULT '',
    mother_occupation_bn TEXT DEFAULT '',
    mother_phone TEXT DEFAULT '',
    mother_income INTEGER DEFAULT 0,
    guardian_name TEXT DEFAULT '',
    guardian_phone TEXT NOT NULL,
    emergency_phone TEXT DEFAULT '',
    guardian_income INTEGER DEFAULT 0,
    present_address TEXT DEFAULT '',
    permanent_address TEXT DEFAULT '',
    village_bn TEXT DEFAULT '',
    post_office_bn TEXT DEFAULT '',
    upazila TEXT DEFAULT '',
    district TEXT DEFAULT '',
    previous_institution TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    status TEXT DEFAULT 'Active',
    is_deleted INTEGER DEFAULT 0,
    delete_reason TEXT DEFAULT '',
    deleted_at TEXT,
    deleted_by TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_students_tenant_active ON students(tenant_id, is_deleted, status, session_year, class_name, roll);
CREATE INDEX IF NOT EXISTS idx_students_uid ON students(tenant_id, student_uid);

CREATE TABLE IF NOT EXISTS student_photos (
    student_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    photo_data TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_student_photos_tenant ON student_photos(tenant_id);

CREATE TABLE IF NOT EXISTS student_id_counters (
    tenant_id TEXT NOT NULL,
    session_year TEXT NOT NULL,
    last_seq INTEGER DEFAULT 0,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tenant_id, session_year)
);

CREATE TABLE IF NOT EXISTS student_enrollments (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_code TEXT NOT NULL,
    session_year TEXT NOT NULL,
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'A',
    group_name TEXT DEFAULT 'General',
    roll_no INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Active',
    promoted_from_id TEXT DEFAULT '',
    snapshot_json TEXT DEFAULT '{}',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_year_code ON student_enrollments(tenant_id, session_year, student_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_enroll_tenant_student_year ON student_enrollments(tenant_id, student_id, session_year);
CREATE INDEX IF NOT EXISTS idx_enroll_lookup ON student_enrollments(tenant_id, session_year, class_name, status);

CREATE TABLE IF NOT EXISTS student_auto_backups (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    backup_date TEXT NOT NULL,
    trigger_type TEXT NOT NULL,
    student_count INTEGER DEFAULT 0,
    snapshot_json TEXT NOT NULL,
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_std_backups_tenant ON student_auto_backups(tenant_id, backup_date);

CREATE TABLE IF NOT EXISTS print_batches (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    batch_type TEXT NOT NULL,
    serial_prefix TEXT NOT NULL,
    filters_json TEXT DEFAULT '{}',
    item_count INTEGER DEFAULT 0,
    generated_by TEXT,
    generated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admit_card_settings (
    tenant_id TEXT PRIMARY KEY,
    instructions TEXT DEFAULT '',
    show_subjects INTEGER DEFAULT 1,
    show_photo INTEGER DEFAULT 1,
    show_qr INTEGER DEFAULT 1,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 3. ADMISSIONS, ATTENDANCE, DIARY & ACCOUNTS
CREATE TABLE IF NOT EXISTS admissions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    target_class TEXT NOT NULL,
    session_year TEXT DEFAULT '',
    guardian_phone TEXT NOT NULL,
    previous_school TEXT DEFAULT '',
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_admissions_tenant ON admissions(tenant_id, status);

CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    session_year TEXT DEFAULT '',
    att_date TEXT NOT NULL,
    status TEXT NOT NULL,
    source TEXT DEFAULT 'Manual',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(tenant_id, att_date, class_name);
CREATE INDEX IF NOT EXISTS idx_attendance_uid ON attendance(tenant_id, student_uid);

CREATE TABLE IF NOT EXISTS diaries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    session_year TEXT DEFAULT '',
    subject TEXT NOT NULL,
    homework TEXT NOT NULL,
    diary_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_diaries_tenant ON diaries(tenant_id, class_name, diary_date);

CREATE TABLE IF NOT EXISTS fee_invoices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    receipt_no TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT DEFAULT '',
    session_year TEXT DEFAULT '',
    fee_month TEXT NOT NULL,
    amount INTEGER NOT NULL,
    payment_method TEXT DEFAULT 'Cash',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_fees_tenant ON fee_invoices(tenant_id, student_uid);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entry_type TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT DEFAULT '',
    amount INTEGER NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ledger_tenant ON ledger_entries(tenant_id, entry_type, entry_date);

CREATE TABLE IF NOT EXISTS inventory_items (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    category TEXT DEFAULT '',
    quantity INTEGER DEFAULT 0,
    unit_price INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 4. BD BOARD EXAMINATION & RESULT ENGINE
CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_name TEXT NOT NULL,
    exam_type TEXT DEFAULT 'Annual Examination',
    session_year TEXT DEFAULT '2026',
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'All',
    start_date TEXT DEFAULT '',
    is_locked INTEGER DEFAULT 0,
    is_published INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_exams_lookup ON exams(tenant_id, session_year, class_name);

CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_code TEXT DEFAULT '',
    subject_name TEXT NOT NULL,
    subject_type TEXT DEFAULT 'Compulsory',
    full_marks INTEGER DEFAULT 100,
    pass_marks INTEGER DEFAULT 33,
    written_max INTEGER DEFAULT 70,
    mcq_max INTEGER DEFAULT 30,
    practical_max INTEGER DEFAULT 0,
    viva_max INTEGER DEFAULT 0,
    teacher_id TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_marks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_id TEXT DEFAULT '',
    exam_name TEXT NOT NULL,
    session_year TEXT DEFAULT '2026',
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'A',
    roll INTEGER NOT NULL,
    student_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    written_marks INTEGER DEFAULT 0,
    mcq_marks INTEGER DEFAULT 0,
    practical_marks INTEGER DEFAULT 0,
    viva_marks INTEGER DEFAULT 0,
    obtained_marks INTEGER NOT NULL,
    full_marks INTEGER DEFAULT 100,
    grade TEXT NOT NULL,
    gpa REAL NOT NULL,
    is_absent INTEGER DEFAULT 0,
    is_exempted INTEGER DEFAULT 0,
    is_draft INTEGER DEFAULT 0,
    is_locked INTEGER DEFAULT 0,
    entered_by TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_legacy_marks ON exam_marks(tenant_id, class_name, roll);

CREATE TABLE IF NOT EXISTS examination_rule_profiles (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    profile_name TEXT NOT NULL,
    rule_source TEXT DEFAULT 'Board',
    separate_component_pass INTEGER DEFAULT 1,
    paper_passing_mode TEXT DEFAULT 'combined',
    absent_result_mode TEXT DEFAULT 'A',
    allow_negative_marks INTEGER DEFAULT 0,
    enable_fourth_subject INTEGER DEFAULT 1,
    is_default INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subject_grade_profiles (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    profile_name TEXT NOT NULL,
    board_name TEXT DEFAULT 'Bangladesh Education Board',
    session_year TEXT DEFAULT '2026',
    scale_json TEXT NOT NULL,
    is_default INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fourth_subject_rules (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    rule_name TEXT NOT NULL,
    bonus_threshold_gpa REAL DEFAULT 2.0,
    max_gpa_limit REAL DEFAULT 5.0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_mark_structures (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    group_name TEXT DEFAULT 'All',
    subject_name TEXT NOT NULL,
    subject_code TEXT DEFAULT '',
    total_full_marks REAL DEFAULT 100,
    total_pass_marks REAL DEFAULT 33,
    is_two_paper INTEGER DEFAULT 0,
    passing_mode TEXT DEFAULT 'combined',
    subject_role TEXT DEFAULT 'compulsory',
    rule_profile_id TEXT DEFAULT '',
    grade_profile_id TEXT DEFAULT '',
    serial_no INTEGER DEFAULT 1,
    merge_code TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_mark_struct ON exam_mark_structures(tenant_id, class_name);

CREATE TABLE IF NOT EXISTS exam_papers (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    paper_no INTEGER DEFAULT 1,
    paper_name TEXT NOT NULL,
    full_marks REAL DEFAULT 100,
    pass_marks REAL DEFAULT 33
);
CREATE INDEX IF NOT EXISTS idx_exam_papers_struct ON exam_papers(tenant_id, structure_id);

CREATE TABLE IF NOT EXISTS mark_components (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    component_key TEXT NOT NULL,
    component_label TEXT NOT NULL,
    full_marks REAL DEFAULT 70,
    pass_marks REAL DEFAULT 23,
    is_required INTEGER DEFAULT 1,
    allow_negative INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_mark_comps_paper ON mark_components(tenant_id, paper_id);

CREATE TABLE IF NOT EXISTS component_pass_rules (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    component_key TEXT NOT NULL,
    min_pass_marks REAL DEFAULT 0,
    is_required INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS paper_combination_rules (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    component_key TEXT NOT NULL,
    combined_full_marks REAL DEFAULT 0,
    combined_pass_marks REAL DEFAULT 0,
    absent_policy TEXT DEFAULT 'absent_if_any'
);

CREATE TABLE IF NOT EXISTS subject_mark_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    session_year TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    roll INTEGER NOT NULL,
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'A',
    group_name TEXT DEFAULT 'General',
    structure_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    attendance_status TEXT DEFAULT 'Present',
    total_obtained REAL DEFAULT 0,
    is_draft INTEGER DEFAULT 0,
    is_locked INTEGER DEFAULT 0,
    entered_by TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sme_lookup ON subject_mark_entries(tenant_id, exam_id, paper_id, student_id);

CREATE TABLE IF NOT EXISTS component_mark_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entry_id TEXT NOT NULL,
    component_key TEXT NOT NULL,
    marks_obtained REAL DEFAULT 0,
    component_status TEXT DEFAULT 'Present'
);
CREATE INDEX IF NOT EXISTS idx_cme_entry ON component_mark_entries(entry_id);

CREATE TABLE IF NOT EXISTS subject_result_records (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    total_obtained REAL DEFAULT 0,
    total_full REAL DEFAULT 100,
    grade TEXT DEFAULT 'F',
    gpa REAL DEFAULT 0,
    result_status TEXT DEFAULT 'Fail',
    fail_reason TEXT DEFAULT '',
    components_json TEXT DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_srr_lookup ON subject_result_records(tenant_id, exam_id, student_id);

CREATE TABLE IF NOT EXISTS combined_subject_results (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    combined_components_json TEXT DEFAULT '{}',
    total_obtained REAL DEFAULT 0,
    total_full REAL DEFAULT 200,
    grade TEXT DEFAULT 'F',
    gpa REAL DEFAULT 0,
    result_status TEXT DEFAULT 'Fail',
    fail_reason TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_csr_lookup ON combined_subject_results(tenant_id, exam_id, student_id);

CREATE TABLE IF NOT EXISTS mark_modification_history (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    structure_id TEXT NOT NULL,
    paper_id TEXT NOT NULL,
    previous_marks_json TEXT DEFAULT '{}',
    updated_marks_json TEXT DEFAULT '{}',
    modified_by TEXT DEFAULT '',
    correction_reason TEXT DEFAULT '',
    approval_status TEXT DEFAULT 'Pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_report_permissions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    exam_name TEXT NOT NULL,
    session_year TEXT NOT NULL,
    is_allowed INTEGER DEFAULT 1,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_erp_perm ON exam_report_permissions(tenant_id, class_name, exam_name, session_year);

CREATE TABLE IF NOT EXISTS grand_final_configs (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    session_year TEXT NOT NULL,
    grand_name TEXT NOT NULL,
    exam_weights_json TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS grand_final_results (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    config_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    session_year TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    roll INTEGER NOT NULL,
    student_name TEXT NOT NULL,
    group_name TEXT DEFAULT 'General',
    section TEXT DEFAULT 'A',
    subjects_json TEXT NOT NULL,
    total_marks REAL DEFAULT 0,
    final_gpa REAL DEFAULT 0,
    letter_grade TEXT DEFAULT 'F',
    merit_position INTEGER DEFAULT 0,
    status TEXT DEFAULT 'Fail',
    processed_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_grand_res ON grand_final_results(tenant_id, config_id);

CREATE TABLE IF NOT EXISTS master_subjects (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    subject_code TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_master_subj_tenant ON master_subjects(tenant_id);

CREATE TABLE IF NOT EXISTS exam_short_codes (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    code_key TEXT NOT NULL,
    code_label TEXT NOT NULL,
    default_full INTEGER DEFAULT 70,
    default_pass INTEGER DEFAULT 23,
    sort_order INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS student_fourth_subjects (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    session_year TEXT NOT NULL,
    student_id TEXT NOT NULL,
    subject_name TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_fourth_subj ON student_fourth_subjects(tenant_id, session_year, class_name);

-- 5. ACADEMIC HUB (QUESTION BANK, ONLINE EXAM, LMS, CERTIFICATES)
CREATE TABLE IF NOT EXISTS question_bank (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    chapter TEXT DEFAULT '',
    topic TEXT DEFAULT '',
    q_type TEXT NOT NULL,
    difficulty TEXT DEFAULT 'Medium',
    question_text TEXT NOT NULL,
    options_json TEXT DEFAULT '[]',
    correct_answer TEXT DEFAULT '',
    marks REAL DEFAULT 1,
    tags TEXT DEFAULT '',
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_qbank_tenant ON question_bank(tenant_id, class_name, subject_name);

CREATE TABLE IF NOT EXISTS question_papers (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    exam_type TEXT DEFAULT 'Written & MCQ',
    duration_min INTEGER DEFAULT 60,
    total_marks REAL DEFAULT 0,
    question_ids_json TEXT NOT NULL,
    created_by TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS online_exams (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    duration_min INTEGER DEFAULT 30,
    question_ids_json TEXT NOT NULL,
    randomize INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS online_exam_attempts (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    online_exam_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    roll INTEGER DEFAULT 0,
    answers_json TEXT DEFAULT '{}',
    score REAL DEFAULT 0,
    total_marks REAL DEFAULT 0,
    submitted_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lms_courses (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    teacher_name TEXT DEFAULT '',
    description TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lms_materials (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    chapter TEXT DEFAULT '',
    material_type TEXT NOT NULL,
    title TEXT NOT NULL,
    url_or_content TEXT NOT NULL,
    schedule_time TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lms_assignments (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    due_date TEXT DEFAULT '',
    max_marks REAL DEFAULT 10,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lms_submissions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    assignment_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_name TEXT NOT NULL,
    answer_text TEXT DEFAULT '',
    file_url TEXT DEFAULT '',
    obtained_marks REAL DEFAULT 0,
    feedback TEXT DEFAULT '',
    status TEXT DEFAULT 'Submitted',
    submitted_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS certificates (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    serial_no TEXT DEFAULT '',
    cert_code TEXT UNIQUE NOT NULL,
    cert_type TEXT NOT NULL,
    student_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    roll INTEGER DEFAULT 0,
    issue_date TEXT NOT NULL,
    extra_json TEXT DEFAULT '{}',
    issued_by TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_certs_tenant ON certificates(tenant_id, student_uid);

-- 6. CAMPUS (LIBRARY, TRANSPORT, HOSTEL)
CREATE TABLE IF NOT EXISTS library_books (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    isbn TEXT DEFAULT '',
    title TEXT NOT NULL,
    author TEXT DEFAULT '',
    category TEXT DEFAULT 'Academic',
    shelf TEXT DEFAULT '',
    total_copies INTEGER DEFAULT 1,
    available_copies INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS library_issues (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    book_title TEXT NOT NULL,
    student_id TEXT DEFAULT '',
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    issue_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    return_date TEXT DEFAULT '',
    fine_amount REAL DEFAULT 0,
    status TEXT DEFAULT 'Issued',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_lib_issues ON library_issues(tenant_id, status, due_date);

CREATE TABLE IF NOT EXISTS transport_routes (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    route_name TEXT NOT NULL,
    vehicle_no TEXT NOT NULL,
    driver_name TEXT DEFAULT '',
    driver_phone TEXT DEFAULT '',
    stops_text TEXT DEFAULT '',
    monthly_fee REAL DEFAULT 0,
    capacity INTEGER DEFAULT 40,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transport_allocations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    route_id TEXT NOT NULL,
    route_name TEXT NOT NULL,
    student_id TEXT DEFAULT '',
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT DEFAULT '',
    pickup_stop TEXT DEFAULT '',
    monthly_fee REAL DEFAULT 0,
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hostel_buildings (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    hostel_name TEXT NOT NULL,
    hostel_type TEXT DEFAULT 'Boys',
    warden_name TEXT DEFAULT '',
    warden_phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hostel_rooms (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    hostel_id TEXT NOT NULL,
    hostel_name TEXT NOT NULL,
    room_no TEXT NOT NULL,
    capacity INTEGER DEFAULT 4,
    occupied_beds INTEGER DEFAULT 0,
    monthly_fee REAL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hostel_allocations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    hostel_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    hostel_name TEXT NOT NULL,
    room_no TEXT NOT NULL,
    student_id TEXT DEFAULT '',
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT DEFAULT '',
    bed_no TEXT DEFAULT '',
    monthly_fee REAL DEFAULT 0,
    check_in_date TEXT NOT NULL,
    status TEXT DEFAULT 'Active',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 7. SETTINGS PRO, HR, CMS, PORTALS, AI & BRANDING
CREATE TABLE IF NOT EXISTS master_classes (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    numeric_code TEXT DEFAULT '',
    wing TEXT DEFAULT 'school',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS master_sections (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, section_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_shifts (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, shift_name TEXT NOT NULL, start_time TEXT DEFAULT '', end_time TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_groups (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, group_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_categories (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, category_name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_designations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL, department TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_departments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS master_periods (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, period_name TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, is_break INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS class_teachers (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, section_name TEXT DEFAULT 'A', teacher_name TEXT NOT NULL, phone TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS academic_calendar (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL, event_type TEXT DEFAULT 'Academic', start_date TEXT NOT NULL, end_date TEXT DEFAULT '', description TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS report_signatures (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_title TEXT NOT NULL, signer_name TEXT NOT NULL, sig_label TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS fee_structures (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, class_name TEXT NOT NULL, fee_head TEXT NOT NULL, amount INTEGER NOT NULL, frequency TEXT DEFAULT 'Monthly', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS role_permissions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_name TEXT NOT NULL, permissions_json TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sms_logs (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, target_group TEXT NOT NULL, message TEXT NOT NULL, recipient_count INTEGER DEFAULT 0, sent_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS communications (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, channel TEXT DEFAULT 'SMS', audience TEXT DEFAULT '', title TEXT DEFAULT '', message TEXT NOT NULL, sent_count INTEGER DEFAULT 0, sent_by TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE IF NOT EXISTS routines (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    day_name TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    subject TEXT NOT NULL,
    teacher_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    designation TEXT NOT NULL,
    phone TEXT DEFAULT '',
    basic_salary INTEGER DEFAULT 0,
    last_paid_month TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    published_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_notices_tenant ON notices(tenant_id, published_date);

CREATE TABLE IF NOT EXISTS portal_links (
    user_id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    role TEXT NOT NULL,
    student_id TEXT DEFAULT '',
    student_uid TEXT DEFAULT '',
    teacher_name TEXT DEFAULT '',
    class_name TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_settings (
    tenant_id TEXT PRIMARY KEY,
    provider TEXT DEFAULT 'workers_ai',
    model_name TEXT DEFAULT '@cf/zai-org/glm-4.7-flash',
    api_key TEXT DEFAULT '',
    custom_persona TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_chat_history (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    engine_used TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ai_chat ON ai_chat_history(tenant_id, user_id);

CREATE TABLE IF NOT EXISTS tenant_branding (
    tenant_id TEXT PRIMARY KEY,
    logo_data TEXT DEFAULT '',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS brand_signatures (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    role_key TEXT NOT NULL,
    signer_name TEXT DEFAULT '',
    sig_data TEXT NOT NULL,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_brand_sig_unique ON brand_signatures(tenant_id, role_key);

CREATE TABLE IF NOT EXISTS custom_modules (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    module_name TEXT NOT NULL,
    fields_csv TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS custom_records (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    module_id TEXT NOT NULL,
    data_json TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS custom_web_blocks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    tenant_name TEXT DEFAULT '',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    reply TEXT DEFAULT '',
    status TEXT DEFAULT 'Open',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS master_backups (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    record_count INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    tenant_id TEXT,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_tenant ON audit_logs(tenant_id);
