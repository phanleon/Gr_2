PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 1. Users (Strictly created by SERVER_ADMIN)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('SERVER_ADMIN', 'ROOM_OWNER', 'CLIENT')),
    department TEXT,
    is_active INTEGER DEFAULT 1,
    two_factor_secret TEXT,
    two_factor_enabled INTEGER DEFAULT 0,
    two_factor_recovery_codes TEXT DEFAULT '[]',
    provisioned_password TEXT,
    ultra_id TEXT UNIQUE,
    ultra_pass TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Rooms (Created by SERVER_ADMIN or ROOM_OWNER)
CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    room_code TEXT UNIQUE NOT NULL,
    room_name TEXT NOT NULL,
    room_password_hash TEXT NOT NULL,
    owner_id TEXT NOT NULL REFERENCES users(id),
    is_global INTEGER DEFAULT 0,
    provisioned_password TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Dual-Lock Room Permissions (Whitelist ACL + Moderation State)
CREATE TABLE IF NOT EXISTS room_permissions (
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('ALLOWED', 'PENDING', 'KICKED')),
    is_muted INTEGER DEFAULT 0,
    can_ssh INTEGER DEFAULT 0,
    granted_by TEXT REFERENCES users(id),
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (room_id, user_id)
);

-- 4. Scoped Department Feed & Global Broadcast Posts
CREATE TABLE IF NOT EXISTS feed_posts (
    id TEXT PRIMARY KEY,
    room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE, -- NULL = Global Channel
    author_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    media_files TEXT DEFAULT '[]', -- JSON array of local file paths
    ai_summary TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4b. Post Comments
CREATE TABLE IF NOT EXISTS post_comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. Direct & Room Messages
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE, -- NULL if 1-on-1 DM
    sender_id TEXT NOT NULL REFERENCES users(id),
    receiver_id TEXT REFERENCES users(id),               -- Populated if 1-on-1 DM
    content TEXT,
    file_metadata TEXT,                                  -- JSON: { name, size, path, sha256 }
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5b. Message Emoji Reactions
CREATE TABLE IF NOT EXISTS message_reactions (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name TEXT NOT NULL,
    emoji TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(message_id, user_id, emoji)
);

-- 6. Zero-Trust SSH Sessions & Command Audit Logs
CREATE TABLE IF NOT EXISTS ssh_command_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    operator_id TEXT NOT NULL REFERENCES users(id),
    target_client_id TEXT NOT NULL REFERENCES users(id),
    room_id TEXT REFERENCES rooms(id),
    command_text TEXT NOT NULL,
    was_blocked INTEGER DEFAULT 0,
    risk_level TEXT DEFAULT 'LOW' CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. System-Wide Immutable Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT REFERENCES users(id),
    actor_username TEXT,
    actor_role TEXT,
    action_type TEXT NOT NULL,
    target_details TEXT NOT NULL, -- JSON payload
    ip_address TEXT,
    risk_level TEXT DEFAULT 'LOW',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. Company Events & Scheduled Video Meetings
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    event_date DATETIME NOT NULL,
    location_room_id TEXT REFERENCES rooms(id), -- NULL = Toàn công ty / Online
    creator_id TEXT NOT NULL REFERENCES users(id),
    category TEXT DEFAULT 'EVENT' CHECK (category IN ('EVENT', 'MEETING', 'DEADLINE', 'CELEBRATION')),
    is_important INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 9. In-App Notifications & Alerts
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT DEFAULT 'INFO' CHECK (type IN ('INFO', 'EVENT', 'POST', 'CHAT', 'SECURITY', 'SYSTEM')),
    link_view TEXT DEFAULT 'feed',
    link_id TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 10. Interactive Feed Polls & Voting
CREATE TABLE IF NOT EXISTS post_polls (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    options TEXT NOT NULL, -- JSON array of strings
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS poll_votes (
    poll_id TEXT NOT NULL REFERENCES post_polls(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    option_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (poll_id, user_id)
);

-- 11. Internal Approval & Proposal Workflows
CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY,
    requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approver_id TEXT REFERENCES users(id),
    room_id TEXT REFERENCES rooms(id),
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('EQUIPMENT', 'ACCESS_GRANT', 'LEAVE', 'BUDGET', 'OTHER')),
    content TEXT NOT NULL,
    priority TEXT DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'URGENT')),
    status TEXT DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    feedback TEXT,
    decided_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. Project Task Board & Agile Kanban
