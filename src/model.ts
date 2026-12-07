export type Mark = 'star' | 'bang' | 'question' | null;

export type Stage = 'todo' | 'doing';

export interface Task {
  id: string;
  day: string | null; // YYYY-MM-DD logical day; null for a project step not yet sent to a day
  text: string;
  done: boolean;
  doneAt: string | null; // ISO timestamp
  position: string; // fractional index, compare with byPosition: order on its day's page
  indent: 0 | 1;
  mark: Mark;
  notes?: string; // free text behind the line; missing on rows written before notes existed
  projectId?: string | null; // missing or null: an ordinary line
  stage?: Stage | null; // board column while not done; done lines are in Done. Missing reads as To Do.
  stepPosition?: string | null; // fractional index: order within the board column
  fieldId?: string | null; // a line in a field: day null, no project (D-049). Missing on rows written before fields.
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

export interface Project {
  id: string;
  name: string;
  notes: string;
  position: string; // fractional index: order on the overview
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

export interface DayRecord {
  day: string;
  binned: boolean; // the old page was thrown away
  updatedAt: string;
}

export interface Goal {
  id: string;
  week: string; // YYYY-MM-DD, the Monday of the week (4am logical days)
  text: string;
  notes?: string; // free text behind the line; missing on rows written before notes existed
  done: boolean;
  doneAt: string | null; // ISO timestamp
  position: string; // fractional index, compare with byPosition
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}

export interface WeekRecord {
  week: string;
  leftoversDismissed: boolean;
  updatedAt: string;
}

// What a tile on the board is (D-049). Only lists of lines for now; more kinds can join later.
export type FieldKind = 'today' | 'week' | 'lines';

// A tile's place on the board, in whole grid cells: 12 columns wide, rows of --row.
export interface Layout {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Field {
  id: string;
  title: string;
  kind: FieldKind;
  layout: Layout;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
}
