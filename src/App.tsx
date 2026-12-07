import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useToday } from './ui/useToday';
import { DayHeader } from './ui/DayHeader';
import { NotebookPage } from './ui/NotebookPage';
import { DragBoard } from './ui/DragBoard';
import { WeekNote } from './ui/WeekNote';
import { OldPages } from './ui/OldPages';
import { TomorrowSection } from './ui/TomorrowSection';
import { nextDay } from './day/logicalDay';
import { PageCorner } from './ui/PageCorner';
import { listOldPages } from './store/pages';
import { weekOf } from './day/week';
import { LIST_DROP_ID } from './order/drop';
import { Bin } from './ui/Bin';
import { BinProvider } from './ui/useBin';
import { AdminTray } from './ui/AdminTray';
import { AppHeader, type View } from './ui/AppHeader';
import { CalendarView } from './ui/CalendarView';
import { ProjectsView } from './ui/ProjectsView';
import { ProjectBoard } from './ui/ProjectBoard';
import { AdminView } from './ui/AdminView';
import { routeFromHash, type Route } from './ui/route';
import { SplitHandle } from './ui/SplitHandle';
import { FoldedWeek } from './ui/FoldedWeek';
import { useWide } from './ui/useWide';
import { getSplit, setSplit, type Split } from './store/layout';

type Side = 'today' | 'more';

export function App() {
  const today = useToday();
  const week = weekOf(today);
  const tomorrow = nextDay(today);
  const pages = useLiveQuery(() => listOldPages(today), [today]) ?? [];
  const [side, setSide] = useState<Side>('today');
  const [turned, setTurned] = useState(false);
  const [route, setRoute] = useState<Route>(() => routeFromHash(window.location.hash));
  const [split, setSplitState] = useState<Split>(getSplit);
  const wide = useWide();
  // Phones turn between the pages, so a week folded on a wide screen opens on a phone.
  const folded = wide && split.folded;

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const view: View = route.view === 'project' ? 'projects' : route.view;

  // After a turn, focus follows to the new page's heading, so keyboard and screen reader users land on it.
  useEffect(() => {
    if (turned) document.getElementById(side === 'more' ? 'week-heading' : 'today-heading')?.focus();
  }, [side, turned]);

  function changeSplit(next: Split) {
    setSplitState(next);
    setSplit(next);
  }

  function turn(to: Side) {
    setSide(to);
    setTurned(true);
  }

  const n = pages.length;
  const moreLabel = n === 0 ? 'this week' : `this week and ${n} old page${n === 1 ? '' : 's'}`;

  return (
    <BinProvider>
      <div className="app">
        <AppHeader view={view} onView={(v) => setRoute({ view: v })} />
        {route.view === 'admin' ? (
          <AdminView today={today} />
        ) : route.view === 'calendar' ? (
          <CalendarView today={today} />
        ) : route.view === 'projects' ? (
          <ProjectsView today={today} />
        ) : route.view === 'project' ? (
          <ProjectBoard key={route.id} id={route.id} today={today} />
        ) : (
          <DragBoard day={today} tomorrow={tomorrow} week={week}>
            {/* Wide screens show both pages side by side; phones show one side at a time. */}
            {/* On wide screens the divider shares the width between them, and the week can fold to a strip. */}
            <div
              className="book"
              data-side={side}
              data-turned={turned}
              data-folded={folded}
              style={{ '--week-share': split.share } as CSSProperties}
            >
              <TodayPage>
                <DayHeader day={today} />
                <NotebookPage page={today} />
                {/* Keyed on the day, so the 4am turn starts a fresh, folded Tomorrow. */}
                <TomorrowSection key={tomorrow} day={tomorrow} />
                <PageCorner to="week" label={moreLabel} onTurn={() => turn('more')} />
              </TodayPage>
              <SplitHandle split={{ ...split, folded }} onChange={changeSplit} controls="more-page" />
              <aside id="more-page" className="page more-page" aria-label="This week and old pages">
                {folded ? (
                  <FoldedWeek onOpen={() => changeSplit({ ...split, folded: false })} />
                ) : (
                  <>
                    <WeekNote week={week} />
                    <OldPages pages={pages} today={today} />
                    <PageCorner to="today" label="back to today" onTurn={() => turn('today')} />
                  </>
                )}
              </aside>
              <Bin />
              <AdminTray />
            </div>
          </DragBoard>
        )}
      </div>
    </BinProvider>
  );
}

// The whole page is a drop target, so a goal or old line dropped on the paper around the lists lands on today.
// A Tomorrow line let go below Tomorrow stays put (see `collide`).
function TodayPage({ children }: { children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: LIST_DROP_ID.today, data: { list: 'today' } });
  return (
    <main className="page today-page" ref={setNodeRef}>
      {children}
    </main>
  );
}
