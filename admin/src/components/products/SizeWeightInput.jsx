import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';
import { SIZE_UNIT_GROUPS, parseSizeWeight, formatSizeWeight } from '../../utils/sizeWeightUtils';

/**
 * Compact structured Size / Weight input for Bulk Product Entry table.
 * Renders: [ Numeric Value ] [ Unit Dropdown ▼ ] (+ inline Custom Unit input when 'custom' is active).
 * Uses a Portal for the dropdown menu so it is never clipped by table overflow containers.
 */
export default function SizeWeightInput({
  id,
  value = '',
  sizeValue = '',
  sizeUnit = '',
  customSizeUnit = '',
  onChangeStructured,
  onKeyDown
}) {
  const parsed = useMemo(
    () => parseSizeWeight(value, sizeValue, sizeUnit, customSizeUnit),
    [value, sizeValue, sizeUnit, customSizeUnit]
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
    SIZE_UNIT_GROUPS.forEach((g) => {
      g.units.forEach((u) => {
        items.push({ ...u, group: g.group });
      });
    });
    return items;
  }, []);

  const emitChange = useCallback(
    (nextVal, nextUnit, nextCustom) => {
      const cleanVal = nextVal !== undefined ? String(nextVal) : parsed.size_value;
      const cleanUnit = nextUnit !== undefined ? String(nextUnit) : parsed.size_unit;
      const cleanCustom = nextCustom !== undefined ? String(nextCustom) : parsed.custom_size_unit;
      const formatted = formatSizeWeight({
        size_value: cleanVal,
        size_unit: cleanUnit,
        custom_size_unit: cleanCustom
      });
      onChangeStructured?.({
        size_value: cleanVal,
        size_unit: cleanUnit,
        custom_size_unit: cleanCustom,
        size: formatted
      });
    },
    [parsed.size_value, parsed.size_unit, parsed.custom_size_unit, onChangeStructured]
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
    // Allow clearing or valid integer/decimal numeric input
    if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
      emitChange(raw, parsed.size_unit, parsed.custom_size_unit);
    }
  };

  const handleNumericPaste = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (!pasted) return;
    // If pasted string contains a unit (e.g. "5.6 ml", "30 g", "100 ML", "2 pcs"), parse both
    if (/[a-zA-Z]/.test(pasted)) {
      e.preventDefault();
      const res = parseSizeWeight(pasted);
      emitChange(res.size_value, res.size_unit, res.custom_size_unit);
    }
  };

  const handleSelectUnit = (unitId) => {
    setIsOpen(false);
    if (unitId === 'custom') {
      emitChange(parsed.size_value, 'custom', parsed.custom_size_unit);
      setTimeout(() => customInputRef.current?.focus(), 20);
    } else {
      emitChange(parsed.size_value, unitId, '');
    }
  };

  const handleClearUnit = (e) => {
    e.stopPropagation();
    setIsOpen(false);
    emitChange(parsed.size_value, '', '');
  };

  const handleTriggerKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        const curIdx = flatOptions.findIndex((o) => o.id === parsed.size_unit);
        setHighlightedIdx(curIdx >= 0 ? curIdx : 0);
      } else if (e.key === 'Enter' && highlightedIdx >= 0 && flatOptions[highlightedIdx]) {
        handleSelectUnit(flatOptions[highlightedIdx].id);
      } else if (e.key === 'ArrowDown') {
        setHighlightedIdx((prev) => (prev + 1) % flatOptions.length);
      }
    } else if (e.key === 'ArrowUp' && isOpen) {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const selectedUnitLabel =
    parsed.size_unit === 'custom'
      ? 'Custom'
      : parsed.size_unit || 'Unit';

  return (
    <div ref={containerRef} className="flex items-center gap-1 w-full min-w-[185px]">
      {/* Numeric Value Input */}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        data-no-uppercase="true"
        value={parsed.size_value}
        onChange={handleNumericChange}
        onPaste={handleNumericPaste}
        onKeyDown={onKeyDown}
        placeholder="e.g. 5.6"
        aria-label="Size or weight value"
        className="w-[68px] shrink-0 h-9 px-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 text-right outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-100 placeholder:text-slate-400 placeholder:font-normal"
      />

      {/* Unit Dropdown Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          const curIdx = flatOptions.findIndex((o) => o.id === parsed.size_unit);
          setHighlightedIdx(curIdx >= 0 ? curIdx : 0);
        }}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select size unit"
        className={`h-9 px-2 rounded-lg border text-xs font-bold flex items-center justify-between gap-1 transition-colors cursor-pointer shrink-0 min-w-[72px] ${
          isOpen
            ? 'border-pink-500 ring-2 ring-pink-100 bg-pink-50/40 text-pink-800'
            : parsed.size_unit
              ? 'border-slate-300 bg-slate-50 text-slate-800 hover:border-pink-300'
              : 'border-slate-300 bg-white text-slate-400 hover:border-pink-300'
        }`}
      >
        <span className="truncate">{selectedUnitLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-pink-600' : 'text-slate-400'}`} />
      </button>

      {/* Inline Custom Unit Input when Custom Unit is selected */}
      {parsed.size_unit === 'custom' && (
        <input
          ref={customInputRef}
          type="text"
          data-no-uppercase="true"
          value={parsed.custom_size_unit}
          onChange={(e) => emitChange(parsed.size_value, 'custom', e.target.value)}
          placeholder="unit"
          aria-label="Custom size unit"
          className="w-[68px] shrink-0 h-9 px-2 bg-pink-50/40 border border-pink-300 rounded-lg text-xs font-bold text-pink-900 outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-100 placeholder:text-pink-400"
        />
      )}

      {/* Portal Dropdown Menu (never clipped by table overflow) */}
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
            {parsed.size_unit && (
              <button
                type="button"
                onClick={handleClearUnit}
                className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-1.5 border-b border-slate-100 mb-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                Clear unit
              </button>
            )}

            {SIZE_UNIT_GROUPS.map((group) => (
              <div key={group.group} className="mb-1 last:mb-0">
                <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-pink-700 bg-pink-50/60">
                  {group.group}
                </div>
                {group.units.map((u) => {
                  const flatIndex = flatOptions.findIndex((o) => o.id === u.id);
                  const isSelected = parsed.size_unit === u.id;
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