CREATE TABLE IF NOT EXISTS project_tasks (
    id TEXT PRIMARY KEY,
    room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE,
    creator_id TEXT NOT NULL REFERENCES users(id),
    assignee_id TEXT REFERENCES users(id),
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status TEXT DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'REVIEW', 'DONE')),
    due_date DATETIME,
    completed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. Remote Attendance & Work Shift Records
CREATE TABLE IF NOT EXISTS attendance_records (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    check_in_time DATETIME NOT NULL,
    check_out_time DATETIME,
    work_date TEXT NOT NULL,
    status TEXT DEFAULT 'ON_TIME' CHECK (status IN ('ON_TIME', 'LATE', 'EARLY_LEAVE', 'OVERTIME')),
    work_duration_minutes INTEGER DEFAULT 0,
    check_in_ip TEXT,
    notes TEXT,
    verification_method TEXT DEFAULT 'MANUAL',
    face_verified INTEGER DEFAULT 0,
    face_confidence REAL DEFAULT 0,
    liveness_passed INTEGER DEFAULT 0,
    check_in_photo_url TEXT,
    check_out_photo_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13b. Biometric Face ID Profiles (128-D Deep Learning Descriptors)
CREATE TABLE IF NOT EXISTS user_face_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    descriptors_json TEXT NOT NULL,
    reference_photo_url TEXT,
    is_locked INTEGER DEFAULT 1,
    enrolled_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 14. Enterprise Shared Secrets & Password Vault
CREATE TABLE IF NOT EXISTS shared_vault_items (
    id TEXT PRIMARY KEY,
    room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE, -- NULL = Toàn công ty / Admin
    creator_id TEXT NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    category TEXT DEFAULT 'CREDENTIAL' CHECK (category IN ('CREDENTIAL', 'API_KEY', 'SERVER_ACCESS', 'LICENSE', 'NOTE')),
    username_or_key TEXT,
    secret_value TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 15. Executive Productivity Reports & AI Digests
CREATE TABLE IF NOT EXISTS executive_reports (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_title TEXT NOT NULL,
    period_type TEXT DEFAULT 'WEEKLY' CHECK (period_type IN ('DAILY', 'WEEKLY', 'MONTHLY')),
    metrics_json TEXT NOT NULL,
    ai_analysis TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 16. Collaborative Whiteboard Boards & Meeting Canvas Snapshots
CREATE TABLE IF NOT EXISTS whiteboard_snapshots (
    id TEXT PRIMARY KEY,
    room_id TEXT REFERENCES rooms(id) ON DELETE CASCADE,
    creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    canvas_data TEXT NOT NULL,
    thumbnail_url TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 17. IT Hardware Assets & Company Equipment
CREATE TABLE IF NOT EXISTS it_assets (
    id TEXT PRIMARY KEY,
    asset_tag TEXT UNIQUE NOT NULL,
    asset_name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('LAPTOP', 'MONITOR', 'WORKSTATION', 'PERIPHERAL', 'NETWORK', 'OTHER')),
    serial_number TEXT,
    assigned_to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'IN_USE' CHECK (status IN ('AVAILABLE', 'IN_USE', 'MAINTENANCE', 'RETIRED')),
    purchase_date TEXT,
    specs_info TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 18. Software Licenses & Digital Keys
CREATE TABLE IF NOT EXISTS software_licenses (
    id TEXT PRIMARY KEY,
    software_name TEXT NOT NULL,
    license_type TEXT DEFAULT 'PER_SEAT' CHECK (license_type IN ('PER_SEAT', 'SITE_LICENSE', 'SUBSCRIPTION', 'LIFETIME')),
    license_key TEXT NOT NULL,
    total_seats INTEGER DEFAULT 1,
    assigned_seats INTEGER DEFAULT 0,
    expiry_date TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 19. Internal Knowledge Base Articles & SOP Guides
CREATE TABLE IF NOT EXISTS wiki_articles (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL CHECK (category IN ('ONBOARDING', 'SECURITY', 'TECH_SOP', 'HR_POLICY', 'GENERAL')),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_pinned INTEGER DEFAULT 0,
    view_count INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);






-- 20. Real-time Room Polls & Voting (Phase 17)
CREATE TABLE IF NOT EXISTS room_polls (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]',
    is_anonymous INTEGER DEFAULT 0,
    allow_multiple INTEGER DEFAULT 0,
    is_closed INTEGER DEFAULT 0,
    expires_at DATETIME,
    closed_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS room_poll_votes (
    poll_id TEXT NOT NULL REFERENCES room_polls(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    option_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (poll_id, user_id, option_index)
);

CREATE INDEX IF NOT EXISTS idx_room_polls_room ON room_polls(room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_room_poll_votes_poll ON room_poll_votes(poll_id);
