-- Change the cache generation atomically with every committed write, including imports.
ALTER TABLE users ADD COLUMN report_revision bigint NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN demo_fixture boolean NOT NULL DEFAULT false;

CREATE FUNCTION advance_report_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        UPDATE users SET report_revision=report_revision+1 WHERE id=OLD.user_id;
    END IF;
    IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.user_id <> NEW.user_id) THEN
        UPDATE users SET report_revision=report_revision+1 WHERE id=NEW.user_id;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER readings_changed AFTER INSERT OR UPDATE OR DELETE ON readings
    FOR EACH ROW EXECUTE FUNCTION advance_report_revision();
