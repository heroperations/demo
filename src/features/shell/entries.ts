import { useNavigate } from 'react-router-dom';

import { COMMUNITY_ID } from '../../data/catalog';
import { SCENARIO_JOB_ID } from '../../data/requests';
import { STAGE_INFO } from '../../domain/stages';
import { useHerOpsStore } from '../../stores/useHerOpsStore';

import { notify } from './ui';

export const CONSTRUCTION_JOB_ID = 'job-3102';
export const HOA_PATH = `/hoa/${COMMUNITY_ID}`;

/**
 * One place for the three ways into the demonstration, so the homepage, the app menu and the demo
 * controls open the same thing. Each only moves the view; every business change is an existing store action.
 */
export interface ScenarioEntries {
  excavation: () => void;
  construction: () => void;
  hoaResident: () => void;
  hoaCampaign: () => void;
}

export function useScenarioEntries(): ScenarioEntries {
  const navigate = useNavigate();
  const { simulateRequest, simulateConstruction, setRole } = useHerOpsStore.getState();
  const state = () => useHerOpsStore.getState();
  const stage = () => state().data.jobs.find((job) => job.id === SCENARIO_JOB_ID)?.stage;

  return {
    /** The excavation job, opened as whoever has the next step. */
    excavation: () => {
      simulateRequest();
      const current = stage();
      if (current) setRole(STAGE_INFO[current].role ?? 'owner');
      navigate(`/app/jobs/${SCENARIO_JOB_ID}`);
    },
    /** The fictional construction bid package, opened as the Owner. */
    construction: () => {
      if (!state().data.projects.some((item) => item.id === 'proj-alder-bend')) {
        simulateConstruction(true);
        notify('A construction request arrived with nine attachments (simulated email, fictional package).');
      }
      setRole('owner');
      navigate(`/app/jobs/${CONSTRUCTION_JOB_ID}`);
    },
    /** The resident link, outside the staff application. */
    hoaResident: () => navigate(HOA_PATH),
    /** The HOA campaign as the Owner sees it. */
    hoaCampaign: () => {
      setRole('owner');
      navigate('/app/dashboard');
    },
  };
}
