import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type TouchEventHandler } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Mark } from '../model';
import type { LineSource } from '../order/drop';
import { isStrike } from './stroke';
import { MARK_GLYPH } from '../marks';
import { hasNotes } from '../day/leftovers';
import { headingLabel } from '../heading';
import { DragDotsIcon, PencilIcon, TickIcon } from './icons';

// One row of a line's words as laid out: its middle (px from the top of the words; null when unmeasured) and its width.
interface Row {
  middle: number | null;
  width: number;
}

// Where each row of the words falls, read from the hidden copy of them, so the strike and star follow the wrap.
function measureRows(box: HTMLElement | null, words: HTMLElement | null): Row[] {
  if (!box || !words) return [{ middle: null, width: 0 }];
  const rects = [...words.getClientRects()];
  if (rects.length === 0) return [{ middle: null, width: words.offsetWidth }];
  const top = box.getBoundingClientRect().top;
  // Boxes on the same row are one row: Chrome gives the space where a row breaks a box of its own.
  const rows: Row[] = [];
  let rowTop = NaN;
  for (const r of rects) {
    if (Math.abs(r.top - rowTop) < 1) {
      const row = rows[rows.length - 1];
      row.width = Math.max(row.width, r.width);
      continue;
    }
    rowTop = r.top;
    rows.push({ middle: r.top - top + r.height / 2, width: r.width });
  }
  return rows;
}

export interface LineItem {
  id: string;
  text: string;
  done: boolean;
  indent?: 0 | 1;
  mark?: Mark;
  notes?: string;
}

export interface TaskLineProps {
  task: LineItem;
  list: LineSource;
  label?: string;
  readOnly?: boolean; // old page lines: cross off and drag out only
  coarse: boolean;
  focusRequested: boolean;
  onFocusHandled: () => void;
  onFocusChange: (focused: boolean) => void;
  onText: (text: string) => void;
  onEnter: () => void;
  onBackspaceEmpty: () => void;
  onIndent?: (indent: 0 | 1) => void;
  onToggleDone: () => void;
  onCycleMark?: () => void;
  onNotes?: (notes: string) => void;
  onMoveToday?: (button: HTMLButtonElement) => void; // old page lines: the > that sends the line to the end of today
  details?: string[]; // a group's main line: its details' words, carried by a drag for the overlay (D-047)
  dimmed?: boolean; // a detail of the group being dragged
}

