const { withAppBuildGradle } = require('expo/config-plugins');

const ANCHOR = /defaultConfig\s*\{/;
const FILTER = `defaultConfig {
        // React Native applies this only with its new architecture, so libraries kept every processor
        ndk { abiFilters(*findProperty('reactNativeArchitectures').split(',')) }`;

/** Packs only the processors named in reactNativeArchitectures. eas.json names those of phones. */
module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    if (mod.modResults.contents.includes("findProperty('reactNativeArchitectures')")) return mod;
    if (!ANCHOR.test(mod.modResults.contents)) throw new Error('No defaultConfig in app/build.gradle');
    mod.modResults.contents = mod.modResults.contents.replace(ANCHOR, () => FILTER);
    return mod;
  });
