"use client";

import { useMapStore } from "@/stores/mapStore";
import { PROJECTIONS } from "@/lib/projections";
import { X, Info, ExternalLink } from "lucide-react";

export default function MapTruthModal() {
  const { mapTruthModalOpen, setMapTruthModalOpen, activeProjection, selectedCountries } =
    useMapStore();

  if (!mapTruthModalOpen) return null;

  const currentDef = PROJECTIONS[activeProjection] || PROJECTIONS["equal-earth"];
  const selected = selectedCountries[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="relative w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 text-slate-800">
        <button
          onClick={() => setMapTruthModalOpen(false)}
          className="absolute top-4 right-4 w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-teal-700 font-mono text-xs uppercase tracking-wider mb-1.5 font-semibold">
          <Info className="w-4 h-4 text-teal-600" />
          <span>Cartographic Transparency Protocol</span>
        </div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Map Truth</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Exact parameters and data provenance behind the currently rendered canvas.
        </p>

        <div className="mt-5 space-y-2.5 font-mono text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
            <span className="text-slate-600 font-sans">Active Projection</span>
            <span className="text-slate-900 font-semibold">{currentDef.name}</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
            <span className="text-slate-600 font-sans">Classification</span>
            <span className="text-teal-700 font-semibold">{currentDef.type}</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
            <span className="text-slate-600 font-sans">Area Property</span>
            <span
              className={
                activeProjection === "equal-earth" || activeProjection === "mollweide"
                  ? "text-emerald-700 font-semibold"
                  : "text-amber-700 font-semibold"
              }
            >
              {activeProjection === "equal-earth" ? "Preserved (1:1 Worldwide)" : "Distorted"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
            <span className="text-slate-600 font-sans">Vector Dataset</span>
            <span className="text-slate-900 font-semibold">Natural Earth 1:110m (v5.1.2)</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
            <span className="text-slate-600 font-sans">Calculation Engine</span>
            <span className="text-slate-900 font-semibold">Turf.js WGS84 Geodesic Integral</span>
          </div>

          {selected && (
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 flex justify-between items-center">
              <span className="text-teal-900 font-sans font-medium">Selected Entity</span>
              <span className="text-teal-900 font-bold">
                {selected.name} ({selected.iso3})
              </span>
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Every number calculated, never invented.</span>
          <a
            href="/sources"
            className="text-teal-700 hover:text-teal-900 flex items-center gap-1 font-semibold underline underline-offset-2"
          >
            <span>All Sources</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
