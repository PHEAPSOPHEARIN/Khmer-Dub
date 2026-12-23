import { BUSY, STAGE_LABEL, type Project } from '@/lib/types';

export function Pipeline({ project }: { project: Project }) {
  const busy = BUSY.includes(project.stage);
  return (
    <div className={`status ${project.stage === 'FAILED' ? 'failed' : ''}`} role="status" aria-live="polite">
      <div className="status-row">
        <strong>{STAGE_LABEL[project.stage]}</strong>
        {busy && <span>{project.progress}%</span>}
      </div>
      {busy && <div className="bar"><div style={{ width: `${project.progress}%` }} /></div>}
      {project.error && <p className="error">{project.error}</p>}
    </div>
  );
}
