// The slip after a bin or a filed job: the line's words and an undo. The status region is always in the page,
// so screen readers announce each bin as it lands.
// `more`: how many details went with a group's main line (D-047).
export function UndoSlip({ text, verb, more = 0, onUndo, onPause }: { text: string | null; verb: string; more?: number; onUndo: () => void; onPause: (paused: boolean) => void }) {
  const words = text?.trim() ?? '';
  return (
    <div className="slip-region" role="status">
      {text !== null && (
        <p
          className="slip"
          onPointerEnter={() => onPause(true)}
          onPointerLeave={() => onPause(false)}
          onFocus={() => onPause(true)}
          onBlur={() => onPause(false)}
        >
          <span className="slip-text">{verb} {words ? `“${words}”` : 'a line'}{more > 0 ? ` + ${more}` : ''}</span>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={onUndo}>
            undo
          </button>
        </p>
      )}
    </div>
  );
}
