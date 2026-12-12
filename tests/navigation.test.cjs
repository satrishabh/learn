const { test } = require("node:test");
const assert = require("node:assert/strict");
const { navSection, navCurrent, inMoreSheet } = require("../.cache/learning-tests/navigation.js");

test("pages served with a trailing slash still mark their tab as the current page", () => {
  // The static site serves /interview-prep/ and /paths/; comparing with "/interview-prep" used to miss every tab but Home.
  assert.equal(navCurrent("/interview-prep/", "/interview-prep"), "page");
  assert.equal(navCurrent("/paths/", "/paths"), "page");
  assert.equal(navCurrent("/", "/"), "page");
  assert.equal(navCurrent("/paths/", "/"), undefined);
});

test("deeper pages mark the section they belong to, not the page", () => {
  assert.equal(navCurrent("/practice/", "/interview-prep"), "true");
  assert.equal(navCurrent("/topics/kubernetes/", "/"), "true");
  assert.equal(navCurrent("/topics/kubernetes/architecture/", "/"), "true");
  assert.equal(navCurrent("/topics/kubernetes/", "/paths"), undefined);
});

test("topics and lessons belong to Home, the topic library their category is listed in", () => {
  assert.equal(navSection("/topics/kubernetes"), "/");
  assert.equal(navSection("/practice"), "/interview-prep");
  assert.equal(navSection("/skills/"), "/skills");
});

test("on a phone, pages kept in the More sheet make More the current tab", () => {
  assert.equal(inMoreSheet("/skills/"), true);
  assert.equal(inMoreSheet("/settings"), true);
  assert.equal(inMoreSheet("/practice/"), false);
  assert.equal(inMoreSheet("/topics/kubernetes/"), false);
});
