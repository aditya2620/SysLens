import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('syslens', {
  platform: process.platform,
});
