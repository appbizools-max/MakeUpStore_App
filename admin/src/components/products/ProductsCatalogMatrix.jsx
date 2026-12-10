import React, { useState, useMemo, useRef } from 'react';
import {
  Package,
  PlusCircle,
  Plus,
  Search,
  X,
  ScanBarcode,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Layers,
  Barcode,
  BadgePercent,
  Palette,
  Edit,
  Save,
  Trash2,
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Tag,
  FileSpreadsheet,
  Table,
  Download,
  Eye,
  Copy,
  Check,
  Info,
  SlidersHorizontal,
  Image as ImageIcon,
  ExternalLink,
  ShieldCheck,
  FileText,
  Boxes,
  Maximize2,
  DollarSign,
  Building2,
  Upload,
  Globe,
  Link as LinkIcon,
  Flame,
  Star,
  Clock,
  ArrowUp,
  ArrowDown,
  GripVertical
} from 'lucide-react';
import SearchableSelect from '../common/SearchableSelect';
import RoleQuantityTiersManager from './RoleQuantityTiersManager';
import ImageManagerModal from '../media/ImageManagerModal';
import { getBeautyShadeName } from '../common/HexColorPicker';
import { getDefaultQuantityTiers } from '../../utils/quantityTiersUtils';
import { getSafeActiveVariants } from '../../utils/productSearchEngine';
import { useAdmin } from '../../context/AdminContext';
import { hasActionPermission, isEmployeeUser } from '../../utils/permissionEngine';

/**
 * ProductsCatalogMatrix - Premium Beauty-Commerce Admin Catalog Table
 * Features:
 * - Comprehensive visibility of all product details (Category, Subcategory, Variant Type, Size, Net Qty, GST %, Stock, Description, Attributes, Ingredients, How to Use, Images, Tiers)
 * - 4-role multi-tier pricing hierarchy (Original MRP -> General User -> Salon Owner -> Makeup Artist -> Beautician) with % discount badges
 * - Instant inline expandable details panel & modal inspector
 * - Dynamic view mode (Product Families vs All Sellable Variants)
 * - Universal Barcode Scanner & Search
 * - Expandable Child Variants, Shade Manager, and Quantity Tiers Manager
 */
