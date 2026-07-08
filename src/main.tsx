import { render } from 'preact';
import './app.css';
import { App } from './App';
import { registerServiceWorker } from './pwa';

render(<App />, document.getElementById('app')!);
registerServiceWorker();
