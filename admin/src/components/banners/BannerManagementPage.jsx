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
  isBannerVisibleForAudience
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
  products: propProducts = []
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

  // Preview Modal ('b2b' | 'b2c' | null)
  const [previewAudience, setPreviewAudience] = useState(null);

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
        const list = await fetchAllCentralBanners();
        setBanners(list);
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

  const openAddDrawer = () => {
    setEditingBanner(null);
    setFormErrors({});
    setFormData({
      ...EMPTY_FORM,
      displayOrder: banners.length + 1
    });
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (banner) => {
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
    const copy = {
      ...banner,
      id: `banner_${Date.now()}`,
      name: `${banner.name || banner.title} (Copy)`,
      title: `${banner.title || banner.name} (Copy)`,
      displayOrder: banners.length + 1,
      status: 'draft',
      isActive: false
    };
    const next = [...banners, copy];
    setBanners(next);
    await saveCentralBannersMaster(next);
    showToast('success', 'Banner duplicated as Draft.');
  };

  const handleToggleActive = async (banner) => {
    const next = banners.map(b =>
      b.id === banner.id
        ? { ...b, isActive: b.isActive === false, status: 'published' }
        : b
    );
    setBanners(next);
    await saveCentralBannersMaster(next);
    showToast('success', `Banner ${banner.isActive === false ? 'activated' : 'deactivated'} & synced.`);
  };

  const handleReorder = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= banners.length) return;
    const copy = [...banners];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;
    const reindexed = copy.map((b, i) => ({ ...b, displayOrder: i + 1 }));
    setBanners(reindexed);
    await saveCentralBannersMaster(reindexed);
    showToast('success', 'Display order updated & synced.');
  };

  const handleDelete = async (banner) => {
    if (!window.confirm(`Delete banner "${banner.name || banner.title}" permanently?`)) return;
    const res = await deleteBannerPermanent(banner.id, banners);
    setBanners(res.remaining);
    showToast('success', 'Banner deleted & removed from B2B/B2C homepages.');
  };

  const handleLocalImageUpload = async (file) => {
    if (!file) return;
    setIsUploadingImage(true);
    try {
      const res = await uploadOptimizedImage(file, 'banner', {
        filenamePrefix: `banner_${formData.layer}`
      });
      if (res?.publicUrl) {
        setFormData(prev => ({
          ...prev,
          imageUrl: res.publicUrl,
          mobileImageUrl: res.publicUrl
        }));
        showToast('success', 'Banner image optimized & uploaded.');
      }
    } catch (e) {
      showToast('error', 'Failed to upload image. Please check file format (JPG, PNG, WebP).');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSaveBanner = async (publishMode = 'published') => {
    const errors = {};
    if (!String(formData.name || formData.title).trim()) errors.name = 'Banner name is required.';
    if (!String(formData.imageUrl).trim()) errors.imageUrl = 'Banner image is required.';
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSaving(true);
    try {
      const record = {
        ...formData,
        id: editingBanner ? editingBanner.id : `banner_${Date.now()}`,
        title: formData.title || formData.name,
        bannerType: formData.layer,
        mobileImageUrl: formData.mobileImageUrl || formData.imageUrl,
        status: publishMode,
        isActive: publishMode === 'published'
      };

      const nextList = editingBanner
        ? banners.map(b => (b.id === editingBanner.id ? record : b))
        : [...banners, record];

      const res = await saveCentralBannersMaster(nextList);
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

  const isOfferDest = formData.destinationType === 'BOGO' || formData.destinationType === 'SPECIAL_OFFER';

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
      <div className="bg-white rounded-2xl border border-pink-100/90 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-gray-900">Banner Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Centralized 5-layer promotional banners, audience targeting (B2B / B2C), scheduling &amp; BOGO campaigns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewAudience('salon')}
            className="px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FFF5F8] hover:bg-pink-100/60 text-[#D81B60] text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <Smartphone size={14} /> Preview B2B Homepage
          </button>
          <button
            type="button"
            onClick={() => setPreviewAudience('general')}
            className="px-3.5 py-2 rounded-xl border border-pink-200 bg-[#FFF5F8] hover:bg-pink-100/60 text-[#D81B60] text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            <Smartphone size={14} /> Preview B2C Homepage
          </button>
          <button
            type="button"
            onClick={openAddDrawer}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer flex items-center gap-1.5"
          >
            <PlusCircle size={15} /> Add Banner
          </button>
        </div>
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
        <div className="inline-flex bg-[#FFF5F8] p-1 rounded-xl border border-pink-100 gap-1">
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

      {/* Banner Listing Table */}
      <div className="bg-white rounded-2xl border border-pink-100 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-3 px-3">Preview</th>
                <th className="py-3 px-3">Banner Name</th>
                <th className="py-3 px-3">Layer</th>
                <th className="py-3 px-3">Audience</th>
                <th className="py-3 px-3">Destination</th>
                <th className="py-3 px-3 text-center">Order</th>
                <th className="py-3 px-3">Schedule</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-100/60">
              {isLoading ? (
                <tr><td colSpan={9} className="py-10 text-center text-gray-400">Loading banners...</td></tr>
              ) : filteredBanners.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-gray-400">No banners match your filters. Click "Add Banner" to create one.</td></tr>
              ) : filteredBanners.map((b, idx) => {
                const lifecycle = computeBannerLifecycleStatus(b);
                const layerObj = BANNER_LAYERS.find(l => l.id === (b.layer || 'hero')) || BANNER_LAYERS[0];
                const badgeCls =
                  lifecycle === 'active'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : lifecycle === 'scheduled'
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : lifecycle === 'expired'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-gray-100 text-gray-600 border-gray-200';
                return (
                  <tr key={b.id} className="hover:bg-pink-50/30 transition-colors">
                    <td className="py-2.5 px-3">
                      <img
                        src={b.imageUrl || b.mobileImageUrl}
                        alt={b.name}
                        className="w-20 h-11 object-cover rounded-lg border border-pink-100 bg-gray-50"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-gray-900">{b.name || b.title}</div>
                      {b.subtitle && <div className="text-[11px] text-gray-500 line-clamp-1">{b.subtitle}</div>}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-gray-700">{layerObj.shortLabel}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-[#FFF5F8] border border-pink-200 text-[#D81B60] font-bold uppercase text-[10px]">
                        {b.audience === 'both' ? 'B2B + B2C' : b.audience}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-800">{b.destinationType}</div>
                      <div className="text-[10px] text-gray-500">{b.destinationId || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => handleReorder(idx, -1)} className="p-1 rounded hover:bg-pink-50 cursor-pointer"><ArrowUp size={12} /></button>
                        <span className="font-bold">{b.displayOrder}</span>
                        <button type="button" onClick={() => handleReorder(idx, 1)} className="p-1 rounded hover:bg-pink-50 cursor-pointer"><ArrowDown size={12} /></button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-gray-600">
                      {b.startDate || b.endDate ? `${b.startDate || 'Now'} → ${b.endDate || 'Always'}` : 'Always Active'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badgeCls}`}>
                        {lifecycle}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => setPreviewAudience(b.audience === 'b2b' ? 'salon' : 'general')} className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer" title="Preview">
                          <Eye size={13} />
                        </button>
                        <button type="button" onClick={() => openEditDrawer(b)} className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-[#D81B60] cursor-pointer" title="Edit">
                          <Edit size={13} />
                        </button>
                        <button type="button" onClick={() => handleDuplicate(b)} className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer" title="Duplicate">
                          <Copy size={13} />
                        </button>
                        <button type="button" onClick={() => handleToggleActive(b)} className="p-1.5 rounded-lg border border-pink-100 hover:bg-pink-50 text-gray-700 cursor-pointer" title={b.isActive ? 'Deactivate' : 'Activate'}>
                          {b.isActive ? <EyeOff size={13} /> : <CheckCircle size={13} />}
                        </button>
                        <button type="button" onClick={() => handleDelete(b)} className="p-1.5 rounded-lg border border-pink-100 hover:bg-rose-50 text-rose-600 cursor-pointer" title="Delete">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT BANNER DRAWER */}
      {isDrawerOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full flex flex-col shadow-2xl border-l border-pink-100">
            <div className="px-6 py-4 border-b border-pink-100 bg-[#FFF5F8]/70 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-gray-900">
                  {editingBanner ? 'Edit Banner' : 'Create New Banner'}
                </h3>
                <p className="text-xs text-gray-500">Configure layer, image, audience, destination &amp; offers</p>
              </div>
              <button type="button" onClick={() => setIsDrawerOpen(false)} className="p-2 rounded-full bg-white border border-pink-100 hover:bg-pink-50 text-gray-600 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Step 1: Basic Info */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">1. Basic Information &amp; Layer</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Banner Name *</label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., Diwali Salon Sale"
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 outline-none focus:border-[#D81B60]"
                    />
                    {formErrors.name && <span className="text-rose-600 text-[11px]">{formErrors.name}</span>}
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Display Title</label>
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="Headline shown on banner"
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 outline-none focus:border-[#D81B60]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={formData.subtitle}
                      onChange={(e) => setFormData({ ...formData, subtitle: e.target.value })}
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 outline-none focus:border-[#D81B60]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Banner Layer</label>
                    <select
                      value={formData.layer}
                      onChange={(e) => setFormData({ ...formData, layer: e.target.value })}
                      className="w-full border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
                    >
                      {BANNER_LAYERS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
                    </select>
                  </div>
                </div>
                <div className="px-3 py-2 rounded-xl bg-[#FFF5F8] border border-pink-100 text-[11px] text-gray-700 flex items-center justify-between">
                  <span>{activeLayerMeta.description}</span>
                  <span className="font-bold text-[#D81B60]">
                    Recommended: {activeLayerMeta.recommendedSize} ({activeLayerMeta.aspectRatio})
                  </span>
                </div>
              </div>

              {/* Step 2: Banner Image */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">2. Banner Image (JPG, PNG, WebP)</h4>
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
                    className="w-full max-h-44 object-cover rounded-2xl border border-pink-100"
                  />
                )}
                <InlineImageSection
                  onSelectImage={(url) => setFormData(prev => ({ ...prev, imageUrl: url, mobileImageUrl: url }))}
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

              {/* Step 4: Destination */}
              <div className="space-y-3">
                <h4 className="font-extrabold text-[#D81B60] uppercase tracking-wider">4. Banner Destination</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Destination Type</label>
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

                  {['COLLECTION', 'INTERNAL_PAGE', 'CUSTOM_URL'].includes(formData.destinationType) && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        {formData.destinationType === 'CUSTOM_URL' ? 'Target URL (https://...)' : 'Target Slug / Screen'}
                      </label>
                      <input
                        type="text"
                        value={formData.destinationId}
                        onChange={(e) => setFormData({ ...formData, destinationId: e.target.value, customUrl: e.target.value })}
                        placeholder={formData.destinationType === 'CUSTOM_URL' ? 'https://...' : 'e.g., best_sellers or wishlist'}
                        className="w-full border border-pink-100 rounded-xl px-3 py-2"
                      />
                    </div>
                  )}
                </div>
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

      {/* B2B / B2C MOBILE HOMEPAGE PREVIEW MODAL */}
      {previewAudience && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-pink-100 shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-pink-100 bg-[#FFF5F8] flex items-center justify-between">
              <div className="text-xs font-extrabold text-gray-900">
                Mobile Preview — {previewAudience === 'salon' ? 'B2B Wholesale Homepage' : 'B2C Retail Homepage'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewAudience(previewAudience === 'salon' ? 'general' : 'salon')}
                  className="px-2.5 py-1 rounded-lg bg-white border border-pink-200 text-[#D81B60] text-[11px] font-bold cursor-pointer"
                >
                  Switch to {previewAudience === 'salon' ? 'B2C' : 'B2B'}
                </button>
                <button type="button" onClick={() => setPreviewAudience(null)} className="p-1.5 rounded-full hover:bg-pink-100 text-gray-600 cursor-pointer">
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto bg-[#FFF8FA] space-y-4">
              {BANNER_LAYERS.map(layer => {
                const layerBanners = banners.filter(
                  b => (b.layer || 'hero') === layer.id && isBannerVisibleForAudience(b, previewAudience)
                );
                if (layerBanners.length === 0) return null;
                return (
                  <div key={layer.id} className="space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#D81B60]">
                      {layer.shortLabel} ({layerBanners.length})
                    </div>
                    <div className={layer.id === 'small_promo' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
                      {layerBanners.map(b => (
                        <div key={b.id} className="rounded-xl overflow-hidden border border-pink-200 bg-white shadow-2xs">
                          <img src={b.imageUrl || b.mobileImageUrl} alt={b.name} className="w-full h-28 object-cover" />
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
