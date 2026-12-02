DO $payments$
DECLARE schema_name text;
BEGIN
  FOREACH schema_name IN ARRAY ARRAY[current_schema(), current_schema() || '_simulation'] LOOP
    EXECUTE format('ALTER TABLE %I.organizations
      ADD COLUMN embedded_payments boolean NOT NULL DEFAULT false,
      ADD CONSTRAINT embedded_payments_account CHECK (
        NOT embedded_payments OR (merchant_account_id IS NOT NULL AND NOT uses_platform_payments)
      )', schema_name);
  END LOOP;
END $payments$;
