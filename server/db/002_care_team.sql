-- Role changes and assignments are administrative DB operations. Signup always uses the default.
ALTER TABLE users ADD COLUMN role text NOT NULL DEFAULT 'patient'
    CHECK (role IN ('patient', 'doctor'));
ALTER TABLE users ADD CONSTRAINT users_id_role UNIQUE (id, role);

CREATE TABLE doctor_patients (
    doctor_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    doctor_role text GENERATED ALWAYS AS ('doctor'::text) STORED,
    patient_role text GENERATED ALWAYS AS ('patient'::text) STORED,
    PRIMARY KEY (doctor_id, patient_id),
    FOREIGN KEY (doctor_id, doctor_role) REFERENCES users(id, role) ON DELETE CASCADE,
    FOREIGN KEY (patient_id, patient_role) REFERENCES users(id, role) ON DELETE CASCADE
);
CREATE INDEX patient_doctors ON doctor_patients(patient_id);
