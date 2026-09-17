"use client";

import { useMapStore } from "@/stores/mapStore";
import { Ruler, X, ArrowRight } from "lucide-react";

export default function MeasureBanner() {
  const { distanceResult, setDistanceResult } = useMapStore();

  if (!distanceResult) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-xl bg-white/95 border border-teal-500/40 shadow-2xl backdrop-blur-xl flex items-center gap-3 text-xs text-slate-800 animate-in slide-in-from-top-3 duration-150">
      <div className="flex items-center gap-1.5 text-teal-700">
        <Ruler className="w-3.5 h-3.5" />
        <span className="font-semibold text-teal-800">Geodesic:</span>
      </div>

      <div className="flex items-center gap-2 text-slate-700">
        <span className="font-semibold text-slate-900">{distanceResult.fromName}</span>
        <ArrowRight className="w-3 h-3 text-teal-600" />
        <span className="font-semibold text-slate-900">{distanceResult.toName}</span>
        <span className="text-slate-300">|</span>
        <span className="font-mono font-bold text-teal-700">
          {distanceResult.distanceKm.toLocaleString()} km
        </span>
        <span className="text-slate-500 text-[11px]">
          ({distanceResult.distanceMiles.toLocaleString()} mi)
        </span>
        <span className="text-slate-300">|</span>
        <span className="text-slate-500 font-mono text-[11px]">
          Bearing: {distanceResult.initialBearingDeg}° ({distanceResult.compassDirection})
        </span>
      </div>

      <button
        onClick={() => setDistanceResult(null)}
        className="ml-2 p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
        title="Clear measurement"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
