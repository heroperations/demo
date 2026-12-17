import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { dateTime, day, money } from '../../domain/format';
import type { Household, Job } from '../../domain/types';
import { findHousehold } from '../../domain/workflow/resident';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { BeforeAfterPhotos } from './BeforeAfter';

import './portal.css';

const SESSION_KEY = 'herops-resident';

/** What a resident is told about a request, in plain words. */
function statusOf(job: Job): string {
  switch (job.stage) {
    case 'approved':
      return 'Received. Waiting to be scheduled.';
    case 'scheduled':
    case 'dispatched':
      return job.schedule ? `Scheduled for ${day(job.schedule.date)}.` : 'Scheduled.';
    case 'in_progress':
      return 'Crew is on site.';
    case 'submitted':
    case 'completed':
      return 'Work finished. Final checks under way.';
    case 'invoiced':
      return 'Finished. Your invoice is being prepared.';
    default:
      return 'Done.';
  }
}

const Register: React.FC<{ communityId: string; onDone: (household: Household) => void }> = ({
  communityId,
  onDone,
}) => {
  const data = useHerOpsStore((state) => state.data);
  const runResident = useHerOpsStore((state) => state.runResident);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const roster = data.households.filter((item) => item.communityId === communityId);
  return (
    <section className="portal-card">
      <h2>Verify your household</h2>
      <p>Enter the details on file with your community.</p>
      <label>
        Full name
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
      </label>
      <label>
        Street address
        <input value={address} onChange={(event) => setAddress(event.target.value)} autoComplete="off" />
      </label>
      <label>
        Phone number (the first three digits are checked)
        <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="off" />
      </label>
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="portal-button"
        onClick={() => {
          const reason = runResident({ type: 'registerResident', communityId, name, address, phone });
          if (reason) return setError(reason);
          const household = findHousehold(useHerOpsStore.getState().data, communityId, name, address, phone);
          if (household) onDone(household);
        }}
      >
        Verify and continue
      </button>
      <details>
        <summary>Sample residents for this demonstration</summary>
        <p className="portal-note">Invented households. Use any row to sign in.</p>
        <ul>
          {roster.map((item) => (
            <li key={item.id}>
              {item.name}, {item.address}, phone starting {item.phonePrefix}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
};

const Home: React.FC<{ householdId: string; onLeave: () => void }> = ({ householdId, onLeave }) => {
  const data = useHerOpsStore((state) => state.data);
  const runResident = useHerOpsStore((state) => state.runResident);
  const [problem, setProblem] = useState<{ serviceId: string; text: string } | null>(null);
  const household = data.households.find((item) => item.id === householdId)!;
  const community = data.communities.find((item) => item.id === household.communityId)!;
  const jobs = data.jobs.filter((job) => job.householdId === household.id).reverse();
  return (
    <>
      <p>
        Signed in as <strong>{household.name}</strong>, {household.address}.{' '}
        <button type="button" className="portal-link" onClick={onLeave}>
          Sign out
        </button>
      </p>
      {community.serviceIds.map((serviceId) => {
        const service = data.services.find((item) => item.id === serviceId)!;
        return (
          <section className="portal-card" key={serviceId} data-testid="offer">
            <h2>{service.name}</h2>
            <p>
              {household.complimentaryJobId
                ? `Standard price: ${money(service.priceCents ?? 0)} (sample price, not decided).`
                : 'Your first service is complimentary.'}
            </p>
            {problem?.serviceId === serviceId && <p role="alert">{problem.text}</p>}
            <button
              type="button"
              className="portal-button"
              onClick={() => {
                const text = runResident({ type: 'requestService', householdId: household.id, serviceId });
                setProblem(text ? { serviceId, text } : null);
              }}
            >
              {jobs.length > 0 ? 'Request again' : 'Request this service'}
            </button>
          </section>
        );
      })}
      <section className="portal-card" data-testid="history">
        <h2>Your requests</h2>
        {jobs.length === 0 ? (
          <p>You have not requested a service yet.</p>
        ) : (
          <ul>
            {jobs.map((job) => (
              <li key={job.id} data-testid="request">
                <strong>{job.number}</strong> · {data.services.find((item) => item.id === job.serviceId)?.name}
                <br />
                {statusOf(job)}
                <br />
                <span className="portal-note">
                  {job.servicePrice?.complimentary ? 'Complimentary' : money(job.servicePrice?.cents ?? 0)} · requested{' '}
                  {dateTime(job.request.receivedAt)}
                  {job.closedAt ? ` · completed ${dateTime(job.closedAt)}` : ''}
                  {!job.servicePrice?.complimentary && ['invoiced', 'released'].includes(job.stage)
                    ? job.stage === 'released'
                      ? ' · invoice sent'
                      : ' · invoice being prepared'
                    : ''}
                </span>
                <BeforeAfterPhotos job={job} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
};

/** The resident's own page. It shows one household's records and none of the staff screens. */
const PortalPage: React.FC = () => {
  const { communityId = '' } = useParams();
  const data = useHerOpsStore((state) => state.data);
  const community = data.communities.find((item) => item.id === communityId);
  const [householdId, setHouseholdId] = useState(() => sessionStorage.getItem(SESSION_KEY) ?? '');
  const signedIn = data.households.find((item) => item.id === householdId && item.communityId === communityId);
  return (
    <main className="portal" data-testid="portal">
      <header>
        <h1>{community?.name ?? 'Resident services'}</h1>
        <p className="portal-note">
          Demonstration only. How residents are verified, who is eligible, who pays and the price are not decided.
        </p>
      </header>
      {!community ? (
        <p role="alert">This community link is not valid.</p>
      ) : signedIn?.registered ? (
        <Home
          householdId={signedIn.id}
          onLeave={() => {
            sessionStorage.removeItem(SESSION_KEY);
            setHouseholdId('');
          }}
        />
      ) : (
        <Register
          communityId={communityId}
          onDone={(household) => {
            sessionStorage.setItem(SESSION_KEY, household.id);
            setHouseholdId(household.id);
          }}
        />
      )}
      <footer>
        <Link to="/">About this demonstration</Link> · <Link to="/app/dashboard">Staff application</Link>
      </footer>
    </main>
  );
};

export default PortalPage;
