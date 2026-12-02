import { createContext, useContext } from 'react';
import type { SportData } from '../../store/appStore';

interface AuthShowcaseContextValue {
  selectedSport: SportData | null;
  setSelectedSport: (sport: SportData | null) => void;
}

export const AuthShowcaseContext = createContext<AuthShowcaseContextValue>({
  selectedSport: null,
  setSelectedSport: () => {},
});

export function useAuthShowcase() {
  return useContext(AuthShowcaseContext);
}
