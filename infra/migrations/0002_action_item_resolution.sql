ALTER TABLE action_items
  ADD COLUMN resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN resolution_note TEXT;
