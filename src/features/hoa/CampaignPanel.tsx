import { campaignStats } from '../../domain/campaign';
import { money } from '../../domain/format';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Facts, Panel } from '../shell/Common';

/** HOA campaign results, counted from the demonstration's own records. Nothing here is projected. */
export const CampaignPanel: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const stats = campaignStats(data);
  if (stats.households === 0) return null;
  return (
    <Panel title="HOA campaign performance" testId="campaign">
      <Facts
        items={[
          ['Registered households', `${stats.registered} of ${stats.households}`],
          ['Service requests', String(stats.requests)],
          ['Complimentary services', String(stats.complimentaryUsed)],
          ['Paid repeat services', String(stats.paidRepeat)],
          ['Completed', String(stats.completed)],
          ...(seesMoney ? ([['Invoiced', money(stats.invoicedCents)]] as [string, string][]) : []),
        ]}
      />
      <p className="hint">Counted from the records in this demonstration. No projections.</p>
    </Panel>
  );
};
