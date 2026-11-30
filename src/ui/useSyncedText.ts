import { useEffect, useRef, useState } from 'react';

type Options = {
  allowEmpty?: boolean; // an empty field is saved, instead of going back to the stored words
  saveAfter?: number; // also save this many ms after the last keystroke, and when the field goes away
};

// A text field that edits locally and saves on blur, and follows the stored words when they change
// elsewhere, but never once the person has typed in it: their words win until they leave the field.
// Focus alone is not typing, so leaving a field without typing never saves old words over newer ones.
// An empty field is not saved (unless allowEmpty): it goes back to the stored words.
export function useSyncedText(stored: string, save: (next: string) => void, { allowEmpty = false, saveAfter }: Options = {}) {
  const [value, setValue] = useState(stored);
  const focused = useRef(false);
  const edited = useRef(false);
  const latest = useRef({ stored, save, allowEmpty });
  latest.current = { stored, save, allowEmpty };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);

  useEffect(() => {
    if (!focused.current || !edited.current) setValue(stored);
  }, [stored]);

  // Saves the words waiting on the timer, as typed. Never sets state: it also runs on unmount.
  const flush = useRef(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (next === null) return;
    edited.current = false;
    const { stored, save, allowEmpty } = latest.current;
    if ((allowEmpty || next.trim()) && next !== stored) save(next);
  }).current;
  useEffect(() => flush, [flush]);

  return {
    value,
    onChange: (e: { target: { value: string } }) => {
      setValue(e.target.value);
      edited.current = true;
      if (saveAfter === undefined) return;
      pending.current = e.target.value;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, saveAfter);
    },
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      clearTimeout(timer.current);
      pending.current = null;
      if (!edited.current) {
        setValue(stored);
        return;
      }
      edited.current = false;
      const next = allowEmpty ? value : value.trim();
      if (!allowEmpty && !next) setValue(stored);
      else if (next !== stored) save(next);
      else setValue(next);
    },
  };
}
