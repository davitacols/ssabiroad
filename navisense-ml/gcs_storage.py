"""
Google Cloud Storage helper for NaviSense — the single place object I/O lives,
replacing the retired boto3/S3 layer.

Auth uses Application Default Credentials:
  - On Cloud Run: the runtime service account (no key file in env).
  - Locally:      GOOGLE_APPLICATION_CREDENTIALS (a service-account key file path).

Config (env):
  GCS_BUCKET            default bucket for training images (e.g. pic2nav-ml)
  ML_ARTIFACTS_BUCKET   optional override bucket for model checkpoints (defaults to GCS_BUCKET)
  GCS_PUBLIC_OBJECTS    "true" to also make uploaded objects public-readable

Objects are private by default: the service reads them through the SDK with its
service account, so training images never need to be world-readable.
"""

from __future__ import annotations

import os
from typing import List, Optional

try:
    from google.cloud import storage
except ModuleNotFoundError:  # keep import-time safe where the lib isn't installed
    storage = None  # type: ignore

_GCS_HOST = "https://storage.googleapis.com"
_client = None


def _project() -> Optional[str]:
    return (
        os.getenv("GCS_PROJECT")
        or os.getenv("GOOGLE_CLOUD_PROJECT")
        or os.getenv("GCP_PROJECT")
        or os.getenv("GCLOUD_PROJECT")
    )


def get_client():
    """Lazy singleton storage.Client using ADC. Returns None if the lib is absent."""
    global _client
    if storage is None:
        return None
    if _client is None:
        project = _project()
        _client = storage.Client(project=project) if project else storage.Client()
    return _client


def is_available() -> bool:
    return get_client() is not None


def default_bucket() -> str:
    name = os.getenv("GCS_BUCKET")
    if not name:
        raise RuntimeError("GCS_BUCKET is not configured")
    return name


def artifacts_bucket() -> str:
    return os.getenv("ML_ARTIFACTS_BUCKET") or default_bucket()


def public_url(key: str, bucket: Optional[str] = None) -> str:
    return f"{_GCS_HOST}/{bucket or default_bucket()}/{key}"


def resolve_key(url_or_key: str, bucket: Optional[str] = None) -> str:
    """Map a GCS URL (path- or virtual-hosted style) or gs:// URI back to an object key.
    A bare key is returned unchanged."""
    value = (url_or_key or "").strip()
    if value.startswith("gs://"):
        rest = value[len("gs://"):]
        return rest.split("/", 1)[1] if "/" in rest else rest
    if value.startswith(f"{_GCS_HOST}/"):
        rest = value[len(_GCS_HOST) + 1:]  # bucket/key...
        return rest.split("/", 1)[1] if "/" in rest else rest
    if ".storage.googleapis.com/" in value:  # https://BUCKET.storage.googleapis.com/key
        return value.split(".storage.googleapis.com/", 1)[-1]
    return value


def upload_bytes(
    key: str,
    data: bytes,
    content_type: Optional[str] = None,
    bucket: Optional[str] = None,
    public: Optional[bool] = None,
) -> str:
    """Upload bytes to gs://<bucket>/<key> and return its https URL."""
    client = get_client()
    if client is None:
        raise RuntimeError("google-cloud-storage is not installed")
    bucket_name = bucket or default_bucket()
    blob = client.bucket(bucket_name).blob(key)
    blob.upload_from_string(data, content_type=content_type or "application/octet-stream")
    if public is None:
        public = os.getenv("GCS_PUBLIC_OBJECTS", "").strip().lower() in {"1", "true", "yes"}
    if public:
        try:
            blob.make_public()  # no-ops under uniform bucket-level access
        except Exception:
            pass
    return public_url(key, bucket_name)


def download_bytes(url_or_key: str, bucket: Optional[str] = None) -> bytes:
    """Download an object addressed by URL, gs:// URI, or bare key."""
    client = get_client()
    if client is None:
        raise RuntimeError("google-cloud-storage is not installed")
    bucket_name = bucket or default_bucket()
    return client.bucket(bucket_name).blob(resolve_key(url_or_key, bucket_name)).download_as_bytes()


def list_keys(prefix: str = "", bucket: Optional[str] = None, limit: int = 100) -> List[str]:
    client = get_client()
    if client is None:
        return []
    bucket_name = bucket or default_bucket()
    out: List[str] = []
    for blob in client.list_blobs(bucket_name, prefix=prefix or None):
        out.append(blob.name)
        if len(out) >= limit:
            break
    return out
