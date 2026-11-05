/* eslint-disable @typescript-eslint/no-require-imports -- Metro reads a CommonJS config file. */
// Metro: Expo's defaults, plus the offline map's file and label fonts (data/map) as assets the app carries (task 2.8).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('pmtiles', 'pbf');

module.exports = config;
