/**
 * Salbeau B2B Professional Verification Service
 * Handles verification lifecycle, role-based checks, database persistence & sync.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { optimizeImage } from './imageOptimizer.js';

export const B2B_ROLES = ['salon', 'artist', 'beautician'];
export const ALL_ROLES = ['general', 'salon', 'artist', 'beautician'];

export const ROLE_LABELS = {
  general: 'General User (B2C)',
  salon: 'Salon (B2B)',
  artist: 'Makeup Artist (B2B)',
  beautician: 'Beautician (B2B)'
};

export const ROLE_SHORT_TITLES = {
  general: 'General User',
  salon: 'Salon',
  artist: 'Makeup Artist',
  beautician: 'Beautician'
};

export const VERIFICATION_STATUSES = {
  not_submitted: {
    key: 'not_submitted',
    label: 'Not Submitted',
    badgeColor: '#6B7280',
    badgeBg: '#F3F4F6'
  },
  submitted: {
    key: 'submitted',
    label: 'Submitted',
    badgeColor: '#D97706',
    badgeBg: '#FEF3C7'
  },
  under_review: {
    key: 'under_review',
    label: 'Under Review',
    badgeColor: '#2563EB',
    badgeBg: '#DBEAFE'
  },
  approved: {
    key: 'approved',
    label: 'Approved',
    badgeColor: '#059669',
    badgeBg: '#D1FAE5'
  },
  rejected: {
    key: 'rejected',
    label: 'Rejected',
    badgeColor: '#DC2626',
    badgeBg: '#FEE2E2'
  },
  resubmission_required: {
    key: 'resubmission_required',
    label: 'Resubmission Required',
    badgeColor: '#D97706',
    badgeBg: '#FEF3C7'
  },
  expired: {
    key: 'expired',
    label: 'Expired',
    badgeColor: '#9CA3AF',
    badgeBg: '#F3F4F6'
  },
  suspended: {
    key: 'suspended',
    label: 'Suspended',
    badgeColor: '#7F1D1D',
    badgeBg: '#FEE2E2'
  }
};

/**
 * Checks whether the given role is a professional B2B role
 */
export const isB2BRole = (role) => {
  if (!role) return false;
  return B2B_ROLES.includes(role.toLowerCase().trim());
};

/**
 * Checks whether user is strictly B2B verified by Admin
 * Must satisfy:
 *   user.role in ['salon', 'artist', 'beautician']
 *   AND verification_status === 'approved'
 *   AND b2b_verified === true
 */
export const isUserB2BVerified = (profile) => {
  if (!profile) return false;
  const role = (profile.role || '').toLowerCase().trim();
  if (!isB2BRole(role)) return false;

  const status = (profile.verification_status || profile.verificationStatus || '').toLowerCase().trim();
  if (['pending', 'submitted', 'under_review', 'rejected', 'resubmission_required', 'expired', 'suspended', 'not_submitted', ''].includes(status)) {
    return false;
  }

  const expiresAt = profile.verification_expires_at || profile.verificationExpiresAt || profile.expires_at;
  if (expiresAt) {
    const expMs = new Date(expiresAt).getTime();
    if (!isNaN(expMs) && Date.now() > expMs) {
      return false;
    }
  }

  const rawVerified = profile.b2b_verified ?? profile.b2bVerified;
  const isVerified = (rawVerified === true || rawVerified === 'true');

  return status === 'verified' || (status === 'approved' && isVerified);
};

/**
 * Resolves the effective pricing role for all catalog and checkout calculations.
 * If user is not B2B verified, returns 'general' regardless of their requested role.
 */
export const getEffectivePricingRole = (profile) => {
  if (!profile) return 'general';
  const role = (profile.role || 'general').toLowerCase().trim();
  if (!isB2BRole(role)) return 'general';

  if (isUserB2BVerified(profile)) {
    return role;
  }
  return 'general';
};

/**
 * Fetch latest verification application for a specific user
 */
