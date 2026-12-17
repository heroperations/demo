import { IonButton } from '@ionic/react';
import { useEffect, useState } from 'react';

import { PREPARED_LABEL, SAMPLE_DOCUMENTS } from '../../../domain/prepared';
import type { DocumentKind, Job, Project } from '../../../domain/types';
import { useCan, useData } from '../../../stores/useHerOpsStore';
import { Facts } from '../../shell/Common';
import { act } from '../../shell/ui';

interface ManifestDocument {
  id: string;
  file: string;
  name: string;
  kind: DocumentKind;
  sha256: string;
  preview: string[];
  image?: string;
}

const BASE = `${import.meta.env.BASE_URL}samples/alder-bend/`;
let manifest: Promise<ManifestDocument[]> | undefined;

/** The shipped fictional samples and their fingerprints. Fetched once. */
const loadManifest = (): Promise<ManifestDocument[]> =>
  (manifest ??= fetch(`${BASE}manifest.json`)
    .then((response) => response.json() as Promise<{ documents: ManifestDocument[] }>)
    .then((body) => body.documents));

async function fingerprint(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const KINDS: DocumentKind[] = ['plan', 'bid', 'specification', 'permit', 'photo', 'other'];

/** Documents on record, attach by hand, view and download the fictional samples, and run the prepared analysis. */
export const ProjectDocuments: React.FC<{ project: Project; job: Job }> = ({ project, job }) => {
  const data = useData();
  const canEdit = useCan('act.project', job.companyId);
  const [docs, setDocs] = useState<ManifestDocument[]>([]);
  const [kind, setKind] = useState<DocumentKind>('other');
  const [viewing, setViewing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    void loadManifest().then(setDocs, () => setDocs([]));
  }, []);
  const documents = data.documents.filter((item) => item.projectId === project.id);
  const isSample = project.id === 'proj-alder-bend';
  const pending = documents.some((item) => item.sampleId && item.analyzed === false);

  const attach = async (file: File): Promise<void> => {
    const hash = await fingerprint(file);
    const sample = (await loadManifest().catch(() => [] as ManifestDocument[])).find((item) => item.sha256 === hash);
    const sent = act(
      {
        type: 'addDocument',
        projectId: project.id,
        name: sample?.name ?? file.name,
        kind: sample?.kind ?? kind,
        source: 'Attached by hand',
        fileName: file.name,
        sampleId: sample?.id,
      },
      sample
        ? 'Recognised as a sample document. Run the prepared analysis to load its findings.'
        : 'Attached. Not analyzed.',
    );
    setNote(sent ? (sample ? 'Recognised as a shipped sample.' : 'Attached. Not analyzed.') : '');
  };

  const shown = docs.find((item) => item.id === documents.find((d) => d.id === viewing)?.sampleId);
  return (
    <div data-testid="documents">
      <h3 style={{ fontSize: '0.95rem' }}>Documents on record ({documents.length})</h3>
      {documents.length === 0 ? (
        <p className="muted">None recorded.</p>
      ) : (
        <ul className="rows">
          {documents.map((item) => (
            <li key={item.id}>
              <div className="row">
                <div>
                  {item.name}
                  <small>
                    {item.kind} · {item.source}
                    {item.revision ? ` · ${item.revision}` : ''}
                    {item.fileName ? ` · ${item.fileName}` : ''}
                  </small>
                </div>
                <span className="badge" data-testid="doc-status">
                  {item.analyzed === 'prepared'
                    ? PREPARED_LABEL
                    : item.sampleId
                      ? 'Recognised, not analyzed yet'
                      : 'Attached. Not analyzed.'}
                </span>
                {item.sampleId && (
                  <IonButton
                    fill="clear"
                    className="small"
                    aria-label={`View ${item.name}`}
                    onClick={() => setViewing(viewing === item.id ? null : item.id)}
                  >
                    {viewing === item.id ? 'Hide' : 'View'}
                  </IonButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {shown && (
        <div data-testid="document-view" className="notice">
          <strong>{shown.name}</strong> <small>(fictional sample, shown here as text)</small>
          {shown.image && <img src={`${BASE}${shown.image}`} alt={`${shown.name} drawing`} style={{ width: '100%' }} />}
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.8rem' }}>{shown.preview.join('\n')}</pre>
        </div>
      )}
      {canEdit && (
        <div className="fields">
          <label className="field">
            Kind of file (for files that are not samples)
            <select value={kind} onChange={(event) => setKind(event.target.value as DocumentKind)}>
              {KINDS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field wide">
            Attach a document
            <input
              type="file"
              aria-label="Attach a document"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void attach(file);
                event.target.value = '';
              }}
            />
          </label>
          {note && <p className="muted">{note}</p>}
          {pending && (
            <IonButton
              fill="outline"
              className="small"
              onClick={() =>
                act({ type: 'runPreparedAnalysis', projectId: project.id }, `${PREPARED_LABEL}: findings loaded.`)
              }
            >
              Run prepared analysis (simulated)
            </IonButton>
          )}
        </div>
      )}
      <p className="hint">
        Only the shipped fictional samples are recognised, by an exact file match. Any other file is attached as
        &quot;Attached. Not analyzed.&quot; and is never read.
      </p>
      {isSample && (
        <details data-testid="sample-downloads">
          <summary>Download the fictional sample package ({SAMPLE_DOCUMENTS.length} files)</summary>
          <ul>
            {SAMPLE_DOCUMENTS.map((item) => (
              <li key={item.id}>
                <a href={`${BASE}${item.file}`} download>
                  {item.file}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

/** Prepared findings, each citing its documents. A reviewer resolves them in writing. */
export const Findings: React.FC<{ project: Project; job: Job }> = ({ project, job }) => {
  const data = useData();
  const canEdit = useCan('act.project', job.companyId);
  const [text, setText] = useState<Record<string, string>>({});
  const findings = data.findings.filter((item) => item.projectId === project.id);
  if (findings.length === 0) return null;
  const docName = (id: string) => data.documents.find((item) => item.id === id)?.name ?? id;
  const open = findings.filter((item) => item.status === 'open');
  return (
    <div data-testid="findings">
      <h3 style={{ fontSize: '0.95rem' }}>
        Analysis findings ({open.length} open of {findings.length})
      </h3>
      <p className="hint">{PREPARED_LABEL}. Conflicts keep every value; the system never picks one.</p>
      <Facts
        items={[
          ['Conflicts', String(findings.filter((i) => i.kind === 'conflict').length)],
          ['Missing information', String(findings.filter((i) => i.kind === 'missing').length)],
          ['Invalid calculations', String(findings.filter((i) => i.kind === 'invalid').length)],
          ['Exclusions', String(findings.filter((i) => i.kind === 'exclusion').length)],
        ]}
      />
      <ul className="rows">
        {findings.map((item) => (
          <li key={item.id} data-testid="finding">
            <div className="row">
              <div>
                <strong>{item.summary}</strong>
                <small>
                  {item.kind} · {item.severity} · {item.status === 'open' ? 'open' : 'resolved'}
                </small>
                {item.values.map((value) => (
                  <small key={`${value.documentId}-${value.label}`}>
                    {value.label}: {value.value} ({docName(value.documentId)})
                  </small>
                ))}
                <small>Sources: {item.sources.map(docName).join('; ')}</small>
                {item.resolution && <small>Resolution: {item.resolution}</small>}
              </div>
            </div>
            {item.status === 'open' && canEdit && (
              <div className="fields">
                <label className="field wide">
                  How is this resolved? ({item.key})
                  <input
                    type="text"
                    value={text[item.id] ?? ''}
                    onChange={(event) => setText({ ...text, [item.id]: event.target.value })}
                  />
                </label>
                <IonButton
                  fill="outline"
                  className="small"
                  aria-label={`Resolve finding: ${item.key}`}
                  onClick={() =>
                    act(
                      { type: 'resolveFinding', findingId: item.id, resolution: text[item.id] ?? '' },
                      'Finding resolved.',
                    )
                  }
                >
                  Resolve finding
                </IonButton>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Operational prerequisites a work package needs before it can be scheduled. */
export const Prerequisites: React.FC<{ job: Job }> = ({ job }) => {
  const can = useCan('act.plan', job.companyId);
  const items = job.prerequisites ?? [];
  if (items.length === 0) return null;
  return (
    <div data-testid="prerequisites">
      <h3 style={{ fontSize: '0.95rem' }}>Prerequisites before scheduling</h3>
      <ul className="rows">
        {items.map((item) => (
          <li key={item.id}>
            <div className="row">
              <div>
                <strong>{item.label}</strong>
                <small>{item.done ? 'Done' : 'Required'}</small>
              </div>
              {!item.done && can && (
                <IonButton
                  fill="outline"
                  className="small"
                  aria-label={`Prerequisite done: ${item.label}`}
                  onClick={() =>
                    act({ type: 'completePrerequisite', jobId: job.id, itemId: item.id }, 'Prerequisite done.')
                  }
                >
                  Mark done
                </IonButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
