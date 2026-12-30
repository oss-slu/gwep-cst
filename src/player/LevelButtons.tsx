import { ui } from "../app/copy.ts";
import type { Level } from "../content/schema.ts";
import { Check } from "../ui/icons.tsx";

/**
 * The row of levels on a level slide (#131): a button for each other level,
 * which goes to that level's first slide, and the current level named in
 * words with a check mark, never by colour alone.
 */
export function LevelButtons({
  levels,
  current,
  onChoose,
}: {
  readonly levels: readonly Level[];
  readonly current: Level;
  readonly onChoose: (level: Level) => void;
}) {
  return (
    <nav aria-label={ui.levels.buttons} className="level-buttons">
      <ul className="level-buttons__list">
        {levels.map((level) => (
          <li key={level}>
            {level === current ? (
              <span className="level-buttons__current" aria-current="true">
                <Check />
                {ui.levels.names[level]}
              </span>
            ) : (
              <button
                type="button"
                className="button button--secondary level-buttons__button"
                onClick={() => {
                  onChoose(level);
                }}
              >
                {ui.levels.names[level]}
              </button>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
