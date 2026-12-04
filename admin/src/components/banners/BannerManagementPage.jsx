import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Image as ImageIcon,
  PlusCircle,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  Search,
  CheckCircle,
  AlertCircle,
  Layers,
  ArrowUp,
  ArrowDown,
  X,
  Upload,
  Copy,
  Smartphone,
  Tablet,
  Monitor,
  GripVertical,
  ShieldAlert,
  Gift,
  Calendar,
  ExternalLink,
  Save,
  Send
} from 'lucide-react';
import {
  BANNER_LAYERS,
  AUDIENCE_OPTIONS,
  DESTINATION_TYPES,
  OFFER_TYPES,
  fetchAllCentralBanners,
  saveCentralBannersMaster,
  deleteBannerPermanent,
  computeBannerLifecycleStatus,
  isBannerVisibleForAudience,
  validateLayerCapacity,
  fetchHomeMerchandisingConfig,
  saveHomeMerchandisingConfig
} from '../../services/bannerManagementService';
import { supabase, supabaseAdmin } from '../../config/supabase';
import { uploadOptimizedImage } from '../../services/imageStorageService';
import InlineImageSection from '../media/InlineImageSection';

const EMPTY_FORM = {
  name: '',
  title: '',
  subtitle: '',
  description: '',
  layer: 'hero',
  imageUrl: '',
  mobileImageUrl: '',
  audience: 'both',
  destinationType: 'CATEGORY',
  destinationId: '',
  categoryId: '',
  categoryName: '',
  subcategoryId: '',
  subcategoryName: '',
  searchQuery: '',
  brandId: '',
  productId: '',
  customUrl: '',
  ctaText: 'Shop Now →',
  displayOrder: 1,
  startDate: '',
  startTime: '00:00',
  endDate: '',
  endTime: '23:59',
  autoplay: true,
  autoplayDuration: 3600,
  showPagination: true,
  status: 'published',
  isActive: true,
  offerConfig: {
    offerType: 'bogo',
    offerTitle: '',
    buyQty: 1,
    getQty: 1,
    discountPercent: 0,
    discountFlat: 0,
    productIds: [],
    categoryIds: [],
    brandIds: [],
    terms: ''
  }
};

