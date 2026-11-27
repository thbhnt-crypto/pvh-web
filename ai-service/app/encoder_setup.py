"""Explicit, pinned encoder installation; serving never downloads model files."""
import argparse
import hashlib
import json
import os
from pathlib import Path

MODEL_ID = 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
MODEL_REVISION = 'e8f8c211226b894fcb81acc59f3b34ba3efd5f42'
WEIGHTS_SHA256 = 'eaa086f0ffee582aeb45b36e34cdd1fe2d6de2bef61f8a559a1bbc9bd955917b'
FILES = (
    '1_Pooling/config.json', 'config.json', 'config_sentence_transformers.json',
    'model.safetensors', 'modules.json', 'sentence_bert_config.json',
    'sentencepiece.bpe.model', 'special_tokens_map.json', 'tokenizer.json',
    'tokenizer_config.json', 'README.md',
)


def model_directory():
    return Path(os.getenv('AI_ENCODER_DIR') or
                Path(__file__).resolve().parents[1] / 'models' / 'multilingual-minilm').resolve()


def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def verify_model(*, hashes=True):
    root = model_directory()
    try:
        manifest = json.loads((root / 'encoder-manifest.json').read_text(encoding='utf-8'))
        if manifest['model'] != MODEL_ID or manifest['revision'] != MODEL_REVISION:
            raise ValueError('Encoder revision mismatch')
        if set(manifest['files']) != set(FILES):
            raise ValueError('Encoder file manifest mismatch')
        if manifest['files']['model.safetensors']['sha256'] != WEIGHTS_SHA256:
            raise ValueError('Encoder weight fingerprint mismatch')
        for name, info in manifest['files'].items():
            path = root / name
            if not path.is_file() or path.stat().st_size != info['bytes']:
                raise ValueError(f'Encoder file missing or incomplete: {name}')
            if hashes and sha256(path) != info['sha256']:
                raise ValueError(f'Encoder file checksum mismatch: {name}')
    except (OSError, KeyError, TypeError, ValueError) as exc:
        raise RuntimeError('Local encoder is not prepared. Run python -m app.encoder_setup first.') from exc
    return root


def prepare():
    from huggingface_hub import snapshot_download
    root = model_directory()
    snapshot_download(MODEL_ID, revision=MODEL_REVISION, local_dir=str(root),
                      allow_patterns=list(FILES), max_workers=2)
    manifest = {'model': MODEL_ID, 'revision': MODEL_REVISION, 'dimensions': 384,
                'files': {name: {'bytes': (root / name).stat().st_size,
                                 'sha256': sha256(root / name)} for name in FILES}}
    if manifest['files']['model.safetensors']['sha256'] != WEIGHTS_SHA256:
        raise RuntimeError('Downloaded weights do not match the pinned model')
    target = root / 'encoder-manifest.json'
    temporary = target.with_suffix('.tmp')
    temporary.write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    temporary.replace(target)
    print(json.dumps({'status': 'prepared', 'directory': str(root), 'revision': MODEL_REVISION}))


def check():
    import numpy as np
    from app.knowledge import encoder
    vectors = encoder().encode(['Thủ tục mượn sách ở thư viện', 'Lịch học môn Toán'],
                               normalize_embeddings=True, show_progress_bar=False)
    if vectors.shape != (2, 384) or not np.isfinite(vectors).all() or np.allclose(vectors[0], vectors[1]):
        raise RuntimeError('Encoder failed its local inference check')
    print(json.dumps({'status': 'inference_ok', 'dimensions': 384, 'revision': MODEL_REVISION}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Offline checksum and inference check; no download')
    args = parser.parse_args()
    check() if args.check else prepare()
