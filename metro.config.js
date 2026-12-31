// Sentry's Metro config: adds the debug IDs that tie crash reports to readable source lines
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
