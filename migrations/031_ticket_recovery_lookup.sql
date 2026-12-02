-- Bound public recovery lookups to an indexed, normalized mailbox.
CREATE INDEX IF NOT EXISTS idx_bookings_recovery_email
  ON bookings(lower(email)) WHERE anonymized_at IS NULL AND status='CONFIRMED';
