import React, { useEffect, useState } from 'react';
import {
  Globe,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import {
  DEFAULT_SEO_CONFIG,
  fetchSeoConfig,
  saveSeoConfig
} from '../../services/seoService';

const ROBOTS_OPTIONS = [
  'index, follow',
  'noindex, follow',
  'index, nofollow',
  'noindex, nofollow'
];

export default function SeoManagementPage() {
  const { currentAuthUser } = useAdmin();
  const [seoConfig, setSeoConfig] = useState(DEFAULT_SEO_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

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
      showToast('success', 'Global SEO settings saved to database and cache refreshed.');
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

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[360px]">
        <RefreshCw className="animate-spin text-[#D81B60] mr-2" size={20} />
        <span className="text-sm font-semibold text-gray-600">Loading Global SEO Settings...</span>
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
            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
              <Globe size={12} /> Global Website SEO
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 mt-1">SEO & Search Engine Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Configure your public website title, meta description, keywords, social image, and search engine indexing.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#D81B60] hover:bg-[#b81650] text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer transition"
        >
          {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
          <span>{saving ? 'Saving...' : 'Save Global SEO'}</span>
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

      {/* Global SEO Form + Preview */}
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
              <label className="text-xs font-bold text-gray-700">Meta Title</label>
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
              <label className="text-xs font-bold text-gray-700">Meta Description</label>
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
            <label className="block text-xs font-bold text-gray-700 mb-1">Keywords (comma-separated)</label>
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
              <label className="block text-xs font-bold text-gray-700 mb-1">Social / OG Image URL</label>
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
              <label className="block text-xs font-bold text-gray-700 mb-1">Robots Directive</label>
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
    </div>
  );
}
