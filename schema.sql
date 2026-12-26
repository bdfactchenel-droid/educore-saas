CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    subdomain TEXT UNIQUE NOT NULL,
    eiin TEXT,
    phone TEXT,
    address TEXT,
    principal_name TEXT,
    principal_msg TEXT DEFAULT 'Welcome to our institution.',
    motto TEXT DEFAULT 'Quality Education & Moral Excellence',
    plan_name TEXT DEFAULT 'Pro Monthly',
    monthly_fee INTEGER DEFAULT 2500,
    subscription_status TEXT DEFAULT 'active',
    expires_at TEXT NOT NULL,
    sms_balance INTEGER DEFAULT 1000,
    result_published INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    tenant_id TEXT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    section TEXT DEFAULT 'A',
    shift TEXT DEFAULT 'Day',
    group_name TEXT DEFAULT 'General',
    roll INTEGER NOT NULL,
    guardian_phone TEXT NOT NULL,
    blood_group TEXT DEFAULT 'N/A',
    session_year TEXT DEFAULT '2026',
    is_deleted INTEGER DEFAULT 0,
    deleted_at TEXT,
    deleted_by TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_students_tenant ON students(tenant_id, is_deleted);

CREATE TABLE IF NOT EXISTS admissions (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    target_class TEXT NOT NULL,
    guardian_phone TEXT NOT NULL,
    previous_school TEXT,
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    att_date TEXT NOT NULL,
    status TEXT NOT NULL,
    source TEXT DEFAULT 'Manual',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS diaries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    homework TEXT NOT NULL,
    diary_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fee_invoices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    receipt_no TEXT NOT NULL,
    student_uid TEXT NOT NULL,
    student_name TEXT NOT NULL,
    class_name TEXT,
    fee_month TEXT NOT NULL,
    amount INTEGER NOT NULL,
    payment_method TEXT DEFAULT 'Cash',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    entry_type TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    amount INTEGER NOT NULL,
    entry_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_items (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    item_name TEXT NOT NULL,
    category TEXT,
    quantity INTEGER DEFAULT 0,
    unit_price INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_marks (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    exam_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    roll INTEGER NOT NULL,
    student_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    obtained_marks INTEGER NOT NULL,
    full_marks INTEGER DEFAULT 100,
    grade TEXT NOT NULL,
    gpa REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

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
    phone TEXT,
    basic_salary INTEGER DEFAULT 0,
    last_paid_month TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    title TEXT NOT NULL,
    published_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    tenant_name TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    reply TEXT,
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
    details TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
