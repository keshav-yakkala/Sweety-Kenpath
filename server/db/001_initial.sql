CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
    email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND length(email) <= 254),
    password_hash text NOT NULL CHECK (password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$'),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    token_hash text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON sessions (expires_at);

-- The enum order also defines the display order. Four possible slots and a
-- unique (owner, day, slot) make a fifth reading impossible, even under races.
CREATE TYPE reading_slot AS ENUM (
    'Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'
);
CREATE TABLE readings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_date date NOT NULL CHECK (reading_date >= DATE '0001-01-01'),
    slot reading_slot NOT NULL,
    -- A cast to integer would silently round a fractional SQL input.
    value numeric NOT NULL CHECK (value BETWEEN 40 AND 600 AND value = trunc(value)),
    CONSTRAINT readings_per_slot UNIQUE (user_id, reading_date, slot)
);

-- A write-time check keeps the calendar rule independent of the connection's timezone.
CREATE FUNCTION reject_future_date() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.reading_date > (statement_timestamp() AT TIME ZONE 'Asia/Kolkata')::date THEN
        RAISE EXCEPTION 'Date cannot be in the future.'
            USING ERRCODE = '23514', CONSTRAINT = 'reading_date_in_future';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER enforce_reading_date BEFORE INSERT OR UPDATE ON readings
    FOR EACH ROW EXECUTE FUNCTION reject_future_date();
