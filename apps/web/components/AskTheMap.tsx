"use client";

import { useState, useRef, useEffect } from "react";
import { useMapStore } from "@/stores/mapStore";
import { queryAI, type AIQueryResponse, type MapAction } from "@/lib/aiEngine";
import { getCountryByIso } from "@/lib/geoData";
import { Sparkles, Send, X, ExternalLink } from "lucide-react";

export default function AskTheMap() {
  const {
    aiAssistantOpen,
    setAiAssistantOpen,
    activeProjection,
    setProjection,
    selectedCountries,
    selectCountry,
    setHighlightedCountries,
    setActiveMode,
    setTrueSizeIso3,
    setDistanceResult,
    setCountryPanelOpen,
  } = useMapStore();

  const [inputQuery, setInputQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<AIQueryResponse[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedIso = selectedCountries[0]?.iso3;
  const selectedName = selectedCountries[0]?.name;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, loading]);

  useEffect(() => {
    if (aiAssistantOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [aiAssistantOpen]);

  const executeMapAction = (action: MapAction) => {
    const { type, payload } = action;
    switch (type) {
      case "navigate":
        if (payload.iso3) {
          const feature = getCountryByIso(payload.iso3);
          if (feature) {
            selectCountry({
              iso3: payload.iso3,
              name: feature.properties.NAME,
              continent: feature.properties.CONTINENT,
            });
          }
        }
        break;
      case "highlight":
        if (payload.iso3List) setHighlightedCountries(payload.iso3List);
        break;
      case "compare":
        if (payload.iso3List && payload.iso3List.length >= 2) {
          const c1 = getCountryByIso(payload.iso3List[0]);
          const c2 = getCountryByIso(payload.iso3List[1]);
          if (c1 && c2) {
            selectCountry({ iso3: payload.iso3List[0], name: c1.properties.NAME, continent: c1.properties.CONTINENT });
            useMapStore.getState().setComparePanelOpen(true);
          }
        }
        break;
      case "switch_projection":
        if (payload.projectionId) setProjection(payload.projectionId as any);
        break;
      case "show_true_size":
        if (payload.iso3) {
          setTrueSizeIso3(payload.iso3);
          setActiveMode("true-size");
        }
        break;
      case "measure":
        if (payload.fromCoords && payload.toCoords) {
          import("@/lib/geoCalculations").then(({ calculateGeodesicDistance }) => {
            const res = calculateGeodesicDistance(
              payload.fromCoords!,
              payload.toCoords!,
              payload.fromName || "Point A",
              payload.toName || "Point B"
            );
            setDistanceResult(res);
          });
        }
        break;
      case "open_panel":
        setCountryPanelOpen(true);
        break;
    }
  };

  const handleSubmit = async (queryText?: string) => {
    const q = (queryText || inputQuery).trim();
    if (!q || loading) return;

    setInputQuery("");
    setLoading(true);

    try {
      const response = await queryAI(q, {
        selectedEntity: selectedIso,
        projection: activeProjection,
      });

      setHistory((prev) => [...prev, response]);

      for (const action of response.mapActions) {
        executeMapAction(action);
      }
    } catch (err) {
      console.error("AI query failed:", err);
    } finally {
      setLoading(false);
    }
  };

  const suggestedPrompts = selectedName
    ? [
        `What is the capital of ${selectedName}?`,
        `How large is ${selectedName} compared to Greenland?`,
        `What countries border ${selectedName}?`,
      ]
    : [
        "What is the capital of France?",
        "How large is India compared to Greenland?",
        "Why does Mercator distort Greenland?",
      ];

  // Collapsed Minimal Floating Pill
  if (!aiAssistantOpen) {
    return (
      <button
        onClick={() => setAiAssistantOpen(true)}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 hover:text-slate-950 transition-all shadow-lg backdrop-blur-xl flex items-center gap-2 group"
      >
        <Sparkles className="w-3.5 h-3.5 text-teal-600 group-hover:scale-110 transition-transform" />
        <span>{selectedName ? `Ask about ${selectedName}...` : "Ask the Map..."}</span>
      </button>
    );
  }

  // Expanded Floating Drawer
  return (
    <div className="fixed bottom-3 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[78vh] rounded-2xl bg-white/95 border border-slate-200 shadow-2xl backdrop-blur-2xl flex flex-col overflow-hidden text-slate-800 animate-in slide-in-from-bottom-4 duration-150 font-sans">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-teal-600" />
          <span className="font-semibold text-xs text-slate-900">
            {selectedName ? `Ask about ${selectedName}` : "Ask the Map"}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {history.length > 0 && (
            <button
              onClick={() => setHistory([])}
              className="text-[10px] text-slate-400 hover:text-slate-700 px-1.5 py-0.5"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => setAiAssistantOpen(false)}
            className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {history.length === 0 && (
          <div className="py-2 space-y-2.5">
            <p className="text-slate-500 text-xs">
              Deterministic calculations & source-backed geographic facts for all 177 nations.
            </p>
            <div className="space-y-1.5">
              {suggestedPrompts.map((p, i) => (
                <button
                  key={i}
                  onClick={() => handleSubmit(p)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-900 transition-colors text-xs flex items-center justify-between"
                >
                  <span className="truncate pr-2">{p}</span>
                  <span className="text-slate-400 text-[11px]">→</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((item, idx) => (
          <div key={idx} className="space-y-2">
            <div className="flex justify-end">
              <div className="max-w-[85%] px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-medium shadow-xs">
                {item.query}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-800">
              <p className="text-slate-800 leading-relaxed font-sans">{item.message}</p>

              {item.calculations.length > 0 && (
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1 font-mono text-[11px]">
                  <div className="text-[9px] uppercase text-teal-700 font-semibold tracking-wider">
                    Calculated Value
                  </div>
                  {item.calculations.map((c, i) => (
                    <div key={i} className="flex justify-between items-baseline pt-0.5">
                      <span className="text-slate-500">{c.title}:</span>
                      <span className="text-slate-900 font-bold">{c.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {item.facts.length > 0 && (
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                  <div className="text-[9px] uppercase font-mono text-slate-500 font-semibold tracking-wider">
                    Authoritative Facts
                  </div>
                  {item.facts.map((f, i) => (
                    <div key={i} className="text-[11px]">
                      <span className="text-slate-500 font-medium">{f.label}:</span>{" "}
                      <span className="text-slate-900 font-medium">{f.value}</span>
                      <div className="text-[9px] text-slate-400 mt-0.5">Source: {f.publisher}</div>
                    </div>
                  ))}
                </div>
              )}

              {item.citations.length > 0 && (
                <div className="pt-1 border-t border-slate-200/80 flex flex-wrap gap-2 text-[10px] text-slate-500">
                  {item.citations.map((cite, i) => (
                    <a
                      key={i}
                      href={cite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-teal-700 flex items-center gap-1 underline underline-offset-2"
                    >
                      <span>{cite.publisher}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2 text-slate-500 text-xs">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-teal-500/30 border-t-teal-600 animate-spin" />
            <span>Calculating geometric facts...</span>
          </div>
        )}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        className="p-2.5 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          placeholder={selectedName ? `Ask about ${selectedName}...` : "Ask a geographic question..."}
          className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs"
        />
        <button
          type="submit"
          disabled={!inputQuery.trim() || loading}
          className="w-8 h-8 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:hover:bg-teal-600 text-white flex items-center justify-center transition-colors shadow-2xs"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
