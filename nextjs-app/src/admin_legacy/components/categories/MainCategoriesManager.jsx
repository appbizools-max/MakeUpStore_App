import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FolderPlus,
  Layers,
  Search,
  PlusCircle,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  X,
  Save,
  Image as ImageIcon,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Check,
  Eye,
  EyeOff,
  Sparkles,
  ChevronRight,
  Filter,
  Tag,
  GripVertical,
  Upload,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import InlineImageSection from '../media/InlineImageSection';
import CategoryImportModal from './CategoryImportModal';
import { exportCategoriesToExcel } from '../../utils/categoryExcelService';
import { supabase, supabaseAdmin } from '../../config/supabase';
import { useAdmin } from '../../context/AdminContext';

// Helper for generating clean slugs internally (not shown in UI)
export const generateSlug = (name) => {
  if (!name) return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/&/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export default function MainCategoriesManager({
  onRefreshMaster,
  onNavigateToProducts
}) {
  const adminCtx = useAdmin?.() || {};
  // Master Data Control: Only authorized administrators can add, edit, or delete categories & subcategories.
  // Employees can view and select existing categories, but cannot mutate master hierarchy.
  const isEmployee = adminCtx?.currentAuthUser?.role === 'employee' || adminCtx?.currentAuthUser?.role === 'staff';
  const isAdmin = Boolean(
    !isEmployee && (
      !adminCtx?.currentAuthUser?.role ||
      adminCtx?.currentAuthUser?.role === 'admin' ||
      adminCtx?.currentAuthUser?.role === 'superadmin'
    )
  );

  // Core Data States from PostgreSQL
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);
  const [productTypes, setProductTypes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  // Active View / Hierarchy Navigation:
  // 'categories' (Level 1: Main Categories)
  // 'subcategories' (Level 2: Subcategories under selected Main Category)
  // 'product_types' (Level 3: Select Categories / Product Types under selected Subcategory)
  const [currentView, setCurrentView] = useState('categories');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState(null);

  // Search & Filters for Main Categories (Level 1)
  const [catSearch, setCatSearch] = useState('');
  const [catStatusFilter, setCatStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [catMobileFilter, setCatMobileFilter] = useState('all'); // 'all' | 'visible' | 'hidden'

  // Search & Filters for Subcategories (Level 2)
  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [subMobileFilter, setSubMobileFilter] = useState('all'); // 'all' | 'visible' | 'hidden'

  // Search & Filters for Select Categories / Product Types (Level 3)
  const [ptSearch, setPtSearch] = useState('');
  const [ptStatusFilter, setPtStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [ptMobileFilter, setPtMobileFilter] = useState('all'); // 'all' | 'visible' | 'hidden'

  // All Category Circle Image (Home Screen "All" tab)
  const [allCategoryImage, setAllCategoryImage] = useState('');
  const [isSavingAllImage, setIsSavingAllImage] = useState(false);

  useEffect(() => {
    const loadAllCatImg = async () => {
      try {
        const client = supabaseAdmin || supabase;
        const { data } = await client
          .from('brands')
          .select('logo')
          .eq('id', 'app_all_category_image')
          .maybeSingle();
        if (data?.logo !== undefined && data?.logo !== null) {
          setAllCategoryImage(String(data.logo || ''));
        }
      } catch (_) { }
    };
    loadAllCatImg();
  }, []);

  const handleSaveAllCategoryImage = async (newUrl) => {
    const cleanUrl = String(newUrl || '').trim();
    setAllCategoryImage(cleanUrl);
    if (!isAdmin) return;
    setIsSavingAllImage(true);
    try {
      const client = supabaseAdmin || supabase;
      const { error } = await client.from('brands').upsert({
        id: 'app_all_category_image',
        name: 'All Category Image',
        logo: cleanUrl,
        enabled: false,
        sort_order: 9995,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
      if (error) {
        showNotice('Failed to save "All" category image: ' + error.message, 'error');
      } else {
        showNotice(cleanUrl ? '"All" category image updated & synced to mobile app!' : '"All" category image cleared.');
      }
    } catch (err) {
      showNotice('Error saving "All" category image: ' + (err.message || String(err)), 'error');
    } finally {
      setIsSavingAllImage(false);
    }
  };

  // Drag and Drop State for ordering
  const [dragItemIndex, setDragItemIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);

  // Modal States: null | 'add_category' | 'edit_category' | 'add_subcategory' | 'edit_subcategory' | 'add_product_type' | 'edit_product_type'
  const [modalMode, setModalMode] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const drawerScrollRef = useRef(null);

  // Always reset drawer scroll to initial starting top when any modal opens
  useEffect(() => {
    if (modalMode) {
      if (drawerScrollRef.current) {
        drawerScrollRef.current.scrollTop = 0;
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [modalMode]);

  // Category Form State
  const [categoryFormData, setCategoryFormData] = useState({
    id: '',
    name: '',
    description: '',
    image: '',
    color: '#FCE4EC',
    icon: 'Sparkles',
    is_active: true,
    show_in_mobile_app: true
  });

  // Subcategory Form State
  const [subFormData, setSubFormData] = useState({
    id: '',
    category_id: '',
    name: '',
    description: '',
    image: '',
    is_active: true,
    show_in_mobile_app: true
  });

  // Select Category / Product Type Form State (Level 3)
  const [ptFormData, setPtFormData] = useState({
    id: '',
    category_id: '',
    subcategory_id: '',
    name: '',
    description: '',
    image: '',
    is_active: true,
    show_in_mobile_app: true
  });

  const [formErrors, setFormErrors] = useState({});

  // Safe Delete Dialog State
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    type: 'category', // 'category' | 'subcategory' | 'product_type'
    item: null,
    isChecking: false,
    hasRelations: false,
    childCount: 0,
    productsCount: 0,
    isDeleting: false
  });

  // Wipe All Images Modal State
  const [isWipeModalOpen, setIsWipeModalOpen] = useState(false);
  const [isWipingImages, setIsWipingImages] = useState(false);

  // Category Excel Import / Export State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importScope, setImportScope] = useState('all'); // 'categories' | 'subcategories' | 'product_types' | 'all'

  const showNotice = (message, type = 'success') => {
    setNotice({ message, type });
    setTimeout(() => setNotice(null), 4000);
  };

  // ── EXCEL EXPORT HANDLER ─────────────────────────────────────────────
  const handleExportScope = (scope) => {
    try {
      exportCategoriesToExcel({
        categories,
        subcategories,
        productTypes,
        scope,
        selectedCategory,
        selectedSubcategory
      });
      showNotice(`Exported ${scope.replace('_', ' ')} Excel successfully!`, 'success');
    } catch (err) {
      console.error('Export error:', err);
      showNotice('Failed to export Excel: ' + err.message, 'error');
    }
  };

  // ── EXCEL IMPORT CONFIRMATION HANDLER ────────────────────────────────
  const handleConfirmCategoryImport = async (rows, mode, scope) => {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;

    try {
      let mergedCats = [...categories];
      let mergedSubs = [...subcategories];
      let mergedPTs = [...productTypes];

      const validRows = rows.filter(r => r.isValid && r.name);
      const invalidRows = rows.filter(r => !r.isValid);
      failed = invalidRows.length;

      const catMap = new Map();
      mergedCats.forEach(c => catMap.set(c.name.trim().toLowerCase(), c));

      const subMap = new Map();
      mergedSubs.forEach(s => {
        const cat = mergedCats.find(c => c.id === (s.category_id || s.categoryId));
        const catName = (cat?.name || '').trim().toLowerCase();
        subMap.set(`${catName}:::${(s.name || '').trim().toLowerCase()}`, s);
      });

      const ptMap = new Map();
      mergedPTs.forEach(pt => {
        const cat = mergedCats.find(c => c.id === (pt.category_id || pt.categoryId));
        const sub = mergedSubs.find(s => s.id === (pt.subcategory_id || pt.subcategoryId));
        const catName = (cat?.name || '').trim().toLowerCase();
        const subName = (sub?.name || '').trim().toLowerCase();
        ptMap.set(`${catName}:::${subName}:::${(pt.name || '').trim().toLowerCase()}`, pt);
      });

      const ensureCategory = (catName) => {
        const cleanName = (catName || 'General').trim();
        const norm = cleanName.toLowerCase();
        let cat = catMap.get(norm);
        if (!cat) {
          cat = {
            id: `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            slug: generateSlug(cleanName),
            icon: 'Sparkles',
            color: '#FCE4EC',
            image: '',
            sort_order: mergedCats.length + 1,
            enabled: true,
            is_active: true
          };
          mergedCats.push(cat);
          catMap.set(norm, cat);
        }
        return cat;
      };

      const ensureSubcategory = (catId, catName, subName) => {
        const cleanSub = (subName || 'General').trim();
        const normSub = cleanSub.toLowerCase();
        const normCat = (catName || 'General').trim().toLowerCase();
        const key = `${normCat}:::${normSub}`;
        let sub = subMap.get(key);
        if (!sub) {
          sub = {
            id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            category_id: catId,
            categoryId: catId,
            name: cleanSub,
            slug: generateSlug(cleanSub),
            image: '',
            tagline: '',
            sort_order: mergedSubs.filter(s => (s.category_id || s.categoryId) === catId).length + 1,
            enabled: true,
            is_active: true
          };
          mergedSubs.push(sub);
          subMap.set(key, sub);
        }
        return sub;
      };

      const catRows = validRows.filter(r => r.levelType === 'category');
      const subRows = validRows.filter(r => r.levelType === 'subcategory');
      const ptRows = validRows.filter(r => r.levelType === 'product_type');

      // 1. Process Main Categories
      for (const row of catRows) {
        const norm = row.name.trim().toLowerCase();
        const existing = catMap.get(norm);
        if (existing) {
          if (mode === 'update_existing') {
            if (row.imageUrl) existing.image = row.imageUrl;
            if (row.displayOrder) existing.sort_order = row.displayOrder;
            if (row.isEnabled !== undefined) {
              existing.enabled = row.isEnabled;
              existing.is_active = row.isEnabled;
            }
            updated++;
          } else {
            skipped++;
          }
        } else {
          const newCat = {
            id: row.matchedId || `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: row.name.trim(),
            slug: generateSlug(row.name),
            icon: 'Sparkles',
            color: '#FCE4EC',
            image: row.imageUrl || '',
            sort_order: row.displayOrder || (mergedCats.length + 1),
            enabled: row.isEnabled !== false,
            is_active: row.isEnabled !== false
          };
          mergedCats.push(newCat);
          catMap.set(norm, newCat);
          created++;
        }
      }

      // 2. Process Subcategories
      for (const row of subRows) {
        const parentCat = ensureCategory(row.parentCategory || selectedCategory?.name || 'General');
        const normSub = row.name.trim().toLowerCase();
        const key = `${parentCat.name.trim().toLowerCase()}:::${normSub}`;
        const existing = subMap.get(key);

        if (existing) {
          if (mode === 'update_existing') {
            if (row.imageUrl) existing.image = row.imageUrl;
            if (row.description) existing.tagline = row.description;
            if (row.displayOrder) existing.sort_order = row.displayOrder;
            if (row.isEnabled !== undefined) {
              existing.enabled = row.isEnabled;
              existing.is_active = row.isEnabled;
            }
            updated++;
          } else {
            skipped++;
          }
        } else {
          const newSub = {
            id: row.matchedId || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            category_id: parentCat.id,
            categoryId: parentCat.id,
            name: row.name.trim(),
            slug: generateSlug(row.name),
            image: row.imageUrl || '',
            tagline: row.description || '',
            sort_order: row.displayOrder || (mergedSubs.filter(s => (s.category_id || s.categoryId) === parentCat.id).length + 1),
            enabled: row.isEnabled !== false,
            is_active: row.isEnabled !== false
          };
          mergedSubs.push(newSub);
          subMap.set(key, newSub);
          created++;
        }
      }

      // 3. Process Select Categories / Product Types
      for (const row of ptRows) {
        const parentCat = ensureCategory(row.parentCategory || selectedCategory?.name || 'General');
        const parentSub = ensureSubcategory(parentCat.id, parentCat.name, row.parentSubcategory || selectedSubcategory?.name || 'General');
        const normPT = row.name.trim().toLowerCase();
        const key = `${parentCat.name.trim().toLowerCase()}:::${parentSub.name.trim().toLowerCase()}:::${normPT}`;
        const existing = ptMap.get(key);

        if (existing) {
          if (mode === 'update_existing') {
            if (row.imageUrl) existing.image = row.imageUrl;
            if (row.description) existing.description = row.description;
            if (row.displayOrder) existing.sort_order = row.displayOrder;
            if (row.isEnabled !== undefined) {
              existing.enabled = row.isEnabled;
              existing.is_active = row.isEnabled;
            }
            updated++;
          } else {
            skipped++;
          }
        } else {
          const newPT = {
            id: row.matchedId || `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            category_id: parentCat.id,
            categoryId: parentCat.id,
            subcategory_id: parentSub.id,
            subcategoryId: parentSub.id,
            name: row.name.trim(),
            slug: generateSlug(row.name),
            image: row.imageUrl || '',
            description: row.description || '',
            sort_order: row.displayOrder || (mergedPTs.filter(p => (p.subcategory_id || p.subcategoryId) === parentSub.id).length + 1),
            enabled: row.isEnabled !== false,
            is_active: row.isEnabled !== false,
            show_in_mobile_app: row.showInMobile !== false
          };
          mergedPTs.push(newPT);
          ptMap.set(key, newPT);
          created++;
        }
      }

      // Persist to Store Database
      const success = await persistHierarchy(mergedCats, mergedSubs, mergedPTs);
      if (!success) {
        throw new Error('Database persistence failed.');
      }

      // Instant synchronization across app and product forms
      if (adminCtx?.setCategories) {
        adminCtx.setCategories(mergedCats);
      }
      if (typeof onRefreshMaster === 'function') {
        onRefreshMaster();
      }

      return {
        created,
        updated,
        skipped,
        failed
      };
    } catch (err) {
      console.error('Import error:', err);
      throw err;
    }
  };

  // ── WIPE ALL IMAGES COMPLETELY FROM DATABASE & ADMIN PANEL ───────────
  const handleWipeAllImages = async () => {
    setIsWipingImages(true);
    try {
      const client = supabaseAdmin || supabase;

      // 1. Clear categories table image and icon
      try {
        await client.from('categories').update({ image: '', icon: '' }).neq('id', '___salbeau_dummy___');
      } catch (e) {
        console.warn('Clear categories images error:', e);
      }

      // 2. Clear subcategories table image
      try {
        await client.from('subcategories').update({ image: '' }).neq('id', '___salbeau_dummy___');
      } catch (e) {
        console.warn('Clear subcategories images error:', e);
      }

      // 3. Clear product_types table image
      try {
        await client.from('product_types').update({ image: '' }).neq('id', '___salbeau_dummy___');
      } catch (_) { }

      // 4. Clear products image & images
      try {
        await client.from('products').update({ image: '', images: [] }).neq('id', '___salbeau_dummy___');
      } catch (e) {
        console.warn('Clear products images error:', e);
      }

      // 5. Clear brands logo (excluding config records)
      try {
        await client.from('brands').update({ logo: '' })
          .neq('id', 'salbeau_category_subcategory_hierarchy')
          .neq('id', 'app_category_order_config');
      } catch (_) { }

      // 6. Strip all images from local memory categories & subcategories & productTypes
      const cleanCategories = categories.map(c => ({ ...c, image: '', icon: '' }));
      const cleanSubcategories = subcategories.map(s => ({ ...s, image: '' }));
      const cleanProductTypes = productTypes.map(pt => ({ ...pt, image: '' }));

      // 7. Update the hierarchy configuration record in brands table
      await client.from('brands').upsert({
        id: 'salbeau_category_subcategory_hierarchy',
        name: 'Salbeau Category & Subcategory Master Hierarchy',
        logo: JSON.stringify({
          categories: cleanCategories,
          subcategories: cleanSubcategories,
          leafCategories: cleanProductTypes,
          product_types: cleanProductTypes,
          updatedAt: new Date().toISOString()
        }),
        enabled: true
      });

      await client.from('brands').upsert({
        id: 'app_category_order_config',
        name: 'Category Order Config',
        logo: JSON.stringify(cleanCategories),
        enabled: true
      });

      // 8. Update local React state
      setCategories(cleanCategories);
      setSubcategories(cleanSubcategories);
      setProductTypes(cleanProductTypes);

      setIsWipeModalOpen(false);
      showNotice('All images have been completely removed from database and admin panel!', 'success');
    } catch (err) {
      console.error('Wipe images error:', err);
      showNotice(`Failed to remove images: ${err.message || 'Unknown database error'}`, 'error');
    } finally {
      setIsWipingImages(false);
    }
  };

  // ── 1. LOAD DATA FROM SUPABASE ──────────────────────────────────────
  const loadHierarchyData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const client = supabaseAdmin || supabase;
      // Parallel fetch categories, subcategories, and hierarchy snapshot
      const [catRes, subRes, hierRes] = await Promise.all([
        client.from('categories').select('*').order('sort_order', { ascending: true }),
        client.from('subcategories').select('*').order('sort_order', { ascending: true }),
        client.from('brands').select('logo').eq('id', 'salbeau_category_subcategory_hierarchy').maybeSingle()
      ]);

      if (catRes?.error) {
        throw new Error(catRes.error?.message || (typeof catRes.error === 'string' ? catRes.error : 'Failed to load categories'));
      }
      if (subRes?.error) {
        throw new Error(subRes.error?.message || (typeof subRes.error === 'string' ? subRes.error : 'Failed to load subcategories'));
      }

      const catData = catRes.data || [];
      const subData = subRes.data || [];
      const hierData = hierRes.data || null;

      let hierCategoriesMap = new Map();
      let hierSubsMap = new Map();
      let rawLeafCategories = [];

      if (hierData?.logo) {
        try {
          const parsed = JSON.parse(hierData.logo);
          if (Array.isArray(parsed?.categories)) {
            parsed.categories.forEach(hc => {
              if (hc.id) hierCategoriesMap.set(hc.id, hc);
              if (hc.name) hierCategoriesMap.set(hc.name.toLowerCase().trim(), hc);
            });
          }
          if (Array.isArray(parsed?.subcategories)) {
            parsed.subcategories.forEach(hs => {
              if (hs.id) hierSubsMap.set(hs.id, hs);
              const key = `${hs.category_id || hs.categoryId}_${(hs.name || '').toLowerCase().trim()}`;
              hierSubsMap.set(key, hs);
            });
          }
          if (Array.isArray(parsed?.leafCategories)) {
            rawLeafCategories = parsed.leafCategories;
          } else if (Array.isArray(parsed?.product_types)) {
            rawLeafCategories = parsed.product_types;
          }
        } catch (_) { }
      }

      // 4. Normalize Categories
      const normalizedCategories = (catData || []).map((c, index) => {
        const extra = hierCategoriesMap.get(c.id) || hierCategoriesMap.get(c.name?.toLowerCase().trim()) || {};
        const sortOrder = typeof c.sort_order === 'number' ? c.sort_order : (typeof extra.display_order === 'number' ? extra.display_order : index + 1);
        const isActive = c.enabled !== false && c.enabled !== 'false' && c.enabled !== 0;
        const showMobile = extra.show_in_mobile_app !== undefined ? extra.show_in_mobile_app : (c.show_in_mobile_app !== undefined ? c.show_in_mobile_app : true);

        return {
          id: c.id,
          name: c.name || '',
          slug: c.slug || extra.slug || generateSlug(c.name),
          description: c.description || extra.description || '',
          image: c.image || extra.image || '',
          image_url: c.image || extra.image || '',
          color: c.color || extra.color || '#FCE4EC',
          icon: c.icon || extra.icon || 'Sparkles',
          sort_order: sortOrder,
          display_order: sortOrder,
          enabled: isActive,
          is_active: isActive,
          show_in_mobile_app: showMobile,
          created_at: c.created_at || extra.created_at || null,
          updated_at: c.updated_at || extra.updated_at || null
        };
      }).sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

      // Also ensure any categories mentioned in brands are included in the categories page
      const knownCatNames = new Set(normalizedCategories.map(c => (c.name || '').trim().toLowerCase()));
      (adminCtx?.brands || []).forEach(b => {
        const cats = Array.isArray(b.categories) ? b.categories : (b.category ? [b.category] : []);
        cats.forEach(catName => {
          const cleanName = (catName || '').trim();
          if (cleanName && !knownCatNames.has(cleanName.toLowerCase())) {
            knownCatNames.add(cleanName.toLowerCase());
            const catSlug = generateSlug(cleanName) || ('cat_' + cleanName.toLowerCase().replace(/\s+/g, '_'));
            normalizedCategories.push({
              id: catSlug,
              name: cleanName,
              slug: catSlug,
              description: `Brand category for ${b.name || 'catalog'}`,
              image: '',
              image_url: '',
              color: '#FCE4EC',
              icon: 'Sparkles',
              sort_order: normalizedCategories.length + 1,
              display_order: normalizedCategories.length + 1,
              enabled: true,
              is_active: true,
              show_in_mobile_app: true,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            });
          }
        });
      });

      // 5. Normalize Subcategories
      const normalizedSubcategories = (subData || []).map((s, index) => {
        const extra = hierSubsMap.get(s.id) || hierSubsMap.get(`${s.category_id}_${(s.name || '').toLowerCase().trim()}`) || {};
        const sortOrder = typeof s.sort_order === 'number' ? s.sort_order : (typeof extra.display_order === 'number' ? extra.display_order : index + 1);
        const isActive = s.enabled !== false && s.enabled !== 'false' && s.enabled !== 0;
        const showMobile = extra.show_in_mobile_app !== undefined ? extra.show_in_mobile_app : (s.show_in_mobile_app !== undefined ? s.show_in_mobile_app : true);

        return {
          id: s.id,
          category_id: s.category_id,
          categoryId: s.category_id,
          name: s.name || '',
          slug: s.slug || extra.slug || generateSlug(s.name),
          description: s.description || s.tagline || extra.description || extra.tagline || '',
          tagline: s.tagline || s.description || extra.tagline || extra.description || '',
          image: s.image || extra.image || '',
          image_url: s.image || extra.image || '',
          sort_order: sortOrder,
          display_order: sortOrder,
          enabled: isActive,
          is_active: isActive,
          show_in_mobile_app: showMobile,
          created_at: s.created_at || extra.created_at || null,
          updated_at: s.updated_at || extra.updated_at || null
        };
      }).sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

      // 6. Normalize Select Categories / Product Types
      const normalizedProductTypes = (rawLeafCategories || []).map((pt, index) => {
        const sortOrder = typeof pt.sort_order === 'number' ? pt.sort_order : (typeof pt.display_order === 'number' ? pt.display_order : index + 1);
        const isActive = pt.enabled !== false && pt.enabled !== 'false' && pt.is_active !== false;
        const showMobile = pt.show_in_mobile_app !== undefined ? pt.show_in_mobile_app : true;

        return {
          id: pt.id || `pt_${generateSlug(pt.name)}_${Date.now().toString(36)}`,
          category_id: pt.category_id || pt.categoryId || '',
          categoryId: pt.category_id || pt.categoryId || '',
          subcategory_id: pt.subcategory_id || pt.subcategoryId || '',
          subcategoryId: pt.subcategory_id || pt.subcategoryId || '',
          name: pt.name || '',
          slug: pt.slug || generateSlug(pt.name),
          description: pt.description || pt.tagline || '',
          tagline: pt.description || pt.tagline || '',
          image: pt.image || pt.image_url || '',
          image_url: pt.image || pt.image_url || '',
          sort_order: sortOrder,
          display_order: sortOrder,
          enabled: isActive,
          is_active: isActive,
          show_in_mobile_app: showMobile,
          created_at: pt.created_at || null,
          updated_at: pt.updated_at || null
        };
      }).sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

      setCategories(normalizedCategories);
      setSubcategories(normalizedSubcategories);
      setProductTypes(normalizedProductTypes);

      // Keep selected category & subcategory synced if active
      setSelectedCategory(prev => {
        if (!prev) return null;
        return normalizedCategories.find(c => c.id === prev.id) || null;
      });

      setSelectedSubcategory(prev => {
        if (!prev) return null;
        return normalizedSubcategories.find(s => s.id === prev.id) || null;
      });
    } catch (err) {
      const errMsg = err?.message || (typeof err === 'string' ? err : 'Unable to load categories. Please check database connection.');
      console.warn('Category hierarchy load fallback:', errMsg);
      if (Array.isArray(adminCtx?.categories) && adminCtx.categories.length > 0) {
        setCategories(adminCtx.categories);
      }
      if (Array.isArray(adminCtx?.subcategories) && adminCtx.subcategories.length > 0) {
        setSubcategories(adminCtx.subcategories);
      }
      setFetchError(errMsg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHierarchyData();
  }, [loadHierarchyData]);

  // ── 2. REALTIME SUBSCRIPTION (DISABLED: Admin stays calm without unexpected auto-refresh) ──
  // Data refreshes smoothly on demand when admin clicks the "Refresh" button.

  // ── Keyboard Escape Dismissal & Background Scroll Lock ───────────────
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (modalMode && !isSaving) {
          closeModal();
        } else if (deleteModal.isOpen && !deleteModal.isDeleting && !deleteModal.isChecking) {
          setDeleteModal({
            isOpen: false,
            type: 'category',
            item: null,
            isChecking: false,
            hasRelations: false,
            childCount: 0,
            productsCount: 0,
            isDeleting: false
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalMode, isSaving, deleteModal]);

  useEffect(() => {
    if (modalMode || deleteModal.isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [modalMode, deleteModal.isOpen]);

  // ── 3. PERSISTENCE HELPER ───────────────────────────────────────────
  // ── 3. PERSISTENCE HELPERS ──────────────────────────────────────────
  const backgroundHierarchySyncTimerRef = useRef(null);

  const scheduleBackgroundHierarchySync = useCallback((cats, subs, pts) => {
    if (backgroundHierarchySyncTimerRef.current) {
      clearTimeout(backgroundHierarchySyncTimerRef.current);
    }
    backgroundHierarchySyncTimerRef.current = setTimeout(async () => {
      try {
        const client = supabaseAdmin || supabase;
        const hierarchyPayload = {
          id: 'salbeau_category_subcategory_hierarchy',
          name: 'Salbeau Category & Subcategory Master Hierarchy',
          logo: JSON.stringify({
            categories: cats,
            subcategories: subs,
            leafCategories: pts,
            product_types: pts,
            updatedAt: new Date().toISOString()
          }),
          enabled: true
        };
        await client.from('brands').upsert(hierarchyPayload);
        await client.from('brands').upsert({
          id: 'app_category_order_config',
          name: 'Category Order Config',
          logo: JSON.stringify(cats),
          enabled: true
        });
      } catch (err) {
        console.warn('Background hierarchy snapshot sync warning:', err);
      }
    }, 600);
  }, []);

  // Fast single category upsert (< 100ms)
  const persistSingleCategory = async (cat, nextCategories) => {
    const client = supabaseAdmin || supabase;
    setIsSaving(true);
    try {
      const payload = {
        id: cat.id,
        name: (cat.name || '').trim(),
        image: cat.image || '',
        icon: cat.icon || 'Sparkles',
        color: cat.color || '#FCE4EC',
        sort_order: Number(cat.sort_order || cat.display_order || 1),
        enabled: cat.is_active !== false && cat.enabled !== false
      };
      const { error } = await client.from('categories').upsert(payload);
      if (error) throw error;

      setCategories(nextCategories);
      if (typeof onRefreshMaster === 'function') onRefreshMaster();
      scheduleBackgroundHierarchySync(nextCategories, subcategories, productTypes);
      return true;
    } catch (err) {
      console.error('Failed to save category:', err);
      showNotice('Failed to save category. Please try again.', 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Fast single subcategory upsert (< 100ms)
  const persistSingleSubcategory = async (sub, nextSubcategories) => {
    const client = supabaseAdmin || supabase;
    setIsSaving(true);
    try {
      const payload = {
        id: sub.id,
        category_id: sub.category_id || sub.categoryId,
        name: (sub.name || '').trim(),
        image: sub.image || '',
        tagline: sub.description || sub.tagline || '',
        sort_order: Number(sub.sort_order || sub.display_order || 1),
        enabled: sub.is_active !== false && sub.enabled !== false
      };
      const { error } = await client.from('subcategories').upsert(payload);
      if (error) throw error;

      setSubcategories(nextSubcategories);
      if (typeof onRefreshMaster === 'function') onRefreshMaster();
      scheduleBackgroundHierarchySync(categories, nextSubcategories, productTypes);
      return true;
    } catch (err) {
      console.error('Failed to save subcategory:', err);
      showNotice('Failed to save subcategory. Please try again.', 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Fast single select category / product type upsert (< 100ms)
  const persistSingleProductType = async (pt, nextProductTypes) => {
    const client = supabaseAdmin || supabase;
    setIsSaving(true);
    try {
      const payload = {
        id: pt.id,
        category_id: pt.category_id || pt.categoryId,
        subcategory_id: pt.subcategory_id || pt.subcategoryId,
        name: (pt.name || '').trim(),
        slug: pt.slug || generateSlug(pt.name),
        description: pt.description || '',
        image: pt.image || '',
        sort_order: Number(pt.sort_order || pt.display_order || 1),
        display_order: Number(pt.sort_order || pt.display_order || 1),
        enabled: pt.is_active !== false && pt.enabled !== false,
        is_active: pt.is_active !== false && pt.enabled !== false,
        show_in_mobile_app: pt.show_in_mobile_app !== false
      };
      try {
        await client.from('product_types').upsert(payload);
      } catch (_) { }

      setProductTypes(nextProductTypes);
      if (typeof onRefreshMaster === 'function') onRefreshMaster();
      scheduleBackgroundHierarchySync(categories, subcategories, nextProductTypes);
      return true;
    } catch (err) {
      console.error('Failed to save select category:', err);
      showNotice('Failed to save select category. Please try again.', 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Parallel bulk persist for reordering / imports
  const persistHierarchy = async (newCategories, newSubcategories, newProductTypes) => {
    const client = supabaseAdmin || supabase;
    setIsSaving(true);
    try {
      const catsToSave = newCategories || categories;
      const subsToSave = newSubcategories || subcategories;
      const ptsToSave = newProductTypes || productTypes;

      // 1. Prepare categories table records
      const categoryUpserts = catsToSave.map(c => ({
        id: c.id,
        name: (c.name || '').trim(),
        image: c.image || '',
        icon: c.icon || 'Sparkles',
        color: c.color || '#FCE4EC',
        sort_order: Number(c.sort_order || c.display_order || 1),
        enabled: c.is_active !== false && c.enabled !== false
      }));

      // 2. Prepare subcategories table records
      const subcategoryUpserts = subsToSave.map(s => ({
        id: s.id,
        category_id: s.category_id || s.categoryId,
        name: (s.name || '').trim(),
        image: s.image || '',
        tagline: s.description || s.tagline || '',
        sort_order: Number(s.sort_order || s.display_order || 1),
        enabled: s.is_active !== false && s.enabled !== false
      }));

      // 3. Prepare product types records
      const ptUpserts = ptsToSave.map(pt => ({
        id: pt.id,
        category_id: pt.category_id || pt.categoryId,
        subcategory_id: pt.subcategory_id || pt.subcategoryId,
        name: (pt.name || '').trim(),
        slug: pt.slug || generateSlug(pt.name),
        description: pt.description || '',
        image: pt.image || '',
        sort_order: Number(pt.sort_order || pt.display_order || 1),
        display_order: Number(pt.sort_order || pt.display_order || 1),
        enabled: pt.is_active !== false && pt.enabled !== false,
        is_active: pt.is_active !== false && pt.enabled !== false,
        show_in_mobile_app: pt.show_in_mobile_app !== false
      }));

      // 4. Prepare hierarchy snapshot payload
      const hierarchyPayload = {
        id: 'salbeau_category_subcategory_hierarchy',
        name: 'Salbeau Category & Subcategory Master Hierarchy',
        logo: JSON.stringify({
          categories: catsToSave,
          subcategories: subsToSave,
          leafCategories: ptsToSave,
          product_types: ptsToSave,
          updatedAt: new Date().toISOString()
        }),
        enabled: true
      };

      // Execute all upserts in parallel
      const catPromise = client.from('categories').upsert(categoryUpserts);
      const subPromise = client.from('subcategories').upsert(subcategoryUpserts);
      const ptPromise = client.from('product_types').upsert(ptUpserts).catch(() => ({}));
      const brandPromise = client.from('brands').upsert(hierarchyPayload);
      const configPromise = client.from('brands').upsert({
        id: 'app_category_order_config',
        name: 'Category Order Config',
        logo: JSON.stringify(catsToSave),
        enabled: true
      });

      await Promise.all([catPromise, subPromise, ptPromise, brandPromise, configPromise]);

      // Update local state optimistically
      setCategories(catsToSave);
      setSubcategories(subsToSave);
      setProductTypes(ptsToSave);

      if (typeof onRefreshMaster === 'function') onRefreshMaster();
      return true;
    } catch (err) {
      console.error('Failed to persist hierarchy changes:', err);
      showNotice('Failed to save changes. Please try again.', 'error');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // ── 4. NAVIGATION HANDLERS ──────────────────────────────────────────
  // Main Category -> Show Subcategories -> Level 2
  const handleOpenCategorySubcategories = (cat) => {
    setSelectedCategory(cat);
    setSelectedSubcategory(null);
    setCurrentView('subcategories');
    setSubSearch('');
    setSubStatusFilter('all');
    setSubMobileFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sub Category -> Show Select Categories -> Level 3
  const handleOpenSubcategoryProductTypes = (sub) => {
    const parentCat = categories.find(c => c.id === sub.category_id) || selectedCategory;
    setSelectedCategory(parentCat);
    setSelectedSubcategory(sub);
    setCurrentView('product_types');
    setPtSearch('');
    setPtStatusFilter('all');
    setPtMobileFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Back to Main Categories (Level 1)
  const handleBackToCategories = () => {
    setSelectedCategory(null);
    setSelectedSubcategory(null);
    setCurrentView('categories');
    setModalMode(null);
    setEditingItem(null);
  };

  // Back to Subcategories (Level 2)
  const handleBackToSubcategories = () => {
    setSelectedSubcategory(null);
    setCurrentView('subcategories');
    setModalMode(null);
    setEditingItem(null);
  };

  // ── 5. DRAG & DROP REORDERING ───────────────────────────────────────
  // A. Reorder Main Categories
  const handleCategoryDragStart = (idx) => {
    setDragItemIndex(idx);
  };

  const handleCategoryDragEnter = (idx) => {
    setDragOverIndex(idx);
  };

  const handleCategoryDrop = async (dropIndex) => {
    if (dragItemIndex === null || dragItemIndex === dropIndex) {
      setDragItemIndex(null);
      setDragOverIndex(null);
      return;
    }

    const items = [...filteredAndSortedCategories];
    const draggedItem = items[dragItemIndex];
    items.splice(dragItemIndex, 1);
    items.splice(dropIndex, 0, draggedItem);

    // Re-index display_order and sort_order
    const updatedCats = items.map((c, i) => ({
      ...c,
      display_order: i + 1,
      sort_order: i + 1
    }));

    setDragItemIndex(null);
    setDragOverIndex(null);
    await persistHierarchy(updatedCats, subcategories, productTypes);
    showNotice(`Order updated successfully.`);
  };

  const handleCategorySwap = async (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= filteredAndSortedCategories.length) return;
    const items = [...filteredAndSortedCategories];
    const temp = items[idx];
    items[idx] = items[targetIdx];
    items[targetIdx] = temp;
    const updatedCats = items.map((c, i) => ({
      ...c,
      display_order: i + 1,
      sort_order: i + 1
    }));
    await persistHierarchy(updatedCats, subcategories, productTypes);
    showNotice(`Category priority order swapped and synchronized.`);
  };

  // B. Reorder Subcategories (within parent)
  const handleSubcategoryDragStart = (idx) => {
    setDragItemIndex(idx);
  };

  const handleSubcategoryDragEnter = (idx) => {
    setDragOverIndex(idx);
  };

  const handleSubcategoryDrop = async (dropIndex) => {
    if (dragItemIndex === null || dragItemIndex === dropIndex) {
      setDragItemIndex(null);
      setDragOverIndex(null);
      return;
    }

    const parentId = selectedCategory?.id;
    const parentSubs = subcategories
      .filter(s => s.category_id === parentId)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

    const draggedItem = parentSubs[dragItemIndex];
    parentSubs.splice(dragItemIndex, 1);
    parentSubs.splice(dropIndex, 0, draggedItem);

    const reindexedParentSubs = parentSubs.map((s, i) => ({
      ...s,
      display_order: i + 1,
      sort_order: i + 1
    }));

    const updatedAllSubs = subcategories.map(s => {
      const found = reindexedParentSubs.find(ps => ps.id === s.id);
      return found || s;
    });

    setDragItemIndex(null);
    setDragOverIndex(null);
    await persistHierarchy(categories, updatedAllSubs, productTypes);
    showNotice(`Order updated successfully.`);
  };

  const handleSubcategorySwap = async (idx, direction) => {
    const parentId = selectedCategory?.id;
    const parentSubs = subcategories
      .filter(s => s.category_id === parentId)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= parentSubs.length) return;
    const temp = parentSubs[idx];
    parentSubs[idx] = parentSubs[targetIdx];
    parentSubs[targetIdx] = temp;
    const reindexedParentSubs = parentSubs.map((s, i) => ({
      ...s,
      display_order: i + 1,
      sort_order: i + 1
    }));
    const updatedAllSubs = subcategories.map(s => {
      const found = reindexedParentSubs.find(ps => ps.id === s.id);
      return found || s;
    });
    await persistHierarchy(categories, updatedAllSubs, productTypes);
    showNotice(`Subcategory priority order swapped and synchronized.`);
  };

  // C. Reorder Product Types (within subcategory)
  const handleProductTypeDragStart = (idx) => {
    setDragItemIndex(idx);
  };

  const handleProductTypeDragEnter = (idx) => {
    setDragOverIndex(idx);
  };

  const handleProductTypeDrop = async (dropIndex) => {
    if (dragItemIndex === null || dragItemIndex === dropIndex) {
      setDragItemIndex(null);
      setDragOverIndex(null);
      return;
    }

    const parentSubId = selectedSubcategory?.id;
    const siblingPTs = productTypes
      .filter(p => (p.subcategory_id || p.subcategoryId) === parentSubId)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

    const draggedItem = siblingPTs[dragItemIndex];
    siblingPTs.splice(dragItemIndex, 1);
    siblingPTs.splice(dropIndex, 0, draggedItem);

    const reindexedSiblings = siblingPTs.map((p, i) => ({
      ...p,
      display_order: i + 1,
      sort_order: i + 1
    }));

    const updatedAllPTs = productTypes.map(p => {
      const found = reindexedSiblings.find(sp => sp.id === p.id);
      return found || p;
    });

    setDragItemIndex(null);
    setDragOverIndex(null);
    await persistHierarchy(categories, subcategories, updatedAllPTs);
    showNotice(`Order updated successfully.`);
  };

  // ── Editable Sequence / Priority Handlers ────────────────────────────
  const handleCategorySequenceChange = async (catId, newSeq) => {
    if (isNaN(newSeq) || newSeq < 1) return;
    const items = [...filteredAndSortedCategories];
    const currentIndex = items.findIndex(c => c.id === catId);
    if (currentIndex === -1) return;
    const targetIndex = Math.max(0, Math.min(newSeq - 1, items.length - 1));
    if (currentIndex === targetIndex) return;

    const [movedItem] = items.splice(currentIndex, 1);
    items.splice(targetIndex, 0, movedItem);

    const updatedCats = items.map((c, i) => ({
      ...c,
      display_order: i + 1,
      sort_order: i + 1
    }));

    await persistHierarchy(updatedCats, subcategories, productTypes);
    showNotice(`Priority updated: "${movedItem.name}" is now #${targetIndex + 1}`);
  };

  const handleSubcategorySequenceChange = async (subId, newSeq) => {
    if (isNaN(newSeq) || newSeq < 1) return;
    const parentId = selectedCategory?.id;
    const parentSubs = subcategories
      .filter(s => s.category_id === parentId)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

    const currentIndex = parentSubs.findIndex(s => s.id === subId);
    if (currentIndex === -1) return;
    const targetIndex = Math.max(0, Math.min(newSeq - 1, parentSubs.length - 1));
    if (currentIndex === targetIndex) return;

    const [movedItem] = parentSubs.splice(currentIndex, 1);
    parentSubs.splice(targetIndex, 0, movedItem);

    const reindexedParentSubs = parentSubs.map((s, i) => ({
      ...s,
      display_order: i + 1,
      sort_order: i + 1
    }));

    const updatedAllSubs = subcategories.map(s => {
      const found = reindexedParentSubs.find(ps => ps.id === s.id);
      return found || s;
    });

    await persistHierarchy(categories, updatedAllSubs, productTypes);
    showNotice(`Priority updated: "${movedItem.name}" is now #${targetIndex + 1}`);
  };

  const handleProductTypeSequenceChange = async (ptId, newSeq) => {
    if (isNaN(newSeq) || newSeq < 1) return;
    const parentSubId = selectedSubcategory?.id;
    const siblingPTs = productTypes
      .filter(p => (p.subcategory_id || p.subcategoryId) === parentSubId)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));

    const currentIndex = siblingPTs.findIndex(p => p.id === ptId);
    if (currentIndex === -1) return;
    const targetIndex = Math.max(0, Math.min(newSeq - 1, siblingPTs.length - 1));
    if (currentIndex === targetIndex) return;

    const [movedItem] = siblingPTs.splice(currentIndex, 1);
    siblingPTs.splice(targetIndex, 0, movedItem);

    const reindexedSiblings = siblingPTs.map((p, i) => ({
      ...p,
      display_order: i + 1,
      sort_order: i + 1
    }));

    const updatedAllPTs = productTypes.map(p => {
      const found = reindexedSiblings.find(sp => sp.id === p.id);
      return found || p;
    });

    await persistHierarchy(categories, subcategories, updatedAllPTs);
    showNotice(`Priority updated: "${movedItem.name}" is now #${targetIndex + 1}`);
  };

  // ── 6. MODAL OPENERS ────────────────────────────────────────────────
  // Main Category Modal
  const openAddCategoryModal = () => {
    setCategoryFormData({
      id: '',
      name: '',
      description: '',
      image: '',
      color: '#FCE4EC',
      icon: 'Sparkles',
      is_active: true,
      show_in_mobile_app: true
    });
    setFormErrors({});
    setEditingItem(null);
    setModalMode('add_category');
  };

  const openEditCategoryModal = (cat) => {
    setEditingItem(cat);
    setCategoryFormData({
      id: cat.id,
      name: cat.name || '',
      description: cat.description || '',
      image: cat.image || '',
      color: cat.color || '#FCE4EC',
      icon: cat.icon || 'Sparkles',
      is_active: cat.is_active !== false && cat.enabled !== false,
      show_in_mobile_app: cat.show_in_mobile_app !== false
    });
    setFormErrors({});
    setModalMode('edit_category');
  };

  // Subcategory Modal
  const openAddSubcategoryModal = (parentCategory = selectedCategory) => {
    const parentId = parentCategory?.id || (categories[0] ? categories[0].id : '');

    setSubFormData({
      id: '',
      category_id: parentId,
      name: '',
      description: '',
      image: '',
      is_active: true,
      show_in_mobile_app: true
    });
    setFormErrors({});
    setEditingItem(null);
    setModalMode('add_subcategory');
  };

  const openEditSubcategoryModal = (sub) => {
    setEditingItem(sub);
    setSubFormData({
      id: sub.id,
      category_id: sub.category_id,
      name: sub.name || '',
      description: sub.description || sub.tagline || '',
      image: sub.image || '',
      is_active: sub.is_active !== false && sub.enabled !== false,
      show_in_mobile_app: sub.show_in_mobile_app !== false
    });
    setFormErrors({});
    setModalMode('edit_subcategory');
  };

  // Select Category / Product Type Modal (Level 3)
  const openAddProductTypeModal = (parentCat = selectedCategory, parentSub = selectedSubcategory) => {
    const chosenCatId = parentCat?.id || (categories[0] ? categories[0].id : '');
    const availableSubs = subcategories.filter(s => s.category_id === chosenCatId);
    const chosenSubId = parentSub?.id || (availableSubs[0] ? availableSubs[0].id : '');

    setPtFormData({
      id: '',
      category_id: chosenCatId,
      subcategory_id: chosenSubId,
      name: '',
      description: '',
      image: '',
      is_active: true,
      show_in_mobile_app: true
    });
    setFormErrors({});
    setEditingItem(null);
    setModalMode('add_product_type');
  };

  const openEditProductTypeModal = (pt) => {
    setEditingItem(pt);
    const parentSub = subcategories.find(s => s.id === (pt.subcategory_id || pt.subcategoryId));
    const parentCatId = pt.category_id || pt.categoryId || (parentSub ? parentSub.category_id : categories[0]?.id || '');

    setPtFormData({
      id: pt.id,
      category_id: parentCatId,
      subcategory_id: pt.subcategory_id || pt.subcategoryId || '',
      name: pt.name || '',
      description: pt.description || pt.tagline || '',
      image: pt.image || pt.image_url || '',
      is_active: pt.is_active !== false && pt.enabled !== false,
      show_in_mobile_app: pt.show_in_mobile_app !== false
    });
    setFormErrors({});
    setModalMode('edit_product_type');
  };

  const closeModal = () => {
    if (isSaving) return;
    setModalMode(null);
    setEditingItem(null);
    setFormErrors({});
  };

  // ── 7. FORM SUBMISSIONS ─────────────────────────────────────────────
  // A. Main Category Form Submit
  const handleCategoryFormSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const cleanName = categoryFormData.name.trim();

    if (!cleanName) {
      errors.name = 'Category Name is required.';
    } else if (cleanName.length < 2) {
      errors.name = 'Category Name must be at least 2 characters.';
    }

    // Check duplicate name
    const duplicateName = categories.find(c =>
      c.name.toLowerCase().trim() === cleanName.toLowerCase() &&
      c.id !== (editingItem ? editingItem.id : '')
    );
    if (duplicateName) {
      errors.name = `A category named "${cleanName}" already exists.`;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const cleanSlug = generateSlug(cleanName);

    if (modalMode === 'add_category') {
      const maxOrder = categories.reduce((max, c) => Math.max(max, Number(c.display_order || c.sort_order || 0)), 0);
      const newOrder = maxOrder + 1;
      const newId = 'cat_' + cleanSlug.replace(/-/g, '_') + '_' + Date.now().toString(36);

      const newCat = {
        id: newId,
        name: cleanName,
        slug: cleanSlug,
        description: categoryFormData.description.trim(),
        image: categoryFormData.image || '',
        image_url: categoryFormData.image || '',
        color: categoryFormData.color || '#FCE4EC',
        icon: categoryFormData.icon || 'Sparkles',
        sort_order: newOrder,
        display_order: newOrder,
        enabled: categoryFormData.is_active,
        is_active: categoryFormData.is_active,
        show_in_mobile_app: categoryFormData.show_in_mobile_app,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const updatedCats = [...categories, newCat];
      const success = await persistSingleCategory(newCat, updatedCats);
      if (success) {
        showNotice(`Main Category "${cleanName}" created successfully!`);
        closeModal();
      }
    } else if (modalMode === 'edit_category' && editingItem) {
      let targetCat = null;
      const updatedCats = categories.map(c => {
        if (c.id === editingItem.id) {
          targetCat = {
            ...c,
            name: cleanName,
            slug: cleanSlug,
            description: categoryFormData.description.trim(),
            image: categoryFormData.image || '',
            image_url: categoryFormData.image || '',
            enabled: categoryFormData.is_active,
            is_active: categoryFormData.is_active,
            show_in_mobile_app: categoryFormData.show_in_mobile_app,
            updated_at: new Date().toISOString()
          };
          return targetCat;
        }
        return c;
      });

      const success = await persistSingleCategory(targetCat || editingItem, updatedCats);
      if (success) {
        showNotice(`Main Category "${cleanName}" updated successfully!`);
        closeModal();
      }
    }
  };

  // B. Subcategory Form Submit
  const handleSubcategoryFormSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const cleanName = subFormData.name.trim();
    const parentId = subFormData.category_id;

    if (!parentId) {
      errors.category_id = 'Parent Main Category is required.';
    }

    if (!cleanName) {
      errors.name = 'Subcategory Name is required.';
    } else if (cleanName.length < 2) {
      errors.name = 'Subcategory Name must be at least 2 characters.';
    }

    // Check duplicate subcategory name under the same parent (Case-insensitive)
    const duplicateInParent = subcategories.find(s =>
      s.category_id === parentId &&
      s.name.toLowerCase().trim() === cleanName.toLowerCase() &&
      s.id !== (editingItem ? editingItem.id : '')
    );
    if (duplicateInParent) {
      const parentName = categories.find(c => c.id === parentId)?.name || 'this category';
      errors.name = `Subcategory "${cleanName}" already exists under ${parentName}.`;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const cleanSlug = generateSlug(cleanName);

    if (modalMode === 'add_subcategory') {
      const parentCat = categories.find(c => c.id === parentId);
      const catSlug = parentCat ? generateSlug(parentCat.name) : 'cat';
      const newId = `sub_${catSlug}_${cleanSlug}`.replace(/_+/g, '_').slice(0, 50) + '_' + Date.now().toString(36);
      const parentSubs = subcategories.filter(s => s.category_id === parentId);
      const maxOrder = parentSubs.reduce((max, s) => Math.max(max, Number(s.display_order || s.sort_order || 0)), 0);

      const newSub = {
        id: newId,
        category_id: parentId,
        categoryId: parentId,
        name: cleanName,
        slug: cleanSlug,
        description: subFormData.description.trim(),
        tagline: subFormData.description.trim(),
        image: subFormData.image || '',
        image_url: subFormData.image || '',
        sort_order: maxOrder + 1,
        display_order: maxOrder + 1,
        enabled: subFormData.is_active,
        is_active: subFormData.is_active,
        show_in_mobile_app: subFormData.show_in_mobile_app,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const updatedSubs = [...subcategories, newSub];
      const success = await persistSingleSubcategory(newSub, updatedSubs);
      if (success) {
        showNotice(`Subcategory "${cleanName}" created successfully!`);
        closeModal();
      }
    } else if (modalMode === 'edit_subcategory' && editingItem) {
      let targetSub = null;
      const updatedSubs = subcategories.map(s => {
        if (s.id === editingItem.id) {
          targetSub = {
            ...s,
            category_id: parentId,
            categoryId: parentId,
            name: cleanName,
            slug: cleanSlug,
            description: subFormData.description.trim(),
            tagline: subFormData.description.trim(),
            image: subFormData.image || '',
            image_url: subFormData.image || '',
            enabled: subFormData.is_active,
            is_active: subFormData.is_active,
            show_in_mobile_app: subFormData.show_in_mobile_app,
            updated_at: new Date().toISOString()
          };
          return targetSub;
        }
        return s;
      });

      const success = await persistSingleSubcategory(targetSub || editingItem, updatedSubs);
      if (success) {
        showNotice(`Subcategory "${cleanName}" updated successfully!`);
        closeModal();
      }
    }
  };

  // C. Select Category / Product Type Form Submit (Level 3)
  const handleProductTypeFormSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    const cleanName = ptFormData.name.trim();
    const parentCatId = ptFormData.category_id;
    const parentSubId = ptFormData.subcategory_id;

    if (!parentCatId) {
      errors.category_id = 'Parent Main Category is required.';
    }

    if (!parentSubId) {
      errors.subcategory_id = 'Parent Sub Category is required.';
    }

    if (!cleanName) {
      errors.name = 'Select Category / Product Type Name is required.';
    } else if (cleanName.length < 2) {
      errors.name = 'Name must be at least 2 characters.';
    }

    // Check duplicate product type name under the same subcategory (Case-insensitive)
    const duplicateInSubcategory = productTypes.find(pt =>
      (pt.subcategory_id === parentSubId || pt.subcategoryId === parentSubId) &&
      pt.name.toLowerCase().trim() === cleanName.toLowerCase() &&
      pt.id !== (editingItem ? editingItem.id : '')
    );
    if (duplicateInSubcategory) {
      const subName = subcategories.find(s => s.id === parentSubId)?.name || 'this subcategory';
      errors.name = `Select Category "${cleanName}" already exists under ${subName}.`;
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const cleanSlug = generateSlug(cleanName);

    if (modalMode === 'add_product_type') {
      const newId = `pt_${cleanSlug}_` + Date.now().toString(36);
      const siblingPTs = productTypes.filter(p => (p.subcategory_id || p.subcategoryId) === parentSubId);
      const maxOrder = siblingPTs.reduce((max, p) => Math.max(max, Number(p.display_order || p.sort_order || 0)), 0);

      const newPT = {
        id: newId,
        category_id: parentCatId,
        categoryId: parentCatId,
        subcategory_id: parentSubId,
        subcategoryId: parentSubId,
        name: cleanName,
        slug: cleanSlug,
        description: ptFormData.description.trim(),
        tagline: ptFormData.description.trim(),
        image: ptFormData.image || '',
        image_url: ptFormData.image || '',
        sort_order: maxOrder + 1,
        display_order: maxOrder + 1,
        enabled: ptFormData.is_active,
        is_active: ptFormData.is_active,
        show_in_mobile_app: ptFormData.show_in_mobile_app,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const updatedPTs = [...productTypes, newPT];
      const success = await persistSingleProductType(newPT, updatedPTs);
      if (success) {
        showNotice(`Select Category "${cleanName}" created successfully!`);
        closeModal();
      }
    } else if (modalMode === 'edit_product_type' && editingItem) {
      let targetPT = null;
      const updatedPTs = productTypes.map(pt => {
        if (pt.id === editingItem.id) {
          targetPT = {
            ...pt,
            category_id: parentCatId,
            categoryId: parentCatId,
            subcategory_id: parentSubId,
            subcategoryId: parentSubId,
            name: cleanName,
            slug: cleanSlug,
            description: ptFormData.description.trim(),
            tagline: ptFormData.description.trim(),
            image: ptFormData.image || '',
            image_url: ptFormData.image || '',
            enabled: ptFormData.is_active,
            is_active: ptFormData.is_active,
            show_in_mobile_app: ptFormData.show_in_mobile_app,
            updated_at: new Date().toISOString()
          };
          return targetPT;
        }
        return pt;
      });

      const success = await persistSingleProductType(targetPT || editingItem, updatedPTs);
      if (success) {
        showNotice(`Select Category "${cleanName}" updated successfully!`);
        closeModal();
      }
    }
  };

  // ── 8. FAST TOGGLE CONTROLS ──────────────────────────────────────────
  const handleToggleCategoryStatus = async (cat) => {
    const nextStatus = !cat.is_active;
    let targetCat = null;
    const updated = categories.map(c => {
      if (c.id === cat.id) {
        targetCat = { ...c, is_active: nextStatus, enabled: nextStatus, updated_at: new Date().toISOString() };
        return targetCat;
      }
      return c;
    });

    const success = await persistSingleCategory(targetCat || cat, updated);
    if (success) {
      showNotice(`Category "${cat.name}" is now ${nextStatus ? 'Active' : 'Inactive'}.`);
    }
  };

  const handleToggleCategoryMobile = async (cat) => {
    const nextVal = !cat.show_in_mobile_app;
    let targetCat = null;
    const updated = categories.map(c => {
      if (c.id === cat.id) {
        targetCat = { ...c, show_in_mobile_app: nextVal, updated_at: new Date().toISOString() };
        return targetCat;
      }
      return c;
    });

    const success = await persistSingleCategory(targetCat || cat, updated);
    if (success) {
      showNotice(`Mobile visibility for "${cat.name}" set to ${nextVal ? 'Yes' : 'No'}.`);
    }
  };

  const handleToggleSubcategoryStatus = async (sub) => {
    const nextStatus = !sub.is_active;
    let targetSub = null;
    const updated = subcategories.map(s => {
      if (s.id === sub.id) {
        targetSub = { ...s, is_active: nextStatus, enabled: nextStatus, updated_at: new Date().toISOString() };
        return targetSub;
      }
      return s;
    });

    const success = await persistSingleSubcategory(targetSub || sub, updated);
    if (success) {
      showNotice(`Subcategory "${sub.name}" is now ${nextStatus ? 'Active' : 'Inactive'}.`);
    }
  };

  const handleToggleSubcategoryMobile = async (sub) => {
    const nextVal = !sub.show_in_mobile_app;
    let targetSub = null;
    const updated = subcategories.map(s => {
      if (s.id === sub.id) {
        targetSub = { ...s, show_in_mobile_app: nextVal, updated_at: new Date().toISOString() };
        return targetSub;
      }
      return s;
    });

    const success = await persistSingleSubcategory(targetSub || sub, updated);
    if (success) {
      showNotice(`Mobile visibility for "${sub.name}" set to ${nextVal ? 'Yes' : 'No'}.`);
    }
  };

  const handleToggleProductTypeStatus = async (pt) => {
    const nextStatus = !pt.is_active;
    let targetPT = null;
    const updated = productTypes.map(p => {
      if (p.id === pt.id) {
        targetPT = { ...p, is_active: nextStatus, enabled: nextStatus, updated_at: new Date().toISOString() };
        return targetPT;
      }
      return p;
    });

    const success = await persistSingleProductType(targetPT || pt, updated);
    if (success) {
      showNotice(`Select Category "${pt.name}" is now ${nextStatus ? 'Active' : 'Inactive'}.`);
    }
  };

  const handleToggleProductTypeMobile = async (pt) => {
    const nextVal = !pt.show_in_mobile_app;
    let targetPT = null;
    const updated = productTypes.map(p => {
      if (p.id === pt.id) {
        targetPT = { ...p, show_in_mobile_app: nextVal, updated_at: new Date().toISOString() };
        return targetPT;
      }
      return p;
    });

    const success = await persistSingleProductType(targetPT || pt, updated);
    if (success) {
      showNotice(`Mobile visibility for "${pt.name}" set to ${nextVal ? 'Yes' : 'No'}.`);
    }
  };

  // ── 9. SAFE DELETE CHECKS & EXECUTION ───────────────────────────────
  const initiateCategoryDelete = async (cat) => {
    setDeleteModal({
      isOpen: true,
      type: 'category',
      item: cat,
      isChecking: true,
      hasRelations: false,
      childCount: 0,
      productsCount: 0,
      isDeleting: false
    });

    try {
      const childSubs = subcategories.filter(s => s.category_id === cat.id);
      const { data: prods } = await supabase
        .from('products')
        .select('id')
        .or(`category.eq."${cat.name}",category.eq."${cat.id}"`);

      const childCount = childSubs.length;
      const productsCount = prods?.length || 0;
      const hasRelations = childCount > 0 || productsCount > 0;

      setDeleteModal(prev => ({
        ...prev,
        isChecking: false,
        hasRelations,
        childCount,
        productsCount
      }));
    } catch (err) {
      console.error('Error checking category delete safety:', err);
      setDeleteModal(prev => ({ ...prev, isChecking: false, hasRelations: true }));
    }
  };

  const initiateSubcategoryDelete = async (sub) => {
    setDeleteModal({
      isOpen: true,
      type: 'subcategory',
      item: sub,
      isChecking: true,
      hasRelations: false,
      childCount: 0,
      productsCount: 0,
      isDeleting: false
    });

    try {
      const childPTs = productTypes.filter(pt => (pt.subcategory_id || pt.subcategoryId) === sub.id);
      const { data: prods } = await supabase.from('products').select('id, additional_info');
      let matchingProds = 0;
      (prods || []).forEach(p => {
        const subName = p.additional_info?.subcategory || '';
        if (subName.toLowerCase().trim() === sub.name.toLowerCase().trim()) {
          matchingProds++;
        }
      });

      const childCount = childPTs.length;
      const hasRelations = childCount > 0 || matchingProds > 0;

      setDeleteModal(prev => ({
        ...prev,
        isChecking: false,
        hasRelations,
        childCount,
        productsCount: matchingProds
      }));
    } catch (err) {
      console.error('Error checking subcategory delete safety:', err);
      setDeleteModal(prev => ({ ...prev, isChecking: false, hasRelations: true }));
    }
  };

  const initiateProductTypeDelete = async (pt) => {
    setDeleteModal({
      isOpen: true,
      type: 'product_type',
      item: pt,
      isChecking: true,
      hasRelations: false,
      childCount: 0,
      productsCount: 0,
      isDeleting: false
    });

    try {
      const { data: prods } = await supabase.from('products').select('id, product_type, additional_info');
      let matchingProds = 0;

      (prods || []).forEach(p => {
        const directType = (p.product_type || '').toLowerCase().trim();
        const infoType = (p.additional_info?.product_type || '').toLowerCase().trim();
        const ptNameLower = (pt.name || '').toLowerCase().trim();
        const ptSlugLower = (pt.slug || '').toLowerCase().trim();

        if (directType === ptNameLower || directType === ptSlugLower || infoType === ptNameLower || infoType === ptSlugLower) {
          matchingProds++;
        }
      });

      const hasRelations = matchingProds > 0;

      setDeleteModal(prev => ({
        ...prev,
        isChecking: false,
        hasRelations,
        childCount: 0,
        productsCount: matchingProds
      }));
    } catch (err) {
      console.error('Error checking product type delete safety:', err);
      setDeleteModal(prev => ({ ...prev, isChecking: false, hasRelations: true }));
    }
  };

  // Safe Deactivate
  const handleConfirmDeactivate = async () => {
    if (!deleteModal.item) return;
    setDeleteModal(prev => ({ ...prev, isDeleting: true }));

    if (deleteModal.type === 'category') {
      const updatedCats = categories.map(c =>
        c.id === deleteModal.item.id ? { ...c, is_active: false, enabled: false, updated_at: new Date().toISOString() } : c
      );
      await persistHierarchy(updatedCats, subcategories, productTypes);
      showNotice(`Main Category "${deleteModal.item.name}" deactivated safely. All products & relations preserved!`);
    } else if (deleteModal.type === 'subcategory') {
      const updatedSubs = subcategories.map(s =>
        s.id === deleteModal.item.id ? { ...s, is_active: false, enabled: false, updated_at: new Date().toISOString() } : s
      );
      await persistHierarchy(categories, updatedSubs, productTypes);
      showNotice(`Subcategory "${deleteModal.item.name}" deactivated safely. All products & relations preserved!`);
    } else {
      const updatedPTs = productTypes.map(p =>
        p.id === deleteModal.item.id ? { ...p, is_active: false, enabled: false, updated_at: new Date().toISOString() } : p
      );
      await persistHierarchy(categories, subcategories, updatedPTs);
      showNotice(`Select Category "${deleteModal.item.name}" deactivated safely. All products & relations preserved!`);
    }

    setDeleteModal({ isOpen: false, type: 'category', item: null, isChecking: false, hasRelations: false, childCount: 0, productsCount: 0, isDeleting: false });
  };

  // Permanent Cascade Hard Delete from PostgreSQL
  const handleConfirmHardDelete = async () => {
    if (!deleteModal.item) return;
    setDeleteModal(prev => ({ ...prev, isDeleting: true }));

    try {
      const client = supabaseAdmin || supabase;
      const itemId = deleteModal.item.id;
      const itemName = deleteModal.item.name;

      if (deleteModal.type === 'category') {
        // 1. Cascade delete dependent subcategories in PostgreSQL
        try {
          if (itemName) {
            await client.from('subcategories').delete().or(`category_id.eq."${itemId}",category_name.eq."${itemName}"`);
          } else {
            await client.from('subcategories').delete().eq('category_id', itemId);
          }
        } catch (subErr) {
          console.warn('Subcategories cascade delete notice:', subErr);
        }

        // 2. Safely archive/unlink products so they no longer appear under this category in the User App
        try {
          const prodQuery = itemName
            ? `category.eq."${itemName}",category.eq."${itemId}"`
            : `category.eq."${itemId}"`;
          await client.from('products').update({
            status: 'archived',
            is_active: false,
            category: null
          }).or(prodQuery);
        } catch (prodErr) {
          console.warn('Products cascade unlink notice:', prodErr);
        }

        // 3. Delete category record permanently from PostgreSQL
        const { error: catErr } = await client.from('categories').delete().eq('id', itemId);
        if (catErr && itemName) {
          await client.from('categories').delete().eq('name', itemName);
        }

        // 4. Update React state immediately
        const updatedCats = categories.filter(c => c.id !== itemId && c.name !== itemName);
        const updatedSubs = subcategories.filter(s => s.category_id !== itemId && s.category_name !== itemName);
        setCategories(updatedCats);
        setSubcategories(updatedSubs);

        // 5. Persist updated hierarchy to brands table configuration
        await persistHierarchy(updatedCats, updatedSubs, productTypes);

        // 6. Synchronize AdminContext
        if (adminCtx?.deleteCategory) {
          try {
            await adminCtx.deleteCategory(itemId);
          } catch (_) { }
        }

        // 7. Clear local cache
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            localStorage.removeItem('salbeau_admin_cache_categories');
            localStorage.removeItem('salbeau_admin_cache_subcategories');
            localStorage.removeItem('salbeau_categories_catalog_v2');
            localStorage.removeItem('salbeau_subcategories_v2');
          } catch (_) { }
        }

        showNotice(`Main Category "${itemName}" and dependent records permanently deleted from database.`);
      } else if (deleteModal.type === 'subcategory') {
        // 1. Cascade delete dependent product types
        try {
          await client.from('product_types').delete().or(`subcategory_id.eq."${itemId}",subcategory_id.eq."${itemName}"`);
        } catch (_) { }

        // 2. Unlink products
        try {
          await client.from('products').update({ subcategory: null }).or(`subcategory.eq."${itemName}",subcategory.eq."${itemId}"`);
        } catch (_) { }

        // 3. Delete subcategory
        await client.from('subcategories').delete().eq('id', itemId);

        const updatedSubs = subcategories.filter(s => s.id !== itemId && s.name !== itemName);
        const updatedPTs = productTypes.filter(p => p.subcategory_id !== itemId && p.subcategoryId !== itemId);
        setSubcategories(updatedSubs);
        setProductTypes(updatedPTs);

        await persistHierarchy(categories, updatedSubs, updatedPTs);
        showNotice(`Subcategory "${itemName}" permanently deleted.`);
      } else {
        // Product Type delete
        try {
          await client.from('products').update({ product_type: null }).or(`product_type.eq."${itemName}",product_type.eq."${itemId}"`);
        } catch (_) { }
        try {
          await client.from('product_types').delete().eq('id', itemId);
        } catch (_) { }

        const updatedPTs = productTypes.filter(p => p.id !== itemId);
        setProductTypes(updatedPTs);
        await persistHierarchy(categories, subcategories, updatedPTs);
        showNotice(`Select Category "${itemName}" permanently deleted.`);
      }

      setDeleteModal({ isOpen: false, type: 'category', item: null, isChecking: false, hasRelations: false, childCount: 0, productsCount: 0, isDeleting: false });
    } catch (err) {
      console.error('Failed to execute hard delete:', err);
      showNotice('Failed to delete item from database: ' + (err.message || String(err)), 'error');
      setDeleteModal(prev => ({ ...prev, isDeleting: false }));
    }
  };

  // ── 10. FILTERED LISTS ──────────────────────────────────────────────
  // A. Filtered Main Categories
  const filteredAndSortedCategories = useMemo(() => {
    let result = [...categories];

    const q = catSearch.trim().toLowerCase();
    if (q) {
      result = result.filter(c =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    }

    if (catStatusFilter === 'active') {
      result = result.filter(c => c.is_active);
    } else if (catStatusFilter === 'inactive') {
      result = result.filter(c => !c.is_active);
    }

    if (catMobileFilter === 'visible') {
      result = result.filter(c => c.show_in_mobile_app);
    } else if (catMobileFilter === 'hidden') {
      result = result.filter(c => !c.show_in_mobile_app);
    }

    return result;
  }, [categories, catSearch, catStatusFilter, catMobileFilter]);

  // B. Filtered Subcategories (under selected category)
  const filteredAndSortedSubcategories = useMemo(() => {
    if (!selectedCategory) return [];

    let result = subcategories.filter(s => s.category_id === selectedCategory.id);

    const q = subSearch.trim().toLowerCase();
    if (q) {
      result = result.filter(s =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    }

    if (subStatusFilter === 'active') {
      result = result.filter(s => s.is_active);
    } else if (subStatusFilter === 'inactive') {
      result = result.filter(s => !s.is_active);
    }

    if (subMobileFilter === 'visible') {
      result = result.filter(s => s.show_in_mobile_app);
    } else if (subMobileFilter === 'hidden') {
      result = result.filter(s => !s.show_in_mobile_app);
    }

    return result;
  }, [subcategories, selectedCategory, subSearch, subStatusFilter, subMobileFilter]);

  // Multi-Selection State for Bulk Actions (Categories & Subcategories)
  const [selectedCategoryIds, setSelectedCategoryIds] = useState(new Set());
  const [selectedSubcategoryIds, setSelectedSubcategoryIds] = useState(new Set());
  const [bulkDeleteCategoriesModalOpen, setBulkDeleteCategoriesModalOpen] = useState(false);
  const [bulkDeleteSubcategoriesModalOpen, setBulkDeleteSubcategoriesModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState(null);

  const handleToggleSelectCategory = (catId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedCategoryIds(prev => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const handleToggleSelectAllCategories = () => {
    const visibleIds = filteredAndSortedCategories.map(c => c.id).filter(Boolean);
    if (visibleIds.length === 0) return;
    setSelectedCategoryIds(prev => {
      const allSelected = visibleIds.every(id => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach(id => next.delete(id));
      } else {
        visibleIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const handleClearCategorySelection = () => {
    setSelectedCategoryIds(new Set());
  };

  const handleExecuteBulkDeleteCategories = async () => {
    if (selectedCategoryIds.size === 0) return;
    setIsBulkDeleting(true);
    setBulkDeleteError(null);
    try {
      const idsToDelete = Array.from(selectedCategoryIds);
      if (adminCtx?.bulkDeleteCategories) {
        await adminCtx.bulkDeleteCategories(idsToDelete);
      } else {
        const client = supabaseAdmin || supabase;
        await client.from('categories').delete().in('id', idsToDelete);
        setCategories(prev => prev.filter(c => !selectedCategoryIds.has(c.id)));
      }
      showNotice(`Successfully deleted ${idsToDelete.length} main categories and synced to database and user app.`);
      setSelectedCategoryIds(new Set());
      setBulkDeleteCategoriesModalOpen(false);
    } catch (err) {
      console.error('Bulk category delete error:', err);
      setBulkDeleteError(err.message || 'Failed to delete selected categories.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleToggleSelectSubcategory = (subId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedSubcategoryIds(prev => {
      const next = new Set(prev);
      if (next.has(subId)) next.delete(subId);
      else next.add(subId);
      return next;
    });
  };

  const handleToggleSelectAllSubcategories = () => {
    const visibleIds = filteredAndSortedSubcategories.map(s => s.id).filter(Boolean);
    if (visibleIds.length === 0) return;
    setSelectedSubcategoryIds(prev => {
      const allSelected = visibleIds.every(id => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach(id => next.delete(id));
      } else {
        visibleIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const handleClearSubcategorySelection = () => {
    setSelectedSubcategoryIds(new Set());
  };

  const handleExecuteBulkDeleteSubcategories = async () => {
    if (selectedSubcategoryIds.size === 0) return;
    setIsBulkDeleting(true);
    setBulkDeleteError(null);
    try {
      const idsToDelete = Array.from(selectedSubcategoryIds);
      if (adminCtx?.bulkDeleteSubcategories) {
        await adminCtx.bulkDeleteSubcategories(idsToDelete);
      } else {
        const client = supabaseAdmin || supabase;
        await client.from('subcategories').delete().in('id', idsToDelete);
        setSubcategories(prev => prev.filter(s => !selectedSubcategoryIds.has(s.id)));
      }
      showNotice(`Successfully deleted ${idsToDelete.length} subcategories and synced to database and user app.`);
      setSelectedSubcategoryIds(new Set());
      setBulkDeleteSubcategoriesModalOpen(false);
    } catch (err) {
      console.error('Bulk subcategory delete error:', err);
      setBulkDeleteError(err.message || 'Failed to delete selected subcategories.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // C. Filtered Select Categories / Product Types (under selected subcategory)
  const filteredAndSortedProductTypes = useMemo(() => {
    if (!selectedSubcategory) return [];

    let result = productTypes.filter(pt =>
      (pt.subcategory_id || pt.subcategoryId) === selectedSubcategory.id
    );

    const q = ptSearch.trim().toLowerCase();
    if (q) {
      result = result.filter(pt =>
        (pt.name || '').toLowerCase().includes(q) ||
        (pt.description || '').toLowerCase().includes(q)
      );
    }

    if (ptStatusFilter === 'active') {
      result = result.filter(pt => pt.is_active);
    } else if (ptStatusFilter === 'inactive') {
      result = result.filter(pt => !pt.is_active);
    }

    if (ptMobileFilter === 'visible') {
      result = result.filter(pt => pt.show_in_mobile_app);
    } else if (ptMobileFilter === 'hidden') {
      result = result.filter(pt => !pt.show_in_mobile_app);
    }

    return result;
  }, [productTypes, selectedSubcategory, ptSearch, ptStatusFilter, ptMobileFilter]);

  // Dependent subcategories options for Select Category modal
  const dependentSubcategoryOptions = useMemo(() => {
    if (!ptFormData.category_id) return [];
    return subcategories.filter(s => s.category_id === ptFormData.category_id);
  }, [subcategories, ptFormData.category_id]);

  // Statistics
  const hierarchyStats = useMemo(() => {
    return {
      totalCategories: categories.length,
      activeCategories: categories.filter(c => c.is_active).length,
      totalSubcategories: subcategories.length,
      activeSubcategories: subcategories.filter(s => s.is_active).length,
      totalProductTypes: productTypes.length,
      activeProductTypes: productTypes.filter(p => p.is_active).length
    };
  }, [categories, subcategories, productTypes]);

  return (
    <div className={`space-y-6 animate-fade-in pb-20 max-w-[1600px] mx-auto transition-transform duration-300 ease-out origin-left ${modalMode ? 'scale-[0.985] -translate-x-3 sm:-translate-x-8' : ''}`}>
      {/* Toast Notice */}
      {notice && (
        <div
          role="alert"
          className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between border shadow-sm animate-fade-in transition-all ${notice.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
        >
          <div className="flex items-center gap-2.5">
            {notice.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} className="text-emerald-600" />}
            <span className="text-sm">{notice.message}</span>
          </div>
          <button
            onClick={() => setNotice(null)}
            className="cursor-pointer p-1 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-black/5"
            aria-label="Dismiss notice"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── BREADCRUMB TRAIL ─────────────────────────────────────────── */}
      <div className="flex items-center flex-wrap gap-2 text-xs font-bold text-gray-500 bg-white p-3.5 px-5 rounded-2xl border border-pink-100 shadow-2xs">
        <button
          type="button"
          onClick={handleBackToCategories}
          className={`flex items-center gap-1.5 transition-colors cursor-pointer ${currentView === 'categories' ? 'text-[#D81B60] font-extrabold' : 'text-gray-600 hover:text-[#D81B60]'
            }`}
        >
          <FolderPlus size={14} className="text-[#D81B60]" />
          <span>Categories</span>
        </button>

        {selectedCategory && (
          <>
            <ChevronRight size={14} className="text-gray-300" />
            <button
              type="button"
              onClick={handleBackToSubcategories}
              className={`flex items-center gap-1.5 transition-colors cursor-pointer ${currentView === 'subcategories' ? 'text-[#D81B60] font-extrabold' : 'text-gray-600 hover:text-[#D81B60]'
                }`}
            >
              <span className="px-2 py-0.5 rounded-md bg-white text-[#D81B60] border border-pink-100 text-[10px] uppercase font-bold">
                Main
              </span>
              <span>{selectedCategory.name}</span>
            </button>
          </>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* VIEW 1: MAIN CATEGORIES MANAGEMENT                              */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {currentView === 'categories' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-white p-6 sm:p-7 rounded-2xl border border-pink-100/80 shadow-xs flex flex-col xl:flex-row items-start xl:items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#D81B60] uppercase tracking-wider mb-1">
                <FolderPlus size={16} />
                <span>Level 1 • Master Hierarchy</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Categories</h1>
              <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1">
                Manage your product category structure. Drag rows (⋮⋮) to reorder directly.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full xl:w-auto">
              <div className="hidden lg:flex items-center gap-2 bg-white px-3.5 h-10 rounded-xl border border-pink-100/90 shadow-2xs">
                <span className="text-xs font-extrabold text-[#D81B60]">{hierarchyStats.totalCategories} Main Categories</span>
                <span className="text-pink-300">•</span>
                <span className="text-xs font-bold text-gray-700">{hierarchyStats.totalSubcategories} Subcategories</span>
              </div>

              <button
                type="button"
                onClick={() => loadHierarchyData()}
                disabled={isLoading}
                title="Refresh category hierarchy from database"
                className="bg-white hover:bg-pink-50 text-gray-700 hover:text-[#D81B60] border border-pink-200 hover:border-pink-300 font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
              >
                <RefreshCw size={15} className={`text-[#D81B60] ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportScope('all')}
                title="Export complete 2-level category hierarchy to Excel"
                className="bg-white hover:bg-pink-50 text-gray-700 hover:text-[#D81B60] border border-pink-200 hover:border-pink-300 font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
              >
                <Download size={15} className="text-[#D81B60]" />
                <span>Export Hierarchy</span>
              </button>

              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setImportScope('all');
                      setIsImportModalOpen(true);
                    }}
                    title="Import category hierarchy from Excel (.xlsx)"
                    className="bg-white hover:bg-pink-50 text-[#D81B60] border border-pink-300 hover:border-[#D81B60] font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
                  >
                    <Upload size={15} className="text-[#D81B60]" />
                    <span>Import Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={openAddCategoryModal}
                    className="bg-[#D81B60] hover:bg-[#b83760] text-white font-extrabold text-xs sm:text-sm px-5 h-10 rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
                  >
                    <PlusCircle size={16} />
                    <span>+ Add Main Category</span>
                  </button>
                </>
              ) : (
                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-2xs">
                  <AlertCircle size={15} className="text-amber-600 shrink-0" />
                  <span>View Only • Admin required to add categories</span>
                </span>
              )}
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-pink-100/80 shadow-xs flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-2.5 bg-white px-3.5 py-2.5 rounded-xl border border-pink-100 flex-1 min-w-0 sm:min-w-[260px] w-full sm:w-auto">
              <Search size={16} className="text-[#D81B60] shrink-0" />
              <input
                type="text"
                placeholder=""
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                className="bg-transparent text-xs sm:text-sm outline-none text-gray-900 placeholder-gray-400 font-medium w-full"
              />
              {catSearch && (
                <button type="button" onClick={() => setCatSearch('')} className="text-gray-400 hover:text-gray-600 p-0.5">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500">Status:</span>
                <select
                  value={catStatusFilter}
                  onChange={(e) => setCatStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-pink-100 text-[#D81B60] outline-none cursor-pointer"
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500">Mobile App:</span>
                <select
                  value={catMobileFilter}
                  onChange={(e) => setCatMobileFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-pink-100 text-[#D81B60] outline-none cursor-pointer"
                >
                  <option value="all">All</option>
                  <option value="visible">Visible</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>
          </div>

          {/* "All" Category Circle Image Option (Home Screen) */}
          <div className="bg-white p-4 rounded-2xl border border-pink-100/90 shadow-2xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#D81B60]" />
                  <span>"All" Category Image (Mobile App Home Tab)</span>
                </h3>
                <p className="text-[11px] text-gray-500">
                  Set or replace the circular image shown for the "All" tab in the customer app Shop by Category bar.
                </p>
              </div>
              {isSavingAllImage && (
                <span className="text-[11px] font-bold text-[#D81B60] flex items-center gap-1">
                  <Loader2 size={12} className="animate-spin" /> Saving...
                </span>
              )}
            </div>
            <InlineImageSection
              imageUrl={allCategoryImage}
              onChange={(url) => handleSaveAllCategoryImage(url)}
              entityName="All"
              entityType="All Category"
              folder="categories"
              filenamePrefix="all_category"
            />
          </div>

          {/* Categories Bulk Selection Action Bar */}
          {selectedCategoryIds.size > 0 && (
            <div className="p-3 bg-gradient-to-r from-pink-50 via-white to-pink-50 rounded-2xl border-2 border-pink-200/90 shadow-md flex flex-wrap items-center justify-between gap-3 animate-fade-in mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#D81B60] text-white flex items-center justify-center font-black text-xs shadow-xs">
                  {selectedCategoryIds.size}
                </div>
                <div>
                  <p className="text-xs font-black text-gray-900 tracking-tight">
                    {selectedCategoryIds.size} {selectedCategoryIds.size === 1 ? 'Category' : 'Categories'} Selected
                  </p>
                  <span className="text-[11px] text-gray-500 font-medium">
                    Ready for bulk actions
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {selectedCategoryIds.size < filteredAndSortedCategories.length && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAllCategories}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-pink-100/70 border border-pink-200 text-[#D81B60] text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  >
                    Select All {filteredAndSortedCategories.length} Visible
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearCategorySelection}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-600 text-xs font-bold transition-all cursor-pointer"
                >
                  Clear Selection
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkDeleteError(null);
                      setBulkDeleteCategoriesModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Delete Selected ({selectedCategoryIds.size})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Categories Table View: Clean Table without Slug, Display Order, Created At */}
          {isLoading ? (
            <div className="bg-white p-16 rounded-2xl border border-pink-100 text-center space-y-3">
              <RefreshCw size={28} className="animate-spin mx-auto text-[#D81B60]" />
              <p className="text-sm font-bold text-gray-700">Loading categories...</p>
            </div>
          ) : filteredAndSortedCategories.length === 0 ? (
            <div className="bg-white p-16 rounded-2xl border border-pink-100 text-center space-y-3">
              <FolderPlus size={36} className="text-gray-300 mx-auto" />
              <h3 className="font-bold text-gray-800 text-base">
                {catSearch ? 'No matching categories found' : 'No categories found'}
              </h3>
              <p className="text-gray-400 text-xs">
                {catSearch ? `No records match "${catSearch}".` : 'Get started by creating your first category.'}
              </p>
              {catSearch && (
                <button
                  type="button"
                  onClick={() => setCatSearch('')}
                  className="px-4 py-2 rounded-xl border border-pink-200 text-[#D81B60] text-xs font-bold cursor-pointer hover:bg-pink-50"
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-pink-100/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[900px]">
                  <thead>
                    <tr className="border-b border-pink-100 bg-white text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">
                      <th className="py-4 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={filteredAndSortedCategories.length > 0 && filteredAndSortedCategories.every(c => selectedCategoryIds.has(c.id))}
                          ref={(el) => {
                            if (el) el.indeterminate = filteredAndSortedCategories.some(c => selectedCategoryIds.has(c.id)) && !filteredAndSortedCategories.every(c => selectedCategoryIds.has(c.id));
                          }}
                          onChange={handleToggleSelectAllCategories}
                          className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                          title="Select all visible categories"
                        />
                      </th>
                      <th className="py-4 px-4 w-16 text-center">#</th>
                      <th className="py-4 px-4 min-w-[260px]">Category Name</th>
                      <th className="py-4 px-4 text-center w-48">Subcategories</th>
                      <th className="py-4 px-4 text-center w-32">Mobile App</th>
                      <th className="py-4 px-4 text-center w-32">Status</th>
                      <th className="py-4 px-4 text-right w-64">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pink-100/60 text-xs">
                    {filteredAndSortedCategories.map((cat, idx) => {
                      const childSubs = subcategories.filter(s => s.category_id === cat.id);
                      const isDragged = dragItemIndex === idx;
                      const isDragOver = dragOverIndex === idx;

                      return (
                        <tr
                          key={cat.id}
                          draggable
                          onDragStart={() => handleCategoryDragStart(idx)}
                          onDragEnter={() => handleCategoryDragEnter(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleCategoryDrop(idx)}
                          className={`transition-all group ${selectedCategoryIds.has(cat.id)
                              ? 'bg-pink-50/70'
                              : isDragged
                                ? 'opacity-40 bg-white'
                                : isDragOver
                                  ? 'bg-pink-100/50'
                                  : 'hover:bg-[#FFF9FB]'
                            }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedCategoryIds.has(cat.id)}
                              onChange={(e) => handleToggleSelectCategory(cat.id, e)}
                              className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                              title={`Select category ${cat.name}`}
                            />
                          </td>
                          {/* # Priority & Editable Sequence */}
                          <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <span className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-[#D81B60]" title="Drag to reorder">
                                <GripVertical size={14} />
                              </span>
                              <input
                                type="number"
                                min="1"
                                max={filteredAndSortedCategories.length}
                                defaultValue={idx + 1}
                                key={`cat_seq_${cat.id}_${idx + 1}`}
                                onBlur={(e) => handleCategorySequenceChange(cat.id, parseInt(e.target.value, 10))}
                                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                                className="w-10 h-7 text-center rounded-lg border border-pink-200 bg-white text-xs font-black text-gray-800 focus:border-[#D81B60] focus:bg-white outline-none shadow-2xs"
                                title="Edit priority sequence number directly"
                              />
                              {isAdmin && (
                                <div className="flex flex-col gap-0.5 ml-0.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleCategorySwap(idx, -1)}
                                    className="w-4 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                                    title="Move Category Up"
                                  >
                                    <ArrowUp size={8} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === filteredAndSortedCategories.length - 1}
                                    onClick={() => handleCategorySwap(idx, 1)}
                                    className="w-4 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                                    title="Move Category Down"
                                  >
                                    <ArrowDown size={8} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Category Name */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-xl bg-white border border-pink-100 p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs group-hover:border-pink-300 transition-colors">
                                {cat.image ? (
                                  <img
                                    src={cat.image}
                                    alt={cat.name}
                                    className="w-full h-full object-cover rounded-lg"
                                    onLoad={(e) => { e.currentTarget.style.display = ''; }} onError={(e) => {
                                      e.target.onerror = null;
                                      e.target.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <ImageIcon size={18} className="text-[#D81B60]" />
                                )}
                              </div>
                              <div>
                                <span className="font-extrabold text-sm text-gray-900 block leading-tight">
                                  {cat.name}
                                </span>
                                {cat.description && (
                                  <span className="text-[11px] text-gray-500 font-medium line-clamp-1 mt-0.5">
                                    {cat.description}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Subcategories Badge */}
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-white text-[#D81B60] border border-pink-200">
                              <Layers size={12} className="text-[#D81B60]" />
                              <span>{childSubs.length} Subcategories</span>
                            </span>
                          </td>

                          {/* Mobile App */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleCategoryMobile(cat)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors shadow-2xs ${cat.show_in_mobile_app
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                                }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${cat.show_in_mobile_app ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                              <span>{cat.show_in_mobile_app ? 'Yes' : 'No'}</span>
                            </button>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleCategoryStatus(cat)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors shadow-2xs ${cat.is_active
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${cat.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              <span>{cat.is_active ? 'Active' : 'Inactive'}</span>
                            </button>
                          </td>

                          {/* Actions: Show Subcategories → | Edit | Delete */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenCategorySubcategories(cat)}
                                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#D81B60] text-[#D81B60] hover:text-white border border-pink-200 font-extrabold text-xs transition-all cursor-pointer shadow-2xs inline-flex items-center gap-1.5 group/btn"
                                title={`Show Subcategories for ${cat.name}`}
                              >
                                <span>Show Subcategories</span>
                                <ArrowRight size={13} className="transition-transform group-hover/btn:translate-x-0.5" />
                              </button>
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditCategoryModal(cat)}
                                    className="p-2 rounded-xl border border-gray-200 hover:border-[#D81B60] hover:text-[#D81B60] text-gray-600 transition-colors cursor-pointer bg-white shadow-2xs"
                                    title="Edit Category"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => initiateCategoryDelete(cat)}
                                    className="p-2 rounded-xl border border-gray-200 hover:border-rose-300 hover:text-rose-600 text-gray-600 transition-colors cursor-pointer bg-white shadow-2xs"
                                    title="Delete Category"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* VIEW 2: SUBCATEGORIES MANAGEMENT (UNDER SELECTED CATEGORY)       */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {currentView === 'subcategories' && selectedCategory && (
        <div className="space-y-6">
          {/* Parent Context Banner */}
          <div className="bg-gradient-to-r from-white to-white p-6 sm:p-7 rounded-2xl border border-pink-100 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleBackToCategories}
                className="p-2.5 rounded-xl border border-pink-200 bg-white text-[#D81B60] hover:bg-[#FFF5F8] transition-colors cursor-pointer shrink-0 shadow-2xs"
                title="Back to Main Categories"
              >
                <ArrowLeft size={18} />
              </button>

              <div className="w-14 h-14 rounded-2xl bg-white border border-pink-200/80 p-1 overflow-hidden flex items-center justify-center shrink-0 shadow-2xs">
                {selectedCategory.image ? (
                  <img src={selectedCategory.image} alt={selectedCategory.name} className="w-full h-full object-cover rounded-xl" />
                ) : (
                  <FolderPlus size={26} className="text-[#D81B60]" />
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-pink-100 text-[#D81B60]">
                    Parent Main Category
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${selectedCategory.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-100 text-gray-500 border-gray-200'
                    }`}>
                    {selectedCategory.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight mt-1">
                  {selectedCategory.name}
                </h1>
                <p className="text-xs text-gray-500 font-medium mt-0.5">
                  Subcategory Management • {filteredAndSortedSubcategories.length} subcategories configured under {selectedCategory.name}. Drag (⋮⋮) to reorder.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={() => loadHierarchyData()}
                disabled={isLoading}
                title="Refresh subcategories from database"
                className="bg-white hover:bg-pink-50 text-gray-700 hover:text-[#D81B60] border border-pink-200 hover:border-pink-300 font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
              >
                <RefreshCw size={15} className={`text-[#D81B60] ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportScope('subcategories')}
                title={`Export subcategories under ${selectedCategory?.name} to Excel`}
                className="bg-white hover:bg-pink-50 text-gray-700 hover:text-[#D81B60] border border-pink-200 hover:border-pink-300 font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
              >
                <Download size={15} className="text-[#D81B60]" />
                <span>Export Subcategories</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setImportScope('subcategories');
                    setIsImportModalOpen(true);
                  }}
                  title={`Import subcategories under ${selectedCategory?.name} from Excel`}
                  className="bg-white hover:bg-pink-50 text-[#D81B60] border border-pink-300 hover:border-[#D81B60] font-bold text-xs sm:text-sm px-4 h-10 rounded-xl shadow-2xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
                >
                  <Upload size={15} className="text-[#D81B60]" />
                  <span>Import Excel</span>
                </button>
              )}

              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => openAddSubcategoryModal(selectedCategory)}
                  className="bg-[#D81B60] hover:bg-[#b83760] text-white font-extrabold text-xs sm:text-sm px-5 h-10 rounded-xl shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98] shrink-0"
                >
                  <PlusCircle size={16} />
                  <span>+ Add Sub Category</span>
                </button>
              ) : (
                <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 shadow-2xs">
                  <AlertCircle size={15} className="text-amber-600 shrink-0" />
                  <span>View Only • Admin required to add subcategories</span>
                </span>
              )}
            </div>
          </div>

          {/* Subcategories Search & Filter Controls */}
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-pink-100/80 shadow-xs flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-2.5 bg-white px-3.5 py-2.5 rounded-xl border border-pink-100 flex-1 min-w-0 sm:min-w-[260px] w-full sm:w-auto">
              <Search size={16} className="text-[#D81B60] shrink-0" />
              <input
                type="text"
                placeholder={`Search subcategories in ${selectedCategory.name}...`}
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                className="bg-transparent text-xs sm:text-sm outline-none text-gray-900 placeholder-gray-400 font-medium w-full"
              />
              {subSearch && (
                <button type="button" onClick={() => setSubSearch('')} className="text-gray-400 hover:text-gray-600 p-0.5">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500">Status:</span>
                <select
                  value={subStatusFilter}
                  onChange={(e) => setSubStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-pink-100 text-[#D81B60] outline-none cursor-pointer"
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-500">Mobile App:</span>
                <select
                  value={subMobileFilter}
                  onChange={(e) => setSubMobileFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-white border border-pink-100 text-[#D81B60] outline-none cursor-pointer"
                >
                  <option value="all">All</option>
                  <option value="visible">Visible</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>
          </div>

          {/* Subcategories Bulk Selection Action Bar */}
          {selectedSubcategoryIds.size > 0 && (
            <div className="p-3 bg-gradient-to-r from-pink-50 via-white to-pink-50 rounded-2xl border-2 border-pink-200/90 shadow-md flex flex-wrap items-center justify-between gap-3 animate-fade-in mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#D81B60] text-white flex items-center justify-center font-black text-xs shadow-xs">
                  {selectedSubcategoryIds.size}
                </div>
                <div>
                  <p className="text-xs font-black text-gray-900 tracking-tight">
                    {selectedSubcategoryIds.size} {selectedSubcategoryIds.size === 1 ? 'Subcategory' : 'Subcategories'} Selected
                  </p>
                  <span className="text-[11px] text-gray-500 font-medium">
                    Ready for bulk actions under {selectedCategory.name}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {selectedSubcategoryIds.size < filteredAndSortedSubcategories.length && (
                  <button
                    type="button"
                    onClick={handleToggleSelectAllSubcategories}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-pink-100/70 border border-pink-200 text-[#D81B60] text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  >
                    Select All {filteredAndSortedSubcategories.length} Visible
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearSubcategorySelection}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-600 text-xs font-bold transition-all cursor-pointer"
                >
                  Clear Selection
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkDeleteError(null);
                      setBulkDeleteSubcategoriesModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Delete Selected ({selectedSubcategoryIds.size})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Subcategories Table: # | SUB CATEGORY | MAIN CATEGORY | SELECT CATEGORIES | MOBILE APP | STATUS | ACTIONS */}
          {filteredAndSortedSubcategories.length === 0 ? (
            <div className="bg-white p-16 rounded-2xl border border-pink-100 text-center space-y-3">
              <Layers size={36} className="text-gray-300 mx-auto" />
              <h3 className="font-bold text-gray-800 text-base">
                {subSearch ? 'No matching subcategories found' : 'No subcategories found'}
              </h3>
              <p className="text-gray-400 text-xs">
                {subSearch
                  ? `No subcategories matching "${subSearch}" under ${selectedCategory.name}.`
                  : `Get started by adding your first subcategory under ${selectedCategory.name}.`}
              </p>
              {subSearch ? (
                <button
                  type="button"
                  onClick={() => setSubSearch('')}
                  className="px-4 py-2 rounded-xl border border-pink-200 text-[#D81B60] text-xs font-bold cursor-pointer hover:bg-pink-50"
                >
                  Clear Search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAddSubcategoryModal(selectedCategory)}
                  className="px-4 py-2.5 rounded-xl bg-[#D81B60] text-white text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <PlusCircle size={14} />
                  <span>+ Add Sub Category</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-pink-100/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[950px]">
                  <thead>
                    <tr className="border-b border-pink-100 bg-white text-[11px] font-extrabold text-gray-600 uppercase tracking-wider">
                      <th className="py-4 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={filteredAndSortedSubcategories.length > 0 && filteredAndSortedSubcategories.every(s => selectedSubcategoryIds.has(s.id))}
                          ref={(el) => {
                            if (el) el.indeterminate = filteredAndSortedSubcategories.some(s => selectedSubcategoryIds.has(s.id)) && !filteredAndSortedSubcategories.every(s => selectedSubcategoryIds.has(s.id));
                          }}
                          onChange={handleToggleSelectAllSubcategories}
                          className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                          title="Select all visible subcategories"
                        />
                      </th>
                      <th className="py-4 px-4 w-16 text-center">#</th>
                      <th className="py-4 px-4 min-w-[220px]">Sub Category</th>
                      <th className="py-4 px-4 min-w-[150px]">Main Category</th>
                      <th className="py-4 px-4 text-center w-32">Mobile App</th>
                      <th className="py-4 px-4 text-center w-32">Status</th>
                      <th className="py-4 px-4 text-right w-36">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-pink-100/60 text-xs">
                    {filteredAndSortedSubcategories.map((sub, idx) => {
                      const isDragged = dragItemIndex === idx;
                      const isDragOver = dragOverIndex === idx;

                      return (
                        <tr
                          key={sub.id}
                          draggable
                          onDragStart={() => handleSubcategoryDragStart(idx)}
                          onDragEnter={() => handleSubcategoryDragEnter(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleSubcategoryDrop(idx)}
                          className={`transition-all group ${selectedSubcategoryIds.has(sub.id)
                              ? 'bg-pink-50/70'
                              : isDragged
                                ? 'opacity-40 bg-white'
                                : isDragOver
                                  ? 'bg-pink-100/50'
                                  : 'hover:bg-[#FFF9FB]'
                            }`}
                        >
                          {/* Selection Checkbox */}
                          <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedSubcategoryIds.has(sub.id)}
                              onChange={(e) => handleToggleSelectSubcategory(sub.id, e)}
                              className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                              title={`Select subcategory ${sub.name}`}
                            />
                          </td>
                          {/* # Priority & Editable Sequence */}
                          <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-center gap-1">
                              <span className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-[#D81B60]" title="Drag to reorder">
                                <GripVertical size={14} />
                              </span>
                              <input
                                type="number"
                                min="1"
                                max={filteredAndSortedSubcategories.length}
                                defaultValue={idx + 1}
                                key={`sub_seq_${sub.id}_${idx + 1}`}
                                onBlur={(e) => handleSubcategorySequenceChange(sub.id, parseInt(e.target.value, 10))}
                                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                                className="w-10 h-7 text-center rounded-lg border border-pink-200 bg-white text-xs font-black text-gray-800 focus:border-[#D81B60] focus:bg-white outline-none shadow-2xs"
                                title="Edit priority sequence number directly"
                              />
                              {isAdmin && (
                                <div className="flex flex-col gap-0.5 ml-0.5">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => handleSubcategorySwap(idx, -1)}
                                    className="w-4 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                                    title="Move Subcategory Up"
                                  >
                                    <ArrowUp size={8} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === filteredAndSortedSubcategories.length - 1}
                                    onClick={() => handleSubcategorySwap(idx, 1)}
                                    className="w-4 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors shadow-2xs"
                                    title="Move Subcategory Down"
                                  >
                                    <ArrowDown size={8} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Sub Category Name (No image folder box) */}
                          <td className="py-3.5 px-4">
                            <div>
                              <span className="font-extrabold text-sm text-gray-900 block leading-tight">
                                {sub.name}
                              </span>
                              {sub.description && (
                                <span className="text-[11px] text-gray-500 font-medium line-clamp-1 mt-0.5">
                                  {sub.description}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Main Category */}
                          <td className="py-3.5 px-4">
                            <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold bg-white text-[#D81B60] border border-pink-100">
                              {selectedCategory.name}
                            </span>
                          </td>

                          {/* Mobile App */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSubcategoryMobile(sub)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors shadow-2xs ${sub.show_in_mobile_app
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                                }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${sub.show_in_mobile_app ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                              <span>{sub.show_in_mobile_app ? 'Yes' : 'No'}</span>
                            </button>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleSubcategoryStatus(sub)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer transition-colors shadow-2xs ${sub.is_active
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${sub.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              <span>{sub.is_active ? 'Active' : 'Inactive'}</span>
                            </button>
                          </td>

                          {/* Actions: Edit | Delete */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {isAdmin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditSubcategoryModal(sub)}
                                    className="p-2 rounded-xl border border-gray-200 hover:border-[#D81B60] hover:text-[#D81B60] text-gray-600 transition-colors cursor-pointer bg-white shadow-2xs"
                                    title="Edit Subcategory"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => initiateSubcategoryDelete(sub)}
                                    className="p-2 rounded-xl border border-gray-200 hover:border-rose-300 hover:text-rose-600 text-gray-600 transition-colors cursor-pointer bg-white shadow-2xs"
                                    title="Delete Subcategory"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 11. ADD / EDIT MAIN CATEGORY MODAL (INTEGRATED IMAGE SECTION)    */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {(modalMode === 'add_category' || modalMode === 'edit_category') && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px] transition-all" focus-trap="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) {
              closeModal();
            }
          }}
        >
          <div
            className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-pink-200 animate-slide-left relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header - Sticky with prominent Close (✕) button */}
            <div className="p-4 sm:p-5 sm:px-6 bg-gradient-to-r from-white via-[#FFF9FB] to-white border-b border-pink-100 flex items-center justify-between shrink-0 sticky top-0 z-20">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="w-10 h-10 rounded-2xl bg-[#D81B60] text-white flex items-center justify-center shadow-xs shrink-0">
                  <FolderPlus size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-black text-gray-900 truncate">
                    {modalMode === 'add_category' ? 'Add Main Category' : `Edit Category: ${editingItem?.name}`}
                  </h2>
                  <p className="text-xs text-gray-500 font-medium mt-0.5 truncate">
                    Parent Level 1 category in the product catalog
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSaving}
                className="w-10 h-10 rounded-2xl bg-white hover:bg-rose-50 text-gray-500 hover:text-rose-600 border border-pink-200/90 hover:border-rose-300 shadow-xs flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ml-3 group focus:outline-none focus:ring-2 focus:ring-rose-200"
                aria-label="Close modal"
                title="Close (✕)"
              >
                <X size={20} strokeWidth={2.5} className="group-hover:rotate-90 transition-transform duration-200" />
              </button>
            </div>

            {/* Scrollable Form Body with Clean Non-Overlapping Action Footer */}
            <form onSubmit={handleCategoryFormSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div ref={drawerScrollRef} className="flex-1 overflow-y-auto overscroll-y-auto touch-pan-y p-4 sm:p-5 space-y-3 pb-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                    <span>Category Name <span className="text-rose-500">*</span></span>
                    {formErrors.name && <span className="text-rose-500 font-semibold text-[11px]">{formErrors.name}</span>}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={categoryFormData.name}
                    onChange={(e) => {
                      setCategoryFormData(prev => ({ ...prev, name: e.target.value }));
                      if (formErrors.name) setFormErrors(prev => ({ ...prev, name: null }));
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border border-pink-100 focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 text-sm font-medium outline-none transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700">Description</label>
                  <textarea
                    rows={2}
                    placeholder=""
                    value={categoryFormData.description}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-pink-100 focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 outline-none text-xs sm:text-sm font-medium transition-all resize-none"
                  />
                </div>

                {/* Mobile App & Status Switches */}
                <div className="bg-white p-3.5 rounded-xl border border-pink-100/80 flex items-center justify-around">
                  <div className="flex flex-col items-center gap-1.5 text-center">
                    <span className="text-xs font-bold text-gray-700">Show in Mobile App</span>
                    <button
                      type="button"
                      onClick={() => setCategoryFormData(prev => ({ ...prev, show_in_mobile_app: !prev.show_in_mobile_app }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${categoryFormData.show_in_mobile_app ? 'bg-[#D81B60]' : 'bg-gray-300'
                        }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${categoryFormData.show_in_mobile_app ? 'translate-x-5' : 'translate-x-0'
                        }`} />
                    </button>
                    <span className={`text-[10px] font-extrabold ${categoryFormData.show_in_mobile_app ? 'text-[#D81B60]' : 'text-gray-400'}`}>
                      {categoryFormData.show_in_mobile_app ? 'Yes' : 'No'}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5 text-center border-l border-pink-200/60 pl-6">
                    <span className="text-xs font-bold text-gray-700">Active Status</span>
                    <button
                      type="button"
                      onClick={() => setCategoryFormData(prev => ({ ...prev, is_active: !prev.is_active }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${categoryFormData.is_active ? 'bg-emerald-500' : 'bg-gray-300'
                        }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${categoryFormData.is_active ? 'translate-x-5' : 'translate-x-0'
                        }`} />
                    </button>
                    <span className={`text-[10px] font-extrabold ${categoryFormData.is_active ? 'text-emerald-700' : 'text-gray-400'}`}>
                      {categoryFormData.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>

                {/* Main Category Image Option: Google Search Images or Local File Upload */}
                <InlineImageSection
                  imageUrl={categoryFormData.image}
                  onChange={(newUrl) => setCategoryFormData(prev => ({ ...prev, image: newUrl }))}
                  entityName={categoryFormData.name || 'Category'}
                  entityType="Main Category"
                  folder="categories"
                  filenamePrefix="cat"
                />

                {/* Action Bar Directly Below Image */}
                <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-pink-100">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    className="px-5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-bold text-xs cursor-pointer transition-colors shadow-2xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2 rounded-xl bg-[#D81B60] hover:bg-[#b83760] text-white font-extrabold text-xs shadow-xs flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{modalMode === 'add_category' ? 'Create Main Category' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 12. ADD / EDIT SUBCATEGORY MODAL (INTEGRATED IMAGE SECTION)      */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {(modalMode === 'add_subcategory' || modalMode === 'edit_subcategory') && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px] transition-all" focus-trap="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) {
              closeModal();
            }
          }}
        >
          <div
            className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col border-l border-pink-200 animate-slide-left relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header - Sticky with prominent Close (✕) button */}
            <div className="p-4 sm:p-5 sm:px-6 bg-gradient-to-r from-white via-[#FFF9FB] to-white border-b border-pink-100 flex items-center justify-between shrink-0 sticky top-0 z-20">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="w-10 h-10 rounded-2xl bg-[#D81B60] text-white flex items-center justify-center shadow-xs shrink-0">
                  <Layers size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-black text-gray-900 truncate">
                    {modalMode === 'add_subcategory' ? 'Add Sub Category' : `Edit Subcategory: ${editingItem?.name}`}
                  </h2>
                  <p className="text-xs text-gray-500 font-medium mt-0.5 truncate">
                    Subcategory Level 2 attached to a Main Category
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSaving}
                className="w-10 h-10 rounded-2xl bg-white hover:bg-rose-50 text-gray-500 hover:text-rose-600 border border-pink-200/90 hover:border-rose-300 shadow-xs flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ml-3 group focus:outline-none focus:ring-2 focus:ring-rose-200"
                aria-label="Close modal"
                title="Close (✕)"
              >
                <X size={20} strokeWidth={2.5} className="group-hover:rotate-90 transition-transform duration-200" />
              </button>
            </div>

            {/* Scrollable Form Body with Clean Non-Overlapping Action Footer */}
            <form onSubmit={handleSubcategoryFormSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div ref={drawerScrollRef} className="flex-1 overflow-y-auto overscroll-y-auto touch-pan-y p-4 sm:p-5 space-y-3 pb-4">
                {/* Parent Main Category Selection (Required) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                    <span>Parent Main Category <span className="text-rose-500">*</span></span>
                    {formErrors.category_id && <span className="text-rose-500 font-semibold text-[11px]">{formErrors.category_id}</span>}
                  </label>
                  <select
                    required
                    value={subFormData.category_id}
                    onChange={(e) => {
                      const newCatId = e.target.value;
                      setSubFormData(prev => ({ ...prev, category_id: newCatId }));
                      if (formErrors.category_id) setFormErrors(prev => ({ ...prev, category_id: null }));
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border border-pink-100 focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 text-sm font-bold text-gray-800 bg-white outline-none transition-all cursor-pointer"
                  >
                    <option value="" disabled>Select Parent Main Category...</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.is_active ? '' : '(Inactive)'}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Subcategory Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                    <span>Sub Category Name <span className="text-rose-500">*</span></span>
                    {formErrors.name && <span className="text-rose-500 font-semibold text-[11px]">{formErrors.name}</span>}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder=""
                    value={subFormData.name}
                    onChange={(e) => {
                      setSubFormData(prev => ({ ...prev, name: e.target.value }));
                      if (formErrors.name) setFormErrors(prev => ({ ...prev, name: null }));
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border border-pink-100 focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 text-sm font-medium outline-none transition-all"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700">Description</label>
                  <textarea
                    rows={2}
                    placeholder=""
                    value={subFormData.description}
                    onChange={(e) => setSubFormData(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full px-4 py-2.5 rounded-xl border border-pink-100 focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 outline-none text-xs sm:text-sm font-medium transition-all resize-none"
                  />
                </div>

                {/* Mobile App & Status Switches */}
                <div className="bg-white p-3.5 rounded-xl border border-pink-100/80 flex items-center justify-around">
                  <div className="flex flex-col items-center gap-1.5 text-center">
                    <span className="text-xs font-bold text-gray-700">Show in Mobile App</span>
                    <button
                      type="button"
                      onClick={() => setSubFormData(prev => ({ ...prev, show_in_mobile_app: !prev.show_in_mobile_app }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${subFormData.show_in_mobile_app ? 'bg-[#D81B60]' : 'bg-gray-300'
                        }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${subFormData.show_in_mobile_app ? 'translate-x-5' : 'translate-x-0'
                        }`} />
                    </button>
                    <span className={`text-[10px] font-extrabold ${subFormData.show_in_mobile_app ? 'text-[#D81B60]' : 'text-gray-400'}`}>
                      {subFormData.show_in_mobile_app ? 'Yes' : 'No'}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5 text-center border-l border-pink-200/60 pl-6">
                    <span className="text-xs font-bold text-gray-700">Active Status</span>
                    <button
                      type="button"
                      onClick={() => setSubFormData(prev => ({ ...prev, is_active: !prev.is_active }))}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${subFormData.is_active ? 'bg-emerald-500' : 'bg-gray-300'
                        }`}
                    >
                      <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${subFormData.is_active ? 'translate-x-5' : 'translate-x-0'
                        }`} />
                    </button>
                    <span className={`text-[10px] font-extrabold ${subFormData.is_active ? 'text-emerald-700' : 'text-gray-400'}`}>
                      {subFormData.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>

                {/* Action Bar Directly Below Inputs */}
                <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-pink-100">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSaving}
                    className="px-5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-bold text-xs cursor-pointer transition-colors shadow-2xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2 rounded-xl bg-[#D81B60] hover:bg-[#b83760] text-white font-extrabold text-xs shadow-xs flex items-center gap-2 cursor-pointer transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>{modalMode === 'add_subcategory' ? 'Create Sub Category' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 14. SAFE DELETE CONFIRMATION MODAL                              */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {deleteModal.isOpen && deleteModal.item && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px] transition-all"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleteModal.isDeleting && !deleteModal.isChecking) {
              setDeleteModal({ isOpen: false, type: 'category', item: null, isChecking: false, hasRelations: false, childCount: 0, productsCount: 0, isDeleting: false });
            }
          }}
        >
          <div
            className="bg-white w-full max-w-md sm:max-w-lg h-auto max-h-[92vh] my-auto rounded-3xl shadow-2xl flex flex-col border border-pink-200 animate-scale-up relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with prominent Close (✕) button */}
            <div className={`p-4 sm:p-5 sm:px-6 border-b flex items-center justify-between shrink-0 sticky top-0 z-20 ${deleteModal.hasRelations ? 'bg-amber-50/90 border-amber-100' : 'bg-rose-50/90 border-rose-100'
              }`}>
              <div className="flex items-center gap-3.5 min-w-0 pr-2">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${deleteModal.hasRelations ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                  }`}>
                  {deleteModal.hasRelations ? <AlertTriangle size={22} /> : <Trash2 size={22} />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-gray-900 truncate">
                    {deleteModal.hasRelations
                      ? `Cannot Delete ${deleteModal.type === 'category'
                        ? 'Category'
                        : deleteModal.type === 'subcategory'
                          ? 'Subcategory'
                          : 'Select Category'
                      }`
                      : `Delete ${deleteModal.type === 'category'
                        ? 'Main Category'
                        : deleteModal.type === 'subcategory'
                          ? 'Subcategory'
                          : 'Select Category'
                      }?`}
                  </h3>
                  <span className="text-xs text-gray-500 font-medium truncate block">
                    {deleteModal.type === 'category'
                      ? 'Main Category'
                      : deleteModal.type === 'subcategory'
                        ? 'Subcategory'
                        : 'Select Category'}: <strong className="text-gray-800">{deleteModal.item.name}</strong>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, type: 'category', item: null, isChecking: false, hasRelations: false, childCount: 0, productsCount: 0, isDeleting: false })}
                disabled={deleteModal.isDeleting}
                className="w-10 h-10 rounded-2xl bg-white hover:bg-rose-50 text-gray-500 hover:text-rose-600 border border-gray-200/90 hover:border-rose-300 shadow-xs flex items-center justify-center transition-all cursor-pointer active:scale-95 shrink-0 ml-3 group focus:outline-none focus:ring-2 focus:ring-rose-200"
                aria-label="Close modal"
                title="Close (✕)"
              >
                <X size={20} strokeWidth={2.5} className="group-hover:rotate-90 transition-transform duration-200" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs sm:text-sm">
              {deleteModal.isChecking ? (
                <div className="py-6 text-center space-y-2">
                  <RefreshCw size={24} className="animate-spin mx-auto text-[#D81B60]" />
                  <p className="text-gray-500 font-medium text-xs">Checking database relationships...</p>
                </div>
              ) : deleteModal.hasRelations ? (
                <div className="space-y-3">
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 font-semibold text-xs leading-relaxed">
                    This {deleteModal.type === 'category' ? 'category' : deleteModal.type === 'subcategory' ? 'subcategory' : 'select category'} has active relations in your database.
                  </div>

                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2 text-xs">
                    <span className="font-bold text-gray-700 uppercase tracking-wider text-[10px]">
                      Attached Records:
                    </span>
                    {deleteModal.type === 'category' && (
                      <div className="flex items-center justify-between text-gray-600">
                        <span>Subcategories attached:</span>
                        <span className="font-black text-gray-900">{deleteModal.childCount}</span>
                      </div>
                    )}
                    {deleteModal.type === 'subcategory' && (
                      <div className="flex items-center justify-between text-gray-600">
                        <span>Select Categories attached:</span>
                        <span className="font-black text-gray-900">{deleteModal.childCount}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-gray-600">
                      <span>Products attached:</span>
                      <span className="font-black text-gray-900">{deleteModal.productsCount}</span>
                    </div>
                  </div>

                  <p className="text-gray-500 text-xs leading-relaxed">
                    <strong>Permanent Deletion:</strong> Completely removes this category and its dependent subcategories from the database. Associated products will be cleanly archived/unlinked so they immediately vanish from the customer mobile app.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-gray-600 text-xs leading-relaxed">
                    Are you sure you want to permanently delete <strong className="text-gray-900">"{deleteModal.item.name}"</strong>?
                  </p>
                  <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-800 text-xs">
                    This record has 0 dependencies. Deletion will permanently remove it from the database.
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 bg-white border-t border-gray-100 flex flex-wrap items-center justify-end gap-2.5 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, type: 'category', item: null, isChecking: false, hasRelations: false, childCount: 0, productsCount: 0, isDeleting: false })}
                disabled={deleteModal.isDeleting}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-white font-bold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>

              {deleteModal.hasRelations && (
                <button
                  type="button"
                  onClick={handleConfirmDeactivate}
                  disabled={deleteModal.isDeleting}
                  className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-xs cursor-pointer flex items-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {deleteModal.isDeleting ? <RefreshCw size={14} className="animate-spin" /> : <EyeOff size={14} />}
                  <span>Deactivate Only</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleConfirmHardDelete}
                disabled={deleteModal.isChecking || deleteModal.isDeleting}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-xs cursor-pointer flex items-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {deleteModal.isDeleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>Permanently Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. WIPE ALL IMAGES CONFIRMATION MODAL ───────────────────────────── */}
      {isWipeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px] transition-all"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isWipingImages) setIsWipeModalOpen(false);
          }}
        >
          <div
            className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col border-l border-rose-100 animate-slide-left relative overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-rose-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold shadow-2xs">
                  <Trash2 size={24} />
                </div>
                <div>
                  <h3 className="font-black text-lg text-gray-900">
                    Remove All Images from Database?
                  </h3>
                  <span className="text-xs text-rose-600 font-bold block">
                    Complete Database & Admin Panel Image Cleanup
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWipeModalOpen(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-rose-100 text-gray-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-3 text-xs sm:text-sm text-gray-600 leading-relaxed">
              <p>
                This action will permanently clear all saved image URLs and icons across:
              </p>
              <ul className="list-disc pl-5 space-y-1 font-semibold text-gray-700">
                <li>Categories (<code className="text-rose-600">categories.image</code>, <code className="text-rose-600">categories.icon</code>)</li>
                <li>Subcategories (<code className="text-rose-600">subcategories.image</code>)</li>
                <li>Select Categories / Product Types (<code className="text-rose-600">product_types.image</code>)</li>
                <li>Database Hierarchy Cache (<code className="text-rose-600">salbeau_category_subcategory_hierarchy</code>)</li>
                <li>Products Catalog (<code className="text-rose-600">products.image</code>, <code className="text-rose-600">products.images</code>)</li>
                <li>Brand Logos (<code className="text-rose-600">brands.logo</code>)</li>
              </ul>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold">
                ✓ Category names, hierarchical parent-child relationships, sort order, and products will remain 100% intact.
              </div>
            </div>

            <div className="p-4 sm:p-5 bg-white border-t border-gray-100 flex items-center justify-end gap-3 shrink-0 shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
              <button
                type="button"
                onClick={() => setIsWipeModalOpen(false)}
                disabled={isWipingImages}
                className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleWipeAllImages}
                disabled={isWipingImages}
                className="px-6 py-2.5 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-md flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                {isWipingImages ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    <span>Removing All Images...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Confirm & Remove All Images</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Category Excel Import Modal */}
      {isImportModalOpen && (
        <CategoryImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          initialScope={importScope}
          categories={categories}
          subcategories={subcategories}
          productTypes={productTypes}
          selectedCategory={selectedCategory}
          selectedSubcategory={selectedSubcategory}
          onConfirmImport={handleConfirmCategoryImport}
        />
      )}

      {/* BULK DELETE CATEGORIES CONFIRMATION MODAL */}
      {bulkDeleteCategoriesModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
 <div className="bg-white h-full overflow-y-auto rounded-none border-l border-pink-100 shadow-2xl w-full max-w-lg p-6 relative overflow-hidden ">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-pink-100/70">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs border border-rose-100">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900 tracking-wide">
                    Delete {selectedCategoryIds.size} Main Categories?
                  </h3>
                  <span className="text-[11px] text-gray-400 font-medium block">
                    Permanent cascade deletion from Database & User Mobile App
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => {
                  if (isBulkDeleting) return;
                  setBulkDeleteCategoriesModalOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-extrabold block mb-0.5">Cascade Deletion Warning</strong>
                <span>
                  Deleting these <strong>{selectedCategoryIds.size} main categories</strong> will cascade delete all their child subcategories, unlink associated products in the database, and immediately remove them from the Customer Mobile App in real time.
                </span>
              </div>
            </div>

            {bulkDeleteError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-300 text-red-800 rounded-xl text-xs font-semibold">
                {bulkDeleteError}
              </div>
            )}

            <div className="mb-5">
              <span className="text-xs font-extrabold text-gray-700 uppercase tracking-wider block mb-2">
                Selected Categories ({selectedCategoryIds.size})
              </span>
              <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-gray-50 rounded-xl border border-gray-100 custom-scrollbar">
                {Array.from(selectedCategoryIds).map((cid) => {
                  const cat = categories.find(c => c.id === cid);
                  const subCount = subcategories.filter(s => s.category_id === cid).length;
                  return (
                    <div key={cid} className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-gray-100 text-xs font-bold text-gray-900">
                      <div className="flex items-center gap-2">
                        <FolderPlus size={15} className="text-[#D81B60]" />
                        <span>{cat?.name || cid}</span>
                      </div>
                      <span className="text-[11px] font-medium text-gray-500 bg-pink-50 px-2 py-0.5 rounded-md">
                        {subCount} subcategories
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setBulkDeleteCategoriesModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleExecuteBulkDeleteCategories}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Deleting Categories...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Confirm Cascade Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK DELETE SUBCATEGORIES CONFIRMATION MODAL */}
      {bulkDeleteSubcategoriesModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
 <div className="bg-white h-full overflow-y-auto rounded-none border-l border-pink-100 shadow-2xl w-full max-w-lg p-6 relative overflow-hidden ">
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-pink-100/70">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs border border-rose-100">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900 tracking-wide">
                    Delete {selectedSubcategoryIds.size} Subcategories?
                  </h3>
                  <span className="text-[11px] text-gray-400 font-medium block">
                    Permanent deletion from Database & User Mobile App
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => {
                  if (isBulkDeleting) return;
                  setBulkDeleteSubcategoriesModalOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-extrabold block mb-0.5">Permanent Deletion Notice</strong>
                <span>
                  Deleting these <strong>{selectedSubcategoryIds.size} subcategories</strong> will unlink them from products in the database and instantly remove them from the Customer Mobile App in real time.
                </span>
              </div>
            </div>

            {bulkDeleteError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-300 text-red-800 rounded-xl text-xs font-semibold">
                {bulkDeleteError}
              </div>
            )}

            <div className="mb-5">
              <span className="text-xs font-extrabold text-gray-700 uppercase tracking-wider block mb-2">
                Selected Subcategories ({selectedSubcategoryIds.size})
              </span>
              <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-gray-50 rounded-xl border border-gray-100 custom-scrollbar">
                {Array.from(selectedSubcategoryIds).map((sid) => {
                  const sub = subcategories.find(s => s.id === sid);
                  return (
                    <div key={sid} className="flex items-center gap-2 p-2.5 bg-white rounded-lg border border-gray-100 text-xs font-bold text-gray-900">
                      <Layers size={14} className="text-[#D81B60]" />
                      <span>{sub?.name || sid}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setBulkDeleteSubcategoriesModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleExecuteBulkDeleteSubcategories}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Deleting Subcategories...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Confirm Permanent Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
