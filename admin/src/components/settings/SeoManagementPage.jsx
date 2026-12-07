import React, { useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Search,
  FileText,
  Layers,
  Tag,
  Package,
  Map,
  Save,
  RefreshCw,
  Copy,
  Download,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import {
  DEFAULT_SEO_CONFIG,
  fetchSeoConfig,
  saveSeoConfig,
  generateSitemapXml
} from '../../services/seoService';

const SUB_TABS = [
  { id: 'global', label: 'Global SEO', icon: Globe },
  { id: 'pages', label: 'Pages & Sections', icon: FileText },
  { id: 'catalog', label: 'Catalog & Brands', icon: Layers },
  { id: 'sitemap', label: 'Sitemap & Robots', icon: Map }
];

const ROBOTS_OPTIONS = [
  'index, follow',
  'noindex, follow',
  'index, nofollow',
  'noindex, nofollow'
];

export default function SeoManagementPage() {
  const { categories = [], subcategories = [], products = [], brands = [], currentAuthUser } = useAdmin();
  const [activeSubTab, setActiveSubTab] = useState('global');
  const [seoConfig, setSeoConfig] = useState(DEFAULT_SEO_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // Catalog entity editor state
  const [entityType, setEntityType] = useState('categories');
  const [selectedEntityId, setSelectedEntityId] = useState('');
  const [entitySearch, setEntitySearch] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      const loaded = await fetchSeoConfig({ forceRefresh: true });
      if (mounted) {
        setSeoConfig(loaded);
        setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updatedBy = currentAuthUser?.email || currentAuthUser?.name || 'admin';
      const saved = await saveSeoConfig(seoConfig, updatedBy);
      setSeoConfig(saved);
      showToast('success', 'SEO settings saved to database and cache refreshed.');
    } catch (err) {
      showToast('error', `Failed to save SEO settings: ${err?.message || 'Database error'}`);
    } finally {
      setSaving(false);
    }
  };

  const updateGlobal = (field, value) => {
    setSeoConfig((prev) => ({
      ...prev,
      global: { ...prev.global, [field]: value }
    }));
  };

  const updatePage = (pageKey, field, value) => {
    setSeoConfig((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        [pageKey]: { ...(prev.pages[pageKey] || {}), [field]: value }
      }
    }));
  };

  const entityList = useMemo(() => {
    const q = entitySearch.trim().toLowerCase();
    let list = [];
    if (entityType === 'categories') list = categories;
    else if (entityType === 'subcategories') list = subcategories;
    else if (entityType === 'brands') list = brands.filter((b) => b.category !== 'SystemConfig');
    else if (entityType === 'products') list = products;

    return list
      .filter((item) => item && (item.name || item.title))
      .filter((item) => {
        if (!q) return true;
        return String(item.name || item.title || '').toLowerCase().includes(q);
      })
      .slice(0, 80);
  }, [entityType, entitySearch, categories, subcategories, brands, products]);

  const currentEntity = useMemo(
    () => entityList.find((item) => String(item.id) === String(selectedEntityId)) || entityList[0] || null,
    [entityList, selectedEntityId]
  );

  const currentEntitySeo = useMemo(() => {
    if (!currentEntity) return {};
    return (seoConfig.entities?.[entityType] || {})[String(currentEntity.id)] || {};
  }, [seoConfig, entityType, currentEntity]);

  const updateEntitySeo = (field, value) => {
    if (!currentEntity) return;
    const id = String(currentEntity.id);
    setSeoConfig((prev) => ({
      ...prev,
      entities: {
        ...prev.entities,
        [entityType]: {
          ...(prev.entities?.[entityType] || {}),
          [id]: {
            ...((prev.entities?.[entityType] || {})[id] || {}),
            name: currentEntity.name || currentEntity.title,
            [field]: value
          }
        }
      }
    }));
  };

  const sitemapXml = useMemo(
    () => generateSitemapXml(seoConfig, { categories, brands, products }),
    [seoConfig, categories, brands, products]
  );

  const handleCopySitemap = async () => {
    try {
      await navigator.clipboard.writeText(sitemapXml);
      showToast('success', 'XML Sitemap copied to clipboard.');
    } catch (_) {
      showToast('error', 'Clipboard access denied.');
    }
  };

  const handleDownloadSitemap = () => {
    const blob = new Blob([sitemapXml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[360px]">
        <RefreshCw className="animate-spin text-[#D81B60] mr-2" size={20} />
        <span className="text-sm font-semibold text-gray-600">Loading SEO Configuration...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-pink-100 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-pink-50 text-[#D81B60] border border-pink-200">
              <ShieldCheck size={12} /> Admin Private (noindex)
            </span>
            <span className="text-xs text-gray-400">Public Website SEO Control</span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 mt-1">SEO & Search Engine Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage global metadata, page-level SEO, category/brand/product overrides, Open Graph tags, and XML sitemaps.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D81B60] hover:bg-[#b81650] text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer transition"
        >
          {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
          <span>{saving ? 'Saving...' : 'Save All SEO Settings'}</span>
        </button>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold border ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-[#D81B60] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-pink-50 hover:text-[#D81B60]'
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. GLOBAL SEO */}
      {activeSubTab === 'global' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-gray-900">Global Website Metadata</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Website / Brand Name</label>
                <input
                  type="text"
                  data-no-uppercase="true"
                  value={seoConfig.global.siteName || ''}
                  onChange={(e) => updateGlobal('siteName', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Primary Site URL</label>
                <input
                  type="url"
                  data-no-uppercase="true"
                  value={seoConfig.global.siteUrl || ''}
                  onChange={(e) => updateGlobal('siteUrl', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs font-bold text-gray-700">Default Meta Title</label>
                <span className="text-[11px] text-gray-400">{(seoConfig.global.defaultTitle || '').length}/60 chars</span>
              </div>
              <input
                type="text"
                data-no-uppercase="true"
                value={seoConfig.global.defaultTitle || ''}
                onChange={(e) => updateGlobal('defaultTitle', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <label className="text-xs font-bold text-gray-700">Default Meta Description</label>
                <span className="text-[11px] text-gray-400">{(seoConfig.global.defaultDescription || '').length}/160 chars</span>
              </div>
              <textarea
                rows={3}
                data-no-uppercase="true"
                value={seoConfig.global.defaultDescription || ''}
                onChange={(e) => updateGlobal('defaultDescription', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Default Keywords (comma-separated)</label>
              <input
                type="text"
                data-no-uppercase="true"
                value={seoConfig.global.defaultKeywords || ''}
                onChange={(e) => updateGlobal('defaultKeywords', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Default OG Image URL</label>
                <input
                  type="text"
                  data-no-uppercase="true"
                  value={seoConfig.global.defaultOgImage || ''}
                  onChange={(e) => updateGlobal('defaultOgImage', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Twitter / X Handle</label>
                <input
                  type="text"
                  data-no-uppercase="true"
                  value={seoConfig.global.twitterHandle || ''}
                  onChange={(e) => updateGlobal('twitterHandle', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Default Robots Directive</label>
                <select
                  value={seoConfig.global.defaultRobots || 'index, follow'}
                  onChange={(e) => updateGlobal('defaultRobots', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white"
                >
                  {ROBOTS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Live Google SERP Preview */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-extrabold text-gray-700 uppercase tracking-wider">
              <Sparkles size={14} className="text-[#D81B60]" />
              <span>Google Search Preview</span>
            </div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
              <div className="text-xs text-emerald-700 truncate">{seoConfig.global.siteUrl || 'https://salbeau.com'}</div>
              <div className="text-base font-semibold text-blue-700 leading-snug line-clamp-2">
                {seoConfig.global.defaultTitle || 'Salbeau'}
              </div>
              <div className="text-xs text-gray-600 leading-relaxed line-clamp-3">
                {seoConfig.global.defaultDescription}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 leading-relaxed">
              <strong>Admin Security Notice:</strong> The Admin Panel (<code>#admin</code>) and Staff Portal (<code>#staff</code>) automatically enforce <code>noindex, nofollow</code> regardless of public SEO settings.
            </div>
          </div>
        </div>
      )}

      {/* 2. PAGE-LEVEL SEO */}
      {activeSubTab === 'pages' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {Object.entries(seoConfig.pages || {}).map(([key, page]) => (
            <div key={key} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-gray-900">{page.label || key}</h4>
                <span className="text-[11px] font-mono text-gray-400">{page.slug}</span>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Meta Title</label>
                <input
                  type="text"
                  data-no-uppercase="true"
                  value={page.title || ''}
                  onChange={(e) => updatePage(key, 'title', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Meta Description</label>
                <textarea
                  rows={2}
                  data-no-uppercase="true"
                  value={page.description || ''}
                  onChange={(e) => updatePage(key, 'description', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Canonical URL</label>
                  <input
                    type="text"
                    data-no-uppercase="true"
                    value={page.canonicalUrl || ''}
                    onChange={(e) => updatePage(key, 'canonicalUrl', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Robots</label>
                  <select
                    value={page.robots || 'index, follow'}
                    onChange={(e) => updatePage(key, 'robots', e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                  >
                    {ROBOTS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">OG Image</label>
                <input
                  type="text"
                  data-no-uppercase="true"
                  value={page.ogImage || ''}
                  onChange={(e) => updatePage(key, 'ogImage', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. CATALOG / ENTITY SEO */}
      {activeSubTab === 'catalog' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'categories', label: `Categories (${categories.length})`, icon: Layers },
                { id: 'subcategories', label: `Subcategories (${subcategories.length})`, icon: Layers },
                { id: 'brands', label: `Brands (${brands.filter((b) => b.category !== 'SystemConfig').length})`, icon: Tag },
                { id: 'products', label: `Products (${products.length})`, icon: Package }
              ].map((et) => {
                const Icon = et.icon;
                return (
                  <button
                    key={et.id}
                    onClick={() => {
                      setEntityType(et.id);
                      setSelectedEntityId('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      entityType === et.id
                        ? 'bg-pink-100 text-[#D81B60] border border-pink-300'
                        : 'bg-gray-50 text-gray-600 border border-gray-200'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{et.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
              <input
                type="text"
                data-no-uppercase="true"
                placeholder={`Search ${entityType}...`}
                value={entitySearch}
                onChange={(e) => setEntitySearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="border border-gray-200 rounded-xl max-h-80 overflow-y-auto divide-y divide-gray-100">
              {entityList.length === 0 ? (
                <div className="p-4 text-xs text-gray-400 text-center">No {entityType} found in database.</div>
              ) : (
                entityList.map((item) => {
                  const id = String(item.id);
                  const isSelected = currentEntity && String(currentEntity.id) === id;
                  const hasOverride = Boolean((seoConfig.entities?.[entityType] || {})[id]?.title);
                  return (
                    <button
                      key={id}
                      onClick={() => setSelectedEntityId(id)}
                      className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between cursor-pointer ${
                        isSelected ? 'bg-pink-50 text-[#D81B60] font-bold' : 'hover:bg-gray-50 text-gray-700'
                      }`}
                    >
                      <span className="truncate">{item.name || item.title}</span>
                      {hasOverride && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          SEO Set
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="lg:col-span-2 space-y-3">
              {!currentEntity ? (
                <div className="p-6 text-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-xl">
                  Select an item from the list to configure its SEO metadata.
                </div>
              ) : (
                <>
                  <div className="text-sm font-extrabold text-gray-900">
                    Editing SEO for: <span className="text-[#D81B60]">{currentEntity.name || currentEntity.title}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Meta Title</label>
                    <input
                      type="text"
                      data-no-uppercase="true"
                      placeholder={`${currentEntity.name || currentEntity.title} | Salbeau`}
                      value={currentEntitySeo.title || ''}
                      onChange={(e) => updateEntitySeo('title', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Meta Description</label>
                    <textarea
                      rows={3}
                      data-no-uppercase="true"
                      value={currentEntitySeo.description || ''}
                      onChange={(e) => updateEntitySeo('description', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Keywords</label>
                      <input
                        type="text"
                        data-no-uppercase="true"
                        value={currentEntitySeo.keywords || ''}
                        onChange={(e) => updateEntitySeo('keywords', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Canonical URL</label>
                      <input
                        type="text"
                        data-no-uppercase="true"
                        value={currentEntitySeo.canonicalUrl || ''}
                        onChange={(e) => updateEntitySeo('canonicalUrl', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">OG Image URL</label>
                      <input
                        type="text"
                        data-no-uppercase="true"
                        value={currentEntitySeo.ogImage || ''}
                        onChange={(e) => updateEntitySeo('ogImage', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">Robots Directive</label>
                      <select
                        value={currentEntitySeo.robots || 'index, follow'}
                        onChange={(e) => updateEntitySeo('robots', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                      >
                        {ROBOTS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. SITEMAP & ROBOTS */}
      {activeSubTab === 'sitemap' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <h3 className="text-sm font-extrabold text-gray-900">Sitemap Configuration</h3>
            {[
              { key: 'includeCategories', label: 'Include Categories in Sitemap' },
              { key: 'includeBrands', label: 'Include Active Brands in Sitemap' },
              { key: 'includeProducts', label: 'Include Active Products in Sitemap' }
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-xs font-semibold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(seoConfig.sitemap?.[item.key])}
                  onChange={(e) =>
                    setSeoConfig((prev) => ({
                      ...prev,
                      sitemap: { ...prev.sitemap, [item.key]: e.target.checked }
                    }))
                  }
                  className="rounded border-gray-300 text-[#D81B60]"
                />
                <span>{item.label}</span>
              </label>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Change Freq</label>
                <select
                  value={seoConfig.sitemap?.defaultChangeFreq || 'weekly'}
                  onChange={(e) =>
                    setSeoConfig((prev) => ({
                      ...prev,
                      sitemap: { ...prev.sitemap, defaultChangeFreq: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                >
                  {['daily', 'weekly', 'monthly'].map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Priority</label>
                <select
                  value={seoConfig.sitemap?.defaultPriority || '0.8'}
                  onChange={(e) =>
                    setSeoConfig((prev) => ({
                      ...prev,
                      sitemap: { ...prev.sitemap, defaultPriority: e.target.value }
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-white"
                >
                  {['1.0', '0.9', '0.8', '0.7', '0.6', '0.5'].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleCopySitemap}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <Copy size={14} /> Copy XML
              </button>
              <button
                onClick={handleDownloadSitemap}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-gray-800 cursor-pointer"
              >
                <Download size={14} /> Download
              </button>
            </div>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-6 space-y-3">
            <h3 className="text-sm font-extrabold text-gray-900">Generated sitemap.xml Preview</h3>
            <pre className="bg-slate-900 text-emerald-300 p-4 rounded-xl text-[11px] font-mono overflow-auto max-h-96">
              {sitemapXml}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
