-- Preserve existing billing event ids and append a non-personal event label.
ALTER TABLE saas_billing_events ADD COLUMN event_type text
  CHECK (event_type IS NULL OR char_length(event_type) <= 100);