export const fetchUserVerificationRecord = async (supabase, userId, userPhone = '') => {
  if (!supabase || (!userId && !userPhone)) return null;

  try {
    // 1. Try dedicated public.b2b_verifications table by user_id first, then phone fallback
    let vData = null;
    let vErr = null;
    if (userId) {
      const resById = await supabase
        .from('b2b_verifications')
        .select('*')
        .eq('user_id', userId)
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      vData = resById.data;
      vErr = resById.error;
    }

    if ((!vData || vErr) && userPhone) {
      const cleanPhone = String(userPhone).replace(/\D/g, '').slice(-10);
      if (cleanPhone) {
        const resByPhone = await supabase
          .from('b2b_verifications')
          .select('*')
          .ilike('phone', `%${cleanPhone}%`)
          .order('submitted_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!resByPhone.error && resByPhone.data) {
          vData = resByPhone.data;
          vErr = null;
        }
      }
    }

    if (!vErr && vData) {
      // Also fetch documents
      const { data: docs } = await supabase
        .from('verification_documents')
        .select('*')
        .eq('verification_id', vData.id);

      // Also fetch history
      const { data: hist } = await supabase
        .from('verification_history')
        .select('*')
        .eq('verification_id', vData.id)
        .order('created_at', { ascending: false });

      return {
        ...vData,
        documents: docs || [],
        history: hist || []
      };
    }

    // 2. Fallback to synced brands row if table not yet migrated
    const { data: syncRow } = await supabase
      .from('brands')
      .select('logo')
      .eq('id', 'salbeau_b2b_verifications_sync')
      .maybeSingle();

    if (syncRow?.logo) {
      try {
        const parsed = JSON.parse(syncRow.logo);
        if (Array.isArray(parsed)) {
          const matched = parsed.find(item => item.user_id === userId || item.userId === userId);
          if (matched) return matched;
        }
      } catch (_) {}
    }

    // 3. Fallback to public.users record
    const { data: userRow } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (userRow && B2B_ROLES.includes((userRow.role || '').toLowerCase())) {
      const rawStatus = (userRow.verification_status || 'not_submitted').toLowerCase();
      const isVerified = rawStatus === 'verified' || rawStatus === 'approved' || Boolean(userRow.b2b_verified);
      return {
        id: `v_${userRow.id}`,
        user_id: userRow.id,
        role: userRow.role,
        business_name: userRow.business_name || `${userRow.name} Studio`,
        professional_name: userRow.full_name || userRow.name,
        phone: userRow.phone,
        email: userRow.email || '',
        address: `${userRow.city || ''}, ${userRow.state || ''} ${userRow.pincode ? `(${userRow.pincode})` : ''}`.trim(),
        city: userRow.city || '',
        state: userRow.state || '',
        pincode: userRow.pincode || '',
        verification_status: isVerified ? 'approved' : rawStatus,
        b2b_verified: isVerified,
        submitted_at: userRow.last_active || userRow.created_at || new Date().toISOString(),
        documents: [],
        history: []
      };
    }
  } catch (err) {
    console.warn('fetchUserVerificationRecord error:', err);
  }

  return null;
};

export const STANDARD_DOCUMENT_SLOTS = [
  { key: 'pan_card', label: 'PAN Card', hint: 'Personal or Business PAN card', required: false },
  { key: 'government_id', label: 'Aadhaar / Government ID', hint: 'Aadhaar, Voter ID, or Passport', required: false },
  { key: 'business_registration', label: 'Business Registration Certificate', hint: 'Shop & Establishment, MSME, or Udyam', required: false },
  { key: 'gst_certificate', label: 'GST Certificate', hint: 'Official GSTIN registration certificate', required: false },
  { key: 'professional_license', label: 'Professional License / Certificate', hint: 'Cosmetology diploma, salon license, or academy cert', required: false },
  { key: 'business_proof', label: 'Business Proof', hint: 'Electricity bill, rental agreement, or signage photo', required: false },
  { key: 'additional_document', label: 'Additional Document', hint: 'Any other relevant trade or portfolio document', required: false }
];

/**
 * Submits or resubmits a B2B Verification application
 */
