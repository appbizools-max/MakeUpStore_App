import { NextResponse } from 'next/server';
import { getServerSession, isAdminOrStaff } from '@/lib/auth';
import {
  uploadExcelToOpsS3,
  downloadExcelFromOpsS3,
  deleteExcelFromOpsS3,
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
    if (!file || !(file instanceof Blob)) {
      return NextResponse.json({ ok: false, error: 'Missing Excel file in form-data.' }, { status: 400 });
    }

    const fileName = (file as File).name || String(formData.get('fileName') || 'import.xlsx');
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await uploadExcelToOpsS3({
      buffer,
      contentType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName,
    });

    return NextResponse.json({
      ok: true,
      key: uploaded.key,
      bucket: uploaded.bucket,
      contentType: uploaded.contentType,
      size: uploaded.size,
      fileName: uploaded.fileName,
      downloadUrl: `/api/storage/excel?key=${encodeURIComponent(uploaded.key)}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Excel S3 upload failed';
    const isValidation =
      message.includes('Only .xlsx') ||
      message.includes('Unsupported Excel') ||
      message.includes('exceeds maximum') ||
      message.includes('empty');
    return NextResponse.json({ ok: false, error: message }, { status: isValidation ? 400 : 500 });
  }
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession();
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: Admin or staff session required.' }, { status: 401 });
    }

    const url = new URL(req.url);
    const key = url.searchParams.get('key') || '';
    if (!key) {
      return NextResponse.json({ ok: false, error: 'Missing Excel object key.' }, { status: 400 });
    }

    const obj = await downloadExcelFromOpsS3(key);
    if (!obj.body) {
      return NextResponse.json({ ok: false, error: 'Excel file not found.' }, { status: 404 });
    }

    const bytes = await obj.body.transformToByteArray();
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': obj.contentType,
        'Content-Disposition': `attachment; filename="${obj.fileName.replace(/"/g, '')}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    const errObj = err as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
    const message = errObj?.message || 'Excel S3 download failed';
    const isNotFound =
      errObj?.name === 'NotFound' ||
      errObj?.name === 'NoSuchKey' ||
      errObj?.$metadata?.httpStatusCode === 404 ||
      message.includes('NotFound') ||
      message.includes('NoSuchKey');
    const status = message.includes('Access denied') ? 403 : isNotFound ? 404 : 500;
    return NextResponse.json({ ok: false, error: isNotFound ? 'Excel file not found' : message }, { status });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession();
    if (!isAdminOrStaff(session)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: Admin or staff session required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const key = String(body?.key || '');
    if (!key) {
      return NextResponse.json({ ok: false, error: 'Missing Excel object key.' }, { status: 400 });
    }

    const deletedKey = await deleteExcelFromOpsS3(key);
    return NextResponse.json({ ok: true, deletedKey });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Excel S3 delete failed';
    const status = message.includes('Access denied') ? 403 : 500;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
