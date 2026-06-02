import crypto from 'crypto';
import fs from 'fs';
import { GoogleAuth } from 'google-auth-library';

const STORAGE_UPLOAD_SCOPE = ['https://www.googleapis.com/auth/devstorage.read_write'];

type GoogleCredentialSource =
  | { credentials: Record<string, unknown>; sourceLabel: string }
  | { keyFile: string; sourceLabel: string };

export interface GoogleCloudStorageUploadConfigSummary {
  available: boolean;
  bucketConfigured: boolean;
  publicBaseUrl: string | null;
  sourceLabel: string | null;
}

function parseJsonCredentialValue(value: string): Record<string, unknown> {
  // Strip wrapping quotes, then parse the JSON directly. The private_key field's
  // \n escapes are valid JSON and parse into real newlines — do NOT pre-replace
  // them, which would inject raw control characters and break JSON.parse.
  const trimmed = value.trim().replace(/^['"]|['"]$/g, '');
  let credentials: Record<string, any>;
  try {
    credentials = JSON.parse(trimmed);
  } catch {
    // Tolerate base64-encoded JSON as well.
    credentials = JSON.parse(
      trimmed.startsWith('{') ? trimmed : Buffer.from(trimmed, 'base64').toString('utf8'),
    );
  }
  if (typeof credentials.private_key === 'string') {
    credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
  }
  return credentials;
}

function resolveGoogleCredentialSource(logErrors: boolean): GoogleCredentialSource {
  const base64Credentials = process.env.GCLOUD_CREDENTIALS;
  if (base64Credentials) {
    try {
      return {
        credentials: JSON.parse(Buffer.from(base64Credentials, 'base64').toString('utf8')),
        sourceLabel: 'GCLOUD_CREDENTIALS',
      };
    } catch (error) {
      if (logErrors) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('Failed to parse GCLOUD_CREDENTIALS for Cloud Storage upload:', message);
      }
    }
  }

  const inlineCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  if (inlineCredentials) {
    try {
      return {
        credentials: parseJsonCredentialValue(inlineCredentials),
        sourceLabel: 'GOOGLE_APPLICATION_CREDENTIALS_JSON',
      };
    } catch (error) {
      if (logErrors) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(
          'Failed to parse GOOGLE_APPLICATION_CREDENTIALS_JSON for Cloud Storage upload:',
          message,
        );
      }
    }
  }

  const keyFile = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (keyFile) {
    if (!fs.existsSync(keyFile)) {
      throw new Error(`Google credentials file not found at: ${keyFile}`);
    }

    return {
      keyFile,
      sourceLabel: 'GOOGLE_APPLICATION_CREDENTIALS',
    };
  }

  throw new Error(
    'Google Cloud Storage credentials not configured. Set GCLOUD_CREDENTIALS, GOOGLE_APPLICATION_CREDENTIALS_JSON, or GOOGLE_APPLICATION_CREDENTIALS.',
  );
}

function getGoogleCredentialSource(): GoogleCredentialSource {
  return resolveGoogleCredentialSource(true);
}

function getBucketName(): string {
  const bucketName =
    process.env.GOOGLE_CLOUD_STORAGE_BUCKET?.trim() ||
    process.env.GCS_BUCKET_NAME?.trim();

  if (!bucketName) {
    throw new Error(
      'Google Cloud Storage bucket not configured. Set GOOGLE_CLOUD_STORAGE_BUCKET or GCS_BUCKET_NAME.',
    );
  }

  return bucketName;
}

function getUploadPrefix(): string {
  return (
    process.env.GOOGLE_CLOUD_STORAGE_UPLOAD_PREFIX?.trim() ||
    process.env.GCS_UPLOAD_PREFIX?.trim() ||
    'recognitions'
  ).replace(/^\/+|\/+$/g, '');
}

function shouldSetPublicAcl(): boolean {
  return process.env.GOOGLE_CLOUD_STORAGE_PUBLIC_OBJECTS === 'true';
}

function buildPublicObjectUrl(bucketName: string, objectName: string): string {
  const explicitBaseUrl = process.env.GOOGLE_CLOUD_STORAGE_PUBLIC_BASE_URL?.trim();
  const encodedPath = objectName
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');

  if (explicitBaseUrl) {
    return `${explicitBaseUrl.replace(/\/+$/g, '')}/${encodedPath}`;
  }

  return `https://storage.googleapis.com/${bucketName}/${encodedPath}`;
}

export function getGoogleCloudStorageUploadConfigSummary(): GoogleCloudStorageUploadConfigSummary {
  try {
    const credentialSource = resolveGoogleCredentialSource(false);
    const bucketName =
      process.env.GOOGLE_CLOUD_STORAGE_BUCKET?.trim() ||
      process.env.GCS_BUCKET_NAME?.trim() ||
      '';

    return {
      available: Boolean(bucketName),
      bucketConfigured: Boolean(bucketName),
      publicBaseUrl: process.env.GOOGLE_CLOUD_STORAGE_PUBLIC_BASE_URL?.trim() || null,
      sourceLabel: credentialSource.sourceLabel,
    };
  } catch {
    return {
      available: false,
      bucketConfigured: false,
      publicBaseUrl: null,
      sourceLabel: null,
    };
  }
}

export async function uploadImageToGoogleCloudStorage(
  imageBuffer: Buffer,
  uploadId: string,
): Promise<string> {
  const credentialSource = getGoogleCredentialSource();
  const bucketName = getBucketName();
  const prefix = getUploadPrefix();
  const imageHash = crypto.createHash('md5').update(imageBuffer).digest('hex');
  const objectName = `${prefix}/${uploadId}-${imageHash}.jpg`;

  const auth =
    'credentials' in credentialSource
      ? new GoogleAuth({
          credentials: credentialSource.credentials,
          scopes: STORAGE_UPLOAD_SCOPE,
        })
      : new GoogleAuth({
          keyFile: credentialSource.keyFile,
          scopes: STORAGE_UPLOAD_SCOPE,
        });

  const client = await auth.getClient();
  const accessTokenResponse = await client.getAccessToken();
  const accessToken =
    typeof accessTokenResponse === 'string'
      ? accessTokenResponse
      : accessTokenResponse?.token || null;

  if (!accessToken) {
    throw new Error(`Unable to obtain Google access token (${credentialSource.sourceLabel})`);
  }

  const uploadUrl = new URL(
    `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucketName)}/o`,
  );
  uploadUrl.searchParams.set('uploadType', 'media');
  uploadUrl.searchParams.set('name', objectName);

  if (shouldSetPublicAcl()) {
    uploadUrl.searchParams.set('predefinedAcl', 'publicRead');
  }

  const response = await fetch(uploadUrl.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'image/jpeg',
      'Content-Length': imageBuffer.length.toString(),
    },
    body: imageBuffer,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Cloud Storage upload failed (${response.status} ${response.statusText}): ${errorText}`,
    );
  }

  return buildPublicObjectUrl(bucketName, objectName);
}
