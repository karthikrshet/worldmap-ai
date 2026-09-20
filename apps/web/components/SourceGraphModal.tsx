"use client";

import { useMapStore } from "@/stores/mapStore";
import { GitFork, X, ExternalLink } from "lucide-react";

export default function SourceGraphModal() {
  const { sourceGraphModalOpen, setSourceGraphModalOpen, selectedCountries } = useMapStore();

  if (!sourceGraphModalOpen) return null;

  const subject = selectedCountries[0]?.name || "World Feature";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="relative w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 text-slate-800">
        <button
          onClick={() => setSourceGraphModalOpen(false)}
          className="absolute top-4 right-4 w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-teal-700 font-mono text-xs uppercase tracking-wider mb-1.5 font-semibold">
          <GitFork className="w-4 h-4 text-teal-600" />
          <span>Data Provenance Graph</span>
        </div>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          Source Lineage: {subject}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Visual trace connecting every displayed metric to its primary source.
        </p>

        {/* ASCII Provenance Tree */}
        <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700 leading-relaxed overflow-x-auto">
          <div className="text-teal-700 font-bold">{subject}</div>
          <div className="text-slate-500">├── <span className="text-slate-900 font-medium">Polygon Boundaries</span> → <span className="text-teal-700">Natural Earth Vector (1:110m, Public Domain)</span></div>
          <div className="text-slate-500">├── <span className="text-slate-900 font-medium">Capitals & Populated Places</span> → <span className="text-teal-700">Natural Earth Populated Places v5.1.2</span></div>
          <div className="text-slate-500">├── <span className="text-slate-900 font-medium">Geodesic Surface Area</span> → <span className="text-emerald-700">Deterministic WGS84 Geodesic Integration</span></div>
          <div className="text-slate-500">├── <span className="text-slate-900 font-medium">Boundary Adjacency (Neighbors)</span> → <span className="text-emerald-700">Shared Polygon Vertex Intersections</span></div>
          <div className="text-slate-500">├── <span className="text-slate-900 font-medium">Reference Indicators</span> → <span className="text-amber-700">UN Population Division / World Bank API</span></div>
          <div className="text-slate-500">└── <span className="text-slate-900 font-medium">Cartographic Projection Engine</span> → <span className="text-purple-700">d3-geo / PROJ (Equal Earth Formulation)</span></div>
        </div>

        <div className="mt-5 flex justify-between items-center pt-3 border-t border-slate-100 text-xs">
          <a
            href="/sources"
            className="text-teal-700 hover:text-teal-900 underline flex items-center gap-1 font-mono font-semibold"
          >
            <span>Complete Data Catalog</span>
            <ExternalLink className="w-3 h-3 inline" />
          </a>
          <button
            onClick={() => setSourceGraphModalOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
