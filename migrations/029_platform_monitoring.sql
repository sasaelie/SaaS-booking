CREATE TABLE operational_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES organizations(id),
 status text NOT NULL CHECK(status IN ('RUNNING','SUCCEEDED','FAILED')),
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 completed integer NOT NULL DEFAULT 0 CHECK(completed>=0),
 deferred integer NOT NULL DEFAULT 0 CHECK(deferred>=0)
);
CREATE INDEX idx_operational_runs_started ON operational_runs(started_at DESC,id DESC);
CREATE TABLE operational_alert_settings (
 id integer PRIMARY KEY CHECK(id=1), organization_id uuid REFERENCES organizations(id),
 enabled boolean NOT NULL DEFAULT false, email text NOT NULL,
 updated_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE operational_alert_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES organizations(id),
 alert_key text NOT NULL UNIQUE,
 status text NOT NULL CHECK(status IN ('CLAIMED','SENT','FAILED')),
 message_id text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_operational_alert_deliveries_created ON operational_alert_deliveries(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_monitoring_jobs_created ON outbox_jobs(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_monitoring_audit_created ON platform_audit(created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_monitoring_bookings_confirmed ON bookings(confirmed_at DESC,id DESC)
 WHERE payment_mode='STRIPE' AND confirmed_at IS NOT NULL;
DO $$
DECLARE relation text; target_role text;
BEGIN
 FOREACH relation IN ARRAY ARRAY['operational_runs','operational_alert_settings','operational_alert_deliveries'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',relation);
  EXECUTE format('REVOKE ALL ON %I FROM PUBLIC',relation);
  FOREACH target_role IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF EXISTS(SELECT FROM pg_roles WHERE rolname=target_role) THEN
    EXECUTE format('REVOKE ALL ON %I FROM %I',relation,target_role);
   END IF;
  END LOOP;
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='booking_backend') THEN
   EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON %I TO booking_backend',relation);
   EXECUTE format('CREATE POLICY booking_backend ON %I TO booking_backend USING (true) WITH CHECK (true)',relation);
  END IF;
 END LOOP;
END $$;
