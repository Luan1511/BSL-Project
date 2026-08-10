import { NextRequest, NextResponse } from 'next/server';
import { Client } from 'minio';

const minioHost = process.env.MINIO_HOST || process.env.MINIO_ENDPOINT || 'obstinate-doubling-directly.ngrok-free.dev';
const minioPort = parseInt(process.env.MINIO_PORT || '443', 10);
const minioUseSSL = process.env.MINIO_USE_SSL !== undefined ? process.env.MINIO_USE_SSL === 'true' : true;
const minioAccessKey = process.env.MINIO_ROOT_USER || process.env.MINIO_ACCESS_KEY || 'admin';
const minioSecretKey = process.env.MINIO_ROOT_PASSWORD || process.env.MINIO_SECRET_KEY || '12345678';

const minioClient = new Client({
  endPoint: minioHost,
  port: minioPort,
  useSSL: minioUseSSL,
  accessKey: minioAccessKey,
  secretKey: minioSecretKey,
  region: 'us-east-1'
});

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get('key');
  
  if (!key) {
    return new NextResponse('Missing key', { status: 400 });
  }

  try {
    // Generate a presigned URL valid for 1 hour
    const bucket = 'bsl-images';
    let objectName = key;
    
    // Ensure we don't duplicate bucket name if it's already in the key
    if (objectName.startsWith(`${bucket}/`)) {
        objectName = objectName.substring(bucket.length + 1);
    }
    // Remove leading slash if any
    if (objectName.startsWith('/')) {
        objectName = objectName.substring(1);
    }

    const presignedUrl = await minioClient.presignedGetObject(bucket, objectName, 3600);
    return NextResponse.redirect(presignedUrl);
  } catch (error) {
    console.error('Minio Error:', error);
    return new NextResponse('Internal Error', { status: 500 });
  }
}
