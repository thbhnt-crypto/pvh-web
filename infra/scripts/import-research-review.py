"""Import an independently reviewed CSV; blank/unapproved rows cannot become training data."""
import argparse
import csv
import hashlib
import json
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'ai-service'))
from app.research.dataset import validate


def export(review, output):
    with review.open(encoding='utf-8-sig', newline='') as stream:
        rows = list(csv.DictReader(stream))
    labeled, ood = [], []
    for row in rows:
        if row['decision'].strip().upper() != 'APPROVE' or not row['reviewer'].strip():
            raise ValueError(f"Independent approval is missing: {row['id']}")
        if row['reviewer'].strip().casefold() in {'codex', 'codex-generated-draft', 'agy', 'assistant'}:
            raise ValueError('Draft author cannot be its independent reviewer')
        reviewed_at = datetime.fromisoformat(row['reviewedAt'].replace('Z', '+00:00'))
        if reviewed_at.tzinfo is None:
            raise ValueError('Review timestamp needs a timezone')
        sample = {key: row[key].strip() for key in ('id', 'groupId', 'label', 'text', 'reviewer')}
        sample.update(reviewed=True, reviewedAt=reviewed_at.isoformat(), reviewNotes=row.get('notes', '').strip())
        (ood if sample['label'] == 'OOD' else labeled).append(sample)
    validate(labeled, ood)
    output.mkdir(parents=True, exist_ok=False)
    for name, samples in [('labeled-reviewed.json', labeled), ('ood-reviewed.json', ood)]:
        (output / name).write_text(json.dumps(samples, ensure_ascii=False, indent=2), encoding='utf-8')
    (output / 'review-provenance.json').write_text(json.dumps({'inputCsvSha256': hashlib.sha256(review.read_bytes()).hexdigest(),
        'reviewers': sorted({r['reviewer'] for r in labeled + ood}), 'counts': {'labeled': len(labeled), 'ood': len(ood)}}, indent=2), encoding='utf-8')
    print('Reviewed data exported. This validates the supplied review record; it does not certify reviewer identity or model quality.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--review', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    export(args.review, args.output)
