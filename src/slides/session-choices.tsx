import { createContext, use, useMemo, useState, type ReactNode } from "react";

interface SlideRef {
  readonly id: string;
  readonly type: string;
}

/**
 * What the group chose on earlier slides of the session being shown, such
 * as the meal builder's courses, so a later slide can show it.
 */
export interface SessionChoices {
  /** Every slide of the session, in order. */
  readonly slides: readonly SlideRef[];
  /** The option chosen on a slide, by its index; undefined if none. */
  readonly chosen: (slideId: string) => number | undefined;
  /** Chooses an option on a slide, or clears the choice with undefined. */
  readonly choose: (slideId: string, option: number | undefined) => void;
}

const SessionChoicesContext = createContext<SessionChoices | null>(null);

/**
 * Holds the choices for one session, in memory only: they last while the
 * session is open, through Previous, Next, Back and Forward, and are gone
 * when the session closes or the page reloads. Nothing is stored or sent.
 * The session player wraps each session in one.
 */
export function SessionChoicesProvider({
  slides,
  children,
}: {
  readonly slides: readonly SlideRef[];
  readonly children: ReactNode;
}) {
  const [choices, setChoices] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const value = useMemo<SessionChoices>(
    () => ({
      slides,
      chosen: (slideId) => choices.get(slideId),
      choose: (slideId, option) => {
        setChoices((current) => {
          const next = new Map(current);
          if (option === undefined) next.delete(slideId);
          else next.set(slideId, option);
          return next;
        });
      },
    }),
    [slides, choices],
  );
  return (
    <SessionChoicesContext value={value}>{children}</SessionChoicesContext>
  );
}

/** The choices of the session being shown. */
export function useSessionChoices(): SessionChoices {
  const choices = use(SessionChoicesContext);
  if (choices === null) {
    throw new Error(
      "useSessionChoices() must be used inside a <SessionChoicesProvider>",
    );
  }
  return choices;
}
