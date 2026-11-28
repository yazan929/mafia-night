import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { Connecting, Gone, Home, JoinRoom, Pending } from './screens/Home';
import { Room } from './screens/Room';
import { useLang } from './i18n';
import { initSound } from './sound';
import { RoleGuideModal } from './ui';
import { bootFromUrl, useApp } from './store';
import './styles.css';

function App() {
  const st = useApp();
  useLang(); // switching language re-renders everything
  useEffect(() => {
    const onPop = () => bootFromUrl();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  let screen;
  switch (st.screen) {
    case 'home':
      screen = <Home />;
      break;
    case 'join':
      screen = <JoinRoom />;
      break;
    case 'pending':
      screen = <Pending />;
      break;
    case 'gone':
      screen = <Gone />;
      break;
    case 'room':
      screen = st.view ? <Room /> : <Connecting />;
      break;
    default:
      screen = <Connecting />;
  }
  return (
    <>
      {screen}
      <RoleGuideModal />
      {st.toast && (
        <div class="toast" key={st.toast.id}>
          {st.toast.text}
        </div>
      )}
    </>
  );
}

initSound();
bootFromUrl();
render(<App />, document.getElementById('app')!);
