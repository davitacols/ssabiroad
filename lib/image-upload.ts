import {
  getGoogleCloudStorageUploadConfigSummary,
  uploadImageToGoogleCloudStorage,
} from './google-cloud-storage-upload';

let hasLoggedUploadConfig = false;

function logUploadConfigOnce(context: string): void {
  if (hasLoggedUploadConfig) {
    return;
  }

  hasLoggedUploadConfig = true;

  const googleConfig = getGoogleCloudStorageUploadConfigSummary();
  const strategy = googleConfig.available ? 'google-cloud-storage' : 'disabled';

  console.log(`${context}: cloud upload configuration`, {
    strategy,
    googleConfigured: googleConfig.available,
    googleCredentialSource: googleConfig.sourceLabel,
    googleBucketConfigured: googleConfig.bucketConfigured,
    googlePublicBaseUrl: googleConfig.publicBaseUrl,
  });
}

export async function uploadImageWithGoogleOnly(
  imageBuffer: Buffer,
  uploadId: string,
  context: string,
): Promise<string | null> {
  logUploadConfigOnce(context);

  try {
    const imageUrl = await uploadImageToGoogleCloudStorage(imageBuffer, uploadId);
    console.log(`${context}: image uploaded to Google Cloud Storage`, { imageUrl });
    return imageUrl;
  } catch (googleError) {
    const googleMessage = googleError instanceof Error ? googleError.message : String(googleError);
    console.error(`${context}: Google upload failed:`, googleMessage);
    return null;
  }
}
