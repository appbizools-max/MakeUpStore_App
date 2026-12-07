import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Modal,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { GreatVibes_400Regular } from '@expo-google-fonts/great-vibes';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useApp } from '../../context/AppContext';
import { supabase } from '../../config/supabase';
import {
  ROLE_SHORT_TITLES,
  STANDARD_DOCUMENT_SLOTS,
  uploadVerificationDocument
} from '../../utils/b2bVerificationService';
import { formatBytes } from '../../utils/imageOptimizer';
import { getSafeImageSource } from '../../utils/imageUtils';

export const B2BVerificationScreen = () => {
  const {
    userRole,
    userProfile,
    userVerificationRecord,
    loadUserB2BVerification,
    submitUserB2BVerification,
    setCurrentScreen,
    setUserRole
  } = useApp();

  const [fontsLoaded] = useFonts({
    GreatVibes_400Regular,
  });

  const effectiveRole = userRole || userProfile?.role || 'salon';
  const status = (userProfile?.verificationStatus || userProfile?.verification_status || userVerificationRecord?.verification_status || 'not_submitted').toLowerCase().trim();
  const isApproved = status === 'approved' || status === 'verified';
  const isPending = status === 'submitted' || status === 'under_review';
  const isResubmission = status === 'resubmission_required' || status === 'rejected';

  // 1. Professional Information
  const [contactName, setContactName] = useState(
    userVerificationRecord?.professional_name || userProfile?.name || ''
  );
  const [mobile, setMobile] = useState(
    userVerificationRecord?.phone || userProfile?.phone || ''
  );
  const [email, setEmail] = useState(
    userVerificationRecord?.email || userProfile?.email || ''
  );
  const [experience, setExperience] = useState(
    userVerificationRecord?.experience || userProfile?.experience || ''
  );
  const [websiteLink, setWebsiteLink] = useState(
    userVerificationRecord?.website_or_social_link || ''
  );

  // 2. Professional / Personal Address
  const [address, setAddress] = useState(
    userVerificationRecord?.address || userProfile?.address || ''
  );
  const [city, setCity] = useState(
    userVerificationRecord?.city || userProfile?.city || ''
  );
  const [state, setState] = useState(
    userVerificationRecord?.state || userProfile?.state || ''
  );
  const [pincode, setPincode] = useState(
    userVerificationRecord?.pincode || userProfile?.pincode || ''
  );
  const [country, setCountry] = useState(
    userVerificationRecord?.country || 'India'
  );
  const [locationCoords, setLocationCoords] = useState(
    userVerificationRecord?.location_coords || null
  );
  const [isLocatingProf, setIsLocatingProf] = useState(false);

  // 3. Business Address
  const [isBusinessAddressSame, setIsBusinessAddressSame] = useState(
    userVerificationRecord?.is_business_address_same !== false
  );
  const [businessName, setBusinessName] = useState(
    userVerificationRecord?.business_name || userProfile?.businessName || ''
  );
  const [businessAddress, setBusinessAddress] = useState(
    userVerificationRecord?.business_address || ''
  );
  const [businessCity, setBusinessCity] = useState(
    userVerificationRecord?.business_city || ''
  );
  const [businessState, setBusinessState] = useState(
    userVerificationRecord?.business_state || ''
  );
  const [businessPincode, setBusinessPincode] = useState(
    userVerificationRecord?.business_pincode || ''
  );
  const [businessCountry, setBusinessCountry] = useState(
    userVerificationRecord?.business_country || 'India'
  );
  const [businessLocationCoords, setBusinessLocationCoords] = useState(
    userVerificationRecord?.business_location_coords || null
  );
  const [isLocatingBiz, setIsLocatingBiz] = useState(false);
  const [gstin, setGstin] = useState(
    userVerificationRecord?.gstin || userProfile?.gstNumber || ''
  );

  // 4. Verification Documents (Optional)
  const [documents, setDocuments] = useState(() => {
    if (userVerificationRecord?.documents && userVerificationRecord.documents.length > 0) {
      return userVerificationRecord.documents.map(d => ({
        type: d.document_type || d.type || 'pan_card',
        url: d.file_url || d.url || '',
        path: d.file_path || d.path || null,
        name: d.file_name || d.name || 'Document',
        mimeType: d.mime_type || d.mimeType || ((d.file_url || d.url || '').toLowerCase().includes('.pdf') ? 'application/pdf' : 'image/jpeg'),
        fileSize: d.file_size || d.fileSize || null
      }));
    }
    return [];
  });

  // Document upload / preview modals
  const [activeUploadSlot, setActiveUploadSlot] = useState(null); // slot object
  const [uploadDocName, setUploadDocName] = useState('');
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [isEditingBusinessInfo, setIsEditingBusinessInfo] = useState(
    !userProfile?.businessName && !userVerificationRecord?.business_name
  );

  // Fetch latest verification record (and requested_documents) on mount
  useEffect(() => {
    if (userProfile?.id && typeof loadUserB2BVerification === 'function') {
      loadUserB2BVerification(userProfile.id);
    }
  }, [userProfile?.id]);

  // Sync documents if userVerificationRecord arrives/updates asynchronously
  useEffect(() => {
    if (userVerificationRecord?.documents && userVerificationRecord.documents.length > 0 && documents.length === 0) {
      setDocuments(userVerificationRecord.documents.map(d => ({
        type: d.document_type || d.type || 'pan_card',
        url: d.file_url || d.url || '',
        path: d.file_path || d.path || null,
        name: d.file_name || d.name || 'Document',
        mimeType: d.mime_type || d.mimeType || ((d.file_url || d.url || '').toLowerCase().includes('.pdf') ? 'application/pdf' : 'image/jpeg'),
        fileSize: d.file_size || d.fileSize || null
      })));
    }
  }, [userVerificationRecord?.id, userVerificationRecord?.verification_status]);

  // Sync profile details if available
  useEffect(() => {
    if (userProfile?.name && !contactName) setContactName(userProfile.name);
    if (userProfile?.phone && !mobile) setMobile(userProfile.phone);
    if (userProfile?.email && !email) setEmail(userProfile.email);
    if (userProfile?.city && !city) setCity(userProfile.city);
    if (userProfile?.state && !state) setState(userProfile.state);
    if (userProfile?.pincode && !pincode) setPincode(userProfile.pincode);
    if (userProfile?.businessName && !businessName) setBusinessName(userProfile.businessName);
    if (userProfile?.address && !address) setAddress(userProfile.address);
    if (userProfile?.experience && !experience) setExperience(userProfile.experience);
    if (userProfile?.gstNumber && !gstin) setGstin(userProfile.gstNumber);
  }, [userProfile]);

  // Admin requested documents list
  const requestedDocuments = userVerificationRecord?.requested_documents ||
    userProfile?.requested_documents || [];

  // Geolocation handler
  const handleUseCurrentLocation = (target = 'professional') => {
    const isProf = target === 'professional';
    if (isProf) setIsLocatingProf(true);
    else setIsLocatingBiz(true);

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(4);
          const lng = pos.coords.longitude.toFixed(4);
          const coordStr = `${lat}° N, ${lng}° E`;
          if (isProf) {
            setLocationCoords(coordStr);
            setIsLocatingProf(false);
          } else {
            setBusinessLocationCoords(coordStr);
            setIsLocatingBiz(false);
          }
        },
        () => {
          // Fallback location tag based on region
          const fallback = `17.7231° N, 83.3012° E (GPS)`;
          if (isProf) {
            setLocationCoords(fallback);
            setIsLocatingProf(false);
          } else {
            setBusinessLocationCoords(fallback);
            setIsLocatingBiz(false);
          }
        },
        { timeout: 5000, enableHighAccuracy: false }
      );
    } else {
      setTimeout(() => {
        const fallback = `17.7231° N, 83.3012° E (GPS)`;
        if (isProf) {
          setLocationCoords(fallback);
          setIsLocatingProf(false);
        } else {
          setBusinessLocationCoords(fallback);
          setIsLocatingBiz(false);
        }
      }, 400);
    }
  };

  // Open modal for uploading / replacing document
  const openUploadModal = (slot) => {
    setActiveUploadSlot(slot);
    setUploadDocName(slot.label);
  };

  const processAndAttachPickedFile = async (pickedFile) => {
    if (!activeUploadSlot || !pickedFile) return;
    setIsUploadingDoc(true);
    try {
      const userKey = userProfile?.id || mobile || 'b2b_applicant';
      const finalName = uploadDocName.trim() || pickedFile.name || activeUploadSlot.label;
      const res = await uploadVerificationDocument(supabase, pickedFile, userKey, activeUploadSlot.key);

      if (!res?.success) {
        Alert.alert('Upload Failed', res?.error || 'Could not process the selected file. Please use JPG, JPEG, PNG, or PDF.');
        return;
      }

      setDocuments(prev => {
        const filtered = prev.filter(d => d.type !== activeUploadSlot.key);
        return [
          ...filtered,
          {
            type: activeUploadSlot.key,
            name: finalName,
            url: res.url || res.file_url || pickedFile.uri,
            path: res.path || res.file_path || null,
            mimeType: res.mimeType || pickedFile.type || 'image/jpeg',
            fileSize: res.fileSize || pickedFile.size || null,
            compression: res.compression || null
          }
        ];
      });

      setActiveUploadSlot(null);
      setUploadDocName('');
    } catch (err) {
      Alert.alert('Upload Error', err?.message || 'Failed to upload document. Please try again.');
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handlePickFromCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Camera Permission Required', 'Please allow camera access in settings to capture verification documents.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
        allowsEditing: false
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await processAndAttachPickedFile({
          uri: asset.uri,
          name: asset.fileName || `${activeUploadSlot?.key || 'camera'}_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize || 0,
          width: asset.width,
          height: asset.height
        });
      }
    } catch (err) {
      Alert.alert('Camera Error', err?.message || 'Unable to open camera.');
    }
  };

  const handlePickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Photos Permission Required', 'Please allow photo library access to select verification documents.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.9,
        allowsEditing: false
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await processAndAttachPickedFile({
          uri: asset.uri,
          name: asset.fileName || `${activeUploadSlot?.key || 'gallery'}_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
          size: asset.fileSize || 0,
          width: asset.width,
          height: asset.height
        });
      }
    } catch (err) {
      Alert.alert('Gallery Error', err?.message || 'Unable to open photo gallery.');
    }
  };

  const handlePickFromFileManager = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'],
        copyToCacheDirectory: true,
        multiple: false
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        await processAndAttachPickedFile({
          uri: asset.uri,
          name: asset.name || `${activeUploadSlot?.key || 'file'}_${Date.now()}`,
          type: asset.mimeType || '',
          size: asset.size || 0
        });
      }
    } catch (err) {
      Alert.alert('File Picker Error', err?.message || 'Unable to open file manager.');
    }
  };

  const handleRemoveDoc = (slotKey) => {
    setDocuments(prev => prev.filter(d => d.type !== slotKey));
  };

  // Validation — Documents are strictly OPTIONAL
  const validate = () => {
    const errors = {};
    if (!contactName.trim()) errors.contactName = 'Professional name is required';
    if (!mobile.trim()) errors.mobile = 'Mobile number is required';
    if (!address.trim()) errors.address = 'Professional street address is required';
    if (!city.trim()) errors.city = 'City is required';
    if (!state.trim()) errors.state = 'State is required';
    if (!pincode.trim() || pincode.trim().length < 6) errors.pincode = 'Valid 6-digit Pincode is required';

    if (!isBusinessAddressSame) {
      if (!businessName.trim()) errors.businessName = 'Business name is required';
      if (!businessAddress.trim()) errors.businessAddress = 'Business address is required';
      if (!businessCity.trim()) errors.businessCity = 'City is required';
      if (!businessState.trim()) errors.businessState = 'State is required';
      if (!businessPincode.trim() || businessPincode.trim().length < 6) errors.businessPincode = 'Valid 6-digit Pincode is required';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      Alert.alert('Required Information Missing', 'Please fill in all required address and professional fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        professionalName: contactName.trim(),
        businessName: isBusinessAddressSame ? (businessName.trim() || `${contactName.trim()} Studio`) : businessName.trim(),
        phone: mobile.trim(),
        email: email.trim(),
        // Professional Address
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        country: country.trim() || 'India',
        locationCoords: locationCoords || null,
        // Business Address
        isBusinessAddressSame: Boolean(isBusinessAddressSame),
        businessAddress: isBusinessAddressSame ? address.trim() : businessAddress.trim(),
        businessCity: isBusinessAddressSame ? city.trim() : businessCity.trim(),
        businessState: isBusinessAddressSame ? state.trim() : businessState.trim(),
        businessPincode: isBusinessAddressSame ? pincode.trim() : businessPincode.trim(),
        businessCountry: isBusinessAddressSame ? (country.trim() || 'India') : (businessCountry.trim() || 'India'),
        businessLocationCoords: isBusinessAddressSame ? locationCoords : (businessLocationCoords || locationCoords || null),
        gstin: gstin.trim(),
        experience: experience.trim(),
        websiteOrSocialLink: websiteLink.trim()
      };

      const res = await submitUserB2BVerification(payload, documents, isResubmission);
      if (res?.success) {
        Alert.alert(
          'Submitted Successfully',
          'Your B2B Professional Verification application has been received. Our verification desk will review your details.',
          [
            {
              text: 'View Status Hub',
              onPress: () => setCurrentScreen('verification_status')
            },
            {
              text: 'Explore Catalog',
              onPress: () => setCurrentScreen('home')
            }
          ]
        );
      } else {
        throw new Error(res?.error || 'Failed to submit verification');
      }
    } catch (err) {
      Alert.alert('Submission Error', err.message || 'Could not submit verification request. Please check your network and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-white"
    >
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Top Header */}
      <View className="px-5 pt-4 pb-3 border-b border-[#FCE4EC] bg-white flex-row items-center justify-between">
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setCurrentScreen('home')}
          className="w-10 h-10 rounded-full bg-white items-center justify-center"
        >
          <Ionicons name="arrow-back" size={20} color="#D81B60" />
        </TouchableOpacity>

        <View className="items-center">
          <Text className="text-base font-black text-[#3A2430]">
            B2B Professional Verification
          </Text>
          <Text className="text-[11px] font-bold text-[#D81B60] tracking-wider uppercase">
            {ROLE_SHORT_TITLES[effectiveRole] || effectiveRole} Account
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => setCurrentScreen('home')}
          className="px-2.5 py-1.5 rounded-full bg-stone-100"
        >
          <Text className="text-[11px] font-bold text-stone-600">Skip to Home</Text>
        </TouchableOpacity>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand Banner */}
        <View className="items-center mb-4">
          <Text
            style={{
              fontFamily: fontsLoaded ? 'GreatVibes_400Regular' : (Platform.OS === 'ios' ? 'Snell Roundhand' : 'serif'),
            }}
            className="text-[34px] text-[#D81B60] text-center"
          >
            Salbeau Professional
          </Text>
          <Text className="text-xs text-[#8C7078] text-center font-medium mt-0.5">
            Unlock exclusive wholesale pricing, bulk quantity tiers & priority support
          </Text>
        </View>

        {/* Approved banner */}
        {isApproved && (
          <View className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 mb-5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5 flex-1 mr-2">
              <Ionicons name="shield-checkmark" size={24} color="#059669" />
              <View className="flex-1">
                <Text className="text-xs font-black text-emerald-950">
                  Account Verified & Approved
                </Text>
                <Text className="text-[11px] text-emerald-800 font-medium">
                  Exclusive {ROLE_SHORT_TITLES[effectiveRole] || effectiveRole} wholesale pricing is active on your account.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setCurrentScreen('verification_status')}
              className="bg-emerald-600 px-3 py-1.5 rounded-full"
            >
              <Text className="text-white text-[10px] font-black uppercase">View Hub</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Pending / Under review banner */}
        {isPending && (
          <View className="bg-blue-50 border border-blue-300 rounded-2xl p-4 mb-5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5 flex-1 mr-2">
              <Ionicons name="hourglass-outline" size={24} color="#2563EB" />
              <View className="flex-1">
                <Text className="text-xs font-black text-blue-950">
                  Application Under Review
                </Text>
                <Text className="text-[11px] text-blue-800 font-medium">
                  Your verification details have been received and are pending Admin verification.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setCurrentScreen('verification_status')}
              className="bg-blue-600 px-3 py-1.5 rounded-full"
            >
              <Text className="text-white text-[10px] font-black uppercase">View Status</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Resubmission / Requested Documents banner */}
        {isResubmission && (
          <View className="bg-amber-50 border border-amber-300 rounded-2xl p-4 mb-5">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="alert-circle" size={18} color="#D97706" />
              <Text className="text-xs font-black text-amber-900">
                Action Required: {requestedDocuments.length > 0 ? 'Admin Requested Verification Documents' : 'Verification Update Requested'}
              </Text>
            </View>
            <Text className="text-xs text-amber-800 leading-relaxed font-medium">
              {userProfile?.rejectionReason || userVerificationRecord?.rejection_reason || 'Please upload the requested verification documents and resubmit.'}
            </Text>
          </View>
        )}

        {/* ======================================================== */}
        {/* REGISTERED BUSINESS DETAILS SUMMARY */}
        {/* ======================================================== */}
        {!isEditingBusinessInfo && (businessName || userProfile?.businessName) ? (
          <View className="mb-6 bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
            <View className="flex-row items-center justify-between mb-3 border-b border-stone-100 pb-2.5">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-full bg-white items-center justify-center">
                  <Ionicons name="checkmark-circle" size={16} color="#D81B60" />
                </View>
                <Text className="text-xs font-black text-[#D81B60] uppercase tracking-wider">
                  Registered Business Profile
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsEditingBusinessInfo(true)}
                className="bg-white px-2.5 py-1 rounded-full border border-[#F8BBD0] flex-row items-center gap-1 active:opacity-80"
              >
                <Ionicons name="create-outline" size={13} color="#D81B60" />
                <Text className="text-[11px] font-bold text-[#D81B60]">Edit</Text>
              </TouchableOpacity>
            </View>

            <View className="gap-y-2">
              <View className="flex-row justify-between">
                <Text className="text-xs text-stone-500 font-medium">Business / Salon:</Text>
                <Text className="text-xs text-[#3A2430] font-bold">{businessName || userProfile?.businessName}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-xs text-stone-500 font-medium">Authorized Contact:</Text>
                <Text className="text-xs text-[#3A2430] font-bold">{contactName || userProfile?.name}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-xs text-stone-500 font-medium">Verified Phone:</Text>
                <Text className="text-xs text-[#3A2430] font-bold">{mobile || userProfile?.phone}</Text>
              </View>
              {(email || userProfile?.email) ? (
                <View className="flex-row justify-between">
                  <Text className="text-xs text-stone-500 font-medium">Business Email:</Text>
                  <Text className="text-xs text-[#3A2430] font-bold">{email || userProfile?.email}</Text>
                </View>
              ) : null}
              <View className="flex-row justify-between items-start">
                <Text className="text-xs text-stone-500 font-medium">Specializations:</Text>
                <Text className="text-xs text-[#D81B60] font-bold text-right flex-1 ml-2">
                  {Array.isArray(userProfile?.specializations) && userProfile.specializations.length > 0
                    ? userProfile.specializations.join(', ')
                    : (userProfile?.businessType || 'General Professional')}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-xs text-stone-500 font-medium">Experience:</Text>
                <Text className="text-xs text-[#3A2430] font-bold">{experience || userProfile?.experience || '1–3 Years'}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text className="text-xs text-stone-500 font-medium">Premises Location:</Text>
                <Text className="text-xs text-[#3A2430] font-bold text-right flex-1 ml-2" numberOfLines={2}>
                  {[address || userProfile?.address, city || userProfile?.city, state || userProfile?.state, pincode || userProfile?.pincode].filter(Boolean).join(', ')}
                </Text>
              </View>
              {(gstin || userProfile?.gstNumber) ? (
                <View className="flex-row justify-between">
                  <Text className="text-xs text-stone-500 font-medium">GSTIN:</Text>
                  <Text className="text-xs text-[#3A2430] font-bold">{gstin || userProfile?.gstNumber}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {isEditingBusinessInfo && (
          <>
        {/* ======================================================== */}
        {/* 1. PROFESSIONAL INFORMATION */}
        {/* ======================================================== */}
        <View className="mb-6 bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
          <Text className="text-xs font-black text-[#D81B60] mb-3 uppercase tracking-wider flex-row items-center">
            Professional Information
          </Text>

          {/* Professional / Business Name */}
          <View className="mb-3">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              Professional / Business Name *
            </Text>
            <TextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder="e.g. Ananya Sharma or Studio Glow"
              placeholderTextColor="#A8929A"
              className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.contactName ? 'border-red-500' : 'border-stone-300'}`}
            />
            {formErrors.contactName && (
              <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.contactName}</Text>
            )}
          </View>

          {/* Professional Type Pill */}
          <View className="mb-3">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              Professional Type
            </Text>
            <View className="flex-row gap-2">
              {['salon', 'artist', 'beautician'].map(rKey => (
                <TouchableOpacity
                  key={rKey}
                  onPress={() => setUserRole(rKey)}
                  className={`px-3 py-1.5 rounded-full border ${effectiveRole === rKey ? 'bg-white border-[#D81B60]' : 'bg-stone-50 border-stone-200'}`}
                >
                  <Text className={`text-xs font-bold ${effectiveRole === rKey ? 'text-[#D81B60]' : 'text-stone-600'}`}>
                    {ROLE_SHORT_TITLES[rKey]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Phone Number */}
          <View className="mb-3">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              Phone Number *
            </Text>
            <TextInput
              value={mobile}
              onChangeText={setMobile}
              keyboardType="phone-pad"
              placeholder="Enter 10-digit mobile number"
              placeholderTextColor="#A8929A"
              className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.mobile ? 'border-red-500' : 'border-stone-300'}`}
            />
            {formErrors.mobile && (
              <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.mobile}</Text>
            )}
          </View>

          {/* Email */}
          <View className="mb-1">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              Email Address (Optional)
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="e.g. contact@salbeau.com"
              placeholderTextColor="#A8929A"
              className="bg-white border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium"
            />
          </View>
        </View>

        {/* ======================================================== */}
        {/* 2. PERSONAL / PROFESSIONAL ADDRESS */}
        {/* ======================================================== */}
        <View className="mb-6 bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-xs font-black text-[#D81B60] uppercase tracking-wider">
              Professional Address
            </Text>

            {/* Use Current Location Button */}
            <TouchableOpacity
              onPress={() => handleUseCurrentLocation('professional')}
              disabled={isLocatingProf}
              className="bg-white border border-[#F8BBD0] px-3 py-1 rounded-full flex-row items-center gap-1.5 active:opacity-80"
            >
              {isLocatingProf ? (
                <ActivityIndicator size="small" color="#D81B60" />
              ) : (
                <Ionicons name="locate" size={13} color="#D81B60" />
              )}
              <Text className="text-[11px] font-bold text-[#D81B60]">
                {isLocatingProf ? 'Locating...' : 'Use Current Location'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Location / Map Coordinates Tag if available */}
          {locationCoords && (
            <View className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl mb-3 flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5 flex-1">
                <Ionicons name="map" size={14} color="#059669" />
                <Text className="text-[11px] font-bold text-emerald-900">
                  Location: {locationCoords}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setLocationCoords(null)}>
                <Ionicons name="close-circle" size={14} color="#059669" />
              </TouchableOpacity>
            </View>
          )}

          {/* Street Address */}
          <View className="mb-3">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              Address (House / Flat No., Street, Area) *
            </Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              placeholder="e.g. #42, Main Road, Dwaraka Nagar"
              placeholderTextColor="#A8929A"
              multiline
              numberOfLines={2}
              className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.address ? 'border-red-500' : 'border-stone-300'}`}
            />
            {formErrors.address && (
              <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.address}</Text>
            )}
          </View>

          {/* City & State */}
          <View className="flex-row gap-2.5 mb-3">
            <View className="flex-1">
              <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">City *</Text>
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="Visakhapatnam"
                placeholderTextColor="#A8929A"
                className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.city ? 'border-red-500' : 'border-stone-300'}`}
              />
              {formErrors.city && (
                <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.city}</Text>
              )}
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">State *</Text>
              <TextInput
                value={state}
                onChangeText={setState}
                placeholder="Andhra Pradesh"
                placeholderTextColor="#A8929A"
                className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.state ? 'border-red-500' : 'border-stone-300'}`}
              />
              {formErrors.state && (
                <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.state}</Text>
              )}
            </View>
          </View>

          {/* Pincode & Country */}
          <View className="flex-row gap-2.5">
            <View className="flex-1">
              <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">Pincode *</Text>
              <TextInput
                value={pincode}
                onChangeText={setPincode}
                keyboardType="numeric"
                maxLength={6}
                placeholder="530017"
                placeholderTextColor="#A8929A"
                className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.pincode ? 'border-red-500' : 'border-stone-300'}`}
              />
              {formErrors.pincode && (
                <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.pincode}</Text>
              )}
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">Country</Text>
              <TextInput
                value={country}
                onChangeText={setCountry}
                editable={false}
                className="bg-stone-100 border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-600 font-bold"
              />
            </View>
          </View>
        </View>

        {/* ======================================================== */}
        {/* 3. BUSINESS ADDRESS */}
        {/* ======================================================== */}
        <View className="mb-6 bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
          <Text className="text-xs font-black text-[#D81B60] mb-3 uppercase tracking-wider">
            Business Address
          </Text>

          {/* Checkbox: Business address is same as professional/home address */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setIsBusinessAddressSame(prev => !prev)}
            className="flex-row items-center gap-2.5 bg-stone-50 border border-stone-200 p-3 rounded-xl mb-3.5"
          >
            <View className={`w-5 h-5 rounded-md items-center justify-center border ${isBusinessAddressSame ? 'bg-[#D81B60] border-[#D81B60]' : 'bg-white border-stone-400'}`}>
              {isBusinessAddressSame && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
            </View>
            <Text className="text-xs font-bold text-[#3A2430] flex-1">
              Business address is same as professional address
            </Text>
          </TouchableOpacity>

          {isBusinessAddressSame ? (
            <View className="bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl">
              <Text className="text-[11px] font-bold text-emerald-900">
                ✓ Using professional address for business:
              </Text>
              <Text className="text-xs text-emerald-800 mt-0.5">
                {address ? `${address}, ${city}, ${state} - ${pincode}` : 'Will sync from professional address'}
              </Text>
            </View>
          ) : (
            <View className="mt-1 space-y-3">
              {/* Separate Business Name */}
              <View>
                <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
                  Business / Salon Name *
                </Text>
                <TextInput
                  value={businessName}
                  onChangeText={setBusinessName}
                  placeholder="e.g. Elegance Salon & Spa"
                  placeholderTextColor="#A8929A"
                  className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.businessName ? 'border-red-500' : 'border-stone-300'}`}
                />
                {formErrors.businessName && (
                  <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.businessName}</Text>
                )}
              </View>

              {/* Use Current Location for Business Address */}
              <View className="flex-row items-center justify-between mt-2">
                <Text className="text-[11px] font-bold text-stone-500">Business Premises Location</Text>
                <TouchableOpacity
                  onPress={() => handleUseCurrentLocation('business')}
                  disabled={isLocatingBiz}
                  className="bg-white border border-[#F8BBD0] px-3 py-1 rounded-full flex-row items-center gap-1.5"
                >
                  {isLocatingBiz ? (
                    <ActivityIndicator size="small" color="#D81B60" />
                  ) : (
                    <Ionicons name="locate" size={13} color="#D81B60" />
                  )}
                  <Text className="text-[11px] font-bold text-[#D81B60]">
                    {isLocatingBiz ? 'Locating...' : 'Use Current Location'}
                  </Text>
                </TouchableOpacity>
              </View>

              {businessLocationCoords && (
                <View className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex-row items-center justify-between">
                  <Text className="text-[11px] font-bold text-emerald-900">
                    📍 Location: {businessLocationCoords}
                  </Text>
                  <TouchableOpacity onPress={() => setBusinessLocationCoords(null)}>
                    <Ionicons name="close-circle" size={14} color="#059669" />
                  </TouchableOpacity>
                </View>
              )}

              {/* Business Street Address */}
              <View>
                <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
                  Business Address *
                </Text>
                <TextInput
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  placeholder="e.g. Shop #12, Commercial Plaza"
                  placeholderTextColor="#A8929A"
                  multiline
                  numberOfLines={2}
                  className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.businessAddress ? 'border-red-500' : 'border-stone-300'}`}
                />
                {formErrors.businessAddress && (
                  <Text className="text-[10px] text-red-500 font-bold ml-1 mt-1">{formErrors.businessAddress}</Text>
                )}
              </View>

              {/* City & State */}
              <View className="flex-row gap-2.5">
                <View className="flex-1">
                  <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">City *</Text>
                  <TextInput
                    value={businessCity}
                    onChangeText={setBusinessCity}
                    placeholder="City"
                    placeholderTextColor="#A8929A"
                    className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.businessCity ? 'border-red-500' : 'border-stone-300'}`}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">State *</Text>
                  <TextInput
                    value={businessState}
                    onChangeText={setBusinessState}
                    placeholder="State"
                    placeholderTextColor="#A8929A"
                    className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.businessState ? 'border-red-500' : 'border-stone-300'}`}
                  />
                </View>
              </View>

              {/* Pincode & Country */}
              <View className="flex-row gap-2.5">
                <View className="flex-1">
                  <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">Pincode *</Text>
                  <TextInput
                    value={businessPincode}
                    onChangeText={setBusinessPincode}
                    keyboardType="numeric"
                    maxLength={6}
                    placeholder="Pincode"
                    placeholderTextColor="#A8929A"
                    className={`bg-white border rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium ${formErrors.businessPincode ? 'border-red-500' : 'border-stone-300'}`}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">Country</Text>
                  <TextInput
                    value={businessCountry}
                    onChangeText={setBusinessCountry}
                    editable={false}
                    className="bg-stone-100 border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-stone-600 font-bold"
                  />
                </View>
              </View>
            </View>
          )}

          {/* Optional GSTIN */}
          <View className="mt-3.5">
            <Text className="text-xs font-bold text-[#553846] mb-1.5 ml-1">
              GSTIN (Optional)
            </Text>
            <TextInput
              value={gstin}
              onChangeText={setGstin}
              autoCapitalize="characters"
              placeholder="Enter 15-digit GSTIN (e.g. 22AAAAA0000A1Z5)"
              placeholderTextColor="#A8929A"
              className="bg-white border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-mono"
            />
          </View>
        </View>

        <TouchableOpacity
          onPress={() => setIsEditingBusinessInfo(false)}
          className="mb-6 bg-white py-3 rounded-xl items-center border border-[#F8BBD0] active:bg-pink-100"
        >
          <Text className="text-xs font-bold text-[#D81B60]">Save & Collapse Information</Text>
        </TouchableOpacity>
        </>
      )}

        {/* ======================================================== */}
        {/* 4. VERIFICATION DOCUMENTS — OPTIONAL */}
        {/* ======================================================== */}
        <View className="mb-6 bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs">
          <View className="flex-row items-center justify-between mb-1.5">
            <Text className="text-xs font-black text-[#D81B60] uppercase tracking-wider">
              Verification Documents
            </Text>
            <View className="bg-stone-100 px-2.5 py-0.5 rounded-full">
              <Text className="text-[10px] font-bold text-stone-600">
                Optional at Registration
              </Text>
            </View>
          </View>

          {/* Guidance note */}
          <View className="bg-white border border-[#F8BBD0] p-3 rounded-xl mb-4">
            <Text className="text-[11px] text-[#8C7078] leading-relaxed font-medium">
              Documents are optional at registration. Our verification team may request additional documents if required.
            </Text>
          </View>

          {/* 7 Standard Document Slots */}
          <View className="space-y-3">
            {STANDARD_DOCUMENT_SLOTS.map((slot) => {
              const uploadedDoc = documents.find(d => d.type === slot.key);
              const isRequestedByAdmin = requestedDocuments.includes(slot.key);

              return (
                <View
                  key={slot.key}
                  className={`p-3.5 rounded-xl border ${isRequestedByAdmin ? 'border-amber-400 bg-amber-50/50' : uploadedDoc ? 'border-emerald-300 bg-emerald-50/30' : 'border-stone-200 bg-stone-50/40'}`}
                >
                  <View className="flex-row items-center justify-between mb-1">
                    <View className="flex-row items-center gap-1.5 flex-1 mr-2">
                      <Ionicons
                        name={uploadedDoc ? "checkmark-circle" : "document-text-outline"}
                        size={16}
                        color={uploadedDoc ? "#059669" : "#D81B60"}
                      />
                      <Text className="text-xs font-bold text-[#3A2430]">
                        {slot.label}
                      </Text>
                    </View>

                    {isRequestedByAdmin ? (
                      <View className="bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                        <Text className="text-[9.5px] font-black uppercase text-amber-800">
                          Requested
                        </Text>
                      </View>
                    ) : (
                      <View className="bg-stone-200/80 px-2 py-0.5 rounded-full">
                        <Text className="text-[9.5px] font-bold text-stone-600">
                          Optional
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text className="text-[10.5px] text-stone-500 mb-2">
                    {slot.hint}
                  </Text>

                  {uploadedDoc ? (
                    <View className="bg-white p-2.5 rounded-lg border border-stone-200 flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2 flex-1 mr-2">
                        {Boolean(
                          uploadedDoc.url &&
                          typeof uploadedDoc.url === 'string' &&
                          uploadedDoc.mimeType !== 'application/pdf' &&
                          !uploadedDoc.url.toLowerCase().includes('.pdf')
                        ) ? (
                          <Image
                            source={getSafeImageSource(uploadedDoc.url)}
                            className="w-9 h-9 rounded bg-stone-100"
                            resizeMode="cover"
                          />
                        ) : (
                          <View className="w-9 h-9 rounded bg-rose-50 items-center justify-center border border-[#FCE4EC]">
                            <Ionicons name="document-text" size={18} color="#D81B60" />
                          </View>
                        )}
                        <View className="flex-1">
                          <Text className="text-xs font-bold text-stone-800 truncate" numberOfLines={1}>
                            {uploadedDoc.name}
                          </Text>
                          <Text className="text-[10px] text-emerald-700 font-bold" numberOfLines={1}>
                            ✓ Attached
                            {uploadedDoc.fileSize ? ` • ${formatBytes(uploadedDoc.fileSize)}` : ''}
                            {uploadedDoc.mimeType === 'application/pdf' || (uploadedDoc.url || '').toLowerCase().includes('.pdf') ? ' • PDF' : ''}
                          </Text>
                        </View>
                      </View>

                      <View className="flex-row items-center gap-1">
                        <TouchableOpacity
                          onPress={() => setPreviewDoc(uploadedDoc)}
                          className="px-2 py-1 rounded bg-stone-100"
                        >
                          <Text className="text-[10.5px] font-bold text-stone-700">Preview</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => openUploadModal(slot)}
                          className="px-2 py-1 rounded bg-white border border-pink-100"
                        >
                          <Text className="text-[10.5px] font-bold text-[#D81B60]">Replace</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleRemoveDoc(slot.key)}
                          className="p-1 rounded bg-rose-50"
                        >
                          <Ionicons name="trash-outline" size={14} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => openUploadModal(slot)}
                      className="bg-white border border-dashed border-[#D81B60] py-2 px-3 rounded-lg flex-row items-center justify-center gap-1.5 active:bg-pink-50"
                    >
                      <Ionicons name="cloud-upload-outline" size={14} color="#D81B60" />
                      <Text className="text-xs font-black text-[#D81B60]">
                        {isRequestedByAdmin ? 'Upload Requested Document' : 'Upload Document'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {/* SUBMIT BUTTON */}
        <TouchableOpacity
          activeOpacity={0.9}
          disabled={isSubmitting}
          onPress={handleSubmit}
          className="w-full bg-[#D81B60] py-4 rounded-full items-center justify-center shadow-lg active:opacity-90 mt-2"
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-white font-black text-base tracking-wide">
              {isResubmission ? 'Update Details & Resubmit' : (isApproved || isPending ? 'Update Verification Details' : 'Submit for Verification')}
            </Text>
          )}
        </TouchableOpacity>

        <Text className="text-[11px] text-[#8C7078] text-center mt-3 font-medium">
          Salbeau verification desk will review your details. Verification usually completes within 24 hours.
        </Text>
      </ScrollView>

      {/* MODAL: Upload / Attach Document via Camera, Gallery or File Manager */}
      <Modal
        visible={Boolean(activeUploadSlot)}
        transparent
        animationType="slide"
        onRequestClose={() => !isUploadingDoc && setActiveUploadSlot(null)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white rounded-t-3xl p-5 space-y-4">
            <View className="flex-row items-center justify-between pb-2 border-b border-stone-200">
              <View>
                <Text className="text-sm font-black text-[#3A2430]">
                  Upload {activeUploadSlot?.label}
                </Text>
                <Text className="text-[10.5px] text-stone-500 mt-0.5">
                  Supported formats: JPG, JPEG, PNG, PDF (auto-compressed in HD)
                </Text>
              </View>
              <TouchableOpacity
                disabled={isUploadingDoc}
                onPress={() => setActiveUploadSlot(null)}
              >
                <Ionicons name="close" size={20} color="#3A2430" />
              </TouchableOpacity>
            </View>

            <View>
              <Text className="text-xs font-bold text-stone-700 mb-1">Document Title</Text>
              <TextInput
                value={uploadDocName}
                onChangeText={setUploadDocName}
                editable={!isUploadingDoc}
                placeholder="e.g. My PAN Card"
                placeholderTextColor="#A8929A"
                className="bg-white border border-stone-300 rounded-xl px-3.5 py-2.5 text-xs text-[#3A2430] font-medium"
              />
            </View>

            {isUploadingDoc ? (
              <View className="py-8 items-center justify-center bg-pink-50/50 rounded-2xl border border-pink-100">
                <ActivityIndicator size="large" color="#D81B60" />
                <Text className="text-xs font-bold text-[#3A2430] mt-3">
                  Optimizing & Uploading Document...
                </Text>
                <Text className="text-[10.5px] text-stone-500 mt-1">
                  Compressing to HD quality for fast verification
                </Text>
              </View>
            ) : (
              <View className="space-y-2.5">
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickFromCamera}
                  className="flex-row items-center gap-3 p-3.5 rounded-2xl bg-pink-50/60 border border-[#F8BBD0]"
                >
                  <View className="w-10 h-10 rounded-xl bg-[#D81B60] items-center justify-center">
                    <Ionicons name="camera" size={20} color="#FFFFFF" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-black text-[#3A2430]">Take Photo (Camera)</Text>
                    <Text className="text-[10.5px] text-stone-500">Capture document directly with your camera</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#D81B60" />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickFromGallery}
                  className="flex-row items-center gap-3 p-3.5 rounded-2xl bg-stone-50 border border-stone-200"
                >
                  <View className="w-10 h-10 rounded-xl bg-purple-600 items-center justify-center">
                    <Ionicons name="images" size={20} color="#FFFFFF" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-black text-[#3A2430]">Choose from Gallery / Photos</Text>
                    <Text className="text-[10.5px] text-stone-500">Select JPG, JPEG, or PNG from photo library</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#6B7280" />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickFromFileManager}
                  className="flex-row items-center gap-3 p-3.5 rounded-2xl bg-stone-50 border border-stone-200"
                >
                  <View className="w-10 h-10 rounded-xl bg-emerald-600 items-center justify-center">
                    <Ionicons name="folder-open" size={20} color="#FFFFFF" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-black text-[#3A2430]">Browse File Manager</Text>
                    <Text className="text-[10.5px] text-stone-500">Upload PDF, JPG, JPEG, or PNG document</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#6B7280" />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              disabled={isUploadingDoc}
              onPress={() => setActiveUploadSlot(null)}
              className="w-full py-3 rounded-full bg-stone-200 items-center justify-center mt-1"
            >
              <Text className="text-xs font-bold text-stone-700">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL: Full Screen Document Preview (Image & PDF) */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View className="flex-1 bg-black/90 justify-center items-center p-4">
          <TouchableOpacity
            onPress={() => setPreviewDoc(null)}
            className="absolute top-12 right-6 w-10 h-10 rounded-full bg-white/20 items-center justify-center z-10"
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          {previewDoc && (previewDoc.mimeType === 'application/pdf' || (previewDoc.url || '').toLowerCase().includes('.pdf')) ? (
            <View className="bg-white rounded-3xl p-6 w-full max-w-sm items-center">
              <View className="w-16 h-16 rounded-2xl bg-rose-50 items-center justify-center mb-3 border border-rose-200">
                <Ionicons name="document-text" size={34} color="#D81B60" />
              </View>
              <Text className="text-sm font-black text-[#3A2430] text-center mb-1">
                {previewDoc.name || 'PDF Document'}
              </Text>
              <Text className="text-xs text-stone-500 mb-4">
                PDF Format{previewDoc.fileSize ? ` • ${formatBytes(previewDoc.fileSize)}` : ''}
              </Text>
              {Boolean(previewDoc.url) && (
                <TouchableOpacity
                  onPress={() => Linking.openURL(previewDoc.url).catch(() => Alert.alert('Unable to Open', 'PDF viewer is not available on this device.'))}
                  className="w-full py-3 rounded-full bg-[#D81B60] items-center justify-center"
                >
                  <Text className="text-xs font-black text-white">Open PDF Document</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            Boolean(previewDoc?.url && typeof previewDoc.url === 'string' && previewDoc.url.trim().length > 0) && (
              <Image
                source={getSafeImageSource(previewDoc.url)}
                className="w-full h-4/5 rounded-2xl"
                resizeMode="contain"
              />
            )
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};
