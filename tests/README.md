# Tests

Each test loads the real extension in Chrome on fake chat pages. Needs `playwright`; the Chrome path is `/usr/bin/google-chrome`, so change it in the test for a Mac.

    node tests/guest.test.cjs .

`grok-publish.test.cjs` also takes a project ZIP as its second argument. `clipboard.test.cjs` needs a visible Chrome window.

`e2e.js` was written for the 1.0.5 menu and fails on the current one.
