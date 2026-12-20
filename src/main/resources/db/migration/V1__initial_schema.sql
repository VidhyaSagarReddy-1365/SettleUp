-- ============================================================================
-- SettleUp Initial PostgreSQL Schema (V1)
-- Defines the 8 core tables: users, expense_groups, group_members,
-- group_invitations, expenses, expense_splits, settlements, notifications.
-- ============================================================================

-- 1. Users table: stores registered accounts and BCrypt password hashes
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Expense groups table: named expense_groups to avoid SQL keyword conflicts
CREATE TABLE expense_groups (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    category VARCHAR(30) NOT NULL,
    created_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived BOOLEAN NOT NULL DEFAULT FALSE
);

-- 3. Group members table: tracks membership, role (ADMIN/MEMBER), and active flag
CREATE TABLE group_members (
    id BIGSERIAL PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES expense_groups(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    role VARCHAR(20) NOT NULL,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_group_members_group_user UNIQUE (group_id, user_id)
);

-- 4. Group invitations table: tracks pending and resolved group invites
CREATE TABLE group_invitations (
    id BIGSERIAL PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES expense_groups(id),
    invited_by BIGINT NOT NULL REFERENCES users(id),
    invited_user_id BIGINT NOT NULL REFERENCES users(id),
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMP
);

-- 5. Expenses table: records shared expenses with soft deletion support
CREATE TABLE expenses (
    id BIGSERIAL PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES expense_groups(id),
    title VARCHAR(150) NOT NULL,
    description VARCHAR(500),
    amount NUMERIC(12, 2) NOT NULL,
    category VARCHAR(30) NOT NULL,
    paid_by BIGINT NOT NULL REFERENCES users(id),
    created_by BIGINT NOT NULL REFERENCES users(id),
    split_type VARCHAR(20) NOT NULL,
    expense_date DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- 6. Expense splits table: stores each participant's calculated share
CREATE TABLE expense_splits (
    id BIGSERIAL PRIMARY KEY,
    expense_id BIGINT NOT NULL REFERENCES expenses(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    share_amount NUMERIC(12, 2) NOT NULL,
    percentage NUMERIC(5, 2),
    CONSTRAINT uq_expense_splits_expense_user UNIQUE (expense_id, user_id)
);

-- 7. Settlements table: tracks direct payments between group members
CREATE TABLE settlements (
    id BIGSERIAL PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES expense_groups(id),
    sender_id BIGINT NOT NULL REFERENCES users(id),
    receiver_id BIGINT NOT NULL REFERENCES users(id),
    amount NUMERIC(12, 2) NOT NULL,
    payment_method VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL,
    note VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP
);

-- 8. Notifications table: delivers in-app alerts for invitations, expenses, and settlements
CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    type VARCHAR(50) NOT NULL,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL,
    reference_id BIGINT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Performance indexes for frequent lookups
CREATE INDEX idx_group_members_user_active ON group_members (user_id, active);
CREATE INDEX idx_group_invitations_invited_user_status ON group_invitations (invited_user_id, status);
CREATE INDEX idx_group_invitations_group_status ON group_invitations (group_id, status);
CREATE INDEX idx_expenses_group_deleted ON expenses (group_id, deleted);
CREATE INDEX idx_expense_splits_user_id ON expense_splits (user_id);
CREATE INDEX idx_settlements_group_status ON settlements (group_id, status);
CREATE INDEX idx_notifications_user_read_created ON notifications (user_id, is_read, created_at DESC);
