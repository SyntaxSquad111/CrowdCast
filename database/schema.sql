-- ============================================================
-- Science Express — Module 1 Database Schema
-- Compatible with: PostgreSQL 14+
-- ============================================================

-- --------------------------------------------------------
-- SLOTS
-- A time slot on a specific date that visitors can book.
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS slots (
  id           SERIAL PRIMARY KEY,
  date         DATE        NOT NULL,
  start_time   TIME        NOT NULL,
  end_time     TIME        NOT NULL,
  capacity     INTEGER     NOT NULL CHECK (capacity > 0),
  booked_count INTEGER     NOT NULL DEFAULT 0 CHECK (booked_count >= 0),
  status       VARCHAR(20) NOT NULL DEFAULT 'available'
                 CHECK (status IN ('available', 'almost_full', 'full', 'closed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT slots_end_after_start CHECK (end_time > start_time),
  CONSTRAINT slots_booked_lte_capacity CHECK (booked_count <= capacity),
  UNIQUE (date, start_time)
);

-- --------------------------------------------------------
-- VISITORS
-- Individual visitor profiles (reused across bookings).
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitors (
  id         SERIAL PRIMARY KEY,
  full_name  VARCHAR(120) NOT NULL,
  email      VARCHAR(254) NOT NULL,
  mobile     VARCHAR(15)  NOT NULL,
  age_group  VARCHAR(20)  NOT NULL DEFAULT 'adult'
               CHECK (age_group IN ('child', 'adult', 'senior')),
  city       VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  UNIQUE (email)
);

-- --------------------------------------------------------
-- SCHOOL_GROUPS
-- One record per school group booking registration.
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_groups (
  id               SERIAL PRIMARY KEY,
  coordinator_name VARCHAR(120) NOT NULL,
  school_name      VARCHAR(200) NOT NULL,
  school_email     VARCHAR(254) NOT NULL,
  school_phone     VARCHAR(15)  NOT NULL,
  city             VARCHAR(100) NOT NULL,
  student_count    INTEGER      NOT NULL CHECK (student_count > 0),
  staff_count      INTEGER      NOT NULL DEFAULT 1 CHECK (staff_count >= 1),
  notes            TEXT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------
-- BOOKINGS
-- The central record linking a visitor/school group to a slot.
-- Future modules (entry tracking, ML) reference booking IDs.
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id                SERIAL PRIMARY KEY,
  booking_ref       VARCHAR(16) NOT NULL UNIQUE,   -- e.g. SE-250825-A3F7
  booking_type      VARCHAR(10) NOT NULL
                      CHECK (booking_type IN ('individual', 'school')),
  visitor_id        INTEGER REFERENCES visitors(id) ON DELETE SET NULL,
  school_group_id   INTEGER REFERENCES school_groups(id) ON DELETE SET NULL,
  slot_id           INTEGER NOT NULL REFERENCES slots(id),
  visitor_count     INTEGER NOT NULL CHECK (visitor_count > 0),
  status            VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                      CHECK (status IN ('pending', 'confirmed', 'cancelled', 'rescheduled', 'completed')),
  confirmation_code VARCHAR(16) UNIQUE,             -- set on confirmation; used for QR
  booked_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Ensure exactly one of visitor_id or school_group_id is set
  CONSTRAINT bookings_exactly_one_owner CHECK (
    (visitor_id IS NOT NULL AND school_group_id IS NULL) OR
    (visitor_id IS NULL AND school_group_id IS NOT NULL)
  )
);

-- --------------------------------------------------------
-- INDEXES
-- --------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_slots_date ON slots (date);
CREATE INDEX IF NOT EXISTS idx_bookings_slot_id ON bookings (slot_id);
CREATE INDEX IF NOT EXISTS idx_bookings_visitor_id ON bookings (visitor_id);
CREATE INDEX IF NOT EXISTS idx_bookings_school_group_id ON bookings (school_group_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);

-- --------------------------------------------------------
-- FUNCTION: auto-update updated_at on bookings
-- --------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER bookings_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
