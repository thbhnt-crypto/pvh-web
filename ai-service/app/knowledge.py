"""Only explicitly approved school knowledge enters this corpus. No student data reader."""
import base64
import hashlib
import io
import math
import os
import re
import uuid
import zipfile
from functools import lru_cache
from html.parser import HTMLParser

def connect_db():
    import psycopg
    if os.getenv('AI_DATABASE_URL'): return psycopg.connect(os.environ['AI_DATABASE_URL'], connect_timeout=3, options='-c statement_timeout=5000')
    return psycopg.connect(host=os.getenv('POSTGRES_HOST','localhost'),port=os.getenv('POSTGRES_PORT','5432'),dbname=os.getenv('POSTGRES_DB','thptphanvanhon'),user=os.getenv('POSTGRES_USER','postgres'),password=os.getenv('POSTGRES_PASSWORD',''),connect_timeout=3,options='-c statement_timeout=5000')

@lru_cache(maxsize=1)
def encoder():
    import torch
    from app.encoder_setup import verify_model
    from sentence_transformers import SentenceTransformer
    # Model acquisition is an explicit deployment step, never a request side effect.
    torch.set_num_threads(max(1, int(os.getenv('AI_ENCODER_THREADS', '1'))))
    return SentenceTransformer(str(verify_model()),
        device='cpu', local_files_only=True, trust_remote_code=False)

class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(); self.parts = []; self.hidden = 0
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'): self.hidden += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style'): self.hidden = max(0, self.hidden - 1)
        self.parts.append('\n')
    def handle_data(self, data):
        if not self.hidden: self.parts.append(data)

def extract(data: bytes, mime: str) -> str:
    if len(data) > 10 * 1024 * 1024: raise ValueError('Document exceeds 10 MB')
    if mime == 'application/pdf':
        from pypdf import PdfReader
        pdf = PdfReader(io.BytesIO(data))
        if pdf.is_encrypted or len(pdf.pages) > 200: raise ValueError('Encrypted or oversized PDF')
        text = '\n'.join(page.extract_text() or '' for page in pdf.pages)
    elif mime == 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if len(archive.infolist()) > 2000 or sum(i.file_size for i in archive.infolist()) > 30 * 1024 * 1024:
                raise ValueError('DOCX expanded size exceeds limit')
        from docx import Document
        doc = Document(io.BytesIO(data))
        text = '\n'.join([p.text for p in doc.paragraphs] + [' | '.join(c.text for c in row.cells) for table in doc.tables for row in table.rows])
    elif mime == 'text/html':
        parser = VisibleText(); parser.feed(data.decode('utf-8', errors='strict')); text = '\n'.join(parser.parts)
    elif mime == 'text/plain':
        text = data.decode('utf-8', errors='strict')
    else: raise ValueError('Unsupported knowledge format')
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text).strip()
    if not text: raise ValueError('No extractable text; scanned files require reviewed OCR outside this pipeline')
    if len(text) > 1_000_000: raise ValueError('Extracted text exceeds limit')
    return text

def chunks(text, tokenizer, size=192, overlap=32):
    if not 0 <= overlap < size <= 254: raise ValueError('Invalid token chunk size')
    ids = tokenizer.encode(text, add_special_tokens=False)
    if len(ids) > 100_000: raise ValueError('Document exceeds token limit')
    result = []
    for start in range(0, len(ids), size - overlap):
        piece = ids[start:start + size]
        result.append((tokenizer.decode(piece, skip_special_tokens=True), len(piece)))
        if start + size >= len(ids): break
    return result

def vector_literal(values):
    vector = [float(v) for v in values]
    if len(vector) != 384 or any(not math.isfinite(v) for v in vector): raise ValueError('Invalid embedding')
    return '[' + ','.join(str(v) for v in vector) + ']'

