import SampleImage from '../../components/SampleImage';
import { money } from '../../domain/format';
import { serviceCost } from '../../domain/reports';
import type { Job } from '../../domain/types';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Panel } from '../shell/Common';

/** The Before and After photos a fixed-price service requires, side by side. Sample illustrations. */
export const BeforeAfterPhotos: React.FC<{ job: Job }> = ({ job }) => {
  const photo = (category: 'Before' | 'Finished') => {
    const item = job.checklist.find((entry) => entry.category === category && entry.evidenceId);
    return job.evidence.find((entry) => entry.id === item?.evidenceId);
  };
  const shots = [
    { title: 'Before', photo: photo('Before') },
    { title: 'After', photo: photo('Finished') },
  ];
  if (!shots.some((shot) => shot.photo)) return null;
  return (
    <div className="evidence" data-testid="before-after">
      {shots.map(({ title, photo: item }) => (
        <figure key={title}>
          {item ? <SampleImage kind={item.image} /> : <p className="muted">No photo yet</p>}
          <figcaption>{title}</figcaption>
        </figure>
      ))}
    </div>
  );
};

/** What a complimentary visit cost the company. Only roles that see money get this line. */
export const ComplimentaryCost: React.FC<{ job: Job }> = ({ job }) => {
  const data = useData();
  const seesMoney = useCan('data.finance', job.companyId);
  if (!seesMoney) return null;
  const cost = serviceCost(data, job);
  return (
    <p data-testid="absorbed">
      Charged to the homeowner: {money(0)} · Campaign cost absorbed: {cost === null ? 'no hours recorded' : money(cost)}
    </p>
  );
};

/** A complimentary job: no charge and no invoice. */
export const ComplimentaryDone: React.FC<{ job: Job }> = ({ job }) => (
  <Panel title="Complimentary service complete" testId="complimentary">
    <p>Closed at no charge, so there is no invoice.</p>
    <ComplimentaryCost job={job} />
    <BeforeAfterPhotos job={job} />
  </Panel>
);
