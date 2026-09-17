"use client";

import { useEffect, useState, useRef } from "react";
import { searchWorld, type SearchResult, type GeoCountryFeature, type GeoCityFeature } from "@/lib/geoData";
import { useMapStore } from "@/stores/mapStore";
import { Search, MapPin, Building2, CornerDownLeft, X } from "lucide-react";

interface CountrySearchProps {
  onClose: () => void;
}

export default function CountrySearch({ onClose }: CountrySearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { selectCountry, setSelectedCity } = useMapStore();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchWorld(query);
        setResults(res);
      } catch (err) {
        console.error("Search failed:", err);
      } finally {
        setLoading(false);
      }
    }, 120);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (item: SearchResult) => {
    if (item.type === "country" && item.iso3) {
      const f = item.feature as GeoCountryFeature;
      selectCountry({
        iso3: item.iso3,
        name: item.title,
        continent: f?.properties.CONTINENT,
        subregion: f?.properties.SUBREGION,
      });

      const url = new URL(window.location.href);
      url.searchParams.set("country", item.iso3);
      window.history.replaceState({}, "", url.toString());
    } else if (item.type === "city" && item.feature) {
      setSelectedCity(item.feature as GeoCityFeature);
    }
    onClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-xs z-50 animate-in fade-in duration-100"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Search countries and cities"
        aria-modal="true"
        className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-150"
      >
        {/* Search Input */}
        <div className="p-3 border-b border-slate-100 flex items-center gap-3 bg-slate-50/70">
          <Search className="w-4 h-4 text-slate-400 ml-2" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search country, capital, or city..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          {loading ? (
            <div className="w-4 h-4 rounded-full border-2 border-teal-500/30 border-t-teal-600 animate-spin mr-2" />
          ) : (
            <button
              onClick={onClose}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 divide-y divide-slate-100">
          {results.length === 0 && query.trim().length >= 2 && !loading && (
            <div className="p-4 text-center text-xs text-slate-500">
              No matching countries or cities found.
            </div>
          )}

          {results.length === 0 && query.trim().length < 2 && (
            <div className="p-4 text-xs text-slate-500 space-y-1">
              <div className="font-semibold text-slate-700">Quick Searches:</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {["India", "France", "Norway", "Greenland", "Brazil", "Japan", "United States"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setQuery(c)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs transition-colors"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.map((res, i) => (
            <button
              key={i}
              onClick={() => handleSelect(res)}
              className="w-full p-2.5 rounded-xl hover:bg-slate-50 text-left flex items-center justify-between transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-teal-50 flex items-center justify-center transition-colors">
                  {res.type === "country" ? (
                    <MapPin className="w-3.5 h-3.5 text-teal-600" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-amber-500" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <span>{res.title}</span>
                    {res.iso3 && (
                      <span className="text-[10px] font-mono px-1 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        {res.iso3}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">{res.subtitle}</div>
                </div>
              </div>

              <CornerDownLeft className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition-colors" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
