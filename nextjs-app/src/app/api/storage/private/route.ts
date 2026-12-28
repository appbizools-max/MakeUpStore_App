import { NextResponse } from 'next/server';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import {
  uploadPrivateDocToS3,
  createPrivateDocPresignedGetUrl,
  createPrivateDocPresignedPutUrl,
  downloadPrivateDocFromS3,
  deletePrivateDocFromS3,
  isValidPrivateDocKey,
} from '@/lib/s3';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
    }

    const contentType = req.headers.get('content-type') || '';

    // JSON mode: generate temporary presigned PUT or GET URL
    if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => ({}));
      const action = String(body?.action || '').trim();

      if (action === 'presign-put') {
        const category = body?.category === 'delivery-proofs' ? 'delivery-proofs' : 'b2b-kyc';
        if (category === 'delivery-proofs' && !isAdminOrStaff(session)) {
          return NextResponse.json({ ok: false, error: 'Forbidden: staff or admin access required for delivery proofs.' }, { status: 403 });
        }
        const subFolder = String(body?.subFolder || body?.docType || 'general');
        const mimeType = String(body?.contentType || 'image/jpeg');
        const expiresIn = Number(body?.expiresIn || 300);

        const result = await createPrivateDocPresignedPutUrl({
          category,
          subFolder,
          contentType: mimeType,
          expiresInSeconds: expiresIn,
        });
        return NextResponse.json({ ok: true, ...result });
      }

      if (action === 'presign-get') {
        if (!isAdminOrStaff(session)) {
          return NextResponse.json({ ok: false, error: 'Forbidden: admin or staff access required to view private documents.' }, { status: 403 });
        }
        const key = String(body?.key || '');
        if (!isValidPrivateDocKey(key)) {
          return NextResponse.json({ ok: false, error: 'Access denied: invalid private document key.' }, { status: 403 });
        }
        const expiresIn = Math.min(3600, Math.max(60, Number(body?.expiresIn || 900)));
        const presignedUrl = await createPrivateDocPresignedGetUrl(key, expiresIn);
        return NextResponse.json({ ok: true, key, presignedUrl, expiresIn });
      }

      return NextResponse.json({ ok: false, error: 'Invalid action. Use presign-put or presign-get.' }, { status: 400 });
    }

    // Multipart form-data mode: direct backend-validated upload
    const formData = await req.formData();
    const file = formData.get('file');
    const category = String(formData.get('category') || 'b2b-kyc') === 'delivery-proofs' ? 'delivery-proofs' : 'b2b-kyc';
    const subFolder = String(formData.get('subFolder') || formData.get('docType') || 'general');

    if (category === 'delivery-proofs' && !isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Forbidden: staff or admin access required for delivery proofs.' }, { status: 403 });
    }

    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: 'Missing document file in form-data.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadPrivateDocToS3({
      buffer,
      contentType: file.type || 'application/octet-stream',
      fileName: (file as File).name || 'document',
      category,
      subFolder,
    });

    return NextResponse.json({
      ok: true,
      key: uploaded.key,
      bucket: uploaded.bucket,
      contentType: uploaded.contentType,
      size: uploaded.size,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Private document operation failed';
    const isValidation =
      message.includes('Unsupported private') ||
      message.includes('exceeds maximum') ||
      message.includes('Invalid ') ||
      message.includes('empty');
    const isForbidden = message.includes('Access denied');
    return NextResponse.json(
      { ok: false, error: message },
      { status: isForbidden ? 403 : isValidation ? 400 : 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
    }
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Forbidden: admin or staff access required.' }, { status: 403 });
    }

    const url = new URL(req.url);
    const key = url.searchParams.get('key') || '';
    const stream = url.searchParams.get('stream') === '1';
    const expiresIn = Math.min(3600, Math.max(60, Number(url.searchParams.get('expiresIn') || 900)));

    if (!isValidPrivateDocKey(key)) {
      return NextResponse.json({ ok: false, error: 'Access denied: invalid private document key.' }, { status: 403 });
    }

    if (stream) {
      const obj = await downloadPrivateDocFromS3(key);
      if (!obj.body) {
        return NextResponse.json({ ok: false, error: 'Private document not found.' }, { status: 404 });
      }
      const bytes = await obj.body.transformToByteArray();
      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': obj.contentType,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const presignedUrl = await createPrivateDocPresignedGetUrl(key, expiresIn);
    return NextResponse.json({ ok: true, key, presignedUrl, expiresIn });
  } catch (err) {
    const errObj = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
    const message = errObj?.message || 'Failed to retrieve private document';
    const isNotFound =
      errObj?.name === 'NotFound' ||
      errObj?.name === 'NoSuchKey' ||
      errObj?.$metadata?.httpStatusCode === 404 ||
      message.includes('NotFound') ||
      message.includes('NoSuchKey');
    const status = message.includes('Access denied') ? 403 : isNotFound ? 404 : 500;
    return NextResponse.json({ ok: false, error: isNotFound ? 'Private document not found' : message }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: authentication required.' }, { status: 401 });
    }
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Forbidden: admin or staff access required.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const key = String(body?.key || '');
    if (!isValidPrivateDocKey(key)) {
      return NextResponse.json({ ok: false, error: 'Access denied: invalid private document key.' }, { status: 403 });
    }

    const deletedKey = await deletePrivateDocFromS3(key);
    return NextResponse.json({ ok: true, deletedKey });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete private document';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