export default function BannerManagementPage({
  categories: propCategories = [],
  subcategories: propSubcategories = [],
  brands: propBrands = [],
  products: propProducts = [],
  currentAuthUser = null
}) {
  const [categories, setCategories] = useState(propCategories);
  const [subcategories, setSubcategories] = useState(propSubcategories);
  const [brands, setBrands] = useState(propBrands);
  const [products, setProducts] = useState(propProducts);

  const [banners, setBanners] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Filters
  const [audienceTab, setAudienceTab] = useState('all'); // all | b2b | b2c | both
  const [layerFilter, setLayerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState(null);

  // Drawer / Form
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Workspace Tab ('banners' | 'merchandising')
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('banners');
  const [homeSections, setHomeSections] = useState([]);
  const [isSavingSections, setIsSavingSections] = useState(false);
  const [draggedSectionId, setDraggedSectionId] = useState(null);

  // Preview Modal ('b2b' | 'b2c' | null) & Device ('mobile' | 'tablet' | 'desktop')
  const [previewAudience, setPreviewAudience] = useState(null);
  const [previewDevice, setPreviewDevice] = useState('mobile');
  const [draggedBannerId, setDraggedBannerId] = useState(null);

  const canManageBanners = useMemo(() => {
    if (!currentAuthUser) return true;
    const role = String(currentAuthUser.role || '').toLowerCase();
    if (role === 'admin' || role === 'superadmin') return true;
    const perms = currentAuthUser.permissions || {};
    if (Array.isArray(perms)) {
      return perms.includes('home_banners') || perms.includes('banners') || perms.includes('all');
    }
    if (typeof perms === 'object') {
      const p = perms.home_banners ?? perms.banners;
      if (p === undefined) return false;
      if (typeof p === 'boolean') return p;
      return Boolean(p.edit || p.create || p.manage || p.full);
    }
    return false;
  }, [currentAuthUser]);

  const showToast = useCallback((type, text) => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  useEffect(() => {
    if (propCategories.length > 0) setCategories(propCategories);
    if (propSubcategories.length > 0) setSubcategories(propSubcategories);
    if (propBrands.length > 0) setBrands(propBrands);
    if (propProducts.length > 0) setProducts(propProducts);
  }, [propCategories, propSubcategories, propBrands, propProducts]);

  useEffect(() => {
    const load = async () => {
      setIsLoading(true);
      try {
        const [list, secs] = await Promise.all([
          fetchAllCentralBanners(),
          fetchHomeMerchandisingConfig()
        ]);
        setBanners(list);
        setHomeSections(secs);
      } finally {
        setIsLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (categories.length > 0 && brands.length > 0) return;
    const fetchMeta = async () => {
      try {
        const client = supabaseAdmin || supabase;
        const [catRes, subRes, brRes] = await Promise.all([
          categories.length === 0 ? client.from('categories').select('*').order('name') : Promise.resolve({}),
          subcategories.length === 0 ? client.from('subcategories').select('*').order('name') : Promise.resolve({}),
          brands.length === 0 ? client.from('brands').select('*').eq('enabled', true).order('name') : Promise.resolve({})
        ]);
        if (catRes.data?.length) setCategories(catRes.data);
        if (subRes.data?.length) setSubcategories(subRes.data);
        if (brRes.data?.length) setBrands(brRes.data.filter(b => !b.id?.startsWith('app_')));
      } catch (_) {}
    };
    fetchMeta();
  }, []);

  const stats = useMemo(() => {
    let active = 0, scheduled = 0, inactive = 0, expired = 0;
    banners.forEach(b => {
      const st = computeBannerLifecycleStatus(b);
      if (st === 'active') active++;
      else if (st === 'scheduled') scheduled++;
      else if (st === 'expired') expired++;
      else inactive++;
    });
    return { total: banners.length, active, scheduled, inactive, expired };
  }, [banners]);

  const filteredBanners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return banners.filter(b => {
      if (audienceTab !== 'all' && (b.audience || 'both') !== audienceTab) return false;
      if (layerFilter !== 'all' && (b.layer || 'hero') !== layerFilter) return false;
      const lifecycle = computeBannerLifecycleStatus(b);
      if (statusFilter !== 'all' && lifecycle !== statusFilter) return false;
      if (q) {
        const hit =
          (b.name || '').toLowerCase().includes(q) ||
          (b.title || '').toLowerCase().includes(q) ||
          (b.destinationId || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [banners, audienceTab, layerFilter, statusFilter, searchQuery]);

  const activeLayerMeta = useMemo(() => {
    return BANNER_LAYERS.find(l => l.id === formData.layer) || BANNER_LAYERS[0];
  }, [formData.layer]);

  // Resolve all filled banner fields (name, title, subtitle, selected product/brand/category/offer) for Google Images search
  const bannerGoogleSearchContext = useMemo(() => {
    const nameStr = (formData.name || '').trim();
    const titleStr = (formData.title || '').trim();
    const subtitleStr = (formData.subtitle || '').trim();
    const destType = String(formData.destinationType || '').toUpperCase();
    let destName = '';

    if (destType === 'PRODUCT') {
      const matchedProduct = (products || []).find(p => String(p.id) === String(formData.destinationId));
      destName = matchedProduct?.name || (productSearch || '').trim();
    } else if (destType === 'BOGO' || destType === 'SPECIAL_OFFER') {
      destName = (formData.offerConfig?.offerTitle || '').trim();
    } else if (destType !== 'CUSTOM_URL') {
      destName = (formData.destinationId || formData.categoryName || '').trim();
    }

    const primaryParts = [nameStr];
    if (titleStr && titleStr.toLowerCase() !== nameStr.toLowerCase()) primaryParts.push(titleStr);
    const primaryName = primaryParts.filter(Boolean).join(' ').trim() || destName;

    const extraParts = [];
    if (destName && !primaryName.toLowerCase().includes(destName.toLowerCase())) extraParts.push(destName);
    if (subtitleStr && !primaryName.toLowerCase().includes(subtitleStr.toLowerCase())) extraParts.push(subtitleStr);

    return {
      primaryName,
      extraKeywords: extraParts.filter(Boolean).join(' ')
    };
  }, [formData, products, productSearch]);

  const layerCapacities = useMemo(() => {
    const map = {};
    BANNER_LAYERS.forEach(l => {
      const layerBanners = banners.filter(b => (b.layer || 'hero') === l.id);
      const activeCount = layerBanners.filter(b => computeBannerLifecycleStatus(b) === 'active').length;
      map[l.id] = {
        ...validateLayerCapacity(banners, l.id),
        activeCount
      };
    });
    return map;
  }, [banners]);

  const openAddDrawer = (preferredLayer = 'hero') => {
    if (!canManageBanners) {
      showToast('error', 'You do not have permission to add banners.');
      return;
    }
    const targetLayer = typeof preferredLayer === 'string' && preferredLayer !== 'all' ? preferredLayer : 'hero';
    const cap = validateLayerCapacity(banners, targetLayer);
    setEditingBanner(null);
    setFormErrors({});
    setFormData({
      ...EMPTY_FORM,
      layer: targetLayer,
      displayOrder: cap.count + 1
    });
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (banner) => {
    if (!canManageBanners) {
      showToast('error', 'View-only access: you cannot edit banners.');
      return;
    }
    setEditingBanner(banner);
    setFormErrors({});
    setFormData({
      ...EMPTY_FORM,
      ...banner,
      layer: banner.layer || banner.bannerType || 'hero',
      audience: banner.audience || 'both',
      offerConfig: { ...EMPTY_FORM.offerConfig, ...(banner.offerConfig || {}) }
    });
    setIsDrawerOpen(true);
  };

  const handleDuplicate = async (banner) => {
    if (!canManageBanners) return;
    const targetLayer = banner.layer || 'hero';
    const cap = validateLayerCapacity(banners, targetLayer);
    const copy = {
      ...banner,
      id: `banner_${Date.now()}`,
      name: `${banner.name || banner.title} (Copy)`,
      title: `${banner.title || banner.name} (Copy)`,
      displayOrder: cap.count + 1,
      status: 'draft',
      isActive: false
    };
    const next = [...banners, copy];
    const res = await saveCentralBannersMaster(next);
    if (!res.success) {
      showToast('error', res.error?.message || 'Failed to duplicate banner in database.');
      return;
    }
    setBanners(res.banners);
    showToast('success', 'Banner duplicated as Draft.');
  };

  const handleToggleActive = async (banner) => {
    if (!canManageBanners) return;
    const next = banners.map(b =>
      b.id === banner.id
        ? { ...b, isActive: b.isActive === false, status: 'published' }
        : b
    );
    const res = await saveCentralBannersMaster(next);
    if (!res.success) {
      showToast('error', res.error?.message || 'Failed to update banner status.');
      return;
    }
    setBanners(res.banners);
    showToast('success', `Banner ${banner.isActive === false ? 'activated' : 'deactivated'} & synced.`);
  };

  const handleReorderById = async (bannerId, direction) => {
    if (!canManageBanners) return;
    const idx = banners.findIndex(b => b.id === bannerId);
    if (idx < 0) return;
    const targetLayer = banners[idx].layer || 'hero';
    const layerIndices = banners
      .map((b, i) => ((b.layer || 'hero') === targetLayer ? i : -1))
      .filter(i => i >= 0);
    const posInLayer = layerIndices.indexOf(idx);
    const swapPosInLayer = posInLayer + direction;
    if (swapPosInLayer < 0 || swapPosInLayer >= layerIndices.length) return;

    const swapIdx = layerIndices[swapPosInLayer];
    const copy = [...banners];
    const temp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = temp;

    const layerCounters = {};
    const reindexed = copy.map(b => {
      const l = b.layer || 'hero';
      layerCounters[l] = (layerCounters[l] || 0) + 1;
      return { ...b, displayOrder: layerCounters[l] };
    });
    setBanners(reindexed);
    await saveCentralBannersMaster(reindexed);
    showToast('success', 'Display order updated & synced.');
  };

  const handleDropReorder = async (draggedId, targetId) => {
    if (!canManageBanners || !draggedId || !targetId || draggedId === targetId) return;
    const fromIdx = banners.findIndex(b => b.id === draggedId);
    const toIdx = banners.findIndex(b => b.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;

    const copy = [...banners];
    const [moved] = copy.splice(fromIdx, 1);
    const targetLayer = copy[toIdx >= fromIdx ? toIdx - 1 : toIdx]?.layer || moved.layer || 'hero';
    if ((moved.layer || 'hero') !== targetLayer) {
      moved.layer = targetLayer;
      moved.bannerType = targetLayer;
    }
    copy.splice(toIdx, 0, moved);

    const layerCounters = {};
    const reindexed = copy.map(b => {
      const l = b.layer || 'hero';
      layerCounters[l] = (layerCounters[l] || 0) + 1;
      return { ...b, displayOrder: layerCounters[l] };
    });
    setBanners(reindexed);
    await saveCentralBannersMaster(reindexed);
    showToast('success', 'Banner order updated via drag & drop.');
  };

  const handleDelete = async (banner) => {
    if (!canManageBanners) return;
    if (!window.confirm(`Delete banner "${banner.name || banner.title}" permanently?`)) return;
    const res = await deleteBannerPermanent(banner.id, banners);
    if (!res.success) {
      showToast('error', res.error?.message || 'Failed to delete banner from database.');
      return;
    }
    setBanners(res.remaining);
    showToast('success', 'Banner deleted & removed from B2B/B2C homepages.');
  };

  const handleLocalImageUpload = async (file) => {
    if (!file) return null;
    setIsUploadingImage(true);
    try {
      const profileType = formData.layer === 'hero' ? 'HOME_BANNER' : 'PROMOTIONAL_BANNER';
      const res = await uploadOptimizedImage(file, profileType, {
        folder: 'home-banners',
        filenamePrefix: `banner_${formData.layer || 'hero'}`
      });
      const finalUrl = res?.url || res?.masterUrl || res?.publicUrl;
      if (finalUrl) {
        setFormData(prev => ({
          ...prev,
          imageUrl: finalUrl,
          mobileImageUrl: prev.mobileImageUrl || finalUrl
        }));
        if (formErrors.imageUrl) {
          setFormErrors(prev => ({ ...prev, imageUrl: '' }));
        }
        const statsText = res?.stats?.savingsPercent > 0
          ? ` (${res.stats.originalFormatted} → ${res.stats.optimizedFormatted}, ${res.stats.savingsPercent}% smaller, HD WebP)`
          : ' (HD WebP optimized)';
        showToast('success', `Banner image optimized & uploaded${statsText}.`);
        return finalUrl;
      }
      return null;
    } catch (e) {
      showToast('error', 'Failed to upload image. Please check file format (JPG, PNG, WebP).');
      return null;
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSaveBanner = async (publishMode = 'published') => {
    if (!canManageBanners) {
      showToast('error', 'You do not have permission to save banners.');
      return;
    }
    const errors = {};
    if (!String(formData.imageUrl).trim()) errors.imageUrl = 'Banner image is required.';
    if (formData.destinationType === 'EXTERNAL_URL' && formData.destinationId && !/^https?:\/\//i.test(formData.destinationId.trim())) {
      errors.destination = 'External URL must start with http:// or https://';
    }
    if (formData.startDate && formData.endDate && formData.endDate < formData.startDate) {
      errors.schedule = 'End date cannot be earlier than start date.';
    }
    const cap = validateLayerCapacity(banners, formData.layer || 'hero', editingBanner?.id || null);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      showToast('error', Object.values(errors)[0]);
      return;
    }

    // Derive clean automatic banner label from destination / layer (no manual Basic Info form required)
    const destLabel = bannerGoogleSearchContext.extraKeywords || bannerGoogleSearchContext.primaryName || '';
    const autoName =
      String(formData.name || '').trim() ||
      destLabel ||
      `${activeLayerMeta.shortLabel} Banner #${cap.count + 1}`;
    const autoTitle = String(formData.title || '').trim() || autoName;

    setIsSaving(true);
    try {
      const profileType = formData.layer === 'hero' ? 'HOME_BANNER' : 'PROMOTIONAL_BANNER';
      let finalImageUrl = String(formData.imageUrl || '').trim();
      let finalMobileUrl = String(formData.mobileImageUrl || '').trim();

      // Auto-compress pasted base64/data URLs into HD WebP while preserving clarity
      if (finalImageUrl.startsWith('data:image/')) {
        try {
          const opt = await uploadOptimizedImage(finalImageUrl, profileType, {
            folder: 'home-banners',
            filenamePrefix: `banner_${formData.layer || 'hero'}`
          });
          if (opt?.url || opt?.masterUrl) {
            finalImageUrl = opt.url || opt.masterUrl;
          }
        } catch (_) { }
      }
      if (finalMobileUrl.startsWith('data:image/') && finalMobileUrl !== formData.imageUrl) {
        try {
          const optMob = await uploadOptimizedImage(finalMobileUrl, profileType, {
            folder: 'home-banners',
            filenamePrefix: `banner_${formData.layer || 'hero'}_mob`
          });
          if (optMob?.url || optMob?.masterUrl) {
            finalMobileUrl = optMob.url || optMob.masterUrl;
          }
        } catch (_) { }
      } else if (!finalMobileUrl || finalMobileUrl === formData.imageUrl) {
        finalMobileUrl = finalImageUrl;
      }

      const record = {
        ...formData,
        id: editingBanner ? editingBanner.id : `banner_${Date.now()}`,
        name: autoName,
        title: autoTitle,
        bannerType: formData.layer,
        imageUrl: finalImageUrl,
        mobileImageUrl: finalMobileUrl || finalImageUrl,
        status: publishMode,
        isActive: publishMode === 'published'
      };

      const nextList = editingBanner
        ? banners.map(b => (b.id === editingBanner.id ? record : b))
        : [...banners, record];

      const res = await saveCentralBannersMaster(nextList);
      if (!res.success) {
        showToast('error', res.error?.message || 'Database sync failed while saving banner.');
        return;
      }
      setBanners(res.banners);
      setIsDrawerOpen(false);
      showToast(
        'success',
        publishMode === 'published'
          ? 'Banner published & synced to B2B/B2C homepages!'
          : 'Banner saved as Draft.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const isOfferDest = ['BOGO', 'SPECIAL_OFFER', 'OFFERS', 'CAMPAIGN'].includes(formData.destinationType);

  return (
    <div className="space-y-5">
      {toastMessage && (
        <div className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2 shadow-sm ${
          toastMessage.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {toastMessage.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
          {toastMessage.text}
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-pink-100/90 p-4 sm:p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold text-gray-900">Banner Management</h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFF5F8] text-[#D81B60] border border-pink-200">
              5 Layers • Unlimited Banners
            </span>
            {!canManageBanners && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                <ShieldAlert size={11} /> View Only
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Nykaa-style 5-layer promotional banners (unlimited banners per layer) &amp; dynamic Home Page Merchandising.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center bg-[#FFF5F8] p-1 rounded-xl border border-pink-100 gap-1 max-w-full">
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('banners')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                activeWorkspaceTab === 'banners'
                  ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-2xs'
                  : 'text-gray-600 hover:text-[#D81B60]'
              }`}
            >
              5-Layer Banners ({banners.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveWorkspaceTab('merchandising')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                activeWorkspaceTab === 'merchandising'
                  ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-2xs'
                  : 'text-gray-600 hover:text-[#D81B60]'
              }`}
            >
              Home Page Merchandising ({homeSections.filter(s => s.visible !== false).length} Active)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewAudience('salon')}
            className="px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FFF5F8] hover:bg-pink-100/60 text-[#D81B60] text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <Smartphone size={14} /> Preview B2B
          </button>
          <button
            type="button"
            onClick={() => setPreviewAudience('general')}
            className="px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FFF5F8] hover:bg-pink-100/60 text-[#D81B60] text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <Smartphone size={14} /> Preview B2C
          </button>
          {canManageBanners && (
            <button
              type="button"
              onClick={() => openAddDrawer(layerFilter !== 'all' ? layerFilter : 'hero')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer flex items-center gap-1.5"
            >
              <PlusCircle size={15} /> Add Banner
            </button>
          )}
        </div>
      </div>

      {activeWorkspaceTab === 'merchandising' ? (
        <div className="bg-white rounded-2xl border border-pink-100 p-4 sm:p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-pink-100">
            <div>
              <h3 className="text-sm font-extrabold text-gray-900">Home Page Content &amp; Merchandising Sections</h3>
              <p className="text-xs text-gray-500">
                Drag and drop to reorder Nykaa-style sections, configure titles, product selection rules, display styles &amp; associated banners.
              </p>
            </div>
            {canManageBanners && (
              <button
                type="button"
                disabled={isSavingSections}
                onClick={async () => {
                  setIsSavingSections(true);
                  try {
                    const res = await saveHomeMerchandisingConfig(homeSections);
                    if (res.success) {
                      setHomeSections(res.sections);
                      showToast('success', 'Home merchandising layout saved & synced to mobile app!');
                    } else {
                      showToast('error', res.error?.message || 'Failed to save merchandising config.');
                    }
                  } finally {
                    setIsSavingSections(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save size={14} /> {isSavingSections ? 'Saving...' : 'Save & Sync Home Layout'}
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {homeSections.map((sec, sIdx) => (
              <div
                key={sec.id}
                draggable={canManageBanners}
                onDragStart={() => setDraggedSectionId(sec.id)}
                onDragOver={(e) => { if (canManageBanners) e.preventDefault(); }}
                onDrop={() => {
                  if (!canManageBanners || !draggedSectionId || draggedSectionId === sec.id) return;
                  const fromIdx = homeSections.findIndex(s => s.id === draggedSectionId);
                  const toIdx = homeSections.findIndex(s => s.id === sec.id);
                  if (fromIdx < 0 || toIdx < 0) return;
                  const copy = [...homeSections];
                  const [moved] = copy.splice(fromIdx, 1);
                  copy.splice(toIdx, 0, moved);
                  setHomeSections(copy.map((s, i) => ({ ...s, displayOrder: i + 1 })));
                  setDraggedSectionId(null);
                }}
                onDragEnd={() => setDraggedSectionId(null)}
                className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
                  sec.visible !== false ? 'bg-white border-pink-100' : 'bg-gray-50/70 border-gray-200 opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {canManageBanners && (
                      <span className="text-gray-300 hover:text-[#D81B60] cursor-grab" title="Drag to reorder section">
                        <GripVertical size={15} />
                      </span>
                    )}
                    <span className="w-6 h-6 rounded-full bg-[#FFF5F8] border border-pink-200 text-[#D81B60] text-[10px] font-black flex items-center justify-center">
                      {sIdx + 1}
                    </span>
                    <span className="text-xs font-extrabold text-gray-900">{sec.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-pink-50 text-[#D81B60] font-bold">
                      {sec.selectionRule}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canManageBanners}
                        checked={sec.visible !== false}
                        onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, visible: e.target.checked } : s))}
                      />
                      <span>{sec.visible !== false ? 'Visible' : 'Hidden'}</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Section Title</label>
                    <input
                      type="text"
                      disabled={!canManageBanners}
                      value={sec.title}
                      onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, title: e.target.value } : s))}
                      className="w-full border border-pink-100 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Subtitle</label>
                    <input
                      type="text"
                      disabled={!canManageBanners}
                      value={sec.subtitle || ''}
                      onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, subtitle: e.target.value } : s))}
                      className="w-full border border-pink-100 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Display Style</label>
                    <select
                      disabled={!canManageBanners}
                      value={sec.displayStyle || 'carousel'}
                      onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, displayStyle: e.target.value } : s))}
                      className="w-full border border-pink-100 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="carousel">Horizontal Carousel</option>
                      <option value="grid">2-Column Grid</option>
                      <option value="spotlight">Featured Spotlight</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Product Count</label>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      disabled={!canManageBanners}
                      value={sec.productCount || 10}
                      onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, productCount: Number(e.target.value) || 10 } : s))}
                      className="w-full border border-pink-100 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-0.5">Associated Banner</label>
                    <select
                      disabled={!canManageBanners}
                      value={sec.associatedBannerId || ''}
                      onChange={(e) => setHomeSections(prev => prev.map(s => s.id === sec.id ? { ...s, associatedBannerId: e.target.value } : s))}
                      className="w-full border border-pink-100 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="">None</option>
                      {banners.map(b => (
                        <option key={b.id} value={b.id}>{b.name || b.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
      <>
      {/* 5 Banner Layers Overview (Unlimited Banners Per Layer) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {BANNER_LAYERS.map((layer, lIdx) => {
          const cap = layerCapacities[layer.id] || { count: 0, activeCount: 0 };
          const isSelected = layerFilter === layer.id;
          return (
            <div
              key={layer.id}
              onClick={() => setLayerFilter(isSelected ? 'all' : layer.id)}
              className={`rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                isSelected
                  ? 'bg-[#FFF5F8] border-[#D81B60] ring-2 ring-[#D81B60]/20 shadow-xs'
                  : 'bg-white border-pink-100 hover:border-pink-300 shadow-2xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#D81B60]">
                    Layer {lIdx + 1}
                  </span>
                  <h3 className="text-xs font-extrabold text-gray-900 leading-snug">{layer.shortLabel}</h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black border bg-pink-50 text-[#D81B60] border-pink-200">
                  {cap.count} {cap.count === 1 ? 'banner' : 'banners'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] text-gray-500 font-medium">
                <span>{cap.activeCount} active</span>
                <span>{layer.recommendedSize}</span>
              </div>

              {canManageBanners && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAddDrawer(layer.id);
                  }}
                  className="w-full py-1.5 rounded-lg text-[10.5px] font-bold border transition-all flex items-center justify-center gap-1 bg-white hover:bg-[#D81B60] text-[#D81B60] hover:text-white border-pink-200 cursor-pointer"
                >
                  <PlusCircle size={12} />
                  <span>Add to {layer.shortLabel}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Simple Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Banners', val: stats.total, cls: 'text-gray-900' },
          { label: 'Active', val: stats.active, cls: 'text-emerald-700' },
          { label: 'Scheduled', val: stats.scheduled, cls: 'text-sky-700' },
          { label: 'Inactive / Draft', val: stats.inactive, cls: 'text-gray-600' },
          { label: 'Expired', val: stats.expired, cls: 'text-rose-700' }
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-xl border border-pink-100 p-3">
            <div className="text-[11px] font-semibold text-gray-500">{s.label}</div>
            <div className={`text-lg font-extrabold mt-0.5 ${s.cls}`}>{s.val}</div>
          </div>
        ))}
      </div>

      {/* Organization & Filters */}
      <div className="bg-white rounded-2xl border border-pink-100 p-3 flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-wrap items-center bg-[#FFF5F8] p-1 rounded-xl border border-pink-100 gap-1 max-w-full">
          {[
            { id: 'all', label: 'All' },
            { id: 'b2b', label: 'B2B Only' },
            { id: 'b2c', label: 'B2C Only' },
            { id: 'both', label: 'Shared (Both)' }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAudienceTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                audienceTab === t.id
                  ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-2xs'
                  : 'text-gray-600 hover:text-[#D81B60]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search banners..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-2 border border-pink-100 rounded-xl outline-none focus:border-[#D81B60]"
          />
        </div>

        <select
          value={layerFilter}
          onChange={(e) => setLayerFilter(e.target.value)}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
        >
          <option value="all">All 5 Layers</option>
          {BANNER_LAYERS.map(l => <option key={l.id} value={l.id}>{l.shortLabel}</option>)}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="scheduled">Scheduled</option>
          <option value="inactive">Inactive</option>
          <option value="draft">Draft</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {/* 2-Column Vertical Banner Grid Per Layer (Continuous Vertical Scrolling, Zero Horizontal Scroll) */}
      <div className="space-y-5">
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-pink-100 py-12 text-center text-xs text-gray-400">
            Loading banners from database...
          </div>
        ) : BANNER_LAYERS.filter(l => layerFilter === 'all' || l.id === layerFilter).map(layer => {
          const layerBanners = filteredBanners
            .filter(b => (b.layer || 'hero') === layer.id)
            .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

          return (
            <div key={layer.id} className="bg-white rounded-2xl border border-pink-100 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-pink-50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#FFF5F8] border border-pink-200 text-[#D81B60] text-[11px] font-black uppercase">
                    {layer.label}
                  </span>
                  <span className="text-xs text-gray-500 font-medium">
                    {layer.description}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-[#D81B60]">
                    {layer.recommendedSize} • {layerBanners.length} {layerBanners.length === 1 ? 'Banner' : 'Banners'}
                  </span>
                  {canManageBanners && (
                    <button
                      type="button"
                      onClick={() => openAddDrawer(layer.id)}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-[11px] font-bold shadow-2xs hover:opacity-95 cursor-pointer flex items-center gap-1"
                    >
                      <PlusCircle size={13} /> Add Banner
                    </button>
                  )}
                </div>
              </div>

              {layerBanners.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-pink-100 bg-[#FFF8FA]/60 py-8 px-4 text-center space-y-2">
                  <p className="text-xs font-semibold text-gray-500">
                    No banners in {layer.shortLabel} matching your current filters.
                  </p>
                  {canManageBanners && (
                    <button
                      type="button"
                      onClick={() => openAddDrawer(layer.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-white border border-pink-200 text-[#D81B60] text-xs font-bold hover:bg-pink-50 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <PlusCircle size={14} /> Add First {layer.shortLabel} Banner
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {layerBanners.map((b, slotIdx) => {
                    const lifecycle = computeBannerLifecycleStatus(b);
                    const badgeCls =
                      lifecycle === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : lifecycle === 'scheduled'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : lifecycle === 'expired'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-gray-100 text-gray-600 border-gray-200';

                    return (
                      <div
                        key={b.id}
                        draggable={canManageBanners}
                        onDragStart={() => setDraggedBannerId(b.id)}
                        onDragOver={(e) => { if (canManageBanners) e.preventDefault(); }}
                        onDrop={() => {
                          if (canManageBanners && draggedBannerId) handleDropReorder(draggedBannerId, b.id);
                          setDraggedBannerId(null);
                        }}
                        onDragEnd={() => setDraggedBannerId(null)}
                        className={`rounded-2xl border border-pink-100 bg-white overflow-hidden shadow-2xs hover:shadow-sm transition-all flex flex-col ${
                          draggedBannerId === b.id ? 'opacity-50 ring-2 ring-[#D81B60]/30' : ''
                        }`}
                      >
                        <div className="relative bg-gray-50 border-b border-pink-50">
                          <img
                            src={b.imageUrl || b.mobileImageUrl}
                            alt={b.name || b.title || `Banner ${slotIdx + 1}`}
                            className="w-full h-auto max-h-56 object-contain bg-[#FFF8FA]"
                          />
                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            {canManageBanners && (
                              <span
                                className="p-1 rounded-lg bg-white/95 text-gray-600 hover:text-[#D81B60] shadow-xs cursor-grab active:cursor-grabbing"
                                title="Drag to reorder"
                              >
                                <GripVertical size={14} />
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-black">
                              #{b.displayOrder || slotIdx + 1}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badgeCls}`}>
                              {lifecycle}
                            </span>
                          </div>
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-white/95 border border-pink-200 text-[#D81B60] font-extrabold uppercase text-[10px] shadow-xs">
                            {b.audience === 'both' ? 'B2B + B2C' : b.audience}
                          </span>
                        </div>

                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-extrabold text-gray-900 line-clamp-1">
                                {b.name || b.title || `${layer.shortLabel} Banner #${slotIdx + 1}`}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-600">
                              <span>
                                <strong className="text-gray-800">Opens:</strong> {b.destinationType}
                                {b.destinationId ? ` (${b.destinationId})` : ''}
                              </span>
                              <span>
                                <strong className="text-gray-800">Schedule:</strong>{' '}
                                {b.startDate || b.endDate ? `${b.startDate || 'Now'} → ${b.endDate || 'Always'}` : 'Always Active'}
                              </span>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-pink-50 flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-1">
                              {canManageBanners && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleReorderById(b.id, -1)}
                                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer"
                                    title="Move up"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReorderById(b.id, 1)}
                                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer"
                                    title="Move down"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                </>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewAudience(b.audience === 'b2b' ? 'salon' : 'general')}
                                className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer"
                                title="Preview"
                              >
                                <Eye size={13} />
                              </button>
                              {canManageBanners && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditDrawer(b)}
                                    className="px-2.5 py-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-[#D81B60] font-bold text-[11px] cursor-pointer flex items-center gap-1"
                                    title="Edit / Replace"
                                  >
                                    <Edit size={12} /> Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicate(b)}
                                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer"
                                    title="Duplicate"
                                  >
                                    <Copy size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(b)}
                                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-700 cursor-pointer"
                                    title={b.isActive ? 'Deactivate' : 'Activate'}
                                  >
                                    {b.isActive ? <EyeOff size={13} /> : <CheckCircle size={13} />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(b)}
                                    className="p-1.5 rounded-lg border border-pink-100 hover:bg-rose-50 text-rose-600 cursor-pointer"
                                    title="Delete"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      </>
      )}

      {/* CREATE / EDIT BANNER DRAWER (Simplified: No Basic Info or Layer Form Sections) */}
      {isDrawerOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full flex flex-col shadow-2xl border-l border-pink-100">
            <div className="px-6 py-4 border-b border-pink-100 bg-[#FFF5F8]/70 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-extrabold text-gray-900">
                    {editingBanner ? 'Edit Banner' : 'Add Banner'}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-white border border-pink-200 text-[#D81B60]">
                    {activeLayerMeta.label} • {activeLayerMeta.recommendedSize}
                  </span>
                </div>
                <p className="text-xs text-gray-500">Upload image, configure click destination, audience &amp; schedule</p>
              </div>
              <button type="button" onClick={() => setIsDrawerOpen(false)} className="p-2 rounded-full bg-white border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Step 1: Banner Image */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">1. Banner Image (Auto HD WebP)</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3.5 py-2 rounded-xl bg-[#FFF5F8] border border-pink-200 text-[#D81B60] font-bold cursor-pointer hover:bg-pink-100/60 flex items-center gap-1.5">
                    <Upload size={14} /> {isUploadingImage ? 'Uploading...' : 'Local Upload'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={(e) => handleLocalImageUpload(e.target.files?.[0])}
                    />
                  </label>
                  <input
                    type="url"
                    value={formData.imageUrl}
                    onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value, mobileImageUrl: e.target.value })}
                    placeholder="Or paste public image URL..."
                    className="flex-1 min-w-[200px] border border-pink-100 rounded-xl px-3 py-2 outline-none focus:border-[#D81B60]"
                  />
                </div>
                {formErrors.imageUrl && <span className="text-rose-600 text-[11px]">{formErrors.imageUrl}</span>}
                {formData.imageUrl && (
                  <img
                    src={formData.imageUrl}
                    alt="Preview"
                    className="w-full max-h-56 object-contain bg-[#FFF8FA] rounded-2xl border border-pink-100"
                  />
                )}
                <div className="pt-1">
                  <label className="block font-bold text-gray-700 mb-1">Mobile-Specific Image URL (Optional — defaults to primary)</label>
                  <input
                    type="url"
                    value={formData.mobileImageUrl || ''}
                    onChange={(e) => setFormData({ ...formData, mobileImageUrl: e.target.value })}
                    placeholder="Optional vertical/mobile crop URL..."
                    className="w-full border border-pink-100 rounded-xl px-3 py-2 outline-none focus:border-[#D81B60]"
                  />
                </div>
                <InlineImageSection
                  imageUrl={formData.imageUrl}
                  onChange={(url) => {
                    setFormData(prev => ({
                      ...prev,
                      imageUrl: url,
                      mobileImageUrl: prev.mobileImageUrl || url
                    }));
                    if (formErrors.imageUrl) {
                      setFormErrors(prev => ({ ...prev, imageUrl: '' }));
                    }
                  }}
                  entityName={bannerGoogleSearchContext.primaryName}
                  entityType="Banner"
                  folder="home-banners"
                  filenamePrefix={`banner_${formData.layer || 'hero'}`}
                  recommendedSize={activeLayerMeta.recommendedSize}
                  aspectRatio={activeLayerMeta.aspectRatio}
                  layerLabel={activeLayerMeta.shortLabel}
                  extraKeywords={bannerGoogleSearchContext.extraKeywords}
                  onUploadFile={handleLocalImageUpload}
                />
              </div>

              {/* Step 3: Target Audience */}
              <div className="space-y-2">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">3. Target Audience</h4>
                <div className="grid grid-cols-3 gap-2">
                  {AUDIENCE_OPTIONS.map(a => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, audience: a.id })}
                      className={`p-2.5 rounded-xl border text-center font-bold cursor-pointer ${
                        formData.audience === a.id
                          ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white border-transparent shadow-sm'
                          : 'bg-white border-pink-100 text-gray-700 hover:bg-pink-50/40'
                      }`}
                    >
                      {a.label.split(' (')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: When customer clicks this banner -> Open */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">2. When customer clicks this banner → Open</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Target Type</label>
                    <select
                      value={formData.destinationType}
                      onChange={(e) => setFormData({ ...formData, destinationType: e.target.value, destinationId: '' })}
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
                    >
                      {DESTINATION_TYPES.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
                    </select>
                  </div>

                  {formData.destinationType === 'CATEGORY' && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Select Category</label>
                      <select
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value, categoryId: e.target.value, categoryName: e.target.value })}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">Choose Category...</option>
                        {categories.filter(c => !c.id?.startsWith('app_')).map(c => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {formData.destinationType === 'SUBCATEGORY' && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Select Subcategory</label>
                      <select
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value, subcategoryId: e.target.value })}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">Choose Subcategory...</option>
                        {subcategories.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                      </select>
                    </div>
                  )}

                  {formData.destinationType === 'BRAND' && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Select Brand</label>
                      <select
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value, brandId: e.target.value })}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">Choose Brand...</option>
                        {brands.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                      </select>
                    </div>
                  )}

                  {formData.destinationType === 'PRODUCT' && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Search &amp; Select Product</label>
                      <input
                        type="text"
                        placeholder="Type product name..."
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        className="w-full border border-pink-100 rounded-xl px-3 py-1.5 mb-1"
                      />
                      <select
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value, productId: e.target.value })}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">Choose Product...</option>
                        {products
                          .filter(p => !productSearch || (p.name || '').toLowerCase().includes(productSearch.toLowerCase()))
                          .slice(0, 60)
                          .map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                  )}

                  {formData.destinationType === 'CUSTOM_PAGE' && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Select App Page</label>
                      <select
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value })}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">Choose Page...</option>
                        <option value="bogo_offers">Offers &amp; BOGO Deals</option>
                        <option value="category">Shop by Category</option>
                        <option value="search">All Products / Search</option>
                        <option value="wishlist">Customer Wishlist</option>
                        <option value="cart">Shopping Cart</option>
                        <option value="orders">My Orders</option>
                        <option value="profile">Account &amp; Profile</option>
                      </select>
                    </div>
                  )}

                  {['COLLECTION', 'CAMPAIGN', 'SEARCH_RESULTS', 'INTERNAL_PAGE', 'CUSTOM_URL', 'EXTERNAL_URL'].includes(formData.destinationType) && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        {['CUSTOM_URL', 'EXTERNAL_URL'].includes(formData.destinationType)
                          ? 'Target URL (https://...)'
                          : formData.destinationType === 'SEARCH_RESULTS'
                          ? 'Search Query Keywords'
                          : formData.destinationType === 'CAMPAIGN'
                          ? 'Campaign Name / Slug'
                          : 'Collection Name / Slug'}
                      </label>
                      <input
                        type="text"
                        value={formData.destinationId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData({
                            ...formData,
                            destinationId: val,
                            customUrl: val,
                            ...(formData.destinationType === 'SEARCH_RESULTS' ? { searchQuery: val } : {})
                          });
                        }}
                        placeholder={
                          ['CUSTOM_URL', 'EXTERNAL_URL'].includes(formData.destinationType)
                            ? 'https://...'
                            : formData.destinationType === 'SEARCH_RESULTS'
                            ? 'e.g., matte lipstick, vitamin c serum'
                            : formData.destinationType === 'CAMPAIGN'
                            ? 'e.g., Summer Glow Fest'
                            : 'e.g., Bridal Kit, Korean Skincare'
                        }
                        className="w-full border border-pink-100 rounded-xl px-3 py-2"
                      />
                    </div>
                  )}
                </div>

                {/* Category, Subcategory & Manual Search Name (available for every banner) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-pink-100/70">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Category (Optional)</label>
                    <select
                      value={formData.categoryName || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({
                          ...formData,
                          categoryName: val,
                          categoryId: val,
                          subcategoryId: '',
                          subcategoryName: '',
                          ...(formData.destinationType === 'CATEGORY' ? { destinationId: val } : {})
                        });
                      }}
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white text-xs"
                    >
                      <option value="">All / None</option>
                      {categories.filter(c => !c.id?.startsWith('app_')).map(c => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Subcategory (Optional)</label>
                    <select
                      value={formData.subcategoryName || formData.subcategoryId || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({
                          ...formData,
                          subcategoryName: val,
                          subcategoryId: val,
                          ...(formData.destinationType === 'SUBCATEGORY' ? { destinationId: val } : {})
                        });
                      }}
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white text-xs"
                    >
                      <option value="">All / None</option>
                      {subcategories
                        .filter(s => {
                          if (!formData.categoryName) return true;
                          const matchedCat = categories.find(c => c.name === formData.categoryName);
                          return !s.categoryId || !matchedCat || String(s.categoryId) === String(matchedCat.id);
                        })
                        .map(s => (
                          <option key={s.id} value={s.name}>{s.name}</option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Search Name (Manual Type)</label>
                    <input
                      type="text"
                      value={formData.searchQuery || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormData({
                          ...formData,
                          searchQuery: val,
                          ...(formData.destinationType === 'SEARCH_RESULTS' ? { destinationId: val } : {})
                        });
                      }}
                      placeholder="e.g. Matte Lipstick, Serum..."
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white text-xs"
                    />
                  </div>
                </div>
                {formErrors.destination && <span className="text-rose-600 text-[11px] block">{formErrors.destination}</span>}
              </div>

              {/* Step 5: Special Offer / BOGO Config */}
              {isOfferDest && (
                <div className="p-4 rounded-2xl bg-[#FFF5F8]/70 border border-pink-200 space-y-3">
                  <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider flex items-center gap-1.5">
                    <Gift size={14} /> 5. Special Offer / Buy 1 Get 1 Configuration
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Offer Type</label>
                      <select
                        value={formData.offerConfig.offerType}
                        onChange={(e) => {
                          const found = OFFER_TYPES.find(o => o.id === e.target.value);
                          setFormData({
                            ...formData,
                            offerConfig: {
                              ...formData.offerConfig,
                              offerType: e.target.value,
                              buyQty: found?.buyQty ?? 1,
                              getQty: found?.getQty ?? 1
                            }
                          });
                        }}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      >
                        {OFFER_TYPES.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Offer Headline</label>
                      <input
                        type="text"
                        value={formData.offerConfig.offerTitle}
                        onChange={(e) => setFormData({ ...formData, offerConfig: { ...formData.offerConfig, offerTitle: e.target.value } })}
                        placeholder="e.g., Buy 1 Lipstick, Get 1 Free"
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      />
                    </div>
                    {formData.offerConfig.offerType === 'percent_discount' && (
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Discount %</label>
                        <input
                          type="number"
                          value={formData.offerConfig.discountPercent}
                          onChange={(e) => setFormData({ ...formData, offerConfig: { ...formData.offerConfig, discountPercent: e.target.value } })}
                          className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                        />
                      </div>
                    )}
                    {formData.offerConfig.offerType === 'flat_discount' && (
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">Flat Discount (₹)</label>
                        <input
                          type="number"
                          value={formData.offerConfig.discountFlat}
                          onChange={(e) => setFormData({ ...formData, offerConfig: { ...formData.offerConfig, discountFlat: e.target.value } })}
                          className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-gray-700 mb-1">Terms &amp; Conditions</label>
                      <input
                        type="text"
                        value={formData.offerConfig.terms}
                        onChange={(e) => setFormData({ ...formData, offerConfig: { ...formData.offerConfig, terms: e.target.value } })}
                        placeholder="e.g., Valid on selected lipsticks. Free item equal or lesser value."
                        className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 6 & 7: Scheduling & Display Config */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">6. Scheduling &amp; Display Settings</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Start Date</label>
                    <input type="date" value={formData.startDate} onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} className="w-full border border-pink-100 rounded-xl px-2 py-1.5" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Start Time</label>
                    <input type="time" value={formData.startTime} onChange={(e) => setFormData({ ...formData, startTime: e.target.value })} className="w-full border border-pink-100 rounded-xl px-2 py-1.5" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">End Date</label>
                    <input type="date" value={formData.endDate} onChange={(e) => setFormData({ ...formData, endDate: e.target.value })} className="w-full border border-pink-100 rounded-xl px-2 py-1.5" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">End Time</label>
                    <input type="time" value={formData.endTime} onChange={(e) => setFormData({ ...formData, endTime: e.target.value })} className="w-full border border-pink-100 rounded-xl px-2 py-1.5" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 items-center pt-1">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Display Order</label>
                    <input type="number" min={1} value={formData.displayOrder} onChange={(e) => setFormData({ ...formData, displayOrder: Number(e.target.value) || 1 })} className="w-full border border-pink-100 rounded-xl px-3 py-1.5" />
                  </div>
                  <label className="flex items-center gap-2 font-bold text-gray-700 pt-1 sm:pt-4 cursor-pointer">
                    <input type="checkbox" checked={formData.autoplay} onChange={(e) => setFormData({ ...formData, autoplay: e.target.checked })} />
                    Autoplay Carousel
                  </label>
                  <label className="flex items-center gap-2 font-bold text-gray-700 pt-1 sm:pt-4 cursor-pointer">
                    <input type="checkbox" checked={formData.showPagination} onChange={(e) => setFormData({ ...formData, showPagination: e.target.checked })} />
                    Show Pagination
                  </label>
                </div>
              </div>
            </div>

            {/* Footer: Save Draft -> Preview -> Publish */}
            <div className="px-4 sm:px-6 py-4 border-t border-pink-100 bg-[#FFF5F8]/60 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setPreviewAudience(formData.audience === 'b2b' ? 'salon' : 'general')}
                className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-[#D81B60] text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Smartphone size={14} /> Preview
              </button>
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveBanner('draft')}
                  className="flex-1 sm:flex-initial px-4 py-2 rounded-xl border border-pink-200 bg-white text-gray-700 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Save size={14} /> Save Draft
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveBanner('published')}
                  className="flex-1 sm:flex-initial px-5 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Send size={14} /> {isSaving ? 'Publishing...' : 'Publish Banner'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* B2B / B2C MULTI-DEVICE HOMEPAGE PREVIEW MODAL (Mobile, Tablet, Desktop) */}
      {previewAudience && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
          <div className={`bg-white rounded-3xl border border-pink-100 shadow-2xl w-full max-h-[92vh] flex flex-col overflow-hidden transition-all ${
            previewDevice === 'desktop' ? 'max-w-5xl' : previewDevice === 'tablet' ? 'max-w-2xl' : 'max-w-md'
          }`}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-pink-100 bg-[#FFF5F8] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-gray-900">
                {previewDevice === 'desktop' ? 'Desktop' : previewDevice === 'tablet' ? 'Tablet' : 'Mobile'} Preview — {previewAudience === 'salon' ? 'B2B Wholesale' : 'B2C Retail'}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex bg-white p-0.5 rounded-lg border border-pink-200">
                  {[
                    { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                    { id: 'tablet', label: 'Tablet', Icon: Tablet },
                    { id: 'desktop', label: 'Desktop', Icon: Monitor }
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewDevice(id)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                        previewDevice === id ? 'bg-[#D81B60] text-white' : 'text-gray-600 hover:text-[#D81B60]'
                      }`}
                    >
                      <Icon size={12} />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewAudience(previewAudience === 'salon' ? 'general' : 'salon')}
                  className="px-2.5 py-1 rounded-lg bg-white border border-pink-200 text-[#D81B60] text-[11px] font-bold cursor-pointer"
                >
                  {previewAudience === 'salon' ? 'Switch B2C' : 'Switch B2B'}
                </button>
                <button type="button" onClick={() => setPreviewAudience(null)} className="p-1.5 rounded-full hover:bg-pink-100 text-gray-600 cursor-pointer">
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto bg-[#FFF8FA] space-y-4">
              {BANNER_LAYERS.every(layer =>
                banners.filter(b => (b.layer || 'hero') === layer.id && isBannerVisibleForAudience(b, previewAudience)).length === 0
              ) ? (
                <div className="py-12 text-center text-xs text-gray-400 font-semibold">
                  No active banners for {previewAudience === 'salon' ? 'B2B' : 'B2C'} audience in database yet.
                </div>
              ) : BANNER_LAYERS.map(layer => {
                const layerBanners = banners
                  .filter(b => (b.layer || 'hero') === layer.id && isBannerVisibleForAudience(b, previewAudience));
                if (layerBanners.length === 0) return null;
                const gridCls =
                  layer.id === 'small_promo'
                    ? previewDevice === 'desktop'
                      ? 'grid grid-cols-4 gap-3'
                      : 'grid grid-cols-2 gap-2'
                    : previewDevice === 'desktop' && layerBanners.length > 1 && layer.id !== 'hero'
                    ? 'grid grid-cols-3 gap-3'
                    : previewDevice === 'tablet' && layerBanners.length > 1 && layer.id !== 'hero'
                    ? 'grid grid-cols-2 gap-2.5'
                    : 'space-y-2';
                const imgHeightCls =
                  previewDevice === 'desktop' ? 'h-44' : previewDevice === 'tablet' ? 'h-36' : 'h-28';
                return (
                  <div key={layer.id} className="space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D81B60]">
                      {layer.shortLabel} ({layerBanners.length})
                    </div>
                    <div className={gridCls}>
                      {layerBanners.map(b => (
                        <div key={b.id} className="rounded-xl overflow-hidden border border-pink-200 bg-white shadow-2xs">
                          <img
                            src={previewDevice === 'mobile' ? (b.mobileImageUrl || b.imageUrl) : (b.imageUrl || b.mobileImageUrl)}
                            alt={b.name}
                            className="w-full h-auto object-contain bg-[#FFF8FA]"
                          />
                          <div className="p-2 flex items-center justify-between text-[11px]">
                            <span className="font-bold text-gray-900 truncate">{b.title || b.name}</span>
                            <span className="text-[#D81B60] font-bold shrink-0">{b.destinationType}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
