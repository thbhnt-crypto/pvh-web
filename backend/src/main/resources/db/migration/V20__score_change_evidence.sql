ALTER TABLE score_change_requests ADD COLUMN evidence_file_id UUID REFERENCES stored_files(id);
CREATE INDEX idx_score_change_evidence ON score_change_requests(evidence_file_id) WHERE evidence_file_id IS NOT NULL;
