import { NextResponse } from 'next/server';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import {
  uploadBufferToS3,
  deleteKeyFromS3,
  getObjectMetadataFromS3,
  getObjectStreamFromS3,
  extractS3Key,
  buildDirectS3Url,
} from '@/lib/s3';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const session = await getServerSession();
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: Admin or staff session required.' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const profileType = String(formData.get('profileType') || 'PRODUCT');
    const folderHint = String(formData.get('folder') || '');
    const filenamePrefix = String(formData.get('filenamePrefix') || 'asset');
    const oldUrlOrKey = String(formData.get('oldUrl') || formData.get('oldKey') || '').trim();

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: 'Missing image file in form-data.' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const contentType = file.type || 'image/webp';

    const uploaded = await uploadBufferToS3({
      buffer,
      contentType,
      profileType,
      folderHint,
      filenamePrefix,
    });

    let replacedKey: string | null = null;
    if (oldUrlOrKey) {
      try {
        const oldKey = extractS3Key(oldUrlOrKey);
        if (oldKey && oldKey !== uploaded.key) {
          replacedKey = await deleteKeyFromS3(oldKey);
        }
      } catch (delErr) {
        console.warn('Non-fatal: failed to delete previous S3 object during replace:', delErr);
      }
    }

    return NextResponse.json({
      ok: true,
      key: uploaded.key,
      url: uploaded.url,
      bucket: uploaded.bucket,
      region: uploaded.region,
      contentType: uploaded.contentType,
      size: uploaded.size,
      replacedKey,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'S3 upload failed';
    const isValidation =
      message.includes('Unsupported image format') ||
      message.includes('exceeds maximum') ||
      message.includes('Invalid ') ||
      message.includes('empty');
    return NextResponse.json(
      { ok: false, error: message },
      { status: isValidation ? 400 : 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const keyOrUrl = url.searchParams.get('key') || url.searchParams.get('url') || '';
    const stream = url.searchParams.get('stream') === '1';

    const key = extractS3Key(keyOrUrl);
    if (!key) {
      return NextResponse.json({ ok: false, error: 'Invalid S3 key or URL.' }, { status: 400 });
    }

    if (stream) {
      const obj = await getObjectStreamFromS3(key);
      if (!obj.body) {
        return NextResponse.json({ ok: false, error: 'Object body not found.' }, { status: 404 });
      }
      const bytes = await obj.body.transformToByteArray();
      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': obj.contentType,
          'Cache-Control': obj.cacheControl,
        },
      });
    }

    const meta = await getObjectMetadataFromS3(key);
    return NextResponse.json({
      ok: true,
      ...meta,
      url: buildDirectS3Url(key),
    });
  } catch (err) {
    const errObj = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
    const message = errObj?.message || 'Failed to retrieve S3 object';
    const isNotFound =
      errObj?.name === 'NotFound' ||
      errObj?.name === 'NoSuchKey' ||
      errObj?.$metadata?.httpStatusCode === 404 ||
      message.includes('NotFound') ||
      message.includes('NoSuchKey');
    return NextResponse.json({ ok: false, error: isNotFound ? 'Object not found' : message }, { status: isNotFound ? 404 : 500 });
  }
}
