import { Link } from 'react-router-dom';

import { money } from '../../domain/format';
import { EROSION_LINE } from '../../domain/scope';
import { useCan, useData } from '../../stores/useHerOpsStore';
import { Page, Panel } from '../shell/Common';

const SuppliersPage: React.FC = () => {
  const data = useData();
  const seesMoney = useCan('data.finance');
  const needs = data.jobs.filter(
    (job) => job.estimate && job.inspection && !['completed', 'invoiced', 'released'].includes(job.stage),
  );
  return (
    <Page title="Materials and suppliers" lede="Illustrative prices. No orders or messages are sent.">
      {data.suppliers.map((supplier) => (
        <Panel key={supplier.id} title={supplier.name}>
          <p className="muted">
            {supplier.category} · {supplier.leadDays === 0 ? 'same day' : `${supplier.leadDays} day lead`}
          </p>
          <ul className="rows">
            {data.materials
              .filter((material) => material.supplierId === supplier.id)
              .map((material) => (
                <li key={material.id}>
                  <div className="row">
                    <div>{material.name}</div>
                    <strong>
                      {seesMoney ? `${money(material.priceCents)} / ` : 'per '}
                      {material.unit}
                    </strong>
                  </div>
                </li>
              ))}
          </ul>
        </Panel>
      ))}
      <Panel title="Job material requirements and procurement suggestions">
        <ul className="rows">
          {needs.map((job) => {
            const { lengthFt, widthFt } = job.inspection!;
            return (
              <li key={job.id}>
                <Link className="row" to={`/app/jobs/${job.id}`}>
                  <div>
                    <strong>
                      {job.number} · {job.title}
                    </strong>
                    <small>
                      {job.estimate!.loads} disposal loads
                      {job.scope.includes(EROSION_LINE) ? ` · ${2 * (lengthFt + widthFt)} ft silt fence` : ''}
                    </small>
                    <small>Suggestion: reserve dump capacity and order fence two days before the work date.</small>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </Panel>
    </Page>
  );
};

export default SuppliersPage;
