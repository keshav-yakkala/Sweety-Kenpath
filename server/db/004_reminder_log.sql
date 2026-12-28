CREATE TABLE reminder_log (
    patient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reminder_day date NOT NULL,
    reading_count smallint NOT NULL CHECK (reading_count BETWEEN 0 AND 3),
    logged_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (patient_id, reminder_day)
);
CREATE INDEX readings_on_day ON readings(reading_date, user_id);
