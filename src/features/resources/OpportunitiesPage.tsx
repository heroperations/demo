import { Page, Panel } from '../shell/Common';

const SAMPLES = [
  ['Municipal drainage rehabilitation', 'Public bid · sample entry', 'Matches your swale and grading history.'],
  ['40-lot residential pad package', 'Developer outreach · sample entry', 'Would need a second excavator.'],
  ['Warehouse site preparation', 'Private tender · sample entry', 'Within current haul radius.'],
];

const OpportunitiesPage: React.FC = () => (
  <Page title="Business opportunities" lede="A preview of a future capability. Nothing here is searched or live.">
    <span className="sim">Preview only · fictional entries</span>
    {SAMPLES.map(([title, source, fit]) => (
      <Panel key={title} title={title}>
        <p className="muted">{source}</p>
        <p>{fit}</p>
      </Panel>
    ))}
  </Page>
);

export default OpportunitiesPage;
