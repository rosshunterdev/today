import { useLiveQuery } from 'dexie-react-hooks';
import { getProject } from '../store/projects';

export function ProjectBoard({ id }: { id: string; today: string }) {
  const project = useLiveQuery(() => getProject(id), [id]);
  return (
    <main className="page board">
      <h1>{project?.name ?? ''}</h1>
    </main>
  );
}
