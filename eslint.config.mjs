import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'assets/*-*.js',
      'assets/firebase-client.bundle.js',
      'assets/rubber-segments.bundle.js',
      'public/**/*',
      '.playwright-cli/**/*'
    ]
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