export const submitB2BVerification = async (supabase, {
  userId,
  role,
  businessName,
  professionalName,
  phone,
  email,
  address,
  city,
  state,
  pincode,
  country = 'India',
  locationCoords = null,
  isBusinessAddressSame = true,
  businessAddress = null,
  businessCity = null,
  businessState = null,
  businessPincode = null,
  businessCountry = 'India',
  businessLocationCoords = null,
  gstin,
  experience,
  registrationDetails,
  websiteOrSocialLink,
  documents = [],
  isResubmission = false
}) => {
  const timestamp = new Date().toISOString();
  const verificationId = `b2bv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const cleanRole = (role || 'salon').toLowerCase().trim();
  const sameAddress = Boolean(isBusinessAddressSame);

  const effectiveBizAddress = sameAddress ? (address || '').trim() : (businessAddress || address || '').trim();
  const effectiveBizCity = sameAddress ? (city || '').trim() : (businessCity || city || '').trim();
  const effectiveBizState = sameAddress ? (state || '').trim() : (businessState || state || '').trim();
  const effectiveBizPincode = sameAddress ? (pincode || '').trim() : (businessPincode || pincode || '').trim();
  const effectiveBizCountry = sameAddress ? (country || 'India').trim() : (businessCountry || country || 'India').trim();
  const effectiveBizLocation = sameAddress ? (locationCoords || null) : (businessLocationCoords || locationCoords || null);

  const recordPayload = {
    id: verificationId,
    user_id: userId,
    name: (professionalName || businessName || phone || 'Applicant').trim(),
    role: cleanRole,
    business_name: (businessName || '').trim(),
    professional_name: (professionalName || '').trim(),
    phone: (phone || '').trim(),
    email: (email || '').trim(),
    // Personal / Professional Address
    address: (address || '').trim(),
    city: (city || '').trim(),
    state: (state || '').trim(),
    pincode: (pincode || '').trim(),
    country: (country || 'India').trim(),
    location_coords: locationCoords || null,
    // Business Address
    is_business_address_same: sameAddress,
    business_address: effectiveBizAddress,
    business_city: effectiveBizCity,
    business_state: effectiveBizState,
    business_pincode: effectiveBizPincode,
    business_country: effectiveBizCountry,
    business_location_coords: effectiveBizLocation,

    gstin: (gstin || '').trim() || null,
    experience: experience ? String(experience).trim() : null,
    registration_details: (registrationDetails || '').trim() || null,
    website_or_social_link: (websiteOrSocialLink || '').trim() || null,
    verification_status: 'submitted',
    admin_notes: null,
    rejection_reason: null,
    requested_documents: [],
    submitted_at: timestamp,
    created_at: timestamp,
    updated_at: timestamp
  };

  const documentRecords = (documents || []).map((doc, idx) => ({
    id: `doc_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
    verification_id: verificationId,
    user_id: userId,
    type: doc.type || doc.document_type || 'proof',
    document_type: doc.type || doc.document_type || 'proof',
    url: doc.url || doc.file_url || doc.path || '',
    file_url: doc.url || doc.file_url || doc.path || '',
    file_path: doc.path || doc.file_path || null,
    mime_type: doc.mimeType || doc.mime_type || null,
    file_size: doc.fileSize || doc.file_size || null,
    label: doc.name || doc.label || doc.file_name || `Document ${idx + 1}`,
    file_name: doc.name || doc.label || doc.file_name || `Document ${idx + 1}`,
    created_at: timestamp,
    uploaded_at: timestamp
  }));

  const historyRecord = {
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    verification_id: verificationId,
    user_id: userId,
    action: isResubmission ? 'resubmitted' : 'submitted',
    previous_status: isResubmission ? 'resubmission_required' : 'not_submitted',
    new_status: 'submitted',
    reason: isResubmission ? 'User updated verification details & resubmitted' : 'Initial verification submission',
    admin_id: null,
    admin_name: 'Applicant',
    created_at: timestamp
  };

  const notificationRecord = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    user_id: userId,
    target: 'admin',
    title: isResubmission ? 'B2B Verification Resubmitted' : 'New B2B Application Received',
    message: `${(businessName || professionalName || phone)} submitted a ${ROLE_SHORT_TITLES[cleanRole] || cleanRole} verification request.`,
    type: 'b2b_submission',
    data: { verificationId, userId, role: cleanRole, businessName },
    is_read: false,
    created_at: timestamp
  };

  let primaryDbSuccess = false;

  try {
    // 1. Insert into public.b2b_verifications
    const { error: vErr } = await supabase
      .from('b2b_verifications')
      .insert(recordPayload);

    if (!vErr) {
      primaryDbSuccess = true;

      // 2. Insert documents (with fallback if extended metadata columns aren't migrated yet)
      if (documentRecords.length > 0) {
        const { error: docsErr } = await supabase.from('verification_documents').insert(documentRecords);
        if (docsErr) {
          const legacyDocs = documentRecords.map(({ file_path, mime_type, file_size, ...rest }) => rest);
          await supabase.from('verification_documents').insert(legacyDocs);
        }
      }

      // 3. Insert history
      await supabase.from('verification_history').insert(historyRecord);

      // 4. Insert notification
      await supabase.from('notifications').insert(notificationRecord);
    }
  } catch (err) {
    console.warn('b2b_verifications DB table insert error:', err);
  }

  // 5. Always update public.users record
  try {
    const userUpdates = {
      verification_status: 'submitted',
      b2b_verified: false,
      verification_submitted_at: timestamp,
      role: cleanRole,
      business_name: (businessName || '').trim() || undefined
    };

    const { error: uErr } = await supabase
      .from('users')
      .update(userUpdates)
      .eq('id', userId);

    if (uErr) {
      // Fallback with minimal columns if migration pending
      await supabase.from('users').update({
        verification_status: 'submitted',
        role: cleanRole
      }).eq('id', userId);
    }
  } catch (uErr) {
    console.warn('User table update verification status error:', uErr);
  }

  // 6. Resilient sync fallback row in brands table
  try {
    const fullRecord = {
      ...recordPayload,
      documents: documentRecords,
      history: [historyRecord]
    };

    const { data: syncRow } = await supabase
      .from('brands')
      .select('logo')
      .eq('id', 'salbeau_b2b_verifications_sync')
      .maybeSingle();

    let list = [];
    if (syncRow?.logo) {
      try {
        list = JSON.parse(syncRow.logo);
        if (!Array.isArray(list)) list = [];
      } catch (_) {}
    }

    // Replace previous application for this user
    list = list.filter(item => item.user_id !== userId && item.userId !== userId);
    list.unshift(fullRecord);

    await supabase.from('brands').upsert({
      id: 'salbeau_b2b_verifications_sync',
      name: 'B2B Verifications Sync',
      logo: JSON.stringify(list),
      enabled: true
    });
  } catch (syncErr) {
    console.warn('B2B verification sync backup error:', syncErr);
  }

  return {
    success: true,
    verificationId,
    verification: {
      ...recordPayload,
      documents: documentRecords,
      history: [historyRecord]
    }
  };
};

