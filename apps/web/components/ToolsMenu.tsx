"use client";

import { useState, useRef, useEffect } from "react";
import { useMapStore } from "@/stores/mapStore";
import {
  SlidersHorizontal,
  Scan,
  Move,
  Scale,
  Info,
  GitFork,
  Landmark,
  ChevronDown,
} from "lucide-react";

export default function ToolsMenu() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const {
    activeMode,
    setActiveMode,
    setMapTruthModalOpen,
    setSourceGraphModalOpen,
    setCorrectTheMapModalOpen,
    setComparePanelOpen,
  } = useMapStore();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen(!open)}
        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 shadow-2xs ${
          open || activeMode !== "explore"
            ? "bg-teal-50 border-teal-300 text-teal-900"
            : "bg-white border-slate-200 text-slate-700 hover:text-slate-950 hover:border-slate-300"
        }`}
      >
        <span>Tools</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl backdrop-blur-xl z-50 overflow-hidden py-1 divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100 text-xs">
          <div className="p-1 space-y-0.5">
            <button
              onClick={() => {
                setActiveMode(activeMode === "difference-slider" ? "explore" : "difference-slider");
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between transition-colors ${
                activeMode === "difference-slider"
                  ? "bg-teal-50 text-teal-900 border border-teal-200 font-medium"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
                <span>Difference Slider</span>
              </div>
              {activeMode === "difference-slider" && (
                <span className="text-[10px] text-teal-600 font-mono font-semibold">ON</span>
              )}
            </button>

            <button
              onClick={() => {
                setActiveMode(activeMode === "lens" ? "explore" : "lens");
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between transition-colors ${
                activeMode === "lens"
                  ? "bg-teal-50 text-teal-900 border border-teal-200 font-medium"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <div className="flex items-center gap-2">
                <Scan className="w-3.5 h-3.5 text-indigo-500" />
                <span>Projection Lens</span>
              </div>
              {activeMode === "lens" && (
                <span className="text-[10px] text-indigo-600 font-mono font-semibold">ON</span>
              )}
            </button>

            <button
              onClick={() => {
                setActiveMode(activeMode === "true-size" ? "explore" : "true-size");
                setOpen(false);
              }}
              className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between transition-colors ${
                activeMode === "true-size"
                  ? "bg-amber-50 text-amber-900 border border-amber-200 font-medium"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <div className="flex items-center gap-2">
                <Move className="w-3.5 h-3.5 text-amber-600" />
                <span>True Size Drag</span>
              </div>
              {activeMode === "true-size" && (
                <span className="text-[10px] text-amber-600 font-mono font-semibold">ON</span>
              )}
            </button>
          </div>

          <div className="p-1 space-y-0.5">
            <button
              onClick={() => {
                setComparePanelOpen(true);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <Scale className="w-3.5 h-3.5 text-blue-500" />
              <span>Compare Countries</span>
            </button>

            <button
              onClick={() => {
                setCorrectTheMapModalOpen(true);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <Landmark className="w-3.5 h-3.5 text-teal-600" />
              <span>UN Resolution Story</span>
            </button>
          </div>

          <div className="p-1 space-y-0.5">
            <button
              onClick={() => {
                setMapTruthModalOpen(true);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <Info className="w-3.5 h-3.5 text-slate-400" />
              <span>Map Truth (Distortion)</span>
            </button>

            <button
              onClick={() => {
                setSourceGraphModalOpen(true);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              <GitFork className="w-3.5 h-3.5 text-emerald-500" />
              <span>Source Graph Provenance</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
