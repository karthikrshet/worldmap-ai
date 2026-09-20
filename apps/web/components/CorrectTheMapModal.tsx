"use client";

import { useMapStore } from "@/stores/mapStore";
import { X, Landmark, ExternalLink } from "lucide-react";

export default function CorrectTheMapModal() {
  const { correctTheMapModalOpen, setCorrectTheMapModalOpen } = useMapStore();

  if (!correctTheMapModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150 font-sans">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 text-slate-800">
        <button
          onClick={() => setCorrectTheMapModalOpen(false)}
          className="absolute top-4 right-4 w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 text-teal-700 font-mono text-xs uppercase tracking-wider mb-1.5 font-semibold">
          <Landmark className="w-4 h-4 text-teal-600" />
          <span>United Nations General Assembly Resolution A/80/L.104</span>
        </div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          &quot;Correct the Map&quot; — September 4, 2026
        </h2>
        <p className="text-xs text-slate-500 font-mono mt-0.5">
          Historical Context, True Scope, and Cartographic Neutrality
        </p>

        <div className="mt-5 space-y-4 text-sm text-slate-700 leading-relaxed">
          <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-2">
            <h4 className="font-semibold text-teal-900 text-xs font-mono uppercase tracking-wide">
              Verified Resolution Facts
            </h4>
            <ul className="text-xs space-y-1.5 text-teal-950 list-disc list-inside">
              <li>
                <strong>Adoption Date:</strong> September 4, 2026 at the 80th session of the UN General Assembly.
              </li>
              <li>
                <strong>Vote Count:</strong> Adopted by 164 in favor, 1 against, with 6 abstentions.
              </li>
              <li>
                <strong>Resolution Theme:</strong> Encouraging the use of equal-area projections (specifically highlighting Equal Earth and similar projections) in educational and general reference materials where relative geographic size matters.
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
            <h4 className="font-semibold text-amber-900 text-xs font-mono uppercase tracking-wide">
              Critical Fact: What the Resolution Does NOT Do
            </h4>
            <p className="text-xs text-amber-950">
              WorldMap AI maintains strict adherence to verified international records:
            </p>
            <ul className="text-xs space-y-1.5 text-amber-950 list-disc list-inside">
              <li>
                The UN <strong>did not</strong> publish one single brand-new official replacement world map file.
              </li>
              <li>
                The UN <strong>did not</strong> ban the Mercator projection (which remains mathematically valid for marine navigation).
              </li>
              <li>
                The resolution <strong>does not</strong> mandate one single compulsory projection for all purposes. As noted in the UN Geospatial FAQ and stated formally by the Permanent Mission of India to the UN, the UN Secretariat historically prescribes no single projection for all cartography.
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900 text-base">
              The Equal Earth Projection (Created 2018)
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              The Equal Earth projection itself was created in 2018 by cartographers Bojan Šavrič, Tom Patterson, and Bernhard Jenny. The September 2026 event is the international diplomatic resolution encouraging its use for fair visual perception of developing regions.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-4 text-xs">
            <a
              href="https://www.un.org/osaa/en/news/victory-africa-un-votes-resolution-correct-map"
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-700 hover:text-teal-900 flex items-center gap-1 font-medium underline underline-offset-2"
            >
              <span>UN News Coverage</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://pminewyork.gov.in/IndiaatUNGA?id=NTYzMA"
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-700 hover:text-teal-900 flex items-center gap-1 font-medium underline underline-offset-2"
            >
              <span>India Mission to UN Statement</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