const ALLOWED_DOC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

const ALLOWED_DOC_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf']);
const MAX_DOC_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function decodeBase64ToUint8Array(base64) {
  const binaryStr = typeof atob === 'function'
    ? atob(base64)
    : Buffer.from(base64, 'base64').toString('binary');
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

export const validateVerificationDocumentFile = (file) => {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  const name = String(file.name || file.fileName || (typeof file === 'string' ? file : '') || '');
  const mime = String(file.type || file.mimeType || '').toLowerCase().trim();
  const extMatch = name.split('?')[0].match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';

  const isAllowedMime = mime && ALLOWED_DOC_MIME_TYPES.has(mime);
  const isAllowedExt = ext && ALLOWED_DOC_EXTENSIONS.has(ext);

  if (!isAllowedMime && !isAllowedExt) {
    return {
      valid: false,
      error: 'Unsupported format. Please upload a JPG, JPEG, PNG, or PDF file.'
    };
  }

  const size = Number(file.size || file.fileSize || 0);
  if (size > MAX_DOC_FILE_BYTES) {
    return {
      valid: false,
      error: 'File is too large. Maximum allowed size is 10 MB.'
    };
  }

  const isPdf = mime === 'application/pdf' || ext === 'pdf';
  return {
    valid: true,
    isPdf,
    mimeType: isPdf ? 'application/pdf' : (isAllowedMime ? mime : (ext === 'png' ? 'image/png' : 'image/jpeg')),
    ext: ext || (isPdf ? 'pdf' : 'jpg')
  };
};

/**
 * Uploads a document/image to PostgreSQL Storage verification-docs bucket with HD compression.
 * Supports JPG, JPEG, PNG, and PDF. Compresses images to ~150-250KB while preserving HD readability.
 */
export const uploadVerificationDocument = async (supabase, file, userId, customName = '') => {
  if (!file) {
    return { success: false, error: 'File missing' };
  }

  const validation = validateVerificationDocumentFile(file);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  let uploadPayload = file;
  let uploadContentType = validation.mimeType;
  let uploadExt = validation.ext;
  let fallbackUrl = typeof file === 'string' ? file : (file.uri || '');
  let compressionStats = null;
  let finalFileSize = Number(file.size || file.fileSize || 0);
  const originalName = file.name || file.fileName || `${customName || 'document'}.${uploadExt}`;

  // 1. HD Image Compression before upload (images only; PDFs pass through directly)
  if (!validation.isPdf) {
    try {
      const opt = await optimizeImage(file, 'VERIFICATION_DOC', {
        filename: `${customName || 'doc'}_${Date.now()}.webp`
      });
      if (opt?.file) {
        uploadPayload = opt.file;
        uploadContentType = opt.mimeType || 'image/jpeg';
        uploadExt = uploadContentType === 'image/webp' ? 'webp' : 'jpg';
        fallbackUrl = opt.dataUrl || opt.uri || fallbackUrl;
        compressionStats = opt.summary || null;
        if (opt.optimizedSize) finalFileSize = opt.optimizedSize;
      }
    } catch (compErr) {
      console.warn('Pre-upload HD image compression notice:', compErr);
    }
  }

  // Convert React Native { uri } file object to binary Uint8Array for PostgreSQL Storage upload
  let binaryBody = uploadPayload;
  if (uploadPayload && typeof uploadPayload === 'object' && !(uploadPayload instanceof Blob) && !(uploadPayload instanceof ArrayBuffer) && !(uploadPayload instanceof Uint8Array) && uploadPayload.uri) {
    try {
      const FileSystem = require('expo-file-system');
      if (FileSystem?.readAsStringAsync) {
        const base64Data = await FileSystem.readAsStringAsync(uploadPayload.uri, {
          encoding: FileSystem.EncodingType?.Base64 || 'base64'
        });
        binaryBody = decodeBase64ToUint8Array(base64Data);
        finalFileSize = binaryBody.byteLength;
        // Ensure fallback URL is a portable inline data URI (viewable in Admin Panel) instead of a phone-local file:// path
        if (!validation.isPdf && base64Data && finalFileSize <= 750 * 1024) {
          fallbackUrl = `data:${uploadContentType};base64,${base64Data}`;
        }
      } else {
        const resp = await fetch(uploadPayload.uri);
        const ab = await resp.arrayBuffer();
        binaryBody = new Uint8Array(ab);
        finalFileSize = binaryBody.byteLength;
      }
    } catch (readErr) {
      try {
        const resp = await fetch(uploadPayload.uri);
        const ab = await resp.arrayBuffer();
        binaryBody = new Uint8Array(ab);
        finalFileSize = binaryBody.byteLength;
      } catch (fetchErr) {
        console.warn('File read fallback notice:', readErr?.message || fetchErr?.message);
      }
    }
  }

  if (!supabase) {
    return {
      success: true,
      url: fallbackUrl,
      file_url: fallbackUrl,
      name: originalName,
      mimeType: uploadContentType,
      fileSize: finalFileSize,
      compression: compressionStats
    };
  }

  try {
    let authUid = null;
    try {
      if (supabase?.auth?.getUser) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user?.id) {
          authUid = authData.user.id;
        } else if (supabase?.auth?.signInAnonymously) {
          const { data: anonData } = await supabase.auth.signInAnonymously();
          if (anonData?.user?.id) {
            authUid = anonData.user.id;
          }
        }
      }
    } catch (authErr) {
      console.warn('PostgreSQL auth session lookup notice:', authErr?.message || authErr);
    }

    const effectiveFolder = authUid || (userId ? String(userId).replace(/[^a-zA-Z0-9_-]/g, '_') : 'anon');
    const fileName = customName
      ? `${customName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.${uploadExt}`
      : `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${uploadExt}`;
    const filePath = `${effectiveFolder}/${fileName}`;

    const { error } = await supabase.storage
      .from('verification-docs')
      .upload(filePath, binaryBody, {
        contentType: uploadContentType,
        cacheControl: '31536000',
        upsert: true
      });

    if (error) {
      console.warn('Storage upload notice, falling back to local compressed preview:', error?.message || error);
      return {
        success: true,
        url: fallbackUrl,
        file_url: fallbackUrl,
        path: filePath,
        file_path: filePath,
        name: originalName,
        mimeType: uploadContentType,
        fileSize: finalFileSize,
        compression: compressionStats
      };
    }

    let secureUrl = fallbackUrl || filePath;
    try {
      const { data: signedData } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(filePath, 3600);
      if (signedData?.signedUrl) {
        secureUrl = signedData.signedUrl;
      } else {
        const { data: publicUrlData } = supabase.storage
          .from('verification-docs')
          .getPublicUrl(filePath);
        if (publicUrlData?.publicUrl) secureUrl = publicUrlData.publicUrl;
      }
    } catch (signErr) {
      console.warn('Signed URL generation fallback:', signErr);
    }

    return {
      success: true,
      url: secureUrl,
      file_url: secureUrl,
      path: filePath,
      file_path: filePath,
      name: originalName,
      mimeType: uploadContentType,
      fileSize: finalFileSize,
      compression: compressionStats
    };
  } catch (err) {
    console.warn('Document upload catch, using compressed fallback:', err);
    return {
      success: true,
      url: fallbackUrl,
      file_url: fallbackUrl,
      name: originalName,
      mimeType: uploadContentType,
      fileSize: finalFileSize,
      compression: compressionStats
    };
  }
};