export default function ProductsCatalogMatrix({
  filteredProducts = [],
  catalogViewMode = 'all',
  setCatalogViewMode,
  handleOpenAddProduct,
  handleOpenBulkAdd,
  productSearch = '',
  setProductSearch,
  productCurrentPage = 1,
  setProductCurrentPage,
  setIsCatalogScannerOpen,
  availableProductBrands = [],
  productBrandFilter = 'all',
  setProductBrandFilter,
  availableProductCategories = [],
  productCategoryFilter = 'all',
  setProductCategoryFilter,
  paginatedProducts = [],
  isBarcodeQuery,
  handleAddProductWithBarcode,
  products = [],
  editingProductId = null,
  expandedProductIds = new Set(),
  toggleExpandProduct,
  editingTiersProductId = null,
  setEditingTiersProductId,
  editingShadeProductId = null,
  setEditingShadeProductId,
  getTotalQuantityTiersCount,
  handleToggleProductTiersPanel,
  handleToggleProductShadesPanel,
  editPrices = {},
  setEditPrices,
  handleSavePrices,
  handleOpenEditProduct,
  handleStartEditProduct,
  handleOpenDeleteProduct,
  bulkDeleteProducts: propBulkDeleteProducts,
  productTiersLocal = {},
  setProductTiersLocal,
  isSavingTiers = false,
  handleSaveProductTiers,
  tiersSaveSuccess = false,
  productShadesLocal = [],
  setProductShadesLocal,
  handleSaveProductShades,
  isSavingShades = false,
  shadesSaveSuccess = false,
  handleOpenShadePricing,
  shadeFormDraft = { name: '', hexColor: '#D81B60', priceOverride: '', active: true },
  setShadeFormDraft,
  updateProduct,
  updateProductsOrder,
  productRecordsPerPage = 15,
  setProductRecordsPerPage,
  productStartIndex = 0,
  totalProductPages = 1,
  effectiveProductPage = 1,
  brands = []
}) {
  const isFiltered = Boolean(productSearch || productBrandFilter !== 'all' || productCategoryFilter !== 'all');

  // State for expanded detail view & modal
  const [expandedDetailsProductIds, setExpandedDetailsProductIds] = useState(new Set());
  const [selectedDetailModalProduct, setSelectedDetailModalProduct] = useState(null);
  const [activeDetailTab, setActiveDetailTab] = useState('overview'); // 'overview' | 'pricing' | 'specs' | 'content' | 'variants' | 'tiers'
  const [copiedKey, setCopiedKey] = useState(null);
  const [activeImagePreview, setActiveImagePreview] = useState(null);
  const adminCtx = useAdmin();
  const currentAuthUser = adminCtx?.currentAuthUser;
  const isEmployee = isEmployeeUser(currentAuthUser);
  const canAddProduct = !isEmployee || hasActionPermission(currentAuthUser?.permissions, 'products', 'add', currentAuthUser);
  const canEditProduct = !isEmployee || hasActionPermission(currentAuthUser?.permissions, 'products', 'edit', currentAuthUser);
  const canDeleteProduct = !isEmployee || hasActionPermission(currentAuthUser?.permissions, 'products', 'delete', currentAuthUser);
  const canPublishProduct = !isEmployee || hasActionPermission(currentAuthUser?.permissions, 'products', 'publish', currentAuthUser);

  // Multi-Product Selection & Bulk Actions State
  const [selectedProductIds, setSelectedProductIds] = useState(new Set());
  const [isBulkDeleteModalOpen, setIsBulkDeleteModalOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState(null);
  const [bulkToastMessage, setBulkToastMessage] = useState(null);

  // Horizontal table scroll ref & controls
  const tableScrollRef = useRef(null);
  const scrollTable = (direction) => {
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollBy({
        left: direction === 'left' ? -380 : 380,
        behavior: 'smooth'
      });
    }
  };

  // ── Dynamic Promotional Sections & Priority Ordering ──────────────────────
  const [activeSectionFilter, setActiveSectionFilter] = useState('all'); // 'all' | 'bestsellers' | 'recent' | 'recommendations'
  const [draggedProductIndex, setDraggedProductIndex] = useState(null);
  const [dragOverProductIndex, setDragOverProductIndex] = useState(null);

  const bestsellersCount = useMemo(() => (products || []).filter(p => p.isBestSeller).length, [products]);
  const recentCount = useMemo(() => (products || []).filter(p => p.isRecentProduct).length, [products]);
  const recCount = useMemo(() => (products || []).filter(p => p.isTopRecommendation).length, [products]);

  // When a section filter is active, filter and sort by that section's priority
  const sectionFilteredProducts = useMemo(() => {
    let base = [...filteredProducts];
    if (activeSectionFilter === 'bestsellers') {
      return base.filter(p => p.isBestSeller).sort((a, b) => {
        const prioA = Number(a.bestSellerPriority ?? a.sort_order ?? 99999);
        const prioB = Number(b.bestSellerPriority ?? b.sort_order ?? 99999);
        return prioA - prioB;
      });
    }
    if (activeSectionFilter === 'recent') {
      return base.filter(p => p.isRecentProduct).sort((a, b) => {
        const prioA = Number(a.recentPriority ?? a.sort_order ?? 99999);
        const prioB = Number(b.recentPriority ?? b.sort_order ?? 99999);
        return prioA - prioB;
      });
    }
    if (activeSectionFilter === 'recommendations') {
      return base.filter(p => p.isTopRecommendation).sort((a, b) => {
        const prioA = Number(a.recommendationPriority ?? a.sort_order ?? 99999);
        const prioB = Number(b.recommendationPriority ?? b.sort_order ?? 99999);
        return prioA - prioB;
      });
    }
    return base;
  }, [filteredProducts, activeSectionFilter]);

  // Effective products displayed on table / cards
  const effectiveDisplayProducts = useMemo(() => {
    if (activeSectionFilter === 'all') {
      return paginatedProducts;
    }
    return sectionFilteredProducts;
  }, [activeSectionFilter, paginatedProducts, sectionFilteredProducts]);

  // Section flag toggling for individual products
  const handleToggleSectionFlag = async (product, flagName) => {
    if (!canEditProduct) {
      setBulkToastMessage('Permission Denied: Editing product featured sections requires Edit Product permission.');
      setTimeout(() => setBulkToastMessage(null), 3500);
      return;
    }
    const nextVal = !product[flagName];
    const updateFn = updateProduct || adminCtx?.updateProduct;
    if (typeof updateFn === 'function') {
      try {
        await updateFn(product.id, { [flagName]: nextVal });
        const label = flagName === 'isBestSeller' ? 'Best Seller'
          : flagName === 'isRecentProduct' ? 'Recent Product'
            : 'Top Recommendation';
        setBulkToastMessage(`Product ${nextVal ? 'marked as' : 'removed from'} ${label}!`);
        setTimeout(() => setBulkToastMessage(null), 3000);
      } catch (err) {
        console.error('Failed to toggle product flag:', err);
      }
    }
  };

  // Bulk set section flag for selected products
  const handleBulkSetSection = async (flagName, value) => {
    if (!canEditProduct) {
      setBulkToastMessage('Permission Denied: Editing product featured sections requires Edit Product permission.');
      setTimeout(() => setBulkToastMessage(null), 3500);
      return;
    }
    const updateFn = updateProduct || adminCtx?.updateProduct;
    if (typeof updateFn !== 'function') return;
    const ids = Array.from(selectedProductIds);
    try {
      for (const id of ids) {
        await updateFn(id, { [flagName]: value });
      }
      const label = flagName === 'isBestSeller' ? 'Best Seller'
        : flagName === 'isRecentProduct' ? 'Recent Product'
          : 'Top Recommendation';
      setBulkToastMessage(`${ids.length} products ${value ? 'marked as' : 'removed from'} ${label}!`);
      setTimeout(() => setBulkToastMessage(null), 3500);
    } catch (err) {
      console.error('Bulk section update failed:', err);
    }
  };

  // Drag and drop reordering
  const handleProductDragStart = (idx) => {
    setDraggedProductIndex(idx);
  };

  const handleProductDragEnter = (idx) => {
    setDragOverProductIndex(idx);
  };

  const handleProductDrop = async (dropIndex) => {
    if (draggedProductIndex === null || draggedProductIndex === dropIndex) {
      setDraggedProductIndex(null);
      setDragOverProductIndex(null);
      return;
    }

    const items = [...effectiveDisplayProducts];
    const moved = items[draggedProductIndex];
    items.splice(draggedProductIndex, 1);
    items.splice(dropIndex, 0, moved);

    setDraggedProductIndex(null);
    setDragOverProductIndex(null);

    const orderFn = updateProductsOrder || adminCtx?.updateProductsOrder;
    if (typeof orderFn === 'function') {
      const sectionKey = activeSectionFilter === 'bestsellers' ? 'bestseller'
        : activeSectionFilter === 'recent' ? 'recent'
          : activeSectionFilter === 'recommendations' ? 'recommendation'
            : 'general';
      await orderFn(items, sectionKey);
      setBulkToastMessage(`Order updated and synchronized with User App!`);
      setTimeout(() => setBulkToastMessage(null), 3500);
    }
  };

  const handleProductSwap = async (idx, direction) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= effectiveDisplayProducts.length) return;

    const items = [...effectiveDisplayProducts];
    const temp = items[idx];
    items[idx] = items[targetIdx];
    items[targetIdx] = temp;

    const orderFn = updateProductsOrder || adminCtx?.updateProductsOrder;
    if (typeof orderFn === 'function') {
      const sectionKey = activeSectionFilter === 'bestsellers' ? 'bestseller'
        : activeSectionFilter === 'recent' ? 'recent'
          : activeSectionFilter === 'recommendations' ? 'recommendation'
            : 'general';
      await orderFn(items, sectionKey);
      setBulkToastMessage(`Order swapped and synchronized with User App!`);
      setTimeout(() => setBulkToastMessage(null), 3500);
    }
  };

  // ── Drag & Drop Image Handlers (Desktop Files & Google Images) ──────────────
  const [dragOverVariantIdx, setDragOverVariantIdx] = useState(null);
  const [uploadingVariantIdx, setUploadingVariantIdx] = useState(null);
  const [dragOverProductThumbId, setDragOverProductThumbId] = useState(null);
  const [imageModalTarget, setImageModalTarget] = useState(null);

  const extractDroppedImageSource = async (e) => {
    if (!e || !e.dataTransfer) return null;

    // 1. Local files dragged from file explorer or desktop
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      const imgFile = Array.from(files).find(f => f.type.startsWith('image/')) || files[0];
      if (imgFile && (imgFile.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(imgFile.name))) {
        return { type: 'file', file: imgFile };
      }
    }

    // 2. HTML content dragged from another browser tab / Google Images
    const html = e.dataTransfer.getData('text/html');
    if (html) {
      // 2a. Priority: extract high-res original image from Google's imgurl query parameter
      const imgurlMatch = html.match(/imgurl=([^&"'>\s]+)/i);
      if (imgurlMatch && imgurlMatch[1]) {
        try {
          const decoded = decodeURIComponent(imgurlMatch[1]);
          if (/^https?:\/\//i.test(decoded)) {
            return { type: 'url', url: decoded };
          }
        } catch (_) { }
      }

      // 2b. Extract from <img> src attribute
      const match = html.match(/<img[^>]+src=["']([^"']+)["']/i) || html.match(/src=["'](.*?)["']/i);
      if (match && match[1]) {
        let src = match[1];
        if (src.includes('imgurl=')) {
          try {
            const parsed = new URL(src);
            const actual = parsed.searchParams.get('imgurl');
            if (actual) src = decodeURIComponent(actual);
          } catch (_) { }
        }
        if (src.startsWith('//')) src = 'https:' + src;
        if (/^https?:\/\//i.test(src) || src.startsWith('data:image/')) {
          return { type: 'url', url: src };
        }
      }

      // 2c. Check for direct href links to images
      const linkMatch = html.match(/href=["'](https?:\/\/[^"']+\.(?:png|jpe?g|webp|gif|svg|avif)[^"']*)["']/i);
      if (linkMatch && linkMatch[1]) {
        return { type: 'url', url: linkMatch[1] };
      }
    }

    // 3. URI List dragged from browser address bar or image link
    const uriList = e.dataTransfer.getData('text/uri-list');
    if (uriList) {
      let clean = uriList.split(/[\r\n]+/)[0].trim();
      if (clean && /^https?:\/\//i.test(clean)) {
        if (clean.includes('imgurl=')) {
          try {
            const parsed = new URL(clean);
            const actual = parsed.searchParams.get('imgurl');
            if (actual) clean = decodeURIComponent(actual);
          } catch (_) { }
        }
        return { type: 'url', url: clean };
      }
    }

    // 4. Plain text containing URL
    const plainText = e.dataTransfer.getData('text/plain');
    if (plainText) {
      let clean = plainText.trim();
      if (clean.includes('imgurl=')) {
        try {
          const parsed = new URL(clean);
          const actual = parsed.searchParams.get('imgurl');
          if (actual) clean = decodeURIComponent(actual);
        } catch (_) { }
      }
      if (/^https?:\/\//i.test(clean) || clean.startsWith('data:image/')) {
        return { type: 'url', url: clean };
      }
    }

    return null;
  };

  const handleApplyImageUrlToVariant = (url, sIdx) => {
    if (!url) return;
    setProductShadesLocal((prev) => {
      const next = prev.map((s, idx) => {
        if (idx !== sIdx) return s;
        const newImages = [url, ...(s.images || []).filter(u => u !== url)];
        return {
          ...s,
          image: url,
          imageUrl: url,
          images: newImages
        };
      });
      // Auto-persist immediately to parent product if panel is open
      if (editingShadeProductId) {
        const updateFn = updateProduct || adminCtx?.updateProduct;
        if (typeof updateFn === 'function') {
          updateFn(editingShadeProductId, { shades: next }).catch(() => { });
        }
      }
      return next;
    });
    setBulkToastMessage('Variant image updated & saved!');
    setTimeout(() => setBulkToastMessage(null), 3000);
  };

  const handleVariantFileSelect = async (file, sIdx, shade) => {
    if (!file) return;
    setUploadingVariantIdx(sIdx);
    try {
      let uploadedUrl = null;
      if (adminCtx?.uploadImage) {
        uploadedUrl = await adminCtx.uploadImage(file, 'products', `var_${shade?.sku || shade?.id || Date.now()}`);
      }
      if (!uploadedUrl) {
        uploadedUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
      }
      if (uploadedUrl) {
        handleApplyImageUrlToVariant(uploadedUrl, sIdx);
      }
    } catch (err) {
      console.error('Failed to upload image file:', err);
      try {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
        if (dataUrl) handleApplyImageUrlToVariant(dataUrl, sIdx);
      } catch (_) { }
    } finally {
      setUploadingVariantIdx(null);
    }
  };

  const handleVariantImageDrop = async (e, sIdx, shade, product) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverVariantIdx(null);

    const extracted = await extractDroppedImageSource(e);
    if (!extracted) {
      setBulkToastMessage('Please drop an image file or drag an image directly from Google Images!');
      setTimeout(() => setBulkToastMessage(null), 3500);
      return;
    }

    if (extracted.type === 'file') {
      await handleVariantFileSelect(extracted.file, sIdx, shade);
    } else if (extracted.type === 'url') {
      handleApplyImageUrlToVariant(extracted.url, sIdx);
    }
  };

  const handleVariantClipboardPaste = async (e, sIdx, shade) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await handleVariantFileSelect(file, sIdx, shade);
            return;
          }
        }
      }
    }
    const text = e.clipboardData?.getData('text');
    if (text && (/^https?:\/\//i.test(text.trim()) || text.trim().startsWith('data:image/'))) {
      e.preventDefault();
      handleApplyImageUrlToVariant(text.trim(), sIdx);
    }
  };

  const handleProductThumbnailDrop = async (e, product) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverProductThumbId(null);

    const extracted = await extractDroppedImageSource(e);
    if (!extracted) return;

    let finalUrl = null;
    if (extracted.type === 'file') {
      try {
        if (adminCtx?.uploadImage) {
          finalUrl = await adminCtx.uploadImage(extracted.file, 'products', `prod_${product.sku || product.id || Date.now()}`);
        }
        if (!finalUrl) {
          finalUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(extracted.file);
          });
        }
      } catch (err) {
        console.error('Error uploading product dropped image:', err);
      }
    } else if (extracted.type === 'url') {
      finalUrl = extracted.url;
    }

    if (finalUrl) {
      const updateFn = updateProduct || adminCtx?.updateProduct;
      if (typeof updateFn === 'function') {
        const curImages = Array.isArray(product.images) ? product.images : (product.imageUrl ? [product.imageUrl] : []);
        const newImages = [finalUrl, ...curImages.filter(u => u !== finalUrl)];
        await updateFn(product.id, {
          image: finalUrl,
          imageUrl: finalUrl,
          images: newImages
        });
        setBulkToastMessage(`Product photo for "${product.name}" updated!`);
        setTimeout(() => setBulkToastMessage(null), 3500);
      }
    }
  };

  const handleProductThumbnailPaste = async (e, product) => {
    if (!e || !e.clipboardData) return;
    let finalUrl = null;

    const items = e.clipboardData.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            e.stopPropagation();
            try {
              if (adminCtx?.uploadImage) {
                finalUrl = await adminCtx.uploadImage(file, 'products', `prod_${product.sku || product.id || Date.now()}`);
              }
              if (!finalUrl) {
                finalUrl = await new Promise((resolve) => {
                  const reader = new FileReader();
                  reader.onload = () => resolve(reader.result);
                  reader.readAsDataURL(file);
                });
              }
            } catch (err) {
              console.error('Error pasting product image:', err);
            }
            break;
          }
        }
      }
    }

    if (!finalUrl) {
      const text = e.clipboardData.getData('text');
      if (text && (text.startsWith('http://') || text.startsWith('https://') || text.startsWith('data:image/'))) {
        e.preventDefault();
        e.stopPropagation();
        finalUrl = text.trim();
      }
    }

    if (finalUrl) {
      const updateFn = updateProduct || adminCtx?.updateProduct;
      if (typeof updateFn === 'function') {
        const curImages = Array.isArray(product.images) ? product.images : (product.imageUrl ? [product.imageUrl] : []);
        const newImages = [finalUrl, ...curImages.filter(u => u !== finalUrl)];
        await updateFn(product.id, {
          image: finalUrl,
          imageUrl: finalUrl,
          images: newImages
        });
        setBulkToastMessage(`Product photo for "${product.name}" updated from clipboard!`);
        setTimeout(() => setBulkToastMessage(null), 3500);
      }
    }
  };

  const pageProductIds = useMemo(() => (effectiveDisplayProducts || []).map(p => p.id).filter(Boolean), [effectiveDisplayProducts]);
  const isAllPageSelected = pageProductIds.length > 0 && pageProductIds.every(id => selectedProductIds.has(id));
  const isSomePageSelected = pageProductIds.some(id => selectedProductIds.has(id)) && !isAllPageSelected;

  const handleToggleSelectProduct = (productId, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setSelectedProductIds(prev => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const handleToggleSelectAllVisible = () => {
    if (pageProductIds.length === 0) return;
    setSelectedProductIds(prev => {
      const allSelected = pageProductIds.every(id => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        pageProductIds.forEach(id => next.delete(id));
      } else {
        pageProductIds.forEach(id => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = (filteredProducts || []).map(p => p.id).filter(Boolean);
    setSelectedProductIds(new Set(filteredIds));
  };

  const handleClearSelection = () => {
    setSelectedProductIds(new Set());
  };

  const handleExecuteBulkDelete = async () => {
    if (selectedProductIds.size === 0) return;
    setIsBulkDeleting(true);
    setBulkDeleteError(null);
    try {
      const idsToDelete = Array.from(selectedProductIds);
      const deleteFn = propBulkDeleteProducts || adminCtx.bulkDeleteProducts;
      const res = await deleteFn(idsToDelete);
      if (res && res.staged) {
        setBulkToastMessage(res.message || `${res.stagedCount} product deletion(s) submitted for approval.`);
      } else {
        const count = res?.deletedCount || idsToDelete.length;
        setBulkToastMessage(`Successfully deleted ${count} product${count > 1 ? 's' : ''} from catalog and database.`);
      }
      setSelectedProductIds(new Set());
      setIsBulkDeleteModalOpen(false);
      setTimeout(() => setBulkToastMessage(null), 4500);
    } catch (err) {
      console.error('Bulk deletion error:', err);
      setBulkDeleteError(err.message || 'Failed to delete selected products. Please try again.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const toggleProductDetails = (productId) => {
    setExpandedDetailsProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const expandAllDetails = () => {
    if (expandedDetailsProductIds.size === paginatedProducts.length) {
      setExpandedDetailsProductIds(new Set());
    } else {
      setExpandedDetailsProductIds(new Set(paginatedProducts.map(p => p.id)));
    }
  };

  const copyToClipboard = (text, key) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const totalFamiliesCount = useMemo(() => {
    return (products || []).filter(p => !p?.isVariantChild).length;
  }, [products]);

  const totalVariantsCount = useMemo(() => {
    return (products || []).reduce((acc, p) => {
      const variants = getSafeActiveVariants(p);
      return acc + (variants && variants.length > 0 ? variants.length : 1);
    }, 0);
  }, [products]);

  const calculateDiscount = (mrp, price) => {
    const m = Number(mrp || 0);
    const p = Number(price || 0);
    if (m > 0 && p > 0 && p < m) {
      return Math.round(((m - p) / m) * 100);
    }
    return 0;
  };

  return (
    <div className="bg-white p-4 sm:p-5 lg:p-6 rounded-3xl border border-[#F3D7DF] shadow-xs space-y-4">
      {/* 1. Header with Stats & Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-pink-100/70">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-7 h-7 rounded-xl bg-pink-100 text-[#D81B60] flex items-center justify-center shadow-2xs shrink-0">
              <Package size={16} />
            </div>
            <h3 className="font-black text-sm sm:text-base text-gray-900 tracking-tight">
              Products Catalog Matrix
            </h3>
            <span className="text-[10px] font-extrabold text-[#D81B60] bg-white border border-pink-200 px-2 py-0.5 rounded-full shadow-2xs">
              {isFiltered
                ? `${filteredProducts.length} of ${catalogViewMode === 'variants' ? totalVariantsCount : totalFamiliesCount} ${catalogViewMode === 'variants' ? 'Variants' : 'Families'}`
                : `${filteredProducts.length} ${catalogViewMode === 'variants' ? 'Sellable Variants' : 'Product Families'}`}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 font-medium mt-0.5">
            Complete beauty-commerce catalog matrix showing all product details, 4-role multi-tier pricing, category attributes, variants & catalog status.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap xl:flex-nowrap w-full xl:w-auto max-w-full">
          {/* Segmented View Mode Toggle */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 bg-white p-1 rounded-xl border border-pink-100/80 shadow-2xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setCatalogViewMode('all');
                setProductCurrentPage(1);
              }}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center whitespace-nowrap ${catalogViewMode === 'all'
                ? 'bg-pink-50 text-[#D81B60] shadow-xs'
                : 'text-gray-500 hover:text-gray-900'
                }`}
              title="View parent product families and standalone items"
            >
              Product Families
            </button>
            <button
              type="button"
              onClick={() => {
                setCatalogViewMode('variants');
                setProductCurrentPage(1);
              }}
              className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${catalogViewMode === 'variants'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-xs'
                : 'text-gray-500 hover:text-gray-900'
                }`}
              title="View all individual sellable child variants + families without DB record duplication"
            >
              <Layers size={12} className="shrink-0" />
              <span>All Sellable Variants</span>
            </button>
          </div>

          {/* Action Buttons: Add Product (Primary), Bulk Add (Secondary), Expand All Details (Tertiary) */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Primary Action: + Add Product & Bulk Add (conditional on granular permissions) */}
            {canAddProduct && (
              <>
                <button
                  type="button"
                  onClick={handleOpenAddProduct}
                  className="bg-gradient-to-r from-[#D81B60] to-[#9E2D5B] hover:from-[#9E2D5B] hover:to-[#cc0052] text-white font-extrabold text-xs px-3 py-1.5 rounded-xl shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap"
                  title="Add a new product with complete variants and details"
                >
                  <PlusCircle size={14} className="shrink-0" />
                  <span>+ Add Product</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (handleOpenBulkAdd) handleOpenBulkAdd();
                    else if (typeof window !== 'undefined') window.location.assign(isEmployee ? '/employee/products/bulk' : '/admin/products/bulk');
                  }}
                  className="bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 font-extrabold text-xs px-3 py-1.5 rounded-xl shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap"
                  title="Open high-speed bulk product entry console"
                >
                  <Table size={13} className="text-purple-600 shrink-0" />
                  <span>Bulk Add</span>
                </button>
              </>
            )}

            {/* Tertiary Action: Expand All Details */}
            <button
              type="button"
              onClick={expandAllDetails}
              className="bg-white hover:bg-pink-100 border border-pink-200 text-[#D81B60] font-extrabold text-xs px-2.5 py-1.5 rounded-xl shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap"
              title="Expand/collapse full details for all products on current page"
            >
              <Eye size={13} className="shrink-0" />
              <span>{expandedDetailsProductIds.size === paginatedProducts.length && paginatedProducts.length > 0 ? 'Collapse Details' : 'Expand All Details'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Search & Filters Bar */}
      <div className="p-2.5 bg-white rounded-2xl border border-pink-100/90 flex flex-wrap items-center gap-2">
        {/* Search Bar */}
        <div className="flex items-center gap-2.5 bg-white px-3.5 py-2.5 rounded-xl border border-pink-100 shadow-2xs flex-1 min-w-0 sm:min-w-[220px] w-full sm:w-auto focus-within:border-[#D81B60] transition-colors">
          <Search size={15} className="text-[#D81B60] shrink-0" />
          <input
            type="text"
            placeholder="Search by product name, brand, barcode, category or attributes..."
            value={productSearch}
            onChange={(e) => {
              setProductSearch(e.target.value);
              setProductCurrentPage(1);
            }}
            className="bg-transparent text-xs outline-none text-gray-900 placeholder-gray-400 font-medium w-full"
          />
          {productSearch && (
            <button
              type="button"
              onClick={() => {
                setProductSearch('');
                setProductCurrentPage(1);
              }}
              className="text-gray-400 hover:text-gray-600 cursor-pointer p-0.5 rounded-full hover:bg-gray-100"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Scan Barcode Button */}
        <button
          type="button"
          onClick={() => setIsCatalogScannerOpen(true)}
          className="px-3.5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-[#D81B60] to-[#9E2D5B] hover:from-[#9E2D5B] text-white shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0 transition-all active:scale-95"
          title="Scan physical product barcode with camera"
        >
          <ScanBarcode size={15} />
          <span>Scan Barcode</span>
        </button>

        {/* Brand Filter */}
        <div className="min-w-[160px] flex-1 sm:flex-initial">
          <SearchableSelect
            options={['All Brands', ...availableProductBrands.filter(b => b && b !== 'all')]}
            value={productBrandFilter === 'all' ? 'All Brands' : productBrandFilter}
            onChange={(val) => {
              setProductBrandFilter(val === 'All Brands' ? 'all' : val);
              setProductCurrentPage(1);
            }}
            placeholder="All Brands"
            searchPlaceholder="Search brand..."
            emptyMessage="No brands found"
            compact={true}
          />
        </div>

        {/* Category Filter */}
        <div className="min-w-[160px] flex-1 sm:flex-initial">
          <SearchableSelect
            options={['All Categories', ...availableProductCategories.filter(c => c && c !== 'all')]}
            value={productCategoryFilter === 'all' ? 'All Categories' : productCategoryFilter}
            onChange={(val) => {
              setProductCategoryFilter(val === 'All Categories' ? 'all' : val);
              setProductCurrentPage(1);
            }}
            placeholder="All Categories"
            searchPlaceholder="Search category..."
            emptyMessage="No categories found"
            compact={true}
          />
        </div>

        {/* Reset Filters */}
        {isFiltered && (
          <button
            type="button"
            onClick={() => {
              setProductSearch('');
              setProductBrandFilter('all');
              setProductCategoryFilter('all');
              setProductCurrentPage(1);
            }}
            className="px-3 py-2 rounded-xl text-gray-500 hover:text-[#D81B60] hover:bg-pink-50 border border-transparent hover:border-pink-200 text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1"
            title="Clear search and filters"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 2B. Promotional Sections & Priority Reorder Navigation */}
      <div className="p-3 bg-white rounded-2xl border border-pink-100/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSectionFilter('all')}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${activeSectionFilter === 'all'
              ? 'bg-[#D81B60] text-white shadow-2xs'
              : 'bg-white text-gray-700 hover:bg-pink-50 border border-pink-100'
              }`}
          >
            <Boxes size={13} />
            <span>All Products</span>
            <span className="text-[10px] px-1.5 py-0.2 bg-black/10 rounded-full font-mono">{products.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSectionFilter('bestsellers')}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${activeSectionFilter === 'bestsellers'
              ? 'bg-amber-500 text-white shadow-2xs font-extrabold'
              : 'bg-white text-amber-800 hover:bg-amber-50 border border-amber-200'
              }`}
          >
            <Flame size={13} className={activeSectionFilter === 'bestsellers' ? 'text-white fill-white' : 'text-amber-500 fill-amber-500'} />
            <span>Best Sellers</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeSectionFilter === 'bestsellers' ? 'bg-black/20 text-white' : 'bg-amber-100 text-amber-900'
              }`}>{bestsellersCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSectionFilter('recent')}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${activeSectionFilter === 'recent'
              ? 'bg-cyan-600 text-white shadow-2xs font-extrabold'
              : 'bg-white text-cyan-800 hover:bg-cyan-50 border border-cyan-200'
              }`}
          >
            <Sparkles size={13} className={activeSectionFilter === 'recent' ? 'text-white' : 'text-cyan-600'} />
            <span>Recent Products</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeSectionFilter === 'recent' ? 'bg-black/20 text-white' : 'bg-cyan-100 text-cyan-900'
              }`}>{recentCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSectionFilter('recommendations')}
            className={`px-3.5 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${activeSectionFilter === 'recommendations'
              ? 'bg-purple-600 text-white shadow-2xs font-extrabold'
              : 'bg-white text-purple-800 hover:bg-purple-50 border border-purple-200'
              }`}
          >
            <Star size={13} className={activeSectionFilter === 'recommendations' ? 'text-white fill-white' : 'text-purple-600 fill-purple-600'} />
            <span>Top Recommendations</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${activeSectionFilter === 'recommendations' ? 'bg-black/20 text-white' : 'bg-purple-100 text-purple-900'
              }`}>{recCount}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {activeSectionFilter !== 'all' ? (
            <span className="text-xs font-bold text-[#D81B60] bg-pink-50 border border-pink-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-2xs">
              <GripVertical size={13} />
              <span>Section Priority Mode Active: Drag or use ↑ ↓ to set User App order</span>
            </span>
          ) : (
            <span className="text-[11px] font-medium text-gray-500">
              💡 Use toggles to feature products in Best Sellers, Recent, or Top Recommendations
            </span>
          )}
        </div>
      </div>

      {/* Bulk Action Toast Alert */}
      {bulkToastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between gap-3 text-emerald-800 text-xs font-bold shadow-xs animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            <span>{bulkToastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBulkToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-900 cursor-pointer p-1 rounded-lg hover:bg-emerald-100"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Bulk Selection Action Bar */}
      {selectedProductIds.size > 0 && (
        <div className="p-3 bg-gradient-to-r from-pink-50 via-white to-pink-50 rounded-2xl border-2 border-pink-200/90 shadow-md flex flex-wrap items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#D81B60] text-white flex items-center justify-center font-black text-xs shadow-xs">
              {selectedProductIds.size}
            </div>
            <div>
              <p className="text-xs font-black text-gray-900 tracking-tight">
                {selectedProductIds.size} {selectedProductIds.size === 1 ? 'Product' : 'Products'} Selected
              </p>
              <span className="text-[11px] text-gray-500 font-medium">
                Apply section visibility or batch actions
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Quick Bulk Promotional Flags */}
            <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-pink-200 shadow-2xs">
              <button
                type="button"
                onClick={() => handleBulkSetSection('isBestSeller', true)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1 cursor-pointer transition-colors"
                title="Mark all selected as Best Seller"
              >
                <Flame size={12} className="text-amber-500 fill-amber-500" />
                <span>+ Best Seller</span>
              </button>

              <button
                type="button"
                onClick={() => handleBulkSetSection('isRecentProduct', true)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 flex items-center gap-1 cursor-pointer transition-colors"
                title="Mark all selected as Recent Product"
              >
                <Sparkles size={12} className="text-cyan-600" />
                <span>+ Recent</span>
              </button>

              <button
                type="button"
                onClick={() => handleBulkSetSection('isTopRecommendation', true)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 flex items-center gap-1 cursor-pointer transition-colors"
                title="Mark all selected as Top Recommendation"
              >
                <Star size={12} className="text-purple-600 fill-purple-600" />
                <span>+ Top Rec</span>
              </button>
            </div>

            {selectedProductIds.size < filteredProducts.length && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-pink-100/70 border border-pink-200 text-[#D81B60] text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                Select All {filteredProducts.length}
              </button>
            )}

            <button
              type="button"
              onClick={handleClearSelection}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-600 text-xs font-bold transition-all cursor-pointer"
            >
              Clear Selection
            </button>

            {canDeleteProduct && (
              <button
                type="button"
                onClick={() => {
                  setBulkDeleteError(null);
                  setIsBulkDeleteModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer"
              >
                <Trash2 size={15} />
                <span>Delete Selected ({selectedProductIds.size})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Responsive Cards Layout (< 768px) */}
      <div className="block md:hidden space-y-3.5">
        {effectiveDisplayProducts.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-pink-100">
            <Package size={32} className="text-pink-300 mx-auto mb-2" />
            <p className="font-bold text-sm text-gray-700">No products found</p>
          </div>
        ) : (
          effectiveDisplayProducts.map((p, pIdx) => {
            const pImage = p.imageUrl || p.image;
            const variantsList = getSafeActiveVariants(p);
            const currentBrand = (p.brandName || brands?.find(b => b.id === p.brandId)?.name || p.brand || '').trim();
            const prevBrand = pIdx > 0
              ? (effectiveDisplayProducts[pIdx - 1].brandName || brands?.find(b => b.id === effectiveDisplayProducts[pIdx - 1].brandId)?.name || effectiveDisplayProducts[pIdx - 1].brand || '').trim()
              : null;
            const showBrandHeader = pIdx === 0 || currentBrand.toLowerCase() !== (prevBrand || '').toLowerCase();

            return (
              <React.Fragment key={`m_frag_${p.id || p._id || p.barcode || pIdx}`}>
                {showBrandHeader && (
                  <div className="bg-gradient-to-r from-white via-white to-white p-2.5 rounded-xl border border-pink-200 flex items-center justify-between shadow-2xs mt-1">
                    <div className="flex items-center gap-2">
                      <Building2 size={14} className="text-[#D81B60]" />
                      <span className="font-black text-xs uppercase tracking-wider text-gray-900">
                        {currentBrand || 'Unbranded Products'}
                      </span>
                    </div>
                    <span className="text-[10px] font-extrabold text-[#D81B60] bg-white px-2 py-0.5 rounded-md border border-pink-100 shadow-2xs">
                      Brand Group
                    </span>
                  </div>
                )}
                <div key={`m_${p.id || p._id || p.barcode || pIdx}`} className={`bg-white rounded-2xl border ${selectedProductIds.has(p.id) ? 'border-[#D81B60] bg-pink-50/20 ring-1 ring-[#D81B60]/30' : 'border-pink-100'} p-4 shadow-sm space-y-3`}>
                  <div className="flex items-center justify-between pb-2 border-b border-pink-50">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.has(p.id)}
                        onChange={(e) => handleToggleSelectProduct(p.id, e)}
                        className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                      />
                      <span className="text-[11px] font-bold text-gray-700">Select product</span>
                    </label>

                    {/* Priority & Swap Controls */}
                    <div className="flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded bg-pink-50 text-[#D81B60] font-mono font-bold text-[10px] flex items-center justify-center border border-pink-200">
                        #{pIdx + 1}
                      </span>
                      <button
                        type="button"
                        disabled={pIdx === 0}
                        onClick={() => handleProductSwap(pIdx, -1)}
                        className="p-1 rounded bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 disabled:opacity-30 cursor-pointer"
                        title="Move Priority Up"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={pIdx === effectiveDisplayProducts.length - 1}
                        onClick={() => handleProductSwap(pIdx, 1)}
                        className="p-1 rounded bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 disabled:opacity-30 cursor-pointer"
                        title="Move Priority Down"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div
                      onClick={() => pImage && setActiveImagePreview(pImage)}
                      className="w-16 h-16 rounded-xl bg-white border border-pink-100 shrink-0 overflow-hidden flex items-center justify-center cursor-pointer"
                    >
                      {pImage ? (
                        <img src={pImage} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <Package size={24} className="text-pink-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {p.brandName && (
                          <span className="px-2 py-0.5 rounded-full bg-pink-100 text-[#D81B60] text-[9.5px] font-extrabold uppercase">
                            {p.brandName}
                          </span>
                        )}
                        {p.category && (
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[9.5px] font-semibold">
                            {p.category}
                          </span>
                        )}
                        {variantsList.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[9.5px] font-bold">
                            {variantsList.length} shades
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-xs text-gray-900 mt-1 line-clamp-2 leading-tight">
                        {p.name}
                      </h4>
                      {p.barcode && (
                        <div className="flex items-center gap-1 text-[10px] text-gray-400 font-mono mt-0.5">
                          <Barcode size={10} />
                          <span>{p.barcode}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Promotional Section Toggles */}
                  <div className="flex items-center gap-1.5 flex-wrap bg-gray-50/70 p-2 rounded-xl border border-gray-100">
                    <button
                      type="button"
                      onClick={() => handleToggleSectionFlag(p, 'isBestSeller')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${p.isBestSeller
                        ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs font-extrabold'
                        : 'bg-white text-gray-500 border-gray-200'
                        }`}
                    >
                      <Flame size={11} className={p.isBestSeller ? "text-amber-600 fill-amber-500" : "text-gray-400"} />
                      <span>Best Seller</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSectionFlag(p, 'isRecentProduct')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${p.isRecentProduct
                        ? 'bg-cyan-100 text-cyan-900 border-cyan-300 shadow-2xs font-extrabold'
                        : 'bg-white text-gray-500 border-gray-200'
                        }`}
                    >
                      <Sparkles size={11} className={p.isRecentProduct ? "text-cyan-600" : "text-gray-400"} />
                      <span>Recent</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleSectionFlag(p, 'isTopRecommendation')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${p.isTopRecommendation
                        ? 'bg-purple-100 text-purple-900 border-purple-300 shadow-2xs font-extrabold'
                        : 'bg-white text-gray-500 border-gray-200'
                        }`}
                    >
                      <Star size={11} className={p.isTopRecommendation ? "text-purple-600 fill-purple-600" : "text-gray-400"} />
                      <span>Top Rec</span>
                    </button>
                  </div>

                  {/* 4-Tier Role Pricing Grid */}
                  <div className="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-xl border border-pink-100/60 text-xs">
                    <div>
                      <span className="text-[10px] text-gray-500 block">MRP</span>
                      <span className="font-bold text-gray-800">₹{p.mrp || 0}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-500 block">General User</span>
                      <span className="font-bold text-gray-900">₹{p.generalPrice ?? p.mrp ?? 0}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#D81B60] font-semibold block">Salon Owner (30%)</span>
                      <span className="font-extrabold text-[#D81B60]">₹{p.salonPrice ?? p.mrp ?? 0}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-purple-700 font-semibold block">Makeup Artist (35%)</span>
                      <span className="font-extrabold text-purple-700">₹{p.artistPrice ?? p.mrp ?? 0}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setSelectedDetailModalProduct(p)}
                      className="flex-1 py-1.5 px-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye size={12} /> View
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof handleOpenEditProduct === 'function') {
                          handleOpenEditProduct(p);
                        } else if (typeof handleStartEditProduct === 'function') {
                          handleStartEditProduct(p);
                        }
                      }}
                      className="flex-1 py-1.5 px-2 bg-white hover:bg-pink-100 text-[#D81B60] font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 border border-pink-200 cursor-pointer"
                    >
                      <Edit size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof handleOpenShadePricing === 'function') {
                          handleOpenShadePricing(p);
                        } else if (typeof handleStartEditProduct === 'function') {
                          handleStartEditProduct(p);
                        }
                      }}
                      className="flex-1 py-1.5 px-2 bg-[#D81B60] hover:bg-[#9E2D5B] text-white font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <DollarSign size={12} /> Prices
                    </button>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* 3. Catalog Matrix Table (Desktop & Tablet >= 768px) */}
      <div className="hidden md:flex items-center justify-end gap-1.5 px-1">
        <span className="text-[11px] text-gray-400 font-bold mr-1">Scroll Table:</span>
        <button
          type="button"
          onClick={() => scrollTable('left')}
          className="w-7 h-7 rounded-lg bg-white border border-pink-200 text-gray-600 hover:text-[#D81B60] hover:bg-pink-50 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
          title="Scroll table left"
          aria-label="Scroll table left"
        >
          <ChevronLeft size={14} />
        </button>
        <button
          type="button"
          onClick={() => scrollTable('right')}
          className="w-7 h-7 rounded-lg bg-white border border-pink-200 text-gray-600 hover:text-[#D81B60] hover:bg-pink-50 flex items-center justify-center transition-all cursor-pointer shadow-2xs"
          title="Scroll table right"
          aria-label="Scroll table right"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div
        ref={tableScrollRef}
        className="hidden md:block overflow-x-auto rounded-2xl border border-pink-100 shadow-2xs spreadsheet-scrollbar bg-white"
      >
        <table className="w-full min-w-[1220px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-white backdrop-blur-md text-gray-700 uppercase font-black text-[10px] tracking-wide border-b border-pink-200/80 sticky top-0 z-10 shadow-2xs">
              <th className="py-3 px-3 text-center w-11 shrink-0">
                <input
                  type="checkbox"
                  checked={isAllPageSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = isSomePageSelected;
                  }}
                  onChange={handleToggleSelectAllVisible}
                  className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                  title={isAllPageSelected ? "Deselect all visible products" : "Select all visible products on current page"}
                  aria-label="Select all visible products"
                />
              </th>
              <th className="py-3 px-2 text-center w-16 shrink-0 whitespace-nowrap">ORDER</th>
              <th className="py-3 px-2 text-center w-16 shrink-0 whitespace-nowrap">IMAGE</th>
              <th className="py-3 px-3 text-left min-w-[270px] w-[300px]">PRODUCT &amp; DETAILS</th>
              <th className="py-3 px-2.5 text-center whitespace-nowrap w-[170px] min-w-[170px]">FEATURED SECTIONS</th>
              <th className="py-3 px-2.5 text-center whitespace-nowrap w-[145px] min-w-[145px]">BARCODE</th>
              <th className="py-3 px-2.5 text-center whitespace-nowrap w-[130px] min-w-[130px]">BRAND</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap w-[110px] min-w-[110px]">ORIGINAL MRP (₹)</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap w-[115px] min-w-[115px]">GENERAL USER (₹)</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap text-[#D81B60] w-[115px] min-w-[115px]">SALON OWNER (₹)</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap text-purple-700 w-[110px] min-w-[110px]">ARTIST PRICE (₹)</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap text-indigo-700 w-[110px] min-w-[110px]">BEAUTICIAN (₹)</th>
              <th className="py-3 px-3 text-right whitespace-nowrap w-[210px] min-w-[210px]">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {effectiveDisplayProducts.length === 0 ? (
              <tr>
                <td colSpan={13} className="py-14 px-6 text-center">
                  {isBarcodeQuery && isBarcodeQuery(productSearch) ? (
                    <div className="max-w-md mx-auto p-6 bg-white border border-pink-200 rounded-3xl shadow-xs space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-pink-100 text-[#D81B60] flex items-center justify-center mx-auto shadow-2xs">
                        <ScanBarcode size={24} />
                      </div>
                      <h4 className="font-black text-base text-gray-900">Product Not Found</h4>
                      <p className="text-xs text-gray-600 font-medium">
                        No product matches this barcode. Would you like to create a new product with this barcode?
                      </p>
                      <div className="font-mono font-bold text-gray-900 bg-white px-3 py-1 rounded-lg border border-pink-200 inline-block text-xs">
                        {productSearch}
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => handleAddProductWithBarcode(productSearch)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#9E2D5B] text-white font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer"
                        >
                          <PlusCircle size={15} />
                          <span>Add New Product</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 py-4">
                      <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                        <Package size={26} />
                      </div>
                      <p className="font-black text-sm text-gray-700">No Products Found</p>
                      <p className="text-xs text-gray-400 max-w-sm mx-auto">
                        {products.length === 0
                          ? 'No products added to catalog yet. Click "Add New Product" to create one.'
                          : 'Try adjusting your search query, brand, or category filters.'}
                      </p>
                      {isFiltered && (
                        <button
                          type="button"
                          onClick={() => {
                            setProductSearch('');
                            setProductBrandFilter('all');
                            setProductCategoryFilter('all');
                            setProductCurrentPage(1);
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#D81B60] border border-pink-200 font-bold text-xs hover:bg-pink-100 transition-all cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Clear Filters</span>
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ) : (
              effectiveDisplayProducts.map((p, index) => {
                const isEditing = editingProductId === p.id;
                const variantsList = getSafeActiveVariants(p);
                const hasChildVariants = !p.isVariantChild && variantsList.length > 0;
                const isExpandedVariants = expandedProductIds.has(p.id);
                const isExpandedDetails = expandedDetailsProductIds.has(p.id);
                const pImage = p.imageUrl || p.image;
                const allImages = Array.isArray(p.images) && p.images.length > 0 ? p.images : (pImage ? [pImage] : []);

                // Canonical Brand Grouping Header logic
                const currentBrand = (p.brandName || brands?.find(b => b.id === p.brandId)?.name || p.brand || '').trim();
                const prevBrand = index > 0
                  ? (effectiveDisplayProducts[index - 1].brandName || brands?.find(b => b.id === effectiveDisplayProducts[index - 1].brandId)?.name || effectiveDisplayProducts[index - 1].brand || '').trim()
                  : null;
                const showBrandHeader = index === 0 || currentBrand.toLowerCase() !== (prevBrand || '').toLowerCase();

                // Calculate discount percentages
                const genDisc = calculateDiscount(p.mrp, p.generalPrice);
                const salonDisc = calculateDiscount(p.mrp, p.salonPrice);
                const artistDisc = calculateDiscount(p.mrp, p.artistPrice);
                const beauticianDisc = calculateDiscount(p.mrp, p.beauticianPrice);

                // Attributes list
                const attrEntries = p.attributes && typeof p.attributes === 'object'
                  ? Object.entries(p.attributes).filter(([k, v]) => k && v && typeof v !== 'object')
                  : [];

                return (
                  <React.Fragment key={p.id || p._id || p.barcode || index}>
                    {showBrandHeader && (
                      <tr className="bg-gradient-to-r from-white via-pink-50/30 to-white border-y border-pink-200/90">
                        <td colSpan={13} className="py-2 px-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Building2 size={13} className="text-[#D81B60]" />
                              <span className="font-black text-xs uppercase tracking-wider text-gray-900">
                                {currentBrand || 'Unbranded Products'}
                              </span>
                              <span className="bg-[#D81B60]/10 text-[#D81B60] font-extrabold text-[9.5px] px-2 py-0.5 rounded-full border border-pink-200 shadow-2xs">
                                Brand Group
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr
                      draggable={true}
                      onDragStart={() => handleProductDragStart(index)}
                      onDragEnter={() => handleProductDragEnter(index)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleProductDrop(index)}
                      className={`transition-colors border-b border-pink-100/50 ${draggedProductIndex === index
                        ? 'opacity-40 bg-pink-100/60'
                        : dragOverProductIndex === index
                          ? 'bg-pink-100/40 border-t-2 border-[#D81B60]'
                          : selectedProductIds.has(p.id)
                            ? 'bg-pink-50/80 border-pink-200'
                            : isExpandedDetails
                              ? 'bg-white'
                              : editingTiersProductId === p.id
                                ? 'bg-amber-50/40'
                                : index % 2 === 1
                                  ? 'bg-white hover:bg-[#FFF2F5]'
                                  : 'bg-white hover:bg-[#FFF2F5]/60'
                        }`}
                    >
                      {/* Checkbox Column */}
                      <td className="py-3 px-3 text-center shrink-0 align-middle" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedProductIds.has(p.id)}
                          onChange={(e) => handleToggleSelectProduct(p.id, e)}
                          className="w-4 h-4 rounded border-gray-300 text-[#D81B60] focus:ring-[#D81B60] cursor-pointer accent-[#D81B60]"
                          title="Select product for bulk action"
                          aria-label={`Select ${p.name}`}
                        />
                      </td>

                      {/* ORDER: Drag Grip & Swap Buttons */}
                      <td className="py-3 px-2 text-center whitespace-nowrap align-middle" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-center gap-1">
                          <span className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-[#D81B60] p-0.5" title="Drag to reorder priority">
                            <GripVertical size={13} />
                          </span>
                          <span className="w-5 h-5 rounded-md bg-pink-50 text-[#D81B60] font-mono font-bold text-[10px] flex items-center justify-center border border-pink-200 shadow-2xs">
                            {index + 1}
                          </span>
                          <div className="flex flex-col gap-0.5 ml-0.5">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleProductSwap(index, -1)}
                              className="w-3.5 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
                              title="Move Product Up (higher priority)"
                            >
                              <ArrowUp size={8} />
                            </button>
                            <button
                              type="button"
                              disabled={index === effectiveDisplayProducts.length - 1}
                              onClick={() => handleProductSwap(index, 1)}
                              className="w-3.5 h-3 bg-white hover:bg-pink-100 border border-pink-200 text-gray-600 hover:text-[#D81B60] rounded flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shadow-2xs"
                              title="Move Product Down (lower priority)"
                            >
                              <ArrowDown size={8} />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* 1. Thumbnail Image & Gallery Indicator with Drag & Drop */}
                      <td className="py-3 px-2 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <div
                          onClick={() => {
                            if (pImage) setActiveImagePreview(pImage);
                            else if (typeof handleOpenEditProduct === 'function') handleOpenEditProduct(p);
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragOverProductThumbId !== p.id) setDragOverProductThumbId(p.id);
                          }}
                          onDragEnter={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragOverProductThumbId(p.id);
                          }}
                          onDragLeave={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (e.currentTarget.contains(e.relatedTarget)) return;
                            setDragOverProductThumbId(null);
                          }}
                          onDrop={async (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            await handleProductThumbnailDrop(e, p);
                          }}
                          onPaste={async (e) => {
                            await handleProductThumbnailPaste(e, p);
                          }}
                          tabIndex={0}
                          className={`relative w-10 h-10 rounded-xl overflow-hidden bg-white border flex items-center justify-center mx-auto shadow-2xs group cursor-pointer transition-all outline-hidden ${dragOverProductThumbId === p.id
                            ? 'border-2 border-dashed border-[#D81B60] bg-pink-100/80 scale-110 shadow-md ring-2 ring-[#D81B60]/40'
                            : 'border-pink-100 hover:border-[#D81B60] focus:ring-2 focus:ring-[#D81B60]'
                            }`}
                          title={pImage ? "Click to view full image, or Drop / Paste (Ctrl+V) new image here" : "Drop image file, drag from Google, or focus & Paste (Ctrl+V) to set product photo"}
                        >
                          {dragOverProductThumbId === p.id ? (
                            <div className="flex flex-col items-center justify-center text-[#D81B60] font-extrabold text-[8px] animate-pulse">
                              <Upload size={14} className="animate-bounce" />
                              <span>Drop</span>
                            </div>
                          ) : pImage ? (
                            <img
                              src={pImage}
                              alt={p.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              onLoad={(e) => { e.currentTarget.style.display = ''; }} onError={(e) => {
                                e.target.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-pink-300 group-hover:text-[#D81B60] transition-colors">
                              <Package size={16} />
                              <span className="text-[8px] font-black leading-none mt-0.5">+Add</span>
                            </div>
                          )}
                          {allImages.length > 1 && dragOverProductThumbId !== p.id && (
                            <span className="absolute bottom-0 right-0 bg-black/70 text-white text-[8px] font-black px-1 rounded-tl shadow-xs">
                              +{allImages.length - 1}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Product Title & All Metadata Badges */}
                      <td className="py-3 px-3 align-middle">
                        <div className="space-y-1">
                          {/* Title & Detail Toggle */}
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="font-extrabold text-xs text-gray-900 flex items-center gap-1.5 flex-wrap">
                              <span
                                onClick={() => toggleProductDetails(p.id)}
                                className="hover:text-[#D81B60] transition-colors cursor-pointer"
                                title="Click to expand full product details"
                              >
                                {p.name}
                              </span>

                              {/* Standalone vs Variant vs Product Family badge */}
                              {p.isVariantChild ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white text-[#D81B60] border border-pink-200 text-[9.5px] font-bold">
                                  {p.hexColor && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-gray-300"
                                      style={{ backgroundColor: p.hexColor }}
                                    />
                                  )}
                                  <span>Variant</span>
                                </span>
                              ) : hasChildVariants ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandProduct(p.id)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold border transition-all cursor-pointer ${isExpandedVariants
                                    ? 'bg-[#D81B60] text-white border-[#D81B60] shadow-2xs'
                                    : 'bg-white text-[#D81B60] border-pink-200 hover:bg-pink-100'
                                    }`}
                                  title={isExpandedVariants ? 'Collapse variants' : 'Expand all child variants'}
                                >
                                  <ChevronDown
                                    size={10}
                                    className={`transform transition-transform duration-200 ${isExpandedVariants ? 'rotate-180' : ''
                                      }`}
                                  />
                                  <span>
                                    {variantsList.length} {variantsList.length === 1 ? 'Variant' : 'Variants'}
                                  </span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-gray-600 bg-gray-100 border border-gray-200">
                                  {(() => {
                                    const standaloneHex = p.hexColor || p.hex_color || p.additionalInfo?.hexColor || '';
                                    if (!standaloneHex) return null;
                                    const shadeLabel = p.shadeName || p.shade || p.additionalInfo?.shadeName || getBeautyShadeName(standaloneHex) || standaloneHex;
                                    return (
                                      <span
                                        className="inline-flex items-center gap-1 pr-1 border-r border-gray-300 text-gray-800 font-bold"
                                        title={`Color: ${shadeLabel} (${standaloneHex})`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-gray-300 shrink-0 shadow-2xs"
                                          style={{ backgroundColor: standaloneHex }}
                                        />
                                        <span className="truncate max-w-[90px]">{shadeLabel}</span>
                                      </span>
                                    );
                                  })()}
                                  <span>Standalone</span>
                                </span>
                              )}
                            </div>

                            {/* Quick Details Trigger */}
                            <button
                              type="button"
                              onClick={() => toggleProductDetails(p.id)}
                              className={`p-0.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 ${isExpandedDetails
                                ? 'bg-[#D81B60] text-white shadow-2xs'
                                : 'text-gray-400 hover:text-[#D81B60] hover:bg-pink-50'
                                }`}
                              title={isExpandedDetails ? 'Hide details' : 'Show all details'}
                            >
                              {isExpandedDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </button>
                          </div>

                          {/* Family indicator for child variants */}
                          {p.isVariantChild && p.parentName && (
                            <div className="text-[10px] text-gray-600 font-semibold">
                              ↳ Family: <span className="font-bold text-gray-900">{p.parentName}</span>
                            </div>
                          )}

                          {/* Primary Metadata Badges (Category, Subcategory, Variant Type, Size, Net Qty, GST) */}
                          <div className="text-[9.5px] text-gray-600 font-medium flex items-center gap-1 flex-wrap">
                            {/* Interactive Catalog Status Toggle */}
                            {(() => {
                              const isProdActive = p.enabled !== false && (p.status || 'published').toLowerCase() === 'published';
                              return (
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (updateProduct) {
                                      const nextActive = !isProdActive;
                                      await updateProduct(p.id, {
                                        enabled: nextActive,
                                        status: nextActive ? 'published' : 'hidden'
                                      });
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-bold text-[8.5px] uppercase border transition-all cursor-pointer shadow-2xs hover:scale-105 active:scale-95 ${isProdActive
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                    : p.status === 'draft'
                                      ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                    }`}
                                  title={`Click to ${isProdActive ? 'Deactivate (Hide from customer catalog)' : 'Activate (Publish in customer catalog)'}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${isProdActive ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                                  <span>{isProdActive ? 'ACTIVE' : (p.status || 'INACTIVE').toUpperCase()}</span>
                                </button>
                              );
                            })()}

                            {/* Category */}
                            {p.category && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-white text-[#D81B60] font-bold text-[9px] border border-pink-100">
                                {p.category.trim()}
                              </span>
                            )}

                            {/* Subcategory */}
                            {p.subcategory && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[9px] border border-slate-200">
                                {p.subcategory.trim()}
                              </span>
                            )}

                            {/* Variant Type */}
                            {p.variantType && p.variantType !== 'Standard' && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 font-semibold text-[9px] border border-purple-200">
                                {p.variantType.trim()}
                              </span>
                            )}

                            {/* Size & Net Qty */}
                            {p.size && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[9px] border border-blue-200">
                                {p.size}
                              </span>
                            )}
                            {p.netQty && p.netQty !== p.size && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[9px] border border-indigo-200">
                                Net Qty: {p.netQty}
                              </span>
                            )}

                            {/* GST % */}
                            {p.gstPercent !== undefined && p.gstPercent !== null && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold text-[8.5px] border border-amber-200">
                                GST: {p.gstPercent}%
                              </span>
                            )}

                            {/* Shades Trigger */}
                            {(() => {
                              const shadesCount = p.shades && Array.isArray(p.shades) ? p.shades.length : 0;
                              if (shadesCount === 0 && editingShadeProductId !== p.id) return null;

                              return (
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductShadesPanel(p)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[9px] font-bold transition-all border cursor-pointer ${editingShadeProductId === p.id
                                    ? 'bg-[#D81B60] text-white border-[#D81B60] shadow-2xs'
                                    : 'bg-white text-[#D81B60] border-pink-200 hover:bg-pink-100'
                                    }`}
                                  title="Manage shade variants and role prices"
                                >
                                  <Palette
                                    size={9}
                                    className={editingShadeProductId === p.id ? 'text-white' : 'text-[#D81B60]'}
                                  />
                                  {Array.isArray(p.shades) && p.shades.some(s => s?.hexColor || s?.hex) && (
                                    <span className="inline-flex items-center -space-x-1 mr-0.5">
                                      {p.shades
                                        .filter(s => s?.hexColor || s?.hex)
                                        .slice(0, 4)
                                        .map((s, sIdx) => (
                                          <span
                                            key={s.id || sIdx}
                                            className="w-2.5 h-2.5 rounded-full border border-white shadow-2xs shrink-0"
                                            style={{ backgroundColor: s.hexColor || s.hex }}
                                            title={s.name || s.hexColor || s.hex}
                                          />
                                        ))}
                                    </span>
                                  )}
                                  <span>
                                    {shadesCount} {shadesCount === 1 ? 'Shade' : 'Shades'}
                                  </span>
                                  <ChevronDown
                                    size={9}
                                    className={`transform transition-transform ${editingShadeProductId === p.id ? 'rotate-180' : ''
                                      }`}
                                  />
                                </button>
                              );
                            })()}

                            {/* Quantity Discount Tiers Trigger */}
                            {(() => {
                              const tiersCount = getTotalQuantityTiersCount
                                ? getTotalQuantityTiersCount(p.quantityTiers)
                                : 0;
                              if (tiersCount === 0 && editingTiersProductId !== p.id) return null;

                              return (
                                <button
                                  type="button"
                                  onClick={() => handleToggleProductTiersPanel(p)}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[9px] font-bold transition-all border cursor-pointer ${editingTiersProductId === p.id
                                    ? 'bg-[#D81B60] text-white border-[#D81B60] shadow-2xs'
                                    : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                                    }`}
                                  title="Configure per-product quantity discount tiers"
                                >
                                  <BadgePercent
                                    size={9}
                                    className={editingTiersProductId === p.id ? 'text-white' : 'text-amber-600'}
                                  />
                                  <span>
                                    {tiersCount} {tiersCount === 1 ? 'Qty Tier' : 'Qty Tiers'}
                                  </span>
                                  <ChevronDown
                                    size={9}
                                    className={`transform transition-transform ${editingTiersProductId === p.id ? 'rotate-180' : ''
                                      }`}
                                  />
                                </button>
                              );
                            })()}
                          </div>

                          {/* Dynamic Attribute Chips (if any exist) */}
                          {attrEntries.length > 0 && (
                            <div className="flex items-center gap-1 flex-wrap pt-0.5">
                              {attrEntries.slice(0, 3).map(([k, val]) => (
                                <span
                                  key={k}
                                  className="text-[8.5px] font-medium text-gray-600 bg-gray-50 px-1.5 py-0.2 rounded border border-gray-200"
                                >
                                  <span className="text-gray-400">{k}:</span> <span className="font-semibold text-gray-800">{String(val)}</span>
                                </span>
                              ))}
                              {attrEntries.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => toggleProductDetails(p.id)}
                                  className="text-[8.5px] font-bold text-[#D81B60] hover:underline cursor-pointer"
                                >
                                  +{attrEntries.length - 3} more specs
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* FEATURED SECTIONS: Best Seller, Recent, Top Recommendations */}
                      <td className="py-3 px-2.5 text-center align-middle" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1 flex-wrap justify-center max-w-[165px]">
                          <button
                            type="button"
                            disabled={!canEditProduct}
                            onClick={() => handleToggleSectionFlag(p, 'isBestSeller')}
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all flex items-center gap-1 border ${!canEditProduct ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              } ${p.isBestSeller
                                ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-2xs font-black scale-105'
                                : 'bg-white text-gray-400 border-gray-200 hover:border-amber-300 hover:text-amber-700'
                              }`}
                            title={!canEditProduct ? "Read-only: requires Edit Product permission from Administrator" : p.isBestSeller ? "Best Seller Active (Click to remove)" : "Click to mark as Best Seller"}
                          >
                            <Flame size={10} className={p.isBestSeller ? "text-amber-600 fill-amber-500" : "text-gray-300"} />
                            <span>Best Seller</span>
                          </button>

                          <button
                            type="button"
                            disabled={!canEditProduct}
                            onClick={() => handleToggleSectionFlag(p, 'isRecentProduct')}
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all flex items-center gap-1 border ${!canEditProduct ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              } ${p.isRecentProduct
                                ? 'bg-cyan-100 text-cyan-900 border-cyan-300 shadow-2xs font-black scale-105'
                                : 'bg-white text-gray-400 border-gray-200 hover:border-cyan-300 hover:text-cyan-700'
                              }`}
                            title={!canEditProduct ? "Read-only: requires Edit Product permission from Administrator" : p.isRecentProduct ? "Recent Product Active (Click to remove)" : "Click to mark as Recent"}
                          >
                            <Sparkles size={10} className={p.isRecentProduct ? "text-cyan-600" : "text-gray-300"} />
                            <span>Recent</span>
                          </button>

                          <button
                            type="button"
                            disabled={!canEditProduct}
                            onClick={() => handleToggleSectionFlag(p, 'isTopRecommendation')}
                            className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold transition-all flex items-center gap-1 border ${!canEditProduct ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                              } ${p.isTopRecommendation
                                ? 'bg-purple-100 text-purple-900 border-purple-300 shadow-2xs font-black scale-105'
                                : 'bg-white text-gray-400 border-gray-200 hover:border-purple-300 hover:text-purple-700'
                              }`}
                            title={!canEditProduct ? "Read-only: requires Edit Product permission from Administrator" : p.isTopRecommendation ? "Top Recommendation Active (Click to remove)" : "Click to mark as Top Rec"}
                          >
                            <Star size={10} className={p.isTopRecommendation ? "text-purple-600 fill-purple-600" : "text-gray-300"} />
                            <span>Top Rec</span>
                          </button>
                        </div>
                      </td>

                      {/* 3. Barcode */}
                      <td className="py-3 px-2.5 text-center whitespace-nowrap align-middle">
                        {isEditing ? (
                          <input
                            type="text"
                            placeholder="Barcode..."
                            value={editPrices.barcode !== undefined ? editPrices.barcode : p.barcode || ''}
                            onChange={(e) => setEditPrices({ ...editPrices, barcode: e.target.value })}
                            className="w-28 p-1.5 border border-[#D81B60] rounded-lg font-mono text-xs font-semibold text-gray-900 outline-none"
                          />
                        ) : p.barcode ? (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-50 text-gray-800 font-mono text-[10.5px] font-bold border border-gray-200 shadow-2xs group">
                            <Barcode size={12} className="text-[#D81B60]" />
                            <span>{p.barcode}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(p.barcode, `barcode_${p.id}`)}
                              className="text-gray-400 hover:text-gray-700 ml-0.5 cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Copy Barcode"
                            >
                              {copiedKey === `barcode_${p.id}` ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                            </button>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-xs italic">—</span>
                        )}
                      </td>

                      {/* 4. Brand */}
                      <td className="py-3 px-2.5 text-center whitespace-nowrap align-middle">
                        <span className="font-bold text-[10.5px] text-gray-800 bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-200">
                          {p.brandName || brands?.find(b => b.id === p.brandId)?.name || '—'}
                        </span>
                      </td>

                      {/* 6. Original MRP */}
                      <td className="py-3 px-2.5 whitespace-nowrap text-right align-middle tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editPrices.mrp}
                            onChange={(e) =>
                              setEditPrices({ ...editPrices, mrp: Math.max(0, Number(e.target.value)) })
                            }
                            className="w-18 p-1 border border-[#D81B60] rounded-lg font-bold text-gray-900 outline-none text-right text-xs"
                          />
                        ) : (
                          <span className="font-semibold text-gray-600 bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                            ₹{p.mrp ?? 0}
                          </span>
                        )}
                      </td>

                      {/* 7. General User MRP */}
                      <td className="py-3 px-2.5 whitespace-nowrap text-right align-middle tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editPrices.generalPrice}
                            onChange={(e) =>
                              setEditPrices({
                                ...editPrices,
                                generalPrice: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="w-18 p-1 border border-[#D81B60] rounded-lg font-bold text-gray-900 outline-none text-right text-xs"
                          />
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <span className="font-bold text-gray-900 bg-white px-1.5 py-0.5 rounded-lg border border-gray-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                              ₹
                              {p.generalPrice !== undefined && p.generalPrice !== null && p.generalPrice !== ''
                                ? p.generalPrice
                                : p.mrp ?? 0}
                            </span>
                            {genDisc > 0 && (
                              <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">
                                {genDisc}%
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 8. Salon Owner Price */}
                      <td className="py-3 px-2.5 whitespace-nowrap text-right align-middle tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editPrices.salonPrice}
                            onChange={(e) =>
                              setEditPrices({
                                ...editPrices,
                                salonPrice: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="w-18 p-1 border border-[#D81B60] rounded-lg font-bold text-[#D81B60] outline-none text-right text-xs"
                          />
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <span className="font-extrabold text-[#D81B60] bg-white px-1.5 py-0.5 rounded-lg border border-pink-200/80 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                              ₹
                              {p.salonPrice !== undefined && p.salonPrice !== null && p.salonPrice !== ''
                                ? p.salonPrice
                                : p.mrp ?? 0}
                            </span>
                            {salonDisc > 0 && (
                              <span className="text-[9px] font-extrabold text-[#D81B60] bg-white px-1 py-0.5 rounded border border-pink-200">
                                {salonDisc}%
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 9. Makeup Artist Price */}
                      <td className="py-3 px-2.5 whitespace-nowrap text-right align-middle tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editPrices.artistPrice}
                            onChange={(e) =>
                              setEditPrices({
                                ...editPrices,
                                artistPrice: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="w-18 p-1 border border-purple-500 rounded-lg font-bold text-purple-700 outline-none text-right text-xs"
                          />
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <span className="font-extrabold text-purple-700 bg-purple-50/70 px-1.5 py-0.5 rounded-lg border border-purple-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                              ₹
                              {p.artistPrice !== undefined && p.artistPrice !== null && p.artistPrice !== ''
                                ? p.artistPrice
                                : p.mrp ?? 0}
                            </span>
                            {artistDisc > 0 && (
                              <span className="text-[9px] font-extrabold text-purple-700 bg-purple-50 px-1 py-0.5 rounded border border-purple-200">
                                {artistDisc}%
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 10. Beautician Price */}
                      <td className="py-3 px-2.5 whitespace-nowrap text-right align-middle tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            value={editPrices.beauticianPrice}
                            onChange={(e) =>
                              setEditPrices({
                                ...editPrices,
                                beauticianPrice: Math.max(0, Number(e.target.value))
                              })
                            }
                            className="w-18 p-1 border border-indigo-500 rounded-lg font-bold text-indigo-700 outline-none text-right text-xs"
                          />
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <span className="font-extrabold text-indigo-700 bg-indigo-50/70 px-1.5 py-0.5 rounded-lg border border-indigo-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                              ₹
                              {p.beauticianPrice !== undefined &&
                                p.beauticianPrice !== null &&
                                p.beauticianPrice !== ''
                                ? p.beauticianPrice
                                : p.mrp ?? 0}
                            </span>
                            {beauticianDisc > 0 && (
                              <span className="text-[9px] font-extrabold text-indigo-700 bg-indigo-50 px-1 py-0.5 rounded border border-indigo-200">
                                {beauticianDisc}%
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 11. Actions */}
                      <td className="py-3 px-3 text-right whitespace-nowrap align-middle">
                        {isEditing ? (
                          <button
                            onClick={() => handleSavePrices(p.id)}
                            className="bg-[#D81B60] hover:bg-[#9E2D5B] text-white px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 shadow-2xs text-[10.5px] ml-auto cursor-pointer transition-all active:scale-95"
                          >
                            <Save size={12} />
                            <span>Save</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            {/* View Full Details Button */}
                            <button
                              type="button"
                              onClick={() => setSelectedDetailModalProduct(p)}
                              className="bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white px-2 py-1 rounded-lg font-bold flex items-center gap-1 border border-purple-200 transition-all text-[10px] cursor-pointer shadow-2xs"
                              title="Open comprehensive product details modal"
                            >
                              <Eye size={11} />
                              <span>Details</span>
                            </button>

                            {canEditProduct && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditProduct(p)}
                                  className="bg-white hover:bg-[#D81B60] text-[#D81B60] hover:text-white px-2 py-1 rounded-lg font-bold flex items-center gap-1 border border-pink-200 transition-all text-[10px] cursor-pointer shadow-2xs"
                                  title="Edit product details & barcode"
                                >
                                  <Edit size={11} />
                                  <span>Edit</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleStartEditProduct(p)}
                                  className="bg-gray-50 hover:bg-gray-100 text-gray-700 px-1.5 py-1 rounded-lg font-semibold flex items-center gap-1 border border-gray-200 transition-all text-[10px] cursor-pointer"
                                  title="Quick edit prices inline"
                                >
                                  Prices
                                </button>
                              </>
                            )}

                            {canDeleteProduct && (
                              <button
                                type="button"
                                onClick={() => handleOpenDeleteProduct(p)}
                                className="bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white p-1 rounded-lg font-bold flex items-center gap-1 border border-rose-200 transition-all text-[10px] cursor-pointer shadow-2xs"
                                title="Delete this product"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>

                    {/* INLINE EXPANDABLE FULL PRODUCT DETAILS PANEL */}
                    {isExpandedDetails && (
                      <tr key={p.id + '_full_details_panel'} className="bg-white border-y-2 border-pink-200/80">
                        <td colSpan={13} className="p-4 sm:p-6">
                          <div className="bg-white rounded-3xl border border-pink-200 shadow-sm p-5 sm:p-6 space-y-6">
                            {/* Card Header with Key Identifiers */}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-pink-100">
                              <div className="flex items-start gap-4">
                                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white border border-pink-200 shrink-0 shadow-xs">
                                  {pImage ? (
                                    <img src={pImage} alt={p.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <Package size={24} className="text-pink-300 m-auto mt-4" />
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-black text-base text-gray-900">{p.name}</h4>
                                    <span className="px-2 py-0.5 rounded-full bg-pink-100 text-[#D81B60] text-[10px] font-extrabold uppercase">
                                      {p.category || 'Product'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-500 font-medium flex items-center gap-3 flex-wrap">
                                    <span>Brand: <strong className="text-gray-800">{p.brandName || brands?.find(b => b.id === p.brandId)?.name || '—'}</strong></span>
                                    <span>Subcategory: <strong className="text-gray-800">{p.subcategory || '—'}</strong></span>
                                    <span>Variant Type: <strong className="text-gray-800">{p.variantType || 'Standard'}</strong></span>
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDetailModalProduct(p)}
                                  className="px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                >
                                  <Maximize2 size={13} />
                                  <span>Full Modal Inspector</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditProduct(p)}
                                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#D81B60] hover:text-white border border-pink-200 text-[#D81B60] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                >
                                  <Edit size={13} />
                                  <span>Edit Product</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleProductDetails(p.id)}
                                  className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                            </div>

                            {/* Section Grid: 4-Role Pricing Matrix, Catalog Specs & Details, Category Attributes */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                              {/* 1. Multi-Role Pricing Matrix */}
                              <div className="bg-white p-4.5 rounded-2xl border border-pink-100 flex flex-col justify-between shadow-2xs">
                                <div>
                                  <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-pink-100 text-xs font-black text-gray-900 uppercase tracking-wider">
                                    <Tag size={14} className="text-[#D81B60]" />
                                    <span>4-Role Pricing Matrix</span>
                                  </div>
                                  <div className="space-y-2 text-xs">
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">Original MRP:</span>
                                      <span className="font-bold text-gray-900">₹{p.mrp ?? 0}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-700 font-semibold">General User:</span>
                                      <span className="font-extrabold text-gray-900">
                                        ₹{p.generalPrice ?? p.mrp ?? 0}{' '}
                                        {genDisc > 0 && <span className="text-emerald-600 text-[10px]">({genDisc}% off)</span>}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-100 bg-white px-2 rounded-lg">
                                      <span className="text-[#D81B60] font-bold">Salon Owner:</span>
                                      <span className="font-black text-[#D81B60]">
                                        ₹{p.salonPrice ?? p.mrp ?? 0}{' '}
                                        {salonDisc > 0 && <span className="text-[#D81B60] text-[10px]">({salonDisc}% off)</span>}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-purple-100 bg-purple-50/60 px-2 rounded-lg">
                                      <span className="text-purple-800 font-bold">Makeup Artist:</span>
                                      <span className="font-black text-purple-800">
                                        ₹{p.artistPrice ?? p.mrp ?? 0}{' '}
                                        {artistDisc > 0 && <span className="text-purple-700 text-[10px]">({artistDisc}% off)</span>}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 bg-indigo-50/60 px-2 rounded-lg">
                                      <span className="text-indigo-800 font-bold">Beautician:</span>
                                      <span className="font-black text-indigo-800">
                                        ₹{p.beauticianPrice ?? p.mrp ?? 0}{' '}
                                        {beauticianDisc > 0 && <span className="text-indigo-700 text-[10px]">({beauticianDisc}% off)</span>}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 2. Core Specifications */}
                              <div className="bg-white p-4.5 rounded-2xl border border-pink-100 flex flex-col justify-between shadow-2xs">
                                <div>
                                  <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-pink-100 text-xs font-black text-gray-900 uppercase tracking-wider">
                                    <SlidersHorizontal size={14} className="text-blue-600" />
                                    <span>Catalog Specs & Details</span>
                                  </div>
                                  <div className="space-y-2 text-xs">
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">Barcode:</span>
                                      <span className="font-mono font-bold text-gray-900 flex items-center gap-1.5 bg-white px-2 py-0.5 rounded border border-gray-200 shadow-2xs">
                                        <Barcode size={11} className="text-[#D81B60]" />
                                        <span>{p.barcode || '—'}</span>
                                        {p.barcode && (
                                          <button
                                            type="button"
                                            onClick={() => copyToClipboard(p.barcode, `det_bc_${p.id}`)}
                                            className="text-gray-400 hover:text-gray-700 ml-0.5 cursor-pointer"
                                            title="Copy Barcode"
                                          >
                                            {copiedKey === `det_bc_${p.id}` ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                                          </button>
                                        )}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">Catalog Status:</span>
                                      <span className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${p.enabled !== false ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}>
                                        {p.enabled !== false ? 'Active' : 'Inactive'}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">Size / Volume:</span>
                                      <span className="font-bold text-blue-700">{p.size || '—'}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">Net Quantity:</span>
                                      <span className="font-bold text-indigo-700">{p.netQty || '—'}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1 border-b border-pink-50">
                                      <span className="text-gray-500 font-medium">GST Applicable:</span>
                                      <span className="font-bold text-amber-800">{p.gstPercent ?? 18}%</span>
                                    </div>
                                    <div className="flex justify-between items-center py-1">
                                      <span className="text-gray-500 font-medium">Shades Count:</span>
                                      <span className="font-bold text-pink-700">{p.shades && Array.isArray(p.shades) ? p.shades.length : 0} shades</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 3. Category Attributes */}
                              <div className="bg-white p-4.5 rounded-2xl border border-pink-100 flex flex-col justify-between shadow-2xs">
                                <div>
                                  <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-pink-100 text-xs font-black text-gray-900 uppercase tracking-wider">
                                    <Layers size={14} className="text-purple-600" />
                                    <span>Category Attributes</span>
                                  </div>
                                  {attrEntries.length === 0 ? (
                                    <div className="py-6 text-center text-gray-400">
                                      <Layers size={20} className="text-pink-200 mx-auto mb-1.5 opacity-60" />
                                      <p className="text-xs italic">No custom category attributes specified.</p>
                                    </div>
                                  ) : (
                                    <div className="space-y-1.5 text-xs max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                                      {attrEntries.map(([k, val]) => (
                                        <div key={k} className="flex justify-between items-center py-1.5 px-2 bg-white rounded-lg border border-pink-100/80 shadow-2xs">
                                          <span className="text-gray-500 font-medium capitalize text-[11px]">{k.replace(/_/g, ' ')}:</span>
                                          <span className="font-bold text-gray-900 text-right text-[11px] ml-2">{String(val)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                    {/* EXPANDABLE CHILD VARIANTS ROW */}
                    {hasChildVariants &&
                      isExpandedVariants &&
                      variantsList.map((v, vIdx) => {
                        const vImg = v.imageUrl || v.image || p.imageUrl || p.image;
                        const vName = v.title || v.name || (v.attributes ? Object.entries(v.attributes).map(([_, val]) => val).join(' / ') : `Variant ${vIdx + 1}`);
                        const vMrp =
                          v.mrp !== undefined && v.mrp !== null && v.mrp !== ''
                            ? Number(v.mrp)
                            : p.mrp ?? 0;
                        const vOriginalMrp =
                          v.originalMrp !== undefined && v.originalMrp !== null && v.originalMrp !== ''
                            ? Number(v.originalMrp)
                            : p.originalMrp ?? vMrp;
                        const vGen =
                          v.generalPrice !== undefined && v.generalPrice !== null && v.generalPrice !== ''
                            ? Number(v.generalPrice)
                            : (v.general_price ?? p.generalPrice ?? vMrp);
                        const vSalon =
                          v.salonPrice !== undefined && v.salonPrice !== null && v.salonPrice !== ''
                            ? Number(v.salonPrice)
                            : (v.salon_price ?? p.salonPrice ?? vGen);
                        const vArtist =
                          v.artistPrice !== undefined && v.artistPrice !== null && v.artistPrice !== ''
                            ? Number(v.artistPrice)
                            : (v.artist_price ?? p.artistPrice ?? vSalon);
                        const vBeautician =
                          v.beauticianPrice !== undefined &&
                            v.beauticianPrice !== null &&
                            v.beauticianPrice !== ''
                            ? Number(v.beauticianPrice)
                            : (v.beautician_price ?? p.beauticianPrice ?? vSalon);

                        const attrEntries = v.attributes ? Object.entries(v.attributes) : [];

                        // Shade, SKU, Size extraction for neat display without barcode
                        const shadeName = v.shadeName || v.name || v.shade || v.title || '';
                        const shadeNumber = v.shadeNumber || v.shadeNo || v.code || '';
                        const variantSku = v.sku || v.internal_sku || v.skuCode || '';
                        const variantSize = v.size || v.netQty || v.volume || v.packSize || (v.attributes && (v.attributes.size || v.attributes.Size || v.attributes.netQty || v.attributes.volume)) || '';

                        return (
                          <tr
                            key={v.id || `${p.id}_var_${vIdx}`}
                            className="bg-pink-50/25 hover:bg-[#FFF2F5] border-b border-pink-100/70 transition-colors"
                          >
                            {/* 1 & 2. Indent & Hierarchy Indicator (Spanning Checkbox + Order columns) */}
                            <td colSpan={2} className="py-2.5 px-2 text-right align-middle">
                              <div className="flex items-center justify-end pr-1 text-[#D81B60] font-extrabold text-sm select-none" title="Child Variant">
                                ↳
                              </div>
                            </td>

                            {/* 3. Child Variant Thumbnail (Aligning under IMAGE column with Drag & Drop) */}
                            <td className="py-2.5 px-2 text-center align-middle w-12 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <div
                                onClick={() => {
                                  if (vImg) setActiveImagePreview(vImg);
                                  else handleToggleProductShadesPanel(p);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                onDrop={async (e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const extracted = await extractDroppedImageSource(e);
                                  if (!extracted) return;
                                  let newUrl = null;
                                  if (extracted.type === 'file') {
                                    if (adminCtx?.uploadImage) {
                                      try {
                                        newUrl = await adminCtx.uploadImage(extracted.file, 'products', `var_${v.sku || v.id || Date.now()}`);
                                      } catch (err) {
                                        console.error('Failed to upload variant dropped file:', err);
                                      }
                                    }
                                  } else if (extracted.type === 'url') {
                                    newUrl = extracted.url;
                                  }
                                  if (newUrl) {
                                    const updateFn = updateProduct || adminCtx?.updateProduct;
                                    const allShades = p.shades || [];
                                    const updatedShades = allShades.map((sh, idx) => {
                                      if ((v.id && sh.id === v.id) || idx === vIdx) {
                                        return { ...sh, image: newUrl, imageUrl: newUrl, images: [newUrl] };
                                      }
                                      return sh;
                                    });
                                    if (typeof updateFn === 'function') {
                                      await updateFn(p.id, { shades: updatedShades });
                                      setBulkToastMessage(`Variant image for "${shadeName || vName}" updated!`);
                                      setTimeout(() => setBulkToastMessage(null), 3000);
                                    }
                                  }
                                }}
                                onPaste={async (e) => {
                                  if (!e.clipboardData) return;
                                  let newUrl = null;
                                  const items = e.clipboardData.items;
                                  if (items) {
                                    for (let i = 0; i < items.length; i++) {
                                      if (items[i].type.startsWith('image/')) {
                                        const file = items[i].getAsFile();
                                        if (file) {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if (adminCtx?.uploadImage) {
                                            try {
                                              newUrl = await adminCtx.uploadImage(file, 'products', `var_${v.sku || v.id || Date.now()}`);
                                            } catch (err) {
                                              console.error('Failed to upload pasted variant file:', err);
                                            }
                                          }
                                          break;
                                        }
                                      }
                                    }
                                  }
                                  if (!newUrl) {
                                    const text = e.clipboardData.getData('text');
                                    if (text && (text.startsWith('http://') || text.startsWith('https://') || text.startsWith('data:image/'))) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      newUrl = text.trim();
                                    }
                                  }
                                  if (newUrl) {
                                    const updateFn = updateProduct || adminCtx?.updateProduct;
                                    const allShades = p.shades || [];
                                    const updatedShades = allShades.map((sh, idx) => {
                                      if ((v.id && sh.id === v.id) || idx === vIdx) {
                                        return { ...sh, image: newUrl, imageUrl: newUrl, images: [newUrl] };
                                      }
                                      return sh;
                                    });
                                    if (typeof updateFn === 'function') {
                                      await updateFn(p.id, { shades: updatedShades });
                                      setBulkToastMessage(`Variant image for "${shadeName || vName}" updated from clipboard!`);
                                      setTimeout(() => setBulkToastMessage(null), 3000);
                                    }
                                  }
                                }}
                                tabIndex={0}
                                className="w-8 h-8 rounded-lg overflow-hidden bg-white border border-pink-200 hover:border-[#D81B60] focus:ring-2 focus:ring-[#D81B60] flex items-center justify-center mx-auto shadow-2xs cursor-pointer group transition-all outline-hidden"
                                title={vImg ? "Click to preview image, or Drop / Paste (Ctrl+V) new image here" : "Drag & drop image from Google/device, or focus & Paste (Ctrl+V) to set variant photo"}
                              >
                                {vImg ? (
                                  <img src={vImg} alt={shadeName || vName} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-200" />
                                ) : (
                                  <Package size={14} className="text-pink-300 group-hover:text-[#D81B60]" />
                                )}
                              </div>
                            </td>

                            {/* 4 & 5. Child Variant Name, Shade, SKU, Size (Spanning PRODUCT & DETAILS + FEATURED SECTIONS) */}
                            <td colSpan={2} className="py-2.5 px-3 align-middle min-w-[300px]">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {v.hexColor && (
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-gray-300 shrink-0 shadow-2xs inline-block"
                                      style={{ backgroundColor: v.hexColor }}
                                      title={v.hexColor}
                                    />
                                  )}
                                  <span className="font-extrabold text-xs text-gray-900">
                                    {shadeName || vName}
                                  </span>
                                  {shadeNumber && (
                                    <span className="text-[10px] text-gray-600 font-bold bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200 shadow-2xs whitespace-nowrap">
                                      #{shadeNumber}
                                    </span>
                                  )}
                                  <span className="text-[9px] font-bold text-[#D81B60] bg-pink-50 px-1.5 py-0.5 rounded border border-pink-200 whitespace-nowrap">
                                    Variant
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 mt-0.5 text-[10px] text-gray-500 flex-wrap">
                                  {variantSku && (
                                    <span className="font-mono bg-white px-2 py-0.5 rounded text-gray-700 border border-gray-200 shadow-2xs whitespace-nowrap inline-flex items-center gap-1">
                                      <span>SKU:</span> <span className="font-bold text-gray-900">{variantSku}</span>
                                    </span>
                                  )}
                                  {variantSize && (
                                    <span className="bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded border border-blue-200 shadow-2xs whitespace-nowrap">
                                      Size: {variantSize}
                                    </span>
                                  )}
                                  {attrEntries
                                    .filter(([k]) => !['size', 'shade', 'shadename', 'shadenumber', 'code'].includes(k.toLowerCase()))
                                    .map(([k, valStr]) => (
                                      <span
                                        key={k}
                                        className="text-[9.5px] font-medium text-gray-600 bg-white px-1.5 py-0.5 rounded border border-pink-100 shadow-2xs whitespace-nowrap"
                                      >
                                        {k}: <span className="text-[#D81B60] font-bold">{valStr}</span>
                                      </span>
                                    ))}
                                </div>
                              </div>
                            </td>

                            {/* 6. Barcode (Aligning under BARCODE column) */}
                            <td className="py-2 px-2 whitespace-nowrap align-middle">
                              {v.barcode ? (
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-gray-50 text-gray-800 font-mono text-[10.5px] font-bold border border-gray-200 shadow-2xs group">
                                  <Barcode size={12} className="text-[#D81B60]" />
                                  <span>{v.barcode}</span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(v.barcode, `barcode_${p.id}_${v.id || vIdx}`)}
                                    className="text-gray-400 hover:text-gray-700 ml-0.5 cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                                    title="Copy Barcode"
                                  >
                                    {copiedKey === `barcode_${p.id}_${v.id || vIdx}` ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-gray-400 text-xs italic">—</span>
                              )}
                            </td>

                            {/* 7. Brand (Aligning under BRAND column) */}
                            <td className="py-2 px-2 whitespace-nowrap align-middle">
                              <span className="font-bold text-[10.5px] text-gray-800 bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-200">
                                {p.brandName || brands?.find(b => b.id === p.brandId)?.name || '—'}
                              </span>
                            </td>

                            {/* 8. Original MRP (Aligning under ORIGINAL MRP column) */}
                            <td className="py-2 px-1.5 whitespace-nowrap text-right align-middle">
                              <span className="font-semibold text-gray-600 bg-gray-50 px-2 py-0.5 rounded-lg border border-gray-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                                ₹{vOriginalMrp}
                              </span>
                            </td>

                            {/* 9. General MRP (Aligning under GENERAL USER column) */}
                            <td className="py-2 px-1.5 whitespace-nowrap text-right align-middle">
                              <span className="font-bold text-gray-900 bg-white px-1.5 py-0.5 rounded-lg border border-gray-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                                ₹{vGen}
                              </span>
                            </td>

                            {/* 10. Salon Price (Aligning under SALON OWNER column) */}
                            <td className="py-2 px-1.5 whitespace-nowrap text-right align-middle">
                              <span className="font-extrabold text-[#D81B60] bg-white px-1.5 py-0.5 rounded-lg border border-pink-200/80 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                                ₹{vSalon}
                              </span>
                            </td>

                            {/* 11. Artist Price (Aligning under ARTIST PRICE column) */}
                            <td className="py-2 px-1.5 whitespace-nowrap text-right align-middle">
                              <span className="font-extrabold text-purple-700 bg-purple-50/70 px-1.5 py-0.5 rounded-lg border border-purple-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                                ₹{vArtist}
                              </span>
                            </td>

                            {/* 12. Beautician Price (Aligning under BEAUTICIAN column) */}
                            <td className="py-2 px-1.5 whitespace-nowrap text-right align-middle">
                              <span className="font-extrabold text-indigo-700 bg-indigo-50/70 px-1.5 py-0.5 rounded-lg border border-indigo-200 inline-block min-w-[50px] text-right shadow-2xs text-[11px]">
                                ₹{vBeautician}
                              </span>
                            </td>

                            {/* 13. Actions (Aligning under ACTIONS column) */}
                            <td className="py-2 px-3 text-right whitespace-nowrap align-middle">
                              <div className="flex items-center justify-end gap-1">
                                {canEditProduct && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleProductShadesPanel(p)}
                                    className="bg-white hover:bg-[#D81B60] text-[#D81B60] hover:text-white px-2 py-1 rounded-lg font-bold flex items-center gap-1 border border-pink-200 transition-all text-[10px] cursor-pointer shadow-2xs"
                                    title="Edit variant details"
                                  >
                                    <span>Edit Variant</span>
                                  </button>
                                )}
                                {canDeleteProduct && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenDeleteProduct(p, v)}
                                    className="bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white p-1 rounded-lg font-bold flex items-center gap-1 border border-rose-200 transition-all text-[10px] cursor-pointer shadow-2xs"
                                    title="Delete this variant"
                                    aria-label={`Delete variant ${shadeName || vName}`}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                    {/* EXPANDABLE QUANTITY DISCOUNT TIERS PANEL */}
                    {editingTiersProductId === p.id && (
                      <tr key={p.id + '_tiers_panel'} className="bg-amber-50/40 border-y-2 border-pink-200">
                        <td colSpan={13} className="p-4 sm:p-5">
                          <RoleQuantityTiersManager
                            tiers={productTiersLocal}
                            onChange={setProductTiersLocal}
                            product={p}
                            isSaving={isSavingTiers}
                            onSave={() => handleSaveProductTiers(p.id)}
                            saveSuccess={tiersSaveSuccess}
                            showSaveButton={true}
                            allowClose={true}
                            onClose={() => setEditingTiersProductId(null)}
                            title={`Quantity Discount Tiers: ${p.name}`}
                            subtitle="General User, Salon Owner, Makeup Artist, and Beautician have completely independent quantity tiers, discount percentages, and final prices."
                          />
                        </td>
                      </tr>
                    )}

                    {/* EXPANDABLE SHADE / COLOR VARIANT MANAGER PANEL */}
                    {editingShadeProductId === p.id && (
                      <tr key={p.id + '_shades_panel'} className="bg-white border-y-2 border-[#FCE4EC]">
                        <td colSpan={13} className="p-4 sm:p-5">
                          <div className="bg-white rounded-3xl border border-[#FCE4EC] shadow-sm p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#FCE4EC]">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="w-8 h-8 rounded-xl bg-pink-100 text-[#D81B60] flex items-center justify-center font-bold">
                                    <Layers size={16} />
                                  </span>
                                  <h4 className="font-black text-sm text-gray-900 uppercase tracking-wide">
                                    Product Variants & Pricing: {p.name}
                                  </h4>
                                </div>
                                <p className="text-[11px] text-gray-500 font-medium mt-1">
                                  Every variant is an independent purchasable item with its own MRP, role prices, and multi-tier quantity discounts.
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveProductShades(p.id)}
                                  disabled={isSavingShades}
                                  className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all ${shadesSaveSuccess
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[#D81B60] hover:bg-[#9E2D5B] text-white cursor-pointer active:scale-95'
                                    }`}
                                >
                                  {shadesSaveSuccess ? (
                                    <>
                                      <CheckCircle2 size={13} />
                                      <span>Saved!</span>
                                    </>
                                  ) : isSavingShades ? (
                                    <>
                                      <Loader2 size={13} className="animate-spin" />
                                      <span>Saving...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Save size={13} />
                                      <span>Save Variants</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingShadeProductId(null)}
                                  className="px-3.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-all cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                            </div>

                            {/* Variants Table */}
                            <div className="overflow-x-auto rounded-2xl border border-[#FCE4EC]">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-white text-gray-800 uppercase font-black text-[10px] tracking-wider border-b border-[#FCE4EC]">
                                  <tr>
                                    <th className="py-2.5 px-3 min-w-[140px]">Variant / Attributes</th>
                                    <th className="py-2.5 px-3 min-w-[180px]">Variant Image</th>
                                    <th className="py-2.5 px-3 text-right whitespace-nowrap">MRP (General)</th>
                                    <th className="py-2.5 px-3 text-right whitespace-nowrap text-[#D81B60]">Salon Price</th>
                                    <th className="py-2.5 px-3 text-right whitespace-nowrap text-purple-700">Artist Price</th>
                                    <th className="py-2.5 px-3 text-right whitespace-nowrap text-indigo-700">Beautician Price</th>
                                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Qty Tiers</th>
                                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                  {productShadesLocal.length === 0 ? (
                                    <tr>
                                      <td colSpan={8} className="py-6 text-center text-gray-400 font-medium text-xs">
                                        No variants configured for this product yet. Add a variant below.
                                      </td>
                                    </tr>
                                  ) : (
                                    productShadesLocal.map((shade, sIdx) => {
                                      const shadeMrp =
                                        shade.mrp !== undefined && shade.mrp !== ''
                                          ? shade.mrp
                                          : shade.priceOverride || p.mrp || 0;
                                      const shadeSalon =
                                        shade.salonPrice !== undefined && shade.salonPrice !== ''
                                          ? shade.salonPrice
                                          : p.salonPrice;
                                      const shadeArtist =
                                        shade.artistPrice !== undefined && shade.artistPrice !== ''
                                          ? shade.artistPrice
                                          : p.artistPrice;
                                      const shadeBeautician =
                                        shade.beauticianPrice !== undefined && shade.beauticianPrice !== ''
                                          ? shade.beauticianPrice
                                          : p.beauticianPrice;
                                      const tiersCount = getTotalQuantityTiersCount
                                        ? getTotalQuantityTiersCount(shade.quantityTiers)
                                        : 0;

                                      const isColor = Boolean(
                                        shade.hexColor &&
                                        ((shade.attributes && Object.keys(shade.attributes).some(k => /shade|color|colour/i.test(k))) ||
                                          /makeup|lipstick|lip|nail|foundation/i.test(p.category || ''))
                                      );

                                      return (
                                        <tr
                                          key={shade.id || sIdx}
                                          onDragOver={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            if (dragOverVariantIdx !== sIdx) setDragOverVariantIdx(sIdx);
                                          }}
                                          onDragEnter={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setDragOverVariantIdx(sIdx);
                                          }}
                                          onDragLeave={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            if (e.currentTarget.contains(e.relatedTarget)) return;
                                            setDragOverVariantIdx(null);
                                          }}
                                          onDrop={async (e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setDragOverVariantIdx(null);
                                            await handleVariantImageDrop(e, sIdx, shade, p);
                                          }}
                                          className={`transition-colors relative ${dragOverVariantIdx === sIdx
                                            ? 'bg-pink-100/70 ring-2 ring-inset ring-[#D81B60]'
                                            : 'hover:bg-[#FFF5F8]/40'
                                            }`}
                                        >
                                          <td className="py-3 px-3">
                                            <div className="flex items-center gap-2">
                                              {isColor ? (
                                                <span
                                                  className="w-5 h-5 rounded-full border border-gray-300 shadow-2xs shrink-0"
                                                  style={{ background: shade.hexColor || '#D81B60' }}
                                                />
                                              ) : shade.image ? (
                                                <img src={shade.image} alt={shade.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-md object-cover border border-pink-100 shrink-0" />
                                              ) : (
                                                <span className="w-5 h-5 rounded-md bg-pink-100 text-[#D81B60] flex items-center justify-center text-[10px] font-bold shrink-0">
                                                  #{sIdx + 1}
                                                </span>
                                              )}
                                              <div>
                                                <span className="font-extrabold text-gray-900">{shade.name}</span>
                                                {shade.attributes && Object.keys(shade.attributes).length > 0 && (
                                                  <div className="flex flex-wrap gap-1 mt-0.5">
                                                    {Object.entries(shade.attributes).map(([ak, av]) => (
                                                      <span key={ak} className="px-1.5 py-0.2 rounded bg-white text-[#D81B60] text-[9.5px] font-semibold border border-pink-100">
                                                        {ak}: {av}
                                                      </span>
                                                    ))}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          </td>
                                          <td className="py-3 px-3">
                                            <div
                                              className={`relative flex items-center gap-2.5 p-2 rounded-2xl transition-all border ${dragOverVariantIdx === sIdx
                                                ? 'border-2 border-dashed border-[#D81B60] bg-[#FFF2F5] shadow-md ring-2 ring-[#D81B60]/30 scale-[1.02]'
                                                : 'border-transparent hover:border-pink-200 hover:bg-pink-50/30'
                                                }`}
                                              onDragOver={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (dragOverVariantIdx !== sIdx) setDragOverVariantIdx(sIdx);
                                              }}
                                              onDragEnter={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setDragOverVariantIdx(sIdx);
                                              }}
                                              onDragLeave={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (e.currentTarget.contains(e.relatedTarget)) return;
                                                setDragOverVariantIdx(null);
                                              }}
                                              onDrop={async (e) => {
                                                await handleVariantImageDrop(e, sIdx, shade, p);
                                              }}
                                              onPaste={async (e) => {
                                                await handleVariantClipboardPaste(e, sIdx, shade);
                                              }}
                                              tabIndex={0}
                                              title="Drag & drop image from Google Images or your device here, or paste with Ctrl+V"
                                            >
                                              {/* Animated Drop Overlay */}
                                              {dragOverVariantIdx === sIdx && (
                                                <div className="absolute inset-0 z-20 bg-white/95 backdrop-blur-xs rounded-2xl border-2 border-dashed border-[#D81B60] flex items-center justify-center gap-1.5 text-[#D81B60] font-extrabold text-xs shadow-md animate-pulse pointer-events-none">
                                                  <Upload size={14} className="animate-bounce" />
                                                  <span>Drop Image Here!</span>
                                                </div>
                                              )}

                                              {/* Variant Image Thumbnail (Click to open Image Manager) */}
                                              <div
                                                onClick={() => {
                                                  setImageModalTarget({
                                                    type: 'variant',
                                                    sIdx,
                                                    shade,
                                                    product: p,
                                                    currentUrl: shade.image || shade.imageUrl || (shade.images && shade.images[0]) || '',
                                                    title: `Variant Image: ${p.name} - ${shade.name}`,
                                                    entityName: `${p.name} ${shade.name}`,
                                                    searchQuery: `${p.brandName || p.brand || ''} ${p.name} ${shade.name}`.trim(),
                                                    prefix: `var_${shade.sku || shade.id || Date.now()}`
                                                  });
                                                }}
                                                className={`relative w-11 h-11 rounded-xl border overflow-hidden flex items-center justify-center shrink-0 shadow-2xs group/vimg cursor-pointer transition-all ${(shade.image || shade.imageUrl || (shade.images && shade.images[0]))
                                                  ? 'border-pink-200 bg-white hover:border-[#D81B60]'
                                                  : 'border-dashed border-pink-300 bg-pink-50/60 hover:bg-pink-100/60'
                                                  }`}
                                                title="Click to open image manager modal (or drag & drop image here)"
                                              >
                                                {uploadingVariantIdx === sIdx ? (
                                                  <div className="flex flex-col items-center justify-center text-[#D81B60]">
                                                    <Loader2 size={16} className="animate-spin" />
                                                    <span className="text-[7.5px] font-bold mt-0.5">Uploading</span>
                                                  </div>
                                                ) : (shade.image || shade.imageUrl || (shade.images && shade.images[0])) ? (
                                                  <>
                                                    <img
                                                      src={shade.image || shade.imageUrl || shade.images[0]}
                                                      alt={shade.name}
                                                      referrerPolicy="no-referrer"
                                                      className="w-full h-full object-cover group-hover/vimg:scale-110 transition-transform duration-200"
                                                    />
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/vimg:opacity-100 transition-opacity flex items-center justify-center text-white text-[8.5px] font-bold">
                                                      Change
                                                    </div>
                                                  </>
                                                ) : (
                                                  <div className="flex flex-col items-center justify-center text-pink-400 group-hover/vimg:text-[#D81B60] transition-colors">
                                                    <ImageIcon size={15} />
                                                    <span className="text-[7.5px] font-extrabold mt-0.5">Drop / Add</span>
                                                  </div>
                                                )}
                                              </div>

                                              {/* Action Buttons: Upload, Google Search, Paste URL */}
                                              <div className="flex flex-col gap-1 min-w-[140px]">
                                                <div className="flex items-center gap-1.5">
                                                  <label className="px-2 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 border border-pink-200 text-[10px] font-bold text-[#D81B60] cursor-pointer flex items-center gap-1 shadow-2xs transition-all active:scale-95">
                                                    <Upload size={10} />
                                                    <span>Upload</span>
                                                    <input
                                                      type="file"
                                                      accept="image/*"
                                                      className="hidden"
                                                      onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        await handleVariantFileSelect(file, sIdx, shade);
                                                      }}
                                                    />
                                                  </label>

                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      const query = [p.brandName || p.brand, p.name].filter(Boolean).join(' ').trim();
                                                      const searchUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
                                                      window.open(searchUrl, 'salbeau_google_search', 'noopener,noreferrer');
                                                    }}
                                                    className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-extrabold flex items-center gap-1 shadow-2xs cursor-pointer transition-all active:scale-95"
                                                    title={`Search Google Images for "${p.name} ${shade.name}" (You can drag images directly into this box)`}
                                                  >
                                                    <Globe size={10} className="text-amber-600" />
                                                    <span>Google ↗</span>
                                                  </button>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      const url = window.prompt(`Paste direct image URL for variant "${shade.name}":`, shade.image || shade.imageUrl || '');
                                                      if (url !== null && url.trim()) {
                                                        handleApplyImageUrlToVariant(url.trim(), sIdx);
                                                      }
                                                    }}
                                                    className="text-[9.5px] text-gray-500 hover:text-[#D81B60] font-semibold text-left flex items-center gap-0.5 cursor-pointer"
                                                  >
                                                    <LinkIcon size={9} />
                                                    <span>Paste URL</span>
                                                  </button>

                                                  {(shade.image || shade.imageUrl || (shade.images && shade.images.length > 0)) && (
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setProductShadesLocal((prev) => prev.map((s, idx) => {
                                                          if (idx !== sIdx) return s;
                                                          return { ...s, image: null, imageUrl: null, images: [] };
                                                        }));
                                                      }}
                                                      className="text-[9.5px] text-rose-500 hover:underline font-semibold text-left cursor-pointer"
                                                    >
                                                      Clear
                                                    </button>
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          </td>
                                          <td className="py-3 px-3 text-right whitespace-nowrap font-semibold text-gray-800">₹{shadeMrp}</td>
                                          <td className="py-3 px-3 text-right whitespace-nowrap font-extrabold text-[#D81B60]">₹{shadeSalon}</td>
                                          <td className="py-3 px-3 text-right whitespace-nowrap font-extrabold text-purple-700">₹{shadeArtist}</td>
                                          <td className="py-3 px-3 text-right whitespace-nowrap font-extrabold text-indigo-700">₹{shadeBeautician}</td>
                                          <td className="py-3 px-3 text-center">
                                            <span
                                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${tiersCount > 0
                                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                                : 'bg-gray-100 text-gray-500'
                                                }`}
                                            >
                                              <BadgePercent size={10} />
                                              <span>{tiersCount} Tiers</span>
                                            </span>
                                          </td>
                                          <td className="py-3 px-3 text-right">
                                            <div className="flex items-center justify-end gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => handleOpenShadePricing(shade, p, 'catalog')}
                                                className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#D81B60] text-[#D81B60] hover:text-white font-bold text-[11px] border border-pink-200 transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                                              >
                                                <BadgePercent size={11} />
                                                <span>Pricing & Tiers</span>
                                              </button>
                                              {canDeleteProduct && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    if (confirm(`Remove variant "${shade.name}"?`)) {
                                                      setProductShadesLocal((prev) => prev.filter((_, i) => i !== sIdx));
                                                    }
                                                  }}
                                                  className="w-7 h-7 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100 flex items-center justify-center transition-all cursor-pointer"
                                                  title="Delete variant"
                                                  aria-label="Delete variant"
                                                >
                                                  <Trash2 size={12} />
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {/* Quick Add Variant Row */}
                            <div className="p-3 bg-white rounded-2xl border border-[#FCE4EC] flex flex-wrap items-center gap-2.5">
                              <span className="text-xs font-black text-gray-800 shrink-0">Add Variant:</span>
                              <input
                                type="text"
                                placeholder="Variant Name (e.g. 50ml, Velvet Rose)"
                                value={shadeFormDraft.name}
                                onChange={(e) => setShadeFormDraft((prev) => ({ ...prev, name: e.target.value }))}
                                className="flex-1 min-w-[140px] p-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold outline-none focus:border-[#D81B60]"
                              />
                              {Boolean(
                                /makeup|lipstick|lip|nail|eyeshadow|blush|foundation/i.test(p.category || '') ||
                                productShadesLocal.some(s => s.attributes && Object.keys(s.attributes).some(k => /shade|color|colour/i.test(k)))
                              ) && (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="color"
                                      value={shadeFormDraft.hexColor}
                                      onChange={(e) => {
                                        const hex = e.target.value;
                                        const autoName = getBeautyShadeName ? getBeautyShadeName(hex) : '';
                                        setShadeFormDraft((prev) => ({
                                          ...prev,
                                          hexColor: hex,
                                          name: autoName || prev.name
                                        }));
                                      }}
                                      className="w-8 h-8 rounded-xl border border-pink-200 cursor-pointer p-0.5"
                                    />
                                    <input
                                      type="text"
                                      placeholder="#HEX"
                                      value={shadeFormDraft.hexColor}
                                      onChange={(e) => setShadeFormDraft((prev) => ({ ...prev, hexColor: e.target.value }))}
                                      className="w-20 p-2 rounded-xl border border-pink-200 bg-white font-mono text-[10px] font-bold text-gray-700 outline-none"
                                    />
                                  </div>
                                )}
                              <input
                                type="number"
                                placeholder="MRP (₹)"
                                value={shadeFormDraft.priceOverride}
                                onChange={(e) =>
                                  setShadeFormDraft((prev) => ({ ...prev, priceOverride: e.target.value }))
                                }
                                className="w-20 p-2 rounded-xl border border-pink-200 bg-white text-xs font-bold outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!shadeFormDraft.name.trim()) return;
                                  const newShade = {
                                    id: 'shade_' + Date.now(),
                                    name: shadeFormDraft.name.trim(),
                                    hexColor: shadeFormDraft.hexColor || '#D81B60',
                                    mrp: shadeFormDraft.priceOverride
                                      ? Number(shadeFormDraft.priceOverride)
                                      : Number(p.mrp || 0),
                                    generalPrice: shadeFormDraft.priceOverride
                                      ? Number(shadeFormDraft.priceOverride)
                                      : Number(p.mrp || 0),
                                    salonPrice: Number(p.salonPrice || 0),
                                    artistPrice: Number(p.artistPrice || 0),
                                    beauticianPrice: Number(p.beauticianPrice || 0),
                                    priceOverride: shadeFormDraft.priceOverride
                                      ? Number(shadeFormDraft.priceOverride)
                                      : null,
                                    active: true,
                                    quantityTiers: getDefaultQuantityTiers ? getDefaultQuantityTiers() : {}
                                  };
                                  setProductShadesLocal((prev) => [...prev, newShade]);
                                  setShadeFormDraft({
                                    name: '',
                                    hexColor: '#D81B60',
                                    priceOverride: '',
                                    active: true
                                  });
                                }}
                                className="px-4 py-2 bg-[#D81B60] hover:bg-[#9E2D5B] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-2xs"
                              >
                                <Plus size={14} />
                                <span>Add Variant</span>
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. Pagination Bar */}
      <div className="bg-white px-5 py-3.5 rounded-2xl border border-pink-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-semibold text-gray-600">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-gray-500 font-medium">Rows per page:</span>
            <select
              value={productRecordsPerPage}
              onChange={(e) => {
                setProductRecordsPerPage(Number(e.target.value));
                setProductCurrentPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-pink-200 bg-white text-gray-800 font-bold outline-none cursor-pointer focus:border-[#D81B60] shadow-2xs"
            >
              <option value={15}>15</option>
              <option value={20}>20</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <span className="text-gray-300">|</span>

          <span>
            Showing{' '}
            <strong className="text-gray-900 font-bold">
              {filteredProducts.length === 0 ? 0 : productStartIndex + 1}
            </strong>
            {' - '}
            <strong className="text-gray-900 font-bold">
              {Math.min(productStartIndex + productRecordsPerPage, filteredProducts.length)}
            </strong>
            {' of '}
            <strong className="text-gray-900 font-bold">{filteredProducts.length}</strong> items
          </span>
        </div>

        {/* Page Navigation */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setProductCurrentPage((p) => Math.max(1, p - 1))}
            disabled={productCurrentPage <= 1}
            className={`p-2 rounded-xl border flex items-center justify-center transition-all ${productCurrentPage <= 1
              ? 'border-gray-200 text-gray-300 cursor-not-allowed bg-gray-50'
              : 'border-pink-200 text-[#D81B60] bg-white hover:bg-pink-50 cursor-pointer shadow-2xs'
              }`}
            title="Previous Page"
            aria-label="Previous Page"
          >
            <ChevronLeft size={15} />
          </button>

          {Array.from({ length: totalProductPages }, (_, i) => i + 1)
            .filter((page) => {
              if (totalProductPages <= 5) return true;
              return (
                page === 1 ||
                page === totalProductPages ||
                Math.abs(page - effectiveProductPage) <= 1
              );
            })
            .map((page, idx, arr) => {
              const showEllipsis = idx > 0 && page - arr[idx - 1] > 1;
              return (
                <React.Fragment key={page}>
                  {showEllipsis && <span className="px-1 text-gray-400">...</span>}
                  <button
                    onClick={() => setProductCurrentPage(page)}
                    className={`min-w-[32px] h-8 px-2 rounded-xl font-bold text-xs transition-all ${effectiveProductPage === page
                      ? 'bg-[#D81B60] text-white shadow-xs'
                      : 'bg-white border border-pink-200 text-gray-700 hover:bg-pink-50 cursor-pointer shadow-2xs'
                      }`}
                  >
                    {page}
                  </button>
                </React.Fragment>
              );
            })}

          <button
            onClick={() => setProductCurrentPage((p) => Math.min(totalProductPages, p + 1))}
            disabled={productCurrentPage >= totalProductPages}
            className={`p-2 rounded-xl border flex items-center justify-center transition-all ${productCurrentPage >= totalProductPages
              ? 'border-gray-200 text-gray-300 cursor-not-allowed bg-gray-50'
              : 'border-pink-200 text-[#D81B60] bg-white hover:bg-pink-50 cursor-pointer shadow-2xs'
              }`}
            title="Next Page"
            aria-label="Next Page"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* 5. COMPREHENSIVE PRODUCT DETAILS MODAL (FULL INSPECTOR) */}
      {selectedDetailModalProduct && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedDetailModalProduct(null); }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end overflow-hidden animate-in fade-in"
        >
 <div className="bg-white border-l border-pink-200 shadow-2xl w-full sm:max-w-lg h-full flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-white via-white to-white border-b border-pink-100 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#D81B60] to-[#9E2D5B] text-white flex items-center justify-center shadow-xs shrink-0">
                  <Package size={20} />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg text-gray-900 leading-tight">
                    {selectedDetailModalProduct.name}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium mt-0.5">
                    Product Master Inspector · <span className="font-bold text-gray-700">{selectedDetailModalProduct.brandName || selectedDetailModalProduct.brand || 'Catalog Record'}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const p = selectedDetailModalProduct;
                    setSelectedDetailModalProduct(null);
                    handleOpenEditProduct(p);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#D81B60] hover:bg-[#9E2D5B] text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Edit size={13} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDetailModalProduct(null)}
                  className="w-9 h-9 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-all cursor-pointer"
                  title="Close modal"
                  aria-label="Close modal"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Tab Navigation */}
            <div className="flex items-center gap-1 px-6 pt-3 bg-white border-b border-gray-100 overflow-x-auto shrink-0">
              {[
                { id: 'overview', label: 'Overview & Pricing', icon: Tag },
                { id: 'specs', label: 'Attributes & Specs', icon: SlidersHorizontal },
                { id: 'content', label: 'Description & Guide', icon: FileText },
                { id: 'variants', label: `Variants (${selectedDetailModalProduct.shades?.length || 0})`, icon: Palette },
                { id: 'gallery', label: `Gallery (${(selectedDetailModalProduct.images?.length || 1)})`, icon: ImageIcon }
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeDetailTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveDetailTab(tab.id)}
                    className={`px-4 py-2.5 rounded-t-xl text-xs font-bold transition-all flex items-center gap-1.5 border-b-2 whitespace-nowrap cursor-pointer ${isActive
                      ? 'border-[#D81B60] text-[#D81B60] bg-white'
                      : 'border-transparent text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                      }`}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1 custom-scrollbar">
              {/* TAB 1: OVERVIEW & PRICING */}
              {activeDetailTab === 'overview' && (
                <div className="space-y-6">
                  {/* Quick Highlight Cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white p-3.5 rounded-2xl border border-pink-100 min-w-0">
                      <span className="text-[10.5px] font-bold text-gray-500 block">Category</span>
                      <span className="font-extrabold text-sm text-[#D81B60] block break-words">{selectedDetailModalProduct.category || '—'}</span>
                    </div>
                    <div className="bg-white p-3.5 rounded-2xl border border-pink-100 min-w-0">
                      <span className="text-[10.5px] font-bold text-gray-500 block">Subcategory</span>
                      <span className="font-extrabold text-sm text-gray-900 block break-words">{selectedDetailModalProduct.subcategory || '—'}</span>
                    </div>
                    <div className="bg-white p-3.5 rounded-2xl border border-pink-100 min-w-0">
                      <span className="text-[10.5px] font-bold text-gray-500 block">Brand</span>
                      <span className="font-extrabold text-sm text-gray-900 block break-words">{selectedDetailModalProduct.brandName || brands?.find(b => b.id === selectedDetailModalProduct.brandId)?.name || '—'}</span>
                    </div>
                    <div className="bg-white p-3.5 rounded-2xl border border-pink-100 min-w-0">
                      <span className="text-[10.5px] font-bold text-gray-500 block">Catalog Status</span>
                      <span className={`font-extrabold text-sm block break-words ${selectedDetailModalProduct.enabled !== false ? 'text-emerald-700' : 'text-gray-500'}`}>
                        {selectedDetailModalProduct.enabled !== false ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>

                  {/* 4-Role Pricing Master Table */}
                  <div className="bg-white rounded-2xl border border-pink-200 overflow-hidden shadow-2xs">
                    <div className="bg-white p-3 border-b border-pink-200 flex items-center justify-between">
                      <span className="font-black text-gray-900 uppercase text-[11px] tracking-wide">Multi-Role Pricing & Discount Architecture</span>
                      <span className="text-[10px] font-bold text-gray-500">GST: {selectedDetailModalProduct.gstPercent ?? 18}%</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 text-gray-600 font-bold border-b border-gray-100">
                          <tr>
                            <th className="py-2.5 px-4">User Role</th>
                            <th className="py-2.5 px-4 text-right">Original MRP</th>
                            <th className="py-2.5 px-4 text-right">Final Price</th>
                            <th className="py-2.5 px-4 text-right">Discount (₹)</th>
                            <th className="py-2.5 px-4 text-right">Discount (%)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {[
                            { role: 'General Customer', price: selectedDetailModalProduct.generalPrice ?? selectedDetailModalProduct.mrp, color: 'text-gray-900', bg: 'bg-white' },
                            { role: 'Salon Owner', price: selectedDetailModalProduct.salonPrice ?? selectedDetailModalProduct.mrp, color: 'text-[#D81B60]', bg: 'bg-white' },
                            { role: 'Makeup Artist', price: selectedDetailModalProduct.artistPrice ?? selectedDetailModalProduct.mrp, color: 'text-purple-700', bg: 'bg-purple-50/40' },
                            { role: 'Beautician', price: selectedDetailModalProduct.beauticianPrice ?? selectedDetailModalProduct.mrp, color: 'text-indigo-700', bg: 'bg-indigo-50/40' }
                          ].map((row, rIdx) => {
                            const mrp = Number(selectedDetailModalProduct.mrp || 0);
                            const pr = Number(row.price || 0);
                            const discAmt = mrp > pr ? mrp - pr : 0;
                            const discPct = mrp > 0 && pr < mrp ? Math.round(((mrp - pr) / mrp) * 100) : 0;
                            return (
                              <tr key={rIdx} className={row.bg}>
                                <td className={`py-3 px-4 font-bold ${row.color}`}>{row.role}</td>
                                <td className="py-3 px-4 text-right font-semibold text-gray-500">₹{mrp}</td>
                                <td className={`py-3 px-4 text-right font-black ${row.color}`}>₹{pr}</td>
                                <td className="py-3 px-4 text-right font-semibold text-emerald-700">₹{discAmt}</td>
                                <td className="py-3 px-4 text-right font-bold text-emerald-700">{discPct}% OFF</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ATTRIBUTES & SPECS */}
              {activeDetailTab === 'specs' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <span className="text-gray-500 font-medium block">Barcode:</span>
                      <span className="font-mono font-bold text-gray-900 text-sm">{selectedDetailModalProduct.barcode || '—'}</span>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <span className="text-gray-500 font-medium block">Variant Type:</span>
                      <span className="font-bold text-gray-900 text-sm">{selectedDetailModalProduct.variantType || 'Standard'}</span>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <span className="text-gray-500 font-medium block">Size / Volume:</span>
                      <span className="font-bold text-blue-700 text-sm">{selectedDetailModalProduct.size || '—'}</span>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <span className="text-gray-500 font-medium block">Net Quantity:</span>
                      <span className="font-bold text-indigo-700 text-sm">{selectedDetailModalProduct.netQty || '—'}</span>
                    </div>
                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <span className="text-gray-500 font-medium block">GST Rate:</span>
                      <span className="font-bold text-amber-800 text-sm">{selectedDetailModalProduct.gstPercent ?? 18}%</span>
                    </div>
                  </div>

                  <h5 className="font-black text-gray-900 text-xs uppercase pt-2">Custom Category Attributes:</h5>
                  {selectedDetailModalProduct.attributes && typeof selectedDetailModalProduct.attributes === 'object' && Object.keys(selectedDetailModalProduct.attributes).length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Object.entries(selectedDetailModalProduct.attributes).map(([ak, av]) => (
                        <div key={ak} className="p-2.5 bg-white rounded-xl border border-pink-100 flex justify-between items-center">
                          <span className="text-gray-600 font-semibold capitalize">{ak.replace(/_/g, ' ')}:</span>
                          <span className="font-bold text-gray-900">{String(av)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-400 italic">No custom category attributes specified.</p>
                  )}
                </div>
              )}

              {/* TAB 3: CONTENT & GUIDE */}
              {activeDetailTab === 'content' && (
                <div className="space-y-4 text-xs leading-relaxed">
                  <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-2">
                    <strong className="text-gray-900 font-black uppercase block text-[11px]">Product Description:</strong>
                    <p className="text-gray-700 whitespace-pre-line">{selectedDetailModalProduct.description || 'No description entered.'}</p>
                  </div>

                  {selectedDetailModalProduct.howToUse && (
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-2">
                      <strong className="text-gray-900 font-black uppercase block text-[11px]">How To Use / Application:</strong>
                      <p className="text-gray-700 whitespace-pre-line">{selectedDetailModalProduct.howToUse}</p>
                    </div>
                  )}

                  {selectedDetailModalProduct.highlights && (
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 space-y-2">
                      <strong className="text-gray-900 font-black uppercase block text-[11px]">Product Highlights:</strong>
                      {Array.isArray(selectedDetailModalProduct.highlights) ? (
                        <ul className="list-disc list-inside space-y-1">
                          {selectedDetailModalProduct.highlights.map((h, i) => (
                            <li key={i} className="text-gray-700">{h}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-gray-700 whitespace-pre-line">{selectedDetailModalProduct.highlights}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: VARIANTS */}
              {activeDetailTab === 'variants' && (
                <div className="space-y-4">
                  {selectedDetailModalProduct.shades && Array.isArray(selectedDetailModalProduct.shades) && selectedDetailModalProduct.shades.length > 0 ? (
                    <div className="overflow-x-auto rounded-2xl border border-pink-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-white text-gray-800 font-bold border-b border-pink-200">
                          <tr>
                            <th className="py-2.5 px-3">Variant</th>
                            <th className="py-2.5 px-3">Barcode</th>
                            <th className="py-2.5 px-3">MRP</th>
                            <th className="py-2.5 px-3">Salon</th>
                            <th className="py-2.5 px-3">Artist</th>
                            <th className="py-2.5 px-3">Beautician</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {selectedDetailModalProduct.shades.map((sh, sIdx) => (
                            <tr key={sIdx} className="hover:bg-pink-50/30">
                              <td className="py-2.5 px-3 flex items-center gap-2">
                                {sh.hexColor && (
                                  <span className="w-4 h-4 rounded-full border border-gray-300 shrink-0" style={{ backgroundColor: sh.hexColor }} />
                                )}
                                <span className="font-extrabold text-gray-900">{sh.name}</span>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-gray-600">{sh.barcode || '—'}</td>
                              <td className="py-2.5 px-3 font-bold text-gray-800">₹{sh.mrp || sh.priceOverride || selectedDetailModalProduct.mrp}</td>
                              <td className="py-2.5 px-3 font-bold text-[#D81B60]">₹{sh.salonPrice || selectedDetailModalProduct.salonPrice}</td>
                              <td className="py-2.5 px-3 font-bold text-purple-700">₹{sh.artistPrice || selectedDetailModalProduct.artistPrice}</td>
                              <td className="py-2.5 px-3 font-bold text-indigo-700">₹{sh.beauticianPrice || selectedDetailModalProduct.beauticianPrice}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-gray-400 italic text-center py-6">No variant shades recorded for this product.</p>
                  )}
                </div>
              )}

              {/* TAB 5: GALLERY */}
              {activeDetailTab === 'gallery' && (
                <div className="space-y-4">
                  {selectedDetailModalProduct.images && Array.isArray(selectedDetailModalProduct.images) && selectedDetailModalProduct.images.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {selectedDetailModalProduct.images.map((imgUrl, gIdx) => (
                        <div
                          key={gIdx}
                          onClick={() => setActiveImagePreview(imgUrl)}
                          className="h-44 rounded-2xl overflow-hidden border border-pink-200 bg-white hover:border-[#D81B60] transition-all cursor-pointer group shadow-2xs"
                        >
                          <img src={imgUrl} alt={`Gallery ${gIdx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-400 italic text-center py-6">No product gallery images uploaded.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. LIGHTBOX IMAGE PREVIEW MODAL */}
      {activeImagePreview && (
        <div
          onClick={() => setActiveImagePreview(null)}
          className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex justify-end cursor-pointer animate-in fade-in"
        >
 <div className="relative w-full sm:max-w-md h-full bg-white border-l border-pink-100 shadow-2xl p-5 flex flex-col justify-center cursor-default" onClick={(e) => e.stopPropagation()}>
            <img src={activeImagePreview} alt="Full Preview" className="w-full h-auto max-h-[82vh] object-contain rounded-2xl" />
            <button
              type="button"
              onClick={() => setActiveImagePreview(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
              title="Close image preview"
              aria-label="Close image preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* 7. BULK DELETE CONFIRMATION MODAL */}
      {canDeleteProduct && isBulkDeleteModalOpen && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setIsBulkDeleteModalOpen(false); }}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex justify-end animate-fade-in"
        >
 <div className="bg-white border-l border-pink-100 shadow-2xl w-full sm:max-w-md h-full p-6 relative overflow-y-auto flex flex-col justify-between">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-pink-100/70">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs border border-rose-100">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-gray-900 tracking-wide">
                    Delete {selectedProductIds.size} Products in Bulk?
                  </h3>
                  <span className="text-[11px] text-gray-400 font-medium block">
                    Permanent deletion from database & user mobile app
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => {
                  if (isBulkDeleting) return;
                  setIsBulkDeleteModalOpen(false);
                }}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Warning Box */}
            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-extrabold block mb-0.5">Warning: Irreversible Database Action</strong>
                <span>
                  Deleting these <strong>{selectedProductIds.size} products</strong> will permanently delete their records from the database, purge all associated media from storage, and instantly remove them from the Customer Mobile App, bags, and favorites.
                </span>
              </div>
            </div>

            {bulkDeleteError && (
              <div className="mb-4 p-3 bg-red-100 border border-red-300 text-red-800 rounded-xl text-xs font-semibold">
                {bulkDeleteError}
              </div>
            )}

            {/* Selected Products Scrollable Preview List */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-gray-700 uppercase tracking-wider">
                  Selected Products ({selectedProductIds.size})
                </span>
                <span className="text-[11px] text-gray-400">
                  Showing first {Math.min(selectedProductIds.size, 10)} items
                </span>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-gray-50 rounded-xl border border-gray-100 custom-scrollbar">
                {Array.from(selectedProductIds).slice(0, 10).map((pid) => {
                  const prod = (products || []).find(p => p.id === pid) || (filteredProducts || []).find(p => p.id === pid);
                  const pImg = prod?.imageUrl || prod?.image;
                  return (
                    <div key={pid} className="flex items-center gap-2.5 p-2 bg-white rounded-lg border border-gray-100">
                      <div className="w-8 h-8 rounded-md bg-gray-100 border border-pink-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {pImg ? (
                          <img src={pImg} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Package size={14} className="text-gray-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {prod?.name || pid}
                        </p>
                        <span className="text-[10px] text-gray-500 font-medium">
                          {prod?.brandName || prod?.brand || 'Brand'} • {prod?.category || 'Category'} • ₹{prod?.mrp || 0}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {selectedProductIds.size > 10 && (
                  <p className="text-[11px] text-center text-gray-500 font-bold py-1">
                    + {selectedProductIds.size - 10} more products
                  </p>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-100">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setIsBulkDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={handleExecuteBulkDelete}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-700 hover:to-rose-800 text-white text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isBulkDeleting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Deleting {selectedProductIds.size} Products...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Confirm Permanent Bulk Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. UNIVERSAL IMAGE MANAGER MODAL (Crop, Google Images, Dropzone, WebP) */}
      {imageModalTarget && (
        <ImageManagerModal
          isOpen={Boolean(imageModalTarget)}
          onClose={() => setImageModalTarget(null)}
          currentImageUrl={imageModalTarget.currentUrl || ''}
          title={imageModalTarget.title || 'Manage Image'}
          entityName={imageModalTarget.entityName || ''}
          folder="products"
          filenamePrefix={imageModalTarget.prefix || 'prod'}
          defaultSearchQuery={imageModalTarget.searchQuery || ''}
          onSave={(newUrl) => {
            if (imageModalTarget.type === 'variant') {
              handleApplyImageUrlToVariant(newUrl, imageModalTarget.sIdx);
            } else if (imageModalTarget.type === 'product') {
              const updateFn = updateProduct || adminCtx?.updateProduct;
              if (typeof updateFn === 'function') {
                const prod = imageModalTarget.product;
                const curImages = Array.isArray(prod?.images) ? prod.images : (prod?.imageUrl ? [prod.imageUrl] : []);
                const newImages = [newUrl, ...curImages.filter(u => u !== newUrl)];
                updateFn(prod.id, {
                  image: newUrl,
                  imageUrl: newUrl,
                  images: newImages
                });
                setBulkToastMessage(`Photo for "${prod.name}" updated!`);
                setTimeout(() => setBulkToastMessage(null), 3500);
              }
            }
            setImageModalTarget(null);
          }}
        />
      )}
    </div>
  );
}

