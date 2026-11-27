import React, { useState } from 'react';
import { Plus, Trash2, Layers, Globe } from 'lucide-react';
import {
  PURCHASE_OPTION_PRESETS,
  CHANNEL_OPTIONS,
  normalizePurchaseOption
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

  const handleAddOption = () => {
    const preset = PURCHASE_OPTION_PRESETS.find(p => p.id === selectedPreset) || PURCHASE_OPTION_PRESETS[0];
    const newOpt = normalizePurchaseOption({
      id: `po_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      optionType: preset.id,
      optionName: preset.label,
      quantityIncluded: preset.qty,
      unit: preset.unit,
      b2cPrice: Number(defaultB2cPrice || 0) * preset.qty,
      b2bPrice: Number(defaultB2bPrice || defaultB2cPrice || 0) * preset.qty,
      channelAvailability: channelVisibility,
      minPurchaseQty: 1,
      qtyMultiple: 1
    });
    onChangePurchaseOptions([...(purchaseOptions || []), newOpt]);
  };

  const handleUpdateOption = (idx, field, value) => {
    const next = (purchaseOptions || []).map((o, i) => (i === idx ? { ...o, [field]: value } : o));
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
            Channel Availability &amp; Flexible Purchase Options
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Publish once to B2B &amp; B2C, and configure Single Piece, Pack, Box, Carton, Bundle, Combo, or Custom options.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#FFF5F8] p-1 rounded-xl border border-pink-100">
          {CHANNEL_OPTIONS.map(ch => (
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

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={selectedPreset}
          onChange={(e) => setSelectedPreset(e.target.value)}
          className="border border-pink-100 rounded-xl px-3 py-2 bg-white font-semibold"
        >
          {PURCHASE_OPTION_PRESETS.map(p => (
            <option key={p.id} value={p.id}>
              {p.label} ({p.qty} {p.unit})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAddOption}
          className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D81B60] to-[#E25586] text-white font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <Plus size={14} /> Add Purchase Option
        </button>
      </div>

      {purchaseOptions && purchaseOptions.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-pink-100">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FFF5F8] text-[#3A2430] font-bold border-b border-pink-100">
              <tr>
                <th className="py-2 px-3">Option Name</th>
                <th className="py-2 px-3">Qty Included</th>
                <th className="py-2 px-3">Unit</th>
                <th className="py-2 px-3">B2C Price (₹)</th>
                <th className="py-2 px-3">B2B Price (₹)</th>
                <th className="py-2 px-3">Channel</th>
                <th className="py-2 px-3">Min Qty</th>
                <th className="py-2 px-3">Multiple</th>
                <th className="py-2 px-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pink-100/60">
              {purchaseOptions.map((opt, idx) => (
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
                      className="w-16 border border-pink-100 rounded-lg px-2 py-1 text-center"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      value={opt.unit}
                      onChange={(e) => handleUpdateOption(idx, 'unit', e.target.value)}
                      className="w-20 border border-pink-100 rounded-lg px-2 py-1"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min={0}
                      value={opt.b2cPrice}
                      onChange={(e) => handleUpdateOption(idx, 'b2cPrice', Number(e.target.value) || 0)}
                      className="w-24 border border-pink-100 rounded-lg px-2 py-1 font-bold"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min={0}
                      value={opt.b2bPrice}
                      onChange={(e) => handleUpdateOption(idx, 'b2bPrice', Number(e.target.value) || 0)}
                      className="w-24 border border-pink-100 rounded-lg px-2 py-1 font-bold text-[#D81B60]"
                    />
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