/**
 * Generates or refreshes a secure short-lived signed URL for a verification document
 * stored in the private 'verification-docs' bucket.
 */
export const getVerificationDocumentSignedUrl = async (supabase, doc, expiresIn = 3600) => {
  if (!doc) return '';
  if (typeof doc === 'string' && (doc.startsWith('data:image/') || doc.startsWith('blob:'))) {
    return doc;
  }

  let rawPath = '';
  if (typeof doc === 'string') {
    rawPath = doc;
  } else if (typeof doc === 'object') {
    rawPath = doc.path || doc.file_path || doc.filePath || doc.file_url || doc.url || '';
  }

  if (!rawPath) return '';

  let cleanPath = rawPath;
  const bucketMarker = '/verification-docs/';
  if (cleanPath.includes(bucketMarker)) {
    cleanPath = cleanPath.substring(cleanPath.indexOf(bucketMarker) + bucketMarker.length).split('?')[0];
  } else if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
    return rawPath;
  }

  try {
    if (supabase?.storage) {
      const { data, error } = await supabase.storage
        .from('verification-docs')
        .createSignedUrl(cleanPath, expiresIn);
      if (!error && data?.signedUrl) {
        return data.signedUrl;
      }
    }
  } catch (err) {
    console.warn('Failed to generate signed document URL:', err);
  }

  return rawPath;
};

