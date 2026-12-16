import { Page, Panel } from '../shell/Common';

import { ROADMAP } from './roadmap';

const RoadmapPage: React.FC = () => (
  <Page title="Product roadmap" lede="What exists today and what comes next. Dates are not committed.">
    {ROADMAP.map((phase) => (
      <Panel key={phase.phase} title={phase.phase}>
        <span className="badge">{phase.status}</span>
        <ul>
          {phase.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Panel>
    ))}
  </Page>
);

export default RoadmapPage;
