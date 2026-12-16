import { SAMPLE_IMAGES } from './sampleImages';

/** Original illustrations standing in for site photos. No external assets. */
const SampleImage: React.FC<{ kind: string }> = ({ kind }) => (
  <svg viewBox="0 0 160 100" role="img" aria-label={`Sample illustration: ${SAMPLE_IMAGES[kind] ?? 'site'}`}>
    <rect width="160" height="100" fill="#cfdde6" />
    <circle cx="132" cy="20" r="9" fill="#e8ad32" />
    <path d="M0 58 H160 V100 H0 Z" fill="#a9845c" />
    {kind === 'site' && (
      <g stroke="#14212b" strokeWidth="2">
        <path d="M24 70 V46 M80 70 V46 M136 70 V46" />
        <path d="M24 50 H136" stroke="#e8ad32" strokeDasharray="6 4" />
      </g>
    )}
    {kind === 'trench' && (
      <g>
        <path d="M30 58 L48 86 H108 L126 58 Z" fill="#6f5238" />
        <path d="M70 40 h30 v18 h-30 z M100 44 l24 -12 14 22 -8 4 -9 -16 -18 9 z" fill="#14212b" />
        <path d="M66 58 h40" stroke="#14212b" strokeWidth="7" strokeLinecap="round" />
      </g>
    )}
    {kind === 'grade' && (
      <g>
        <path d="M14 72 H146 L154 90 H6 Z" fill="#8d6c49" />
        <path d="M30 80 H130" stroke="#f7f7f3" strokeWidth="2" strokeDasharray="10 8" />
      </g>
    )}
  </svg>
);

export default SampleImage;