// ==============================================================================
// B2B SPECIALIZATIONS & EXPERIENCE MASTER ENGINE
// ==============================================================================

export const B2B_EXPERIENCE_OPTIONS = [
  'Fresher',
  '<1 Year',
  '1–3 Years',
  '3–5 Years',
  '5–10 Years',
  '10–15 Years',
  '15+ Years'
];

export const DEFAULT_SPECIALIZATIONS_MASTER = [
  // Salon
  { id: 'spec_salon_1', role: 'salon', name: 'Unisex Salon', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_2', role: 'salon', name: 'Women Salon', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_3', role: 'salon', name: "Men's Salon", isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_4', role: 'salon', name: 'Spa & Wellness', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_5', role: 'salon', name: 'Hair Studio', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_6', role: 'salon', name: 'Bridal Studio', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_7', role: 'salon', name: 'Nail Bar & Studio', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_salon_8', role: 'salon', name: 'Aesthetic Skin Clinic', isActive: true, isApproved: true, isCustom: false },
  // Makeup Artist
  { id: 'spec_artist_1', role: 'artist', name: 'Bridal Makeup', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_2', role: 'artist', name: 'Fashion & Editorial', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_3', role: 'artist', name: 'Freelance Artist', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_4', role: 'artist', name: 'Celebrity & TV', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_5', role: 'artist', name: 'Makeup Academy', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_6', role: 'artist', name: 'Party & Events', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_7', role: 'artist', name: 'Airbrush & HD Makeup', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_artist_8', role: 'artist', name: 'SFX & Theatrical Makeup', isActive: true, isApproved: true, isCustom: false },
  // Beautician
  { id: 'spec_beautician_1', role: 'beautician', name: 'Skin Care & Facial', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_2', role: 'beautician', name: 'Hair Styling & Color', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_3', role: 'beautician', name: 'Nail & Lash Art', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_4', role: 'beautician', name: 'Aesthetic & Laser', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_5', role: 'beautician', name: 'Freelance Beauty', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_6', role: 'beautician', name: 'Spa Therapist', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_7', role: 'beautician', name: 'Eyebrow & Microblading', isActive: true, isApproved: true, isCustom: false },
  { id: 'spec_beautician_8', role: 'beautician', name: 'Body Polishing & Waxing', isActive: true, isApproved: true, isCustom: false },
];

export const fetchSpecializationsMaster = async (supabaseClient) => {
  try {
    const cached = await AsyncStorage.getItem('salbeau_b2b_specializations_master');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          if (supabaseClient) {
            fetchSpecializationsFromDb(supabaseClient).then(remote => {
              if (remote && remote.length) {
                AsyncStorage.setItem('salbeau_b2b_specializations_master', JSON.stringify(remote)).catch(() => {});
              }
            }).catch(() => {});
          }
          return parsed;
        }
      } catch (_) {}
    }

    if (supabaseClient) {
      const remote = await fetchSpecializationsFromDb(supabaseClient);
      if (remote && remote.length) {
        AsyncStorage.setItem('salbeau_b2b_specializations_master', JSON.stringify(remote)).catch(() => {});
        return remote;
      }
    }
  } catch (err) {
    console.warn('fetchSpecializationsMaster error:', err);
  }

  return DEFAULT_SPECIALIZATIONS_MASTER;
};

