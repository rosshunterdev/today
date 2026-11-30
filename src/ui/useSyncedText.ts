import { useEffect, useRef, useState } from 'react';

// A text field that edits locally and saves on blur, and follows the stored words
// when they change elsewhere, but never while the person is typing in it.
// An empty field is not saved (unless allowEmpty): it goes back to the stored words.
export function useSyncedText(stored: string, save: (next: string) => void, allowEmpty = false) {
  const [value, setValue] = useState(stored);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setValue(stored);
  }, [stored]);
  return {
    value,
    onChange: (e: { target: { value: string } }) => setValue(e.target.value),
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      const next = allowEmpty ? value : value.trim();
      if (!allowEmpty && !next) setValue(stored);
      else if (next !== stored) save(next);
      else setValue(next);
    },
  };
}
