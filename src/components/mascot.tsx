import type { Copy } from "@/content/i18n";
import { Eyebrow, Lines } from "./ui";
import { Nubi, type NubiMood } from "./nubi";

/** Meet Nubi: the mascot and her six faces, each one a real state of NANO. */
export function Mascot({ t }: { t: Copy }) {
  const c = t.mascot;
  return (
    <section
      id="nubi"
      tabIndex={-1}
      className="section mascot-section"
      aria-labelledby="nubi-heading"
    >
      <div className="container">
        <div className="section-heading split-heading">
          <div>
            <Eyebrow>{c.eyebrow}</Eyebrow>
            <h2 id="nubi-heading">
              <Lines lines={c.title} />
            </h2>
          </div>
          <p>
            {c.intro} <strong>{c.availability}</strong>
          </p>
        </div>
        <ul className="mascot-moods" aria-label={c.label}>
          {c.moods.map((mood) => (
            <li key={mood.id}>
              <Nubi mood={mood.id as NubiMood} size={96} />
              <div>
                <h3>{mood.title}</h3>
                <p>{mood.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="section-note">{c.note}</p>
      </div>
    </section>
  );
}