def ingest(source_id: int, revision: int, encoded: str, mime: str, *, job):
    from app.worker import require_lease, complete
    text = extract(base64.b64decode(encoded, validate=True), mime)
    model = encoder(); pieces = chunks(text, model.tokenizer, size=min(192, model.max_seq_length - 2))
    vectors = model.encode([p[0] for p in pieces], batch_size=8, normalize_embeddings=True, show_progress_bar=False)
    with connect_db() as conn:
        row = conn.execute('select enabled,revision from knowledge_sources where id=%s for update', (source_id,)).fetchone()
        require_lease(conn, job)
        if row != (True, revision):
            complete(conn, job, 'STALE')
            return {'status': 'STALE'}
        conn.execute('delete from knowledge_chunks where source_id=%s', (source_id,))
        for ordinal, ((piece, count), vector) in enumerate(zip(pieces, vectors, strict=True)):
            conn.execute('insert into knowledge_chunks(id,source_id,revision,ordinal,content,embedding,token_count,content_sha256) values(%s,%s,%s,%s,%s,%s::vector,%s,%s)',
                (uuid.uuid4(), source_id, revision, ordinal, piece, vector_literal(vector), count, hashlib.sha256(piece.encode()).hexdigest()))
        conn.execute("update knowledge_sources set ingest_status='READY',ingest_error=null where id=%s", (source_id,))
        complete(conn, job, 'DONE')
    return {'status': 'READY', 'chunks': len(pieces)}

def bm25(query, documents):
    from app.chatbot_policy import normalize
    terms = re.findall(r'\w+', normalize(query)); tokens = [re.findall(r'\w+', normalize(text)) for text in documents]
    if not tokens: return []
    avg = sum(map(len, tokens)) / len(tokens) or 1
    scores = []
    for words in tokens:
        score = 0.0
        for term in set(terms):
            tf = words.count(term); df = sum(term in t for t in tokens)
            score += math.log(1 + (len(tokens) - df + .5) / (df + .5)) * tf * 2.2 / (tf + 1.2 * (.25 + .75 * len(words) / avg))
        scores.append(score)
    return scores

def rrf(*rankings, limit=20):
    scores = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking, 1): scores[item] = scores.get(item, 0) + 1 / (60 + rank)
    return sorted(scores, key=lambda item: (-scores[item], str(item)))[:limit]

def retrieve(query):
    from app.chatbot_policy import relevant, terms, normalize
    vector = vector_literal(encoder().encode([query], normalize_embeddings=True, show_progress_bar=False)[0])
    with connect_db() as conn:
        dense = conn.execute("select c.id,c.content,c.embedding <-> %s::vector as distance from knowledge_chunks c join knowledge_sources s on s.id=c.source_id where s.enabled and s.revision=c.revision and s.ingest_status='READY' order by distance limit 60", (vector,)).fetchall()
        lexical = conn.execute("select c.id,c.content from knowledge_chunks c join knowledge_sources s on s.id=c.source_id where s.enabled and s.revision=c.revision and s.ingest_status='READY' and to_tsvector('simple',c.content) @@ plainto_tsquery('simple',%s) limit 200", (query,)).fetchall()
    dense = [r for r in dense if relevant(query, r[1], r[2])]
    lexical = [r for r in lexical if relevant(query, r[1])]
    candidates = {r[0]: r[1] for r in dense + lexical}
    scores = bm25(' '.join(sorted(terms(query))), list(candidates.values()))
    keyword = [chunk for chunk, score in sorted(zip(candidates, scores), key=lambda pair: -pair[1]) if score > 0]
    # BM25 reranks a bounded lexical candidate set; corpus-wide BM25 can replace this at larger scale.
    ranked = rrf([r[0] for r in dense], keyword)
    phrase = ' '.join(re.findall(r'[a-z0-9]+', normalize(query)))
    exact = {chunk for chunk, text in candidates.items() if len(terms(query)) >= 3 and (' '+phrase+' ') in (' '+' '.join(re.findall(r'[a-z0-9]+', normalize(text)))+' ')}
    ranked.sort(key=lambda chunk: chunk not in exact)
    return [str(i) for i in ranked]
