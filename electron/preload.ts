import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('prism', {
  platform: process.platform,
});
