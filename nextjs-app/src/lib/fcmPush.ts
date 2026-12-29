import { importPKCS8, SignJWT } from 'jose';

interface ServiceAccountCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function getFirebaseServiceAccount(): ServiceAccountCreds | null {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          projectId: (parsed.project_id || process.env.FIREBASE_PROJECT_ID || 'salbeauapp').trim(),
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
  const projectId = (process.env.FIREBASE_PROJECT_ID || 'salbeauapp').trim();

  if (!clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

async function getGoogleOAuthToken(creds: ServiceAccountCreds): Promise<string> {
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token;
  }

  const pkcs8 = await importPKCS8(creds.privateKey, 'RS256');
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(creds.clientEmail)
    .setSubject(creds.clientEmail)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(pkcs8);

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || `Google OAuth token failed (HTTP ${res.status})`);
  }

  cachedAccessToken = {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in || 3600) * 1000,
  };
  return json.access_token;
}

export async function sendFcmV1Message(params: {
  token?: string | null;
  topic?: string | null;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<{ sent: boolean; reason?: string; messageId?: string; error?: string }> {
  const creds = getFirebaseServiceAccount();
  if (!creds) {
    return {
      sent: false,
      reason: 'firebase_service_account_not_configured',
    };
  }

  if (!params.token && !params.topic) {
    return { sent: false, reason: 'missing_target' };
  }

  const stringData: Record<string, string> = {};
  if (params.data && typeof params.data === 'object') {
    for (const [k, v] of Object.entries(params.data)) {
      if (v !== undefined && v !== null) {
        stringData[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }
  }
  stringData.title = params.title;
  stringData.body = params.body;

  const accessToken = await getGoogleOAuthToken(creds);
  const messagePayload: Record<string, unknown> = {
    notification: {
      title: params.title,
      body: params.body,
    },
    data: stringData,
    android: {
      priority: 'HIGH',
      notification: {
        channel_id: 'salbeau_notifications',
        sound: 'default',
      },
    },
  };

  if (params.token) messagePayload.token = params.token;
  else if (params.topic) messagePayload.topic = params.topic;

  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: messagePayload }),
    }
  );

  const json = (await res.json().catch(() => ({}))) as { name?: string; error?: { message?: string } };
  if (!res.ok) {
    return {
      sent: false,
      reason: 'fcm_api_error',
      error: json?.error?.message || `FCM HTTP ${res.status}`,
    };
  }

  return { sent: true, messageId: json.name };
}