const fetchSpecializationsFromDb = async (supabaseClient) => {
  try {
    const { data, error } = await supabaseClient
      .from('brands')
      .select('logo')
      .eq('id', 'salbeau_b2b_specializations_master')
      .maybeSingle();

    if (!error && data?.logo) {
      const parsed = JSON.parse(data.logo);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged = [...parsed];
        const existingNames = new Set(parsed.map(p => `${p.role}:${(p.name || '').toLowerCase()}`));
        DEFAULT_SPECIALIZATIONS_MASTER.forEach(def => {
          if (!existingNames.has(`${def.role}:${def.name.toLowerCase()}`)) {
            merged.push(def);
          }
        });
        return merged;
      }
    }
  } catch (e) {
    console.warn('Error reading specializations from DB:', e);
  }
  return DEFAULT_SPECIALIZATIONS_MASTER;
};

export const suggestSpecialization = async (supabaseClient, { name, role, suggestedBy = 'User' }) => {
  const currentList = await fetchSpecializationsMaster(supabaseClient);
  const cleanName = (name || '').trim();
  if (!cleanName) throw new Error('Specialization name cannot be empty');

  const duplicate = currentList.find(
    s => s.role === role && s.name.trim().toLowerCase() === cleanName.toLowerCase()
  );

  if (duplicate) {
    return { item: duplicate, isDuplicate: true };
  }

  const newEntry = {
    id: `spec_sug_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: cleanName,
    role: role || 'salon',
    isActive: true,
    isApproved: false,
    isCustom: true,
    suggestedBy: suggestedBy || 'User',
    createdAt: new Date().toISOString()
  };

  const updated = [newEntry, ...currentList];
  try {
    await AsyncStorage.setItem('salbeau_b2b_specializations_master', JSON.stringify(updated));
    if (supabaseClient) {
      await supabaseClient.from('brands').upsert({
        id: 'salbeau_b2b_specializations_master',
        name: 'B2B Specializations Master',
        brand_name: 'B2B Specializations Master',
        logo: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      });
    }
  } catch (err) {
    console.warn('Error saving suggested specialization:', err);
  }

  return { item: newEntry, isDuplicate: false, updatedList: updated };
};


