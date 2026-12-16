import { useState } from 'react';

import { PERSONA } from '../../data/catalog';
import { visibleJobs } from '../../domain/permissions';
import { STAGE_INFO, STAGES } from '../../domain/stages';
import { useHerOpsStore } from '../../stores/useHerOpsStore';
import { JobRows, Page, Panel } from '../shell/Common';
import { customerName } from '../shell/names';

const JobsPage: React.FC = () => {
  const data = useHerOpsStore((state) => state.data);
  const role = useHerOpsStore((state) => state.role);
  const [stage, setStage] = useState('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const jobs = visibleJobs(data.jobs, PERSONA[role], role).filter(
    (job) =>
      (stage === 'all' || job.stage === stage) &&
      `${job.number} ${job.title} ${customerName(data, job)}`.toLowerCase().includes(query),
  );
  return (
    <Page title={role === 'employee' ? 'My jobs' : 'Jobs'} lede="Open a job to see its scope, approvals and history.">
      <Panel>
        <div className="fields">
          <label className="field">
            Search
            <input type="text" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <label className="field">
            Status
            <select value={stage} onChange={(event) => setStage(event.target.value)}>
              <option value="all">All statuses</option>
              {STAGES.map((value) => (
                <option key={value} value={value}>
                  {STAGE_INFO[value].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <JobRows jobs={[...jobs].reverse()} empty="No jobs match, or none are assigned to this role yet." />
      </Panel>
    </Page>
  );
};

export default JobsPage;
