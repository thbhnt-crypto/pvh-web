ALTER TABLE youth_emulation_logs ADD COLUMN request_id UUID;
CREATE UNIQUE INDEX youth_emulation_request ON youth_emulation_logs(actor_id,request_id) WHERE request_id IS NOT NULL;
