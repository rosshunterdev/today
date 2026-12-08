import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useDroppable } from '@dnd-kit/core';
import type { Field } from '../model';
import { listField, setDone } from '../store/tasks';
import { addField, fieldTitle, listLineFields, renameField } from '../store/fields';
import { pageLineToTodayEnd } from '../store/pages';
import { roleOf } from '../order/groups';
import { fieldList, listDropId } from '../order/drop';
import { NotebookPage } from './NotebookPage';
import { useBin } from './useBin';
import { useSyncedText } from './useSyncedText';

// A field (D-049): a list with the user's own title, written like Today. Crossing off a line files it under today
// at once; > sends it to the end of today. Its ⋯ menu deletes it, with an undo.
export function FieldTile({ field, today, focusTitle = false }: { field: Field; today: string; focusTitle?: boolean }) {
  const list = fieldList(field.id);
  const lines = useLiveQuery(() => listField(field.id), [field.id]) ?? [];
  const { fileDone, binField } = useBin();
  const { setNodeRef } = useDroppable({ id: listDropId(list), data: { list } });
  const title = useSyncedText(field.title, (next) => void renameField(field.id, next), { allowEmpty: true });
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);
  // Opening the menu moves focus onto its item, so the keyboard is already in the menu.
  useEffect(() => {
    if (menuOpen) itemRef.current?.focus();
  }, [menuOpen]);
  const name = fieldTitle(field);
  const sectionId = `field-${field.id}`;
  // A line leaves the list when filed or sent to today, so focus goes to the field rather than falling to the page.
  const focusField = () => document.getElementById(sectionId)?.focus();

  function onTitleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') e.currentTarget.blur();
  }

  // Escape closes the menu from the button or from inside it, and focus goes back to the button.
  function onHeaderKey(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'Escape' || !menuOpen) return;
    setMenuOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <section id={sectionId} className="field" aria-label={name} tabIndex={-1} ref={setNodeRef}>
      <header className="field-header" onKeyDown={onHeaderKey}>
        <input
          className="field-title"
          aria-label="Field title"
          placeholder="Untitled"
          autoFocus={focusTitle}
          onKeyDown={onTitleKey}
          {...title}
        />
        <button
          ref={buttonRef}
          type="button"
          className="field-menu-button"
          aria-label={`${name} options`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          ⋯
        </button>
        {menuOpen && (
          <div className="field-menu" role="menu">
            <button
              ref={itemRef}
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                void binField(field.id, name);
              }}
            >
              Delete field
            </button>
          </div>
        )}
      </header>
      <NotebookPage
        page={{ field: field.id }}
        list={list}
        names={{ line: `Task in ${name}`, ghost: `New task in ${name}` }}
        placeholder="anything for this field?"
        startFocus={false}
        onDone={(task) => {
          // A detail crosses off in place, staying with its group; a crossed-off line uncrosses in place.
          // A line or a main line is filed under today with its group (D-047).
          if (task.done || roleOf(lines, task.id) === 'detail') {
            void setDone(task.id, !task.done);
            return;
          }
          focusField();
          void fileDone(task.id, today, task.text);
        }}
        onMoveToday={(task) => {
          focusField();
          void pageLineToTodayEnd(task.id, today);
        }}
      />
    </section>
  );
}

// The fields of lines, in reading order, under This week, and the button that adds one. PR 2 moves them onto the board.
export function FieldTiles({ today }: { today: string }) {
  const fields = useLiveQuery(() => listLineFields(), []) ?? [];
  const [added, setAdded] = useState<string | null>(null);
  return (
    <div className="fields">
      {fields.map((f) => (
        <FieldTile key={f.id} field={f} today={today} focusTitle={f.id === added} />
      ))}
      <button type="button" className="add-field" onClick={async () => setAdded((await addField()).id)}>
        + field
      </button>
    </div>
  );
}
