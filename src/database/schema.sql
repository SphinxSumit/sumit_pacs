CREATE TABLE IF NOT EXISTS patients (
    patient_pk SERIAL PRIMARY KEY,
    patient_id VARCHAR(64) NOT NULL UNIQUE,
    patient_name VARCHAR(255) NOT NULL,
    patient_birth_date VARCHAR(16),
    patient_sex VARCHAR(16),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(patient_name);

CREATE TABLE IF NOT EXISTS studies (
    study_instance_uid VARCHAR(64) PRIMARY KEY,
    patient_pk INTEGER NOT NULL REFERENCES patients(patient_pk) ON DELETE CASCADE,
    study_id VARCHAR(64),
    accession_number VARCHAR(64),
    study_date VARCHAR(16),
    study_time VARCHAR(32),
    study_description VARCHAR(255),
    referring_physician_name VARCHAR(255),
    institution_name VARCHAR(255),
    modalities_in_study VARCHAR(64) DEFAULT '',
    num_study_series INTEGER DEFAULT 0,
    num_study_instances INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_studies_accession ON studies(accession_number);
CREATE INDEX IF NOT EXISTS idx_studies_date ON studies(study_date);

CREATE TABLE IF NOT EXISTS series (
    series_instance_uid VARCHAR(64) PRIMARY KEY,
    study_instance_uid VARCHAR(64) NOT NULL REFERENCES studies(study_instance_uid) ON DELETE CASCADE,
    series_number INTEGER,
    modality VARCHAR(16) NOT NULL,
    series_description VARCHAR(255),
    body_part_examined VARCHAR(64),
    protocol_name VARCHAR(255),
    station_name VARCHAR(64),
    num_series_instances INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_series_study_fk ON series(study_instance_uid);
CREATE INDEX IF NOT EXISTS idx_series_modality ON series(modality);

CREATE TABLE IF NOT EXISTS instances (
    sop_instance_uid VARCHAR(64) PRIMARY KEY,
    series_instance_uid VARCHAR(64) NOT NULL REFERENCES series(series_instance_uid) ON DELETE CASCADE,
    sop_class_uid VARCHAR(64) NOT NULL,
    instance_number INTEGER,
    transfer_syntax_uid VARCHAR(64) NOT NULL,
    image_rows INTEGER,
    image_columns INTEGER,
    bits_allocated INTEGER,
    number_of_frames INTEGER DEFAULT 1,
    was_uid_sanitized BOOLEAN DEFAULT FALSE,
    original_sop_uid VARCHAR(64),
    file_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_instances_series_fk ON instances(series_instance_uid);