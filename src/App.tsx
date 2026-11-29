import { useMemo } from 'react';
import { DesktopSetup } from './components/DesktopSetup';
import { OverlayScreen } from './components/OverlayScreen';
import RaidApp from './raid/App';

export default function App() {
  const isScoreboardOverlay = useMemo(
    () => new URLSearchParams(window.location.search).get('overlay') === '1',
    [],
  );

  if (window.location.pathname === '/raid' || window.location.pathname === '/raid/') {
    return <RaidApp />;
  }

  return isScoreboardOverlay ? <OverlayScreen /> : <DesktopSetup />;
}
