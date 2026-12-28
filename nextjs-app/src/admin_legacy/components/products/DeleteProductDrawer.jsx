import React from 'react';
import { AlertCircle, Loader2, Trash2, X } from 'lucide-react';

export const DeleteProductDrawer = ({
  isOpen,
  productToDelete,
  deleteModeChoice,
  setDeleteModeChoice,
  selectedVariantToDelete,
  setSelectedVariantToDelete,
  isDeletingProduct,
  onClose,
  onConfirm,
}) => {
  if (!isOpen || !productToDelete) return null;

  const hasVariants = productToDelete.shades && Array.isArray(productToDelete.shades) && productToDelete.shades.length > 0;
  const targetImage = deleteModeChoice === 'variant' && selectedVariantToDelete?.image
    ? selectedVariantToDelete.image
    : (productToDelete.image || '');
  const targetName = deleteModeChoice === 'variant' && selectedVariantToDelete
    ? `${productToDelete.name} — ${selectedVariantToDelete.name}`
    : productToDelete.name;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex justify-end animate-fade-in">
      <div className="bg-white h-full overflow-y-auto rounded-none border-l border-pink-100 shadow-2xl w-full max-w-md p-6 relative overflow-hidden">
        <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-pink-100/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold shadow-2xs border border-rose-100">
              <Trash2 size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-gray-900 tracking-wide uppercase">
                {deleteModeChoice === 'variant' ? 'Delete this variant?' : 'Delete this product?'}
              </h3>
              <span className="text-[11px] text-gray-400 font-medium block">
                Permanent deletion from catalog &amp; user mobile app
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isDeletingProduct) return;
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-pink-100 text-gray-500 hover:text-[#D81B60] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-pink-100/80 flex items-center gap-3.5 mb-4">
          <div className="w-16 h-16 rounded-xl overflow-hidden bg-white border border-pink-200 shrink-0 shadow-2xs">
            <img
              src={targetImage}
              alt={targetName}
              className="w-full h-full object-cover"
              onLoad={(e) => { e.currentTarget.style.display = ''; }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[10px] font-black uppercase text-[#D81B60] tracking-wider block">
              {productToDelete.brandName || 'Brand Item'}
            </span>
            <h4 className="font-extrabold text-xs text-gray-900 truncate mt-0.5">
              {targetName}
            </h4>
            <div className="flex items-center gap-2 mt-1 text-[10.5px] text-gray-500">
              {productToDelete.barcode && (
                <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-pink-100 text-gray-700">
                  {productToDelete.barcode}
                </span>
              )}
              <span className="font-bold text-gray-900">
                ₹{deleteModeChoice === 'variant' && selectedVariantToDelete?.mrp ? selectedVariantToDelete.mrp : (productToDelete.mrp ?? 0)}
              </span>
            </div>
          </div>
        </div>

        {hasVariants && (
          <div className="mb-4 space-y-2 p-3 rounded-2xl bg-gray-50 border border-gray-200/70">
            <label className="text-[11px] font-black uppercase tracking-wider text-gray-700 block">
              Deletion Scope:
            </label>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 p-2 rounded-xl bg-white border border-gray-200 cursor-pointer hover:border-pink-300 transition-colors">
                <input
                  type="radio"
                  name="deleteModeChoice"
                  value="full"
                  checked={deleteModeChoice === 'full'}
                  onChange={() => setDeleteModeChoice('full')}
                  className="accent-[#D81B60]"
                />
                <span className="text-xs font-bold text-gray-900">
                  Delete entire product family ({productToDelete.shades.length} variants)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-xl bg-white border border-gray-200 cursor-pointer hover:border-pink-300 transition-colors">
                <input
                  type="radio"
                  name="deleteModeChoice"
                  value="variant"
                  checked={deleteModeChoice === 'variant'}
                  onChange={() => setDeleteModeChoice('variant')}
                  className="accent-[#D81B60]"
                />
                <span className="text-xs font-bold text-gray-900">
                  Delete only a specific variant
                </span>
              </label>
            </div>

            {deleteModeChoice === 'variant' && (
              <div className="mt-2 pt-2 border-t border-gray-200">
                <label className="text-[10.5px] font-bold text-gray-600 block mb-1">
                  Select variant to remove:
                </label>
                <select
                  value={selectedVariantToDelete?.id || selectedVariantToDelete?.name || ''}
                  onChange={(e) => {
                    const found = productToDelete.shades.find(s => (s.id || s.name) === e.target.value);
                    if (found) setSelectedVariantToDelete(found);
                  }}
                  className="w-full p-2 bg-white rounded-xl border border-gray-300 text-xs font-medium text-gray-900 outline-none focus:border-[#D81B60]"
                >
                  {productToDelete.shades.map((s, idx) => (
                    <option key={s.id || idx} value={s.id || s.name}>
                      {s.name} {s.code ? `(${s.code})` : ''} - ₹{s.mrp || productToDelete.mrp}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium mb-5 space-y-1">
          <div className="font-bold flex items-center gap-1.5 text-rose-900">
            <AlertCircle size={13} />
            <span>Permanent Deletion Warning</span>
          </div>
          <p>
            {deleteModeChoice === 'full'
              ? 'This will immediately purge this product and all associated images stored in cloud storage. The item will disappear from user search, categories, and catalogs immediately.'
              : 'This variant will be permanently removed from this product and its dedicated image files will be purged from storage.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isDeletingProduct}
            onClick={onClose}
            className="w-1/2 bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 rounded-xl font-bold transition-all text-xs cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeletingProduct}
            onClick={onConfirm}
            className="w-1/2 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold shadow-sm hover:shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-1.5 cursor-pointer text-xs disabled:opacity-50"
          >
            {isDeletingProduct ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 size={14} />
                <span>Yes, Delete</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
