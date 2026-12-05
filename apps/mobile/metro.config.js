const { getDefaultConfig } = require('expo/metro-config');
const fs = require('fs');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch all packages in monorepo
config.watchFolders = [monorepoRoot];

// Let Metro resolve node_modules inside root and workspace packages
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Support pnpm symlinked packages and resolve @babel/runtime from .pnpm store
config.resolver.unstable_enableSymlinks = true;
const pnpmDir = path.resolve(monorepoRoot, 'node_modules/.pnpm');
if (fs.existsSync(pnpmDir)) {
  const babelRuntimeEntry = fs
    .readdirSync(pnpmDir)
    .find((entry) => entry.startsWith('@babel+runtime@'));
  if (babelRuntimeEntry) {
    config.resolver.extraNodeModules = {
      ...(config.resolver.extraNodeModules || {}),
      '@babel/runtime': path.join(pnpmDir, babelRuntimeEntry, 'node_modules/@babel/runtime'),
    };
  }
}

// Force a single React instance from apps/mobile/node_modules across all monorepo packages
const mobileOrigin = path.join(projectRoot, 'package.json');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react' || moduleName.startsWith('react/')) {
    return context.resolveRequest(
      { ...context, originModulePath: mobileOrigin },
      moduleName,
      platform
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
