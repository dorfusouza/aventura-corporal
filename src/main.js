import './style.css';
import { createHud } from './ui/hud.js';

const hud = createHud();
hud.setRecords({ easy: 0, hard: 0 });
hud.show('menu');
