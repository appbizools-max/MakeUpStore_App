import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';
import { NET_QUANTITY_UNIT_GROUPS, parseNetQuantity, formatNetQuantity } from '../../utils/sizeWeightUtils';

/**
 * Structured Net Quantity Input:
 * [ Numeric Value ] [ Unit Dropdown (PCS, KG, G, L, ML, Box, Pack, Set, Pair, Dozen, Custom Unit) ]
 * + inline Custom Unit input when 'custom' is active.
 */
export default function NetQuantityInput({
  id,
  value = '',
  netQtyValue = '',
  netQtyUnit = '',
  customNetQtyUnit = '',
  onChangeStructured
}) {
  const parsed = useMemo(
    () => parseNetQuantity(value, netQtyValue, netQtyUnit, customNetQtyUnit),
    [value, netQtyValue, netQtyUnit, customNetQtyUnit]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 170 });

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const customInputRef = useRef(null);

  const flatOptions = useMemo(() => {
    const items = [];
    NET_QUANTITY_UNIT_GROUPS.forEach((g) => {
      g.units.forEach((u) => {
        items.push({ ...u, group: g.group });
      });
    });
    return items;
  }, []);

  const emitChange = useCallback(
    (nextVal, nextUnit, nextCustom) => {
      const cleanVal = nextVal !== undefined ? String(nextVal) : parsed.net_qty_value;
      const cleanUnit = nextUnit !== undefined ? String(nextUnit) : parsed.net_qty_unit;
      const cleanCustom = nextCustom !== undefined ? String(nextCustom) : parsed.custom_net_qty_unit;
      const formatted = formatNetQuantity({
        net_qty_value: cleanVal,
        net_qty_unit: cleanUnit,
        custom_net_qty_unit: cleanCustom
      });
      onChangeStructured?.({
        net_qty_value: cleanVal,
        net_qty_unit: cleanUnit,
        custom_net_qty_unit: cleanCustom,
        netQty: formatted
      });
    },
    [parsed.net_qty_value, parsed.net_qty_unit, parsed.custom_net_qty_unit, onChangeStructured]
  );

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const estimatedHeight = 290;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    setMenuPos({
      top: openUpward ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - 190),
      width: Math.max(172, rect.width + 64)
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();

    const handleClickOutside = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    const handleScrollOrResize = () => updateMenuPosition();

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updateMenuPosition]);

  const handleNumericChange = (e) => {
    const raw = e.target.value;
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      emitChange(raw, parsed.net_qty_unit, parsed.custom_net_qty_unit);
    }
  };

  const handleNumericPaste = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (!pasted) return;
    if (/[a-zA-Z]/.test(pasted)) {
      e.preventDefault();
      const res = parseNetQuantity(pasted);
      emitChange(res.net_qty_value, res.net_qty_unit, res.custom_net_qty_unit);
    }
  };

  const handleSelectUnit = (unitId) => {
    setIsOpen(false);
    if (unitId === 'custom') {
      emitChange(parsed.net_qty_value, 'custom', parsed.custom_net_qty_unit);
      setTimeout(() => customInputRef.current?.focus(), 20);
    } else {
      emitChange(parsed.net_qty_value, unitId, '');
    }
  };

  const handleClearUnit = (e) => {
    e.stopPropagation();
    setIsOpen(false);
    emitChange(parsed.net_qty_value, '', '');
  };

  const selectedUnitLabel =
    parsed.net_qty_unit === 'custom'
      ? parsed.custom_net_qty_unit || 'Custom'
      : parsed.net_qty_unit || 'Unit';

  return (
    <div ref={containerRef} className="flex items-center gap-1.5 w-full">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={parsed.net_qty_value}
        onChange={handleNumericChange}
        onPaste={handleNumericPaste}
        placeholder="e.g. 1"
        aria-label="Net quantity numeric value"
        className="w-[70px] shrink-0 h-9 px-2 bg-white border border-pink-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-[#D81B60] focus:ring-2 focus:ring-pink-100 placeholder:text-slate-400"
      />

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select net quantity unit"
        className={`flex-1 min-w-[78px] h-9 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-1 cursor-pointer transition-all ${
          isOpen
            ? 'bg-pink-50 border-pink-500 text-pink-700 ring-2 ring-pink-100'
            : parsed.net_qty_unit
              ? 'bg-white border-pink-200 text-slate-800 hover:border-pink-400'
              : 'bg-slate-50 border-pink-200 text-slate-500 hover:border-pink-300'
        }`}
      >
        <span className="truncate">{selectedUnitLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-pink-600' : 'text-slate-400'}`} />
      </button>

      {parsed.net_qty_unit === 'custom' && (
        <input
          ref={customInputRef}
          type="text"
          data-no-uppercase="true"
          value={parsed.custom_net_qty_unit}
          onChange={(e) => emitChange(parsed.net_qty_value, 'custom', e.target.value)}
          placeholder="unit"
          aria-label="Custom net quantity unit"
          className="w-[72px] shrink-0 h-9 px-2 bg-pink-50/40 border border-pink-300 rounded-xl text-xs font-bold text-pink-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-100 placeholder:text-pink-400"
        />
      )}

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              zIndex: 9999
            }}
            className="bg-white border border-pink-200 rounded-xl shadow-xl py-1.5 max-h-[290px] overflow-y-auto"
          >
            {parsed.net_qty_unit && (
              <button
                type="button"
                onClick={handleClearUnit}
                className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 border-b border-slate-100 mb-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                Clear unit
              </button>
            )}

            {NET_QUANTITY_UNIT_GROUPS.map((group) => (
              <div key={group.group} className="mb-1 last:mb-0">
                <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-pink-700 bg-pink-50/60">
                  {group.group}
                </div>
                {group.units.map((u) => {
                  const flatIndex = flatOptions.findIndex((o) => o.id === u.id);
                  const isSelected = parsed.net_qty_unit === u.id;
                  const isHighlighted = flatIndex === highlightedIdx;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIdx(flatIndex)}
                      onClick={() => handleSelectUnit(u.id)}
                      className={`w-full px-3 py-1.5 text-left text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-pink-50 text-pink-700'
                          : isHighlighted
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{u.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-pink-600" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
