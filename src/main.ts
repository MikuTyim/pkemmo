import './style.css';
import { App } from './app';

const frame = document.getElementById('frame');
const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
const ui = document.getElementById('ui');

if (!frame || !canvas || !ui) {
  throw new Error('页面结构缺失');
}

new App(canvas, ui, frame);