export function TaskLine(props: TaskLineProps) {
  const { task, list, label = 'Task', readOnly = false, coarse, focusRequested, onFocusHandled, onFocusChange, onText, onEnter, onBackspaceEmpty, onIndent, onToggleDone, onCycleMark, onNotes, onMoveToday, details, dimmed } = props;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const clickOpensHeading = useRef(false);
  const measureRef = useRef<HTMLSpanElement>(null);
  const measureTextRef = useRef<HTMLSpanElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(task.text);
  // A heading is worked out from the text. Its # or : shows only while the line is being edited.
  const [editing, setEditing] = useState(false);
  const heading = headingLabel(text);
  const shown = heading !== null && !editing ? heading : text;
  const [rows, setRows] = useState<Row[]>([{ middle: null, width: 0 }]);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [notes, setNotesText] = useState(task.notes ?? '');
  // A line with a note shows it, like writing under the line, wherever the line is drawn.
  // Only a note opened with ✎ takes the cursor, so a page never jumps into a note as it loads.
  const [notesOpen, setNotesOpen] = useState(() => hasNotes(task.notes));
  const [openedByHand, setOpenedByHand] = useState(false);
  const noted = hasNotes(notes);
  const notesLabel = `Notes for ${(heading ?? text).trim() || 'line'}`;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { list, text: task.text, details: details ?? [] },
    // Old page lines can be picked up but nothing can be dropped onto them.
    disabled: readOnly ? { draggable: false, droppable: true } : undefined,
  });
  const draggingRef = useRef(false);
  draggingRef.current = isDragging;

  useEffect(() => {
    if (document.activeElement !== inputRef.current) setText(task.text);
  }, [task.text]);

  useEffect(() => {
    if (document.activeElement !== notesRef.current) setNotesText(task.notes ?? '');
  }, [task.notes]);

  // Grow the note one ruled line at a time as it's written.
  useLayoutEffect(() => {
    const el = notesRef.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [notes, notesOpen]);

  useEffect(() => {
    if (!focusRequested) return;
    const el = inputRef.current;
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
    onFocusHandled();
  }, [focusRequested, onFocusHandled]);

  // Focus swaps a heading's label for its full text, so put the caret after it.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!editing || heading === null || !el || document.activeElement !== el) return;
    el.setSelectionRange(el.value.length, el.value.length);
    // Only on starting an edit: typing moves the caret itself.
  }, [editing]);

  // A long line wraps onto more rows: the box grows to fit its words, and the strike and star follow each row.
  // Measured again whenever the line's width changes (window, divider, indent).
  useLayoutEffect(() => {
    function fit() {
      const el = inputRef.current;
      if (el) {
        el.style.height = '0';
        el.style.height = `${el.scrollHeight}px`;
      }
      setRows(measureRows(measureRef.current, measureTextRef.current));
    }
    fit();
    const ink = inkRef.current;
    if (!ink || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(ink);
    return () => observer.disconnect();
  }, [shown, task.indent, heading]);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      // An empty detail: Return ends the group, as in an outliner, instead of adding another empty detail (D-047).
      if (text.trim() === '' && !noted && (task.indent ?? 0) === 1 && onIndent) onIndent(0);
      else onEnter();
    } else if (e.key === 'Tab' && onIndent && heading === null) {
      e.preventDefault();
      onIndent(e.shiftKey ? 0 : 1);
    } else if (e.key === 'Backspace' && text === '' && !noted) {
      e.preventDefault();
      onBackspaceEmpty();
    }
  }

  // Listen for the release on window so a stroke that drifts off the line still counts.
  // pointercancel (the browser took over to scroll) ends the stroke without a strike.
  function onPointerDown(e: ReactPointerEvent<HTMLLIElement>) {
    if (heading !== null) return; // a heading can't be crossed off
    // With a mouse, dragging inside the line being edited is text selection, not a strike.
    if (e.pointerType === 'mouse' && document.activeElement === inputRef.current && e.target === inputRef.current) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const width = e.currentTarget.getBoundingClientRect().width;
    const end = () => {
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', end);
    };
    const onUp = (up: PointerEvent) => {
      end();
      if (draggingRef.current) return;
      if (!isStrike(up.clientX - startX, up.clientY - startY, width)) return;
      onToggleDone();
      inputRef.current?.blur();
      window.getSelection()?.removeAllRanges();
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', end);
  }

  return (
    <li
      ref={setNodeRef}
      className="line"
      data-indent={heading !== null ? 0 : (task.indent ?? 0)}
      data-done={task.done && heading === null}
      data-mark={heading === null ? (task.mark ?? undefined) : undefined}
      data-heading={heading !== null || undefined}
      data-dragging={isDragging}
      data-dimmed={dimmed ? 'true' : undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onPointerDown={onPointerDown}
      onTouchStart={coarse ? (listeners?.onTouchStart as TouchEventHandler<HTMLLIElement> | undefined) : undefined}
    >
      {onCycleMark && heading === null && (
        <button type="button" className="mark" aria-label={`Mark: ${task.mark ?? 'none'}`} onClick={onCycleMark}>
          {task.mark ? MARK_GLYPH[task.mark] : ''}
        </button>
      )}
      {readOnly && task.mark && heading === null && (
        <span className="mark" role="img" aria-label={`Mark: ${task.mark}`}>
          {MARK_GLYPH[task.mark]}
        </span>
      )}
      {!coarse && (
        <button type="button" className="handle" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Reorder">
          <DragDotsIcon />
        </button>
      )}
      <div className="ink" ref={inkRef}>
        {/* The single-click way to cross off: the stroke is a gesture, and not everyone can make one. */}
        {heading === null && (
          <button
            type="button"
            className="bullet"
            aria-label={`Cross off ${text.trim() || 'line'}`}
            aria-pressed={task.done}
            onClick={() => {
              onToggleDone();
              inputRef.current?.blur();
            }}
          >
            {task.done ? <TickIcon /> : <span className="dot" />}
          </button>
        )}
        {task.mark === 'star' &&
          heading === null &&
          rows.map((row, i) => (
            <span
              key={i}
              className="star"
              style={{ width: row.width + 6, top: row.middle === null ? undefined : `calc(${row.middle}px - var(--row) * 0.3)` }}
              aria-hidden="true"
            />
          ))}
        <textarea
          ref={inputRef}
          className="line-text"
          rows={1}
          aria-label={heading !== null ? 'Heading' : label}
          readOnly={readOnly}
          enterKeyHint="next"
          value={shown}
          onChange={(e) => {
            // A line is one line: a pasted line break becomes a space (Return starts the next line instead).
            const value = e.target.value.replace(/\r?\n/g, ' ');
            setText(value);
            onText(value);
          }}
          onKeyDown={onKeyDown}
          // A click that opens a heading places its caret on mouseup, inside the shorter label, after the effect above.
          onMouseDown={() => {
            clickOpensHeading.current = heading !== null && document.activeElement !== inputRef.current;
          }}
          // On mouseup, not click: a text box whose words change under the pointer gets no click in Chrome.
          onMouseUp={() => {
            const el = inputRef.current;
            if (!clickOpensHeading.current || !el) return;
            clickOpensHeading.current = false;
            el.setSelectionRange(el.value.length, el.value.length);
          }}
          onFocus={() => {
            setEditing(true);
            onFocusChange(true);
          }}
          onBlur={() => {
            setEditing(false);
            onFocusChange(false);
          }}
        />
        <span ref={measureRef} className="measure" aria-hidden="true">
          <span ref={measureTextRef} className="measure-text">
            {shown}
          </span>
        </span>
        {task.done &&
          heading === null &&
          rows.map((row, i) => (
            <svg
              key={i}
              className="strike"
              // Row after row, like a pen going back to the start of the next line.
              style={{ width: row.width + 4, top: row.middle ?? undefined, animationDelay: i > 0 ? `${i * 120}ms` : undefined }}
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M1 5.2 C30 4.6, 62 5.6, 99 4.8" pathLength={1} />
            </svg>
          ))}
      </div>
      {onMoveToday && (
        <button
          type="button"
          className="move-today"
          aria-label={`Move ${(headingLabel(task.text) ?? task.text).trim() || 'line'} to today`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => onMoveToday(e.currentTarget)}
        >
          &gt;
        </button>
      )}
      {(onNotes || (readOnly && noted)) && (
        <button
          type="button"
          ref={toggleRef}
          className="notes-toggle"
          aria-label={notesLabel}
          aria-expanded={notesOpen}
          data-has={noted}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            setNotesOpen((open) => !open);
            setOpenedByHand(true);
          }}
          // Escape folds the note from ✎ as it does from inside the note.
          onKeyDown={(e) => {
            if (e.key === 'Escape' && notesOpen) {
              e.preventDefault();
              setNotesOpen(false);
            }
          }}
        >
          <PencilIcon />
        </button>
      )}
      {notesOpen && (
        // Strokes and drags start from the line row only, never from the note.
        <div className="notes-wrap" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
          <span className="notes-dash" aria-hidden="true">
            –
          </span>
          <textarea
            ref={notesRef}
            className="notes"
            aria-label={notesLabel}
            rows={1}
            value={notes}
            readOnly={readOnly}
            autoFocus={!readOnly && openedByHand}
            onChange={(e) => {
              setNotesText(e.target.value);
              onNotes?.(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setNotesOpen(false);
                toggleRef.current?.focus();
              }
            }}
          />
        </div>
      )}
    </li>
  );
}
