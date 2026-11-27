-- Read-only PostgreSQL queries. Do not export personal academic tables into chatbot knowledge.
BEGIN READ ONLY;

SELECT current_database() AS database_name,
       (SELECT extversion FROM pg_extension WHERE extname = 'vector') AS vector_extension;

SELECT s.id, s.source_type, s.source_id AS original_id, s.revision,
       s.title, s.enabled, s.ingest_status, COUNT(c.id) AS chunks
FROM knowledge_sources s
LEFT JOIN knowledge_chunks c ON c.source_id = s.id AND c.revision = s.revision
GROUP BY s.id
ORDER BY s.id;

SELECT p.slug, s.id AS knowledge_source_id, s.revision, s.enabled,
       s.ingest_status, COUNT(c.id) AS chunks
FROM content_posts p
JOIN knowledge_sources s ON s.source_type = 'CONTENT' AND s.source_id = p.id
LEFT JOIN knowledge_chunks c ON c.source_id = s.id AND c.revision = s.revision
WHERE p.slug LIKE 'chatbot-demo-v1-%'
GROUP BY p.slug, s.id
ORDER BY p.slug;

SELECT c.source_id, COUNT(*) AS chunks,
       MIN(vector_dims(c.embedding)) AS min_dimensions,
       MAX(vector_dims(c.embedding)) AS max_dimensions
FROM knowledge_chunks c
GROUP BY c.source_id ORDER BY c.source_id;

SELECT status, COUNT(*) AS jobs FROM ai_ingestion_jobs GROUP BY status ORDER BY status;
COMMIT;
