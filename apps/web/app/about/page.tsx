import type { Metadata } from "next";
import Link from "next/link";
import { PROJECTIONS, distortionAt } from "@/lib/projections";
import { VIEWS } from "@/lib/world";

export const metadata: Metadata = { title: "How WorldMap AI works", description: "How the sizes, distances and distortions are calculated, where the borders come from, and what the AI may do." };

const keeps = { sizes: "Sizes", shapes: "Angles", balance: "Neither", globe: "Both" };

export default function About() {
  return (
    <main className="about">
      <article>
        <p>
          <Link href="/">Back to the map</Link>
        </p>
        <h1>How it works</h1>
        <p>
          The Earth is round and a map is flat, so every map is wrong about something. Mercator’s map of 1569 keeps angles right, which helped sailors. In exchange it enlarges everything far from the equator. WorldMap AI shows how much, and calculates each number
          itself.
        </p>

        <h2>The vote on the world map</h2>
        <p>
          On 4 September 2026, the UN General Assembly adopted a resolution called “Correct the map”, by 164 votes to 1, with 6 abstentions. It encourages the use of equal-area maps, and Equal Earth in particular, where the size of places matters. It binds nobody, and it
          does not forbid Mercator. <a href="https://press.un.org/en/2026/ga12779.doc.htm">Read the UN’s report of the meeting</a>.
        </p>

        <h2>How a map gets measured</h2>
        <p>
          At any point, a projection turns a tiny circle into an ellipse. The slopes of the projection at that point give the ellipse, a method that Nicolas Auguste Tissot published in the 19th century. The table is calculated in this way. Size is compared with land on the
          equator in the middle of the map, and the angle is the largest error that any angle can have.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Projection</th>
                <th>Size at 60° north</th>
                <th>Angle error there</th>
                <th>Keeps true</th>
              </tr>
            </thead>
            <tbody>
              {PROJECTIONS.filter((item) => item.raw).map((item) => {
                const { area, angle } = distortionAt(item.id, 15, 60);
                return (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{area.toFixed(2)}×</td>
                    <td>{Math.abs(angle) < 0.05 ? "0" : angle.toFixed(1)}°</td>
                    <td>{keeps[item.keeps]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h2>Sizes and distances</h2>
        <ul>
          <li>Areas are measured on the WGS84 ellipsoid, the model of the Earth that GPS uses, along the detailed 1:10 million borders. Inland waters count. Official figures can differ by a few percent, because countries count waters and disputed land differently.</li>
          <li>Distances are the shortest way over the same ellipsoid, by the method of Charles Karney. The dashed line is what looks shortest on the flat map.</li>
          <li>When you drag a country, it moves over the globe and is then drawn again by the map. Its real size never changes.</li>
          <li>Neighbours are found by looking for shared borders in the data.</li>
        </ul>

        <h2>Borders</h2>
        <p>
          Borders are not a matter of calculation. The map uses <a href="https://www.naturalearthdata.com/">Natural Earth</a> 5.1.2, a public domain dataset, which draws them as they are controlled on the ground. In Options, you can choose how some countries officially draw
          them: {Object.keys(VIEWS).filter((id) => id !== "control").map((id) => id[0].toUpperCase() + id.slice(1)).join(", ")}. Visitors in India start with India’s view. WorldMap AI takes no side. Population figures are estimates from the same dataset, mostly for 2019.
        </p>

        <h2>What the AI may do</h2>
        <p>
          Without an AI, the map understands questions about sizes, comparisons, distances, neighbours, rankings and distortion, by simple rules. With your own key, an AI reads your question and chooses which calculation to run. It gets the results, and writes the answer.
        </p>
        <p>
          Then every number in the answer is compared with the results, without AI. A number that no calculation gave is marked in red. This does not catch a wrong statement without a number, so the calculated figures are always shown below the answer.
        </p>
        <p>
          The code is <a href="https://github.com/karthikrshet/worldmap-ai">on GitHub</a>.
        </p>
      </article>
    </main>
  );
}
