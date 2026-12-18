import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/dom';

// Lazy chunks (evidence panel/share modal) can take over 1s under full-suite
// CPU load; give async UI queries a stable 5s budget.
configure({ asyncUtilTimeout: 5000 });
