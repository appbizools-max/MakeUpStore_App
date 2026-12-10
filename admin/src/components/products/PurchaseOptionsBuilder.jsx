import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Globe, RotateCcw, Calculator } from 'lucide-react';
import {
  BASE_SELLING_UNITS,
  PURCHASE_OPTION_PRESETS,
  CHANNEL_OPTIONS,
  normalizePurchaseOption,
  calculateOptionTotalPrice
} from '../../utils/purchaseOptionsEngine';

export default function PurchaseOptionsBuilder({
  channelVisibility = 'both',
  onChangeChannelVisibility,
  purchaseOptions = [],
  onChangePurchaseOptions,
  defaultB2cPrice = 0,
  defaultB2bPrice = 0
}) {
  const [selectedPreset, setSelectedPreset] = useState('single_piece');
  const [baseUnitType, setBaseUnitType] = useState(() => purchaseOptions?.[0]?.baseUnitType || 'Piece');
  const [baseB2cUnitPrice, setBaseB2cUnitPrice] = useState(() => Number(defaultB2cPrice || 0));
  const [baseB2bUnitPrice, setBaseB2bUnitPrice] = useState(() => Number(defaultB2bPrice || defaultB2cPrice || 0));
  const [customUnitsPerPack, setCustomUnitsPerPack] = useState(1);

  // Sync base unit prices when product MRP/role prices change and user hasn't customized them separately
  useEffect(() => {
    const nextB2c = Number(defaultB2cPrice || 0);
    const nextB2b = Number(defaultB2bPrice || defaultB2cPrice || 0);
    setBaseB2cUnitPrice(nextB2c);
    setBaseB2bUnitPrice(nextB2b);
  }, [defaultB2cPrice, defaultB2bPrice]);

  const recalculateNonOverriddenOptions = (optionsList, nextB2cUnit, nextB2bUnit, nextBaseUnit = baseUnitType) => {
    return (optionsList || []).map((opt) => {
      const qty = Math.max(1, Number(opt.quantityIncluded || 1));
      return {
        ...opt,
        baseUnitType: nextBaseUnit,
        b2cPrice: opt.b2cPriceOverridden ? opt.b2cPrice : calculateOptionTotalPrice(nextB2cUnit, qty),
        b2bPrice: opt.b2bPriceOverridden ? opt.b2bPrice : calculateOptionTotalPrice(nextB2bUnit, qty)
      };
    });
  };

  const handleBaseB2cChange = (val) => {
    const num = Math.max(0, Number(val || 0));
    setBaseB2cUnitPrice(num);
    if (purchaseOptions && purchaseOptions.length > 0) {
      onChangePurchaseOptions(recalculateNonOverriddenOptions(purchaseOptions, num, baseB2bUnitPrice));
    }
  };

  const handleBaseB2bChange = (val) => {
    const num = Math.max(0, Number(val || 0));
    setBaseB2bUnitPrice(num);
    if (purchaseOptions && purchaseOptions.length > 0) {
      onChangePurchaseOptions(recalculateNonOverriddenOptions(purchaseOptions, baseB2cUnitPrice, num));
    }
  };

  const handlePresetChange = (presetId) => {
    setSelectedPreset(presetId);
    const preset = PURCHASE_OPTION_PRESETS.find((p) => p.id === presetId);
    if (preset) {
      setCustomUnitsPerPack(preset.qty);
    }
  };

  const handleAddOption = () => {
    const preset = PURCHASE_OPTION_PRESETS.find((p) => p.id === selectedPreset) || PURCHASE_OPTION_PRESETS[0];
    const unitsCount = Math.max(1, Number(customUnitsPerPack || preset.qty || 1));
    const optName =
      unitsCount !== preset.qty && preset.unit !== 'Piece'
        ? `${preset.unit} of ${unitsCount}`
        : unitsCount !== preset.qty && preset.unit === 'Piece'
          ? `Pack of ${unitsCount}`
          : preset.label;

    const newOpt = normalizePurchaseOption({
      id: `po_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      optionType: preset.id,
      optionName: optName,
      quantityIncluded: unitsCount,
      unit: preset.unit || baseUnitType,
      baseUnitType,
      b2cPrice: calculateOptionTotalPrice(baseB2cUnitPrice, unitsCount),
      b2bPrice: calculateOptionTotalPrice(baseB2bUnitPrice, unitsCount),
      b2cPriceOverridden: false,
      b2bPriceOverridden: false,
      channelAvailability: channelVisibility,
      minPurchaseQty: 1,
      qtyMultiple: 1
    });
    onChangePurchaseOptions([...(purchaseOptions || []), newOpt]);
  };

  const handleUpdateOption = (idx, field, value) => {
    const next = (purchaseOptions || []).map((o, i) => {
      if (i !== idx) return o;
      if (field === 'quantityIncluded') {
        const nextQty = Math.max(1, Number(value || 1));
        return {
          ...o,
          quantityIncluded: nextQty,
          b2cPrice: o.b2cPriceOverridden ? o.b2cPrice : calculateOptionTotalPrice(baseB2cUnitPrice, nextQty),
          b2bPrice: o.b2bPriceOverridden ? o.b2bPrice : calculateOptionTotalPrice(baseB2bUnitPrice, nextQty)
        };
      }
      if (field === 'b2cPrice') {
        return {
          ...o,
          b2cPrice: Math.max(0, Number(value || 0)),
          b2cPriceOverridden: true
        };
      }
      if (field === 'b2bPrice') {
        return {
          ...o,
          b2bPrice: Math.max(0, Number(value || 0)),
          b2bPriceOverridden: true
        };
      }
      return { ...o, [field]: value };
    });
    onChangePurchaseOptions(next);
  };

  const handleResetOptionPrice = (idx, priceType) => {
    const next = (purchaseOptions || []).map((o, i) => {
      if (i !== idx) return o;
      const qty = Math.max(1, Number(o.quantityIncluded || 1));
      if (priceType === 'b2c') {
        return {
          ...o,
          b2cPriceOverridden: false,
          b2cPrice: calculateOptionTotalPrice(baseB2cUnitPrice, qty)
        };
      }
      return {
        ...o,
        b2bPriceOverridden: false,
        b2bPrice: calculateOptionTotalPrice(baseB2bUnitPrice, qty)
      };
    });
    onChangePurchaseOptions(next);
  };

  const handleRecalculateAll = () => {
    const next = (purchaseOptions || []).map((o) => {
      const qty = Math.max(1, Number(o.quantityIncluded || 1));
      return {
        ...o,
        baseUnitType,
        b2cPriceOverridden: false,
        b2bPriceOverridden: false,
        b2cPrice: calculateOptionTotalPrice(baseB2cUnitPrice, qty),
        b2bPrice: calculateOptionTotalPrice(baseB2bUnitPrice, qty)
      };
    });
    onChangePurchaseOptions(next);
  };

  const handleRemoveOption = (idx) => {
    onChangePurchaseOptions((purchaseOptions || []).filter((_, i) => i !== idx));
  };

  return (
    <div className="bg-white rounded-2xl border border-pink-100 p-5 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-pink-100 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
            <Globe size={16} className="text-[#D81B60]" />
            Channel Availability &amp; Automatic Quantity-Based Pricing
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Select Piece/Pack/Box/Carton, set base unit price &amp; units per pack/box to auto-calculate selling prices (with per-option override).
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#FFF5F8] p-1 rounded-xl border border-pink-100">
          {CHANNEL_OPTIONS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onChangeChannelVisibility(ch.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                channelVisibility === ch.id
                  ? 'bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white shadow-2xs'
                  : 'text-gray-600 hover:text-[#D81B60]'
              }`}
            >
              {ch.id === 'both' ? 'Both B2B & B2C' : ch.id === 'b2b' ? 'B2B Only' : 'B2C Only'}
            </button>
          ))}
        </div>
      </div>

      {/* Automatic Base Unit Pricing Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-[#FFF8FA] p-3.5 rounded-xl border border-pink-100 text-xs">
        <div>
          <label className="block font-bold text-gray-700 mb-1">Base Selling Unit</label>
          <select
            value={baseUnitType}
            onChange={(e) => setBaseUnitType(e.target.value)}
            className="w-full border border-pink-200 rounded-xl px-2.5 py-2 bg-white font-bold text-gray-900 outline-none focus:border-[#D81B60]"
          >
            {BASE_SELLING_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-gray-700 mb-1">Base B2C Unit Price (₹)</label>
          <input
            type="number"
            min={0}
            value={baseB2cUnitPrice}
            onChange={(e) => handleBaseB2cChange(e.target.value)}
            className="w-full border border-pink-200 rounded-xl px-2.5 py-2 bg-white font-bold text-gray-900 outline-none focus:border-[#D81B60]"
          />
        </div>

        <div>
          <label className="block font-bold text-[#D81B60] mb-1">Base B2B Unit Price (₹)</label>
          <input
            type="number"
            min={0}
            value={baseB2bUnitPrice}
            onChange={(e) => handleBaseB2bChange(e.target.value)}
            className="w-full border border-pink-200 rounded-xl px-2.5 py-2 bg-white font-bold text-[#D81B60] outline-none focus:border-[#D81B60]"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={handleRecalculateAll}
            disabled={!purchaseOptions || purchaseOptions.length === 0}
            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-pink-50 text-[#D81B60] border border-pink-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
            title="Recalculate all options from Base Unit Price × Units"
          >
            <Calculator size={14} />
            <span>Auto-Calculate All</span>
          </button>
        </div>
      </div>

      {/* Add Selling Option Bar */}
      <div className="flex flex-wrap items-end gap-2.5 text-xs">
        <div>
          <label className="block font-bold text-gray-600 mb-1 text-[11px]">Selling Format</label>
          <select
            value={selectedPreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            className="border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
          >
            {PURCHASE_OPTION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({p.qty} {p.unit})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-bold text-gray-600 mb-1 text-[11px]">Units per Pack / Box</label>
          <input
            type="number"
            min={1}
            value={customUnitsPerPack}
            onChange={(e) => setCustomUnitsPerPack(Math.max(1, Number(e.target.value || 1)))}
            className="w-28 border border-pink-100 rounded-xl px-3 py-2 bg-white font-bold text-center"
          />
        </div>

        <button
          type="button"
          onClick={handleAddOption}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <Plus size={14} /> Add Selling Option (Auto: ₹{calculateOptionTotalPrice(baseB2cUnitPrice, customUnitsPerPack)})
        </button>
      </div>

      {purchaseOptions && purchaseOptions.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-pink-100">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2 px-3">Option Name</th>
                <th className="py-2 px-3">Units Included</th>
                <th className="py-2 px-3">Unit</th>
                <th className="py-2 px-3">B2C Total (₹)</th>
                <th className="py-2 px-3">B2B Total (₹)</th>
                <th className="py-2 px-3">Channel</th>
                <th className="py-2 px-3">Min Qty</th>
                <th className="py-2 px-3">Multiple</th>
                <th className="py-2 px-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-100/60">
              {purchaseOptions.map((opt, idx) => {
                const qty = Math.max(1, Number(opt.quantityIncluded || 1));
                const autoB2c = calculateOptionTotalPrice(baseB2cUnitPrice, qty);
                const autoB2b = calculateOptionTotalPrice(baseB2bUnitPrice, qty);
                return (
                  <tr key={opt.id || idx}>
                    <td className="p-2">
                      <input
                        type="text"
                        value={opt.optionName}
                        onChange={(e) => handleUpdateOption(idx, 'optionName', e.target.value)}
                        className="w-32 border border-pink-100 rounded-lg px-2 py-1 font-semibold"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        value={opt.quantityIncluded}
                        onChange={(e) => handleUpdateOption(idx, 'quantityIncluded', Number(e.target.value) || 1)}
                        className="w-16 border border-pink-100 rounded-lg px-2 py-1 text-center font-bold"
                      />
                    </td>
                    <td className="p-2">
                      <select
                        value={BASE_SELLING_UNITS.includes(opt.unit) ? opt.unit : 'Custom'}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val !== 'Custom') handleUpdateOption(idx, 'unit', val);
                        }}
                        className="w-24 border border-pink-100 rounded-lg px-2 py-1 bg-white font-semibold"
                      >
                        {BASE_SELLING_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                        {!BASE_SELLING_UNITS.includes(opt.unit) && (
                          <option value="Custom">{opt.unit || 'Unit'}</option>
                        )}
                      </select>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={opt.b2cPrice}
                          onChange={(e) => handleUpdateOption(idx, 'b2cPrice', Number(e.target.value) || 0)}
                          className={`w-24 border rounded-lg px-2 py-1 font-bold ${
                            opt.b2cPriceOverridden
                              ? 'border-amber-300 bg-amber-50/40 text-amber-900'
                              : 'border-pink-100 bg-white text-gray-900'
                          }`}
                        />
                        {opt.b2cPriceOverridden && (
                          <button
                            type="button"
                            onClick={() => handleResetOptionPrice(idx, 'b2c')}
                            className="p-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer"
                            title={`Overridden (Auto: ₹${autoB2c}). Click to reset to auto.`}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 block mt-0.5">
                        {opt.b2cPriceOverridden ? `Override (Auto ₹${autoB2c})` : `Auto (${qty} × ₹${baseB2cUnitPrice})`}
                      </span>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          value={opt.b2bPrice}
                          onChange={(e) => handleUpdateOption(idx, 'b2bPrice', Number(e.target.value) || 0)}
                          className={`w-24 border rounded-lg px-2 py-1 font-bold ${
                            opt.b2bPriceOverridden
                              ? 'border-amber-300 bg-amber-50/40 text-amber-900'
                              : 'border-pink-100 bg-white text-[#D81B60]'
                          }`}
                        />
                        {opt.b2bPriceOverridden && (
                          <button
                            type="button"
                            onClick={() => handleResetOptionPrice(idx, 'b2b')}
                            className="p-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer"
                            title={`Overridden (Auto: ₹${autoB2b}). Click to reset to auto.`}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 block mt-0.5">
                        {opt.b2bPriceOverridden ? `Override (Auto ₹${autoB2b})` : `Auto (${qty} × ₹${baseB2bUnitPrice})`}
                      </span>
                    </td>
                    <td className="p-2">
                      <select
                        value={opt.channelAvailability || 'both'}
                        onChange={(e) => handleUpdateOption(idx, 'channelAvailability', e.target.value)}
                        className="border border-pink-100 rounded-lg px-2 py-1 bg-white"
                      >
                        <option value="both">Both</option>
                        <option value="b2b">B2B Only</option>
                        <option value="b2c">B2C Only</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        value={opt.minPurchaseQty || 1}
                        onChange={(e) => handleUpdateOption(idx, 'minPurchaseQty', Number(e.target.value) || 1)}
                        className="w-14 border border-pink-100 rounded-lg px-2 py-1 text-center"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={1}
                        value={opt.qtyMultiple || 1}
                        onChange={(e) => handleUpdateOption(idx, 'qtyMultiple', Number(e.target.value) || 1)}
                        className="w-14 border border-pink-100 rounded-lg px-2 py-1 text-center"
                      />
                    </td>
                    <td className="p-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
