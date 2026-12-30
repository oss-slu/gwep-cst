import { useId } from "react";
import { BackToSessions } from "../app/BackToSessions.tsx";
import { ui } from "../app/copy.ts";
import type { Level } from "../content/schema.ts";

/**
 * Shown when a session with two or more levels opens (#131): which level
 * the group starts with. The shared opening slides come first at every level.
 */
export function LevelChoice({
  title,
  levels,
  onChoose,
}: {
  readonly title: string;
  readonly levels: readonly Level[];
  readonly onChoose: (level: Level) => void;
}) {
  const question = useId();
  return (
    <main className="player level-choice">
      <header className="player__header">
        <BackToSessions />
        <h1 className="player__title">{title}</h1>
      </header>
      <section aria-labelledby={question} className="level-choice__panel">
        <h2 id={question} className="level-choice__question">
          {ui.levels.choose}
        </h2>
        <ul className="level-choice__list">
          {levels.map((level) => (
            <li key={level}>
              <button
                type="button"
                className="button level-choice__button"
                onClick={() => {
                  onChoose(level);
                }}
              >
                {ui.levels.names[level]}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
