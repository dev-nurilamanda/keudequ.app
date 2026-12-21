import appConfig from '../../app.json';
import { readChannel, type BuildInfo } from './buildInfo';

/** Identitas APK ini, diisi workflow "Build Android" (EXPO_PUBLIC_*). */
const BUILD_NUMBER = process.env.EXPO_PUBLIC_BUILD_NUMBER || undefined;

export const BUILD: BuildInfo = {
  version: appConfig.expo.version,
  build: BUILD_NUMBER,
  commit: process.env.EXPO_PUBLIC_BUILD_ID ?? 'dev',
  builtAt: Number(process.env.EXPO_PUBLIC_BUILD_TIME) || undefined,
  channel: readChannel(process.env.EXPO_PUBLIC_CHANNEL, BUILD_NUMBER),
};
